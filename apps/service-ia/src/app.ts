// L'application HTTP (Hono), séparée du démarrage du serveur : les tests
// l'appellent directement avec `app.request(...)`, sans ouvrir de port.
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { z } from 'zod';
import { Catalogue, composantsDeBase } from '@plateforme/noyau';
import { depuisImbrique } from '@plateforme/format-imbrique';
import type { DocumentImbrique } from '@plateforme/format-imbrique';
import { executerAgent } from './agent';
import type { Demande } from './agent';
import type { Recuperer } from './api';
import type { Config } from './config';
import { appelerOllama, converser, couperTracage, creerConversation } from './conversation';
import type { AppelerModele } from './conversation';
import { lireImage } from './image';
import { JOURNAL_MUET, entreeJournal, entreeJournalVision } from './journal';
import type { Journal } from './journal';
import type { Modele } from './modele';
import { outilAnnuler, outilModifierDocument } from './outils-graphe';
import { executerVision } from './vision';

/** Le corps de POST /agent. Le document est vérifié ensuite, par le NOYAU (pas par zod). */
const schemaDemande = z.object({
  instruction: z.string().trim().min(1, 'instruction vide').max(2000, 'instruction trop longue (2000 caractères au plus)'),
  document: z.unknown(),
  selection: z.string().nullable().optional(),
});

/** Le corps de POST /vision : l'image en base64 (avec ou sans « data:…;base64, »). */
const schemaVision = z.object({
  image: z.string().min(1, 'image vide'),
  consigne: z.string().max(2000, 'consigne trop longue (2000 caractères au plus)').optional(),
});

/** Le corps de POST /conversation (phase 24). Sans « fil », un nouveau fil est ouvert. */
const schemaConversation = z.object({
  fil: z.string().regex(/^[A-Za-z0-9_-]{1,100}$/, 'fil : lettres, chiffres, « - » et « _ », 100 au plus').optional(),
  message: z.string().trim().min(1, 'message vide').max(2000, 'message trop long (2000 caractères au plus)'),
  document: z.unknown(),
});

export type OptionsApp = {
  /** Le réseau pour les API (injecté : les tests passent un faux). Défaut : fetch. */
  readonly recuperer?: Recuperer;
  /** Où écrire une ligne par demande à /agent. Défaut : nulle part (les tests). */
  readonly journal?: Journal;
  /** Phase 24 : le modèle de la conversation (avec outils). Défaut : ChatOllama sur la config. */
  readonly appelerModele?: AppelerModele;
};

export function creerApp(config: Config, modele: Modele, options: OptionsApp = {}): Hono {
  const app = new Hono();
  const catalogue = new Catalogue(composantsDeBase);
  const journal = options.journal ?? JOURNAL_MUET;
  couperTracage();
  const depsAgent = { modele, catalogue, ...(options.recuperer === undefined ? {} : { recuperer: options.recuperer }) };

  // Phase 24 : la conversation. Son seul outil, « modifier_document », appelle la boucle de /agent.
  const conversation = creerConversation({
    appelerModele: options.appelerModele ?? appelerOllama(config),
    outils: [
      outilModifierDocument(
        catalogue,
        (demande) => executerAgent(demande, depsAgent),
        (demande: Demande, resultat, contexte) =>
          journal.ecrire({ ...entreeJournal(demande, resultat, { modele: modele.nom, statut: 200, date: new Date() }), route: 'conversation', fil: contexte.fil }),
      ),
      outilAnnuler(catalogue),
    ],
  });

  // L'éditeur (Vite, port 5173) tourne sur une autre origine que le service :
  // sans CORS, le navigateur bloquerait ses requêtes.
  app.use('*', cors({ origin: [...config.origines] }));

  // Le service est en vie (ok) ; le modèle est-il prêt à répondre (pret) ?
  app.get('/sante', async (c) => {
    const ollama = await modele.etat();
    const pret = ollama.joignable && ollama.disponible;
    return c.json({ ok: true, service: 'service-ia', pret, ollama });
  });

  // L'agent : instruction + document (+ sélection) → document modifié, VALIDÉ par le noyau.
  // Toujours HTTP 200 quand la demande est bien formée : un échec de l'agent est un RÉSULTAT
  // (succes: false, avec les erreurs), pas une panne du service.
  app.post('/agent', async (c) => {
    let corps: unknown;
    try {
      corps = await c.req.json();
    } catch {
      return c.json({ succes: false, erreurs: ['Le corps de la demande doit être du JSON.'] }, 400);
    }
    const lu = schemaDemande.safeParse(corps);
    if (!lu.success) return c.json({ succes: false, erreurs: lu.error.issues.map((i) => `${i.path.join('.') || 'demande'} : ${i.message}`) }, 400);
    if (lu.data.document === undefined) return c.json({ succes: false, erreurs: ['document : obligatoire'] }, 400);
    const demande = lu.data;
    const date = new Date();
    try {
      const resultat = await executerAgent(demande, depsAgent);
      await journal.ecrire(entreeJournal(demande, resultat, { modele: modele.nom, statut: 200, date }));
      return c.json(resultat);
    } catch (e) {
      // Ollama arrêté, modèle absent… : le service, lui, reste en vie.
      const panne = `Le modèle ne répond pas : ${e instanceof Error ? e.message : String(e)}`;
      await journal.ecrire(entreeJournal(demande, { panne }, { modele: modele.nom, statut: 503, date }));
      return c.json({ succes: false, erreurs: [panne] }, 503);
    }
  });

  // Phase 23 : une image d'interface → un document pivot VALIDE qui la reproduit.
  // Mêmes codes que /agent : 400 si la demande (ou l'image) est mal formée, 503 si le modèle ne
  // répond pas, 200 sinon, même quand la reproduction échoue (c'est un résultat).
  app.post('/vision', async (c) => {
    let corps: unknown;
    try {
      corps = await c.req.json();
    } catch {
      return c.json({ succes: false, erreurs: ['Le corps de la demande doit être du JSON : {"image": "<base64>"}.'] }, 400);
    }
    const lu = schemaVision.safeParse(corps);
    if (!lu.success) return c.json({ succes: false, erreurs: lu.error.issues.map((i) => `${i.path.join('.') || 'demande'} : ${i.message}`) }, 400);
    const image = lireImage(lu.data.image);
    if (!image.succes) return c.json({ succes: false, erreurs: [image.erreur] }, 400);
    const { consigne } = lu.data;
    const date = new Date();
    try {
      const resultat = await executerVision(image.image, consigne, { modele, catalogue });
      await journal.ecrire(entreeJournalVision(image.image, consigne, resultat, { modele: modele.nom, statut: 200, date }));
      return c.json(resultat);
    } catch (e) {
      const panne = `Le modèle ne répond pas : ${e instanceof Error ? e.message : String(e)}`;
      await journal.ecrire(entreeJournalVision(image.image, consigne, { panne }, { modele: modele.nom, statut: 503, date }));
      return c.json({ succes: false, erreurs: [panne] }, 503);
    }
  });

  // Phase 24 : un message dans un fil de conversation → la réponse, et le document s'il a changé.
  // Le document envoyé par l'éditeur est la vérité (l'auteur a pu le modifier à la souris entre
  // deux messages) : il remplace celui du fil. 400 s'il est invalide ; 503 si le modèle ne répond pas.
  app.post('/conversation', async (c) => {
    let corps: unknown;
    try {
      corps = await c.req.json();
    } catch {
      return c.json({ succes: false, erreurs: ['Le corps de la demande doit être du JSON.'] }, 400);
    }
    const lu = schemaConversation.safeParse(corps);
    if (!lu.success) return c.json({ succes: false, erreurs: lu.error.issues.map((i) => `${i.path.join('.') || 'demande'} : ${i.message}`) }, 400);
    if (lu.data.document === undefined) return c.json({ succes: false, erreurs: ['document : obligatoire'] }, 400);
    const depart = depuisImbrique(lu.data.document, catalogue);
    if (!depart.succes) return c.json({ succes: false, erreurs: depart.erreurs.map((e) => `Document reçu invalide : ${e.message}`) }, 400);
    const fil = lu.data.fil ?? crypto.randomUUID();
    try {
      return c.json(await converser(conversation, { fil, message: lu.data.message, document: lu.data.document as DocumentImbrique }));
    } catch (e) {
      return c.json({ succes: false, fil, erreurs: [`Le modèle ne répond pas : ${e instanceof Error ? e.message : String(e)}`] }, 503);
    }
  });

  return app;
}
