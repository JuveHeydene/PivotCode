// L'application HTTP (Hono), séparée du démarrage du serveur : les tests
// l'appellent directement avec `app.request(...)`, sans ouvrir de port.
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import type { Context } from 'hono';
import { getCookie } from 'hono/cookie';
import { cors } from 'hono/cors';
import { MemorySaver } from '@langchain/langgraph';
import type { BaseCheckpointSaver } from '@langchain/langgraph';
import type { Comptes, Fils, Utilisateur } from '@plateforme/base-de-donnees';
import { z } from 'zod';
import { Catalogue, composantsDeBase } from '@plateforme/noyau';
import { depuisImbrique } from '@plateforme/format-imbrique';
import type { DocumentImbrique } from '@plateforme/format-imbrique';
import { executerAgent } from './agent';
import type { Demande } from './agent';
import type { Recuperer } from './api';
import { CARACTERES_MAX_CAHIER, TAILLE_MAX_CAHIER, lireCahier, lireImageAvecModele } from './cahier';
import type { LireImageTexte } from './cahier';
import type { Config } from './config';
import { outilConstruireApplication, outilProposerPlan } from './construction';
import type { Progression } from './construction';
import { appelerOllama, cahierPourLeFil, converser, couperTracage, creerConversation, lireFil } from './conversation';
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
  /** Phase 24 bis : l'application (du compte) à laquelle rattacher un NOUVEAU fil. */
  application: z.string().max(100).optional(),
  /** Phase 24, étape 3 : un cahier des charges déposé avec ce message (le texte rendu par POST /cahier). */
  cahier: z
    .object({
      nom: z.string().trim().min(1, 'nom du cahier vide').max(200),
      texte: z.string().trim().min(1, 'cahier vide').max(CARACTERES_MAX_CAHIER, `cahier trop long (${CARACTERES_MAX_CAHIER} caractères au plus)`),
    })
    .optional(),
});

/** Le corps de POST /cahier : le fichier déposé, en base64 (avec ou sans « data:…;base64, »). */
const schemaCahier = z.object({
  nom: z.string().trim().min(1, 'nom vide').max(200, 'nom trop long'),
  contenu: z.string().min(1, 'fichier vide'),
});

/** Phase 24 bis : le cookie de session posé par apps/serveur (même nom, même table). */
export const COOKIE_SESSION = 'pivot_session';

export type OptionsApp = {
  /** Le réseau pour les API (injecté : les tests passent un faux). Défaut : fetch. */
  readonly recuperer?: Recuperer;
  /** Où écrire une ligne par demande à /agent. Défaut : nulle part (les tests). */
  readonly journal?: Journal;
  /** Phase 24 : le modèle de la conversation (avec outils). Défaut : ChatOllama sur la config. */
  readonly appelerModele?: AppelerModele;
  /**
   * Phase 24 bis : les COMPTES. Avec `acces`, la conversation exige une session (le cookie du
   * serveur de PivotCode) et chaque fil appartient à un utilisateur. Sans `acces` (tests, essais
   * en ligne de commande, SANS_COMPTE=oui), la conversation reste ouverte, comme à la phase 24.
   */
  readonly acces?: { readonly comptes: Pick<Comptes, 'lireSession'>; readonly fils: Fils };
  /** Phase 24 bis : où LangGraph garde les fils (PostgresSaver). Défaut : en mémoire vive. */
  readonly memoire?: BaseCheckpointSaver;
  /** Phase 24, étape 3 : lire un scan (le modèle de vision). Défaut : le modèle du service. */
  readonly lireImageTexte?: LireImageTexte;
};

export function creerApp(config: Config, modele: Modele, options: OptionsApp = {}): Hono {
  const app = new Hono();
  const catalogue = new Catalogue(composantsDeBase);
  const journal = options.journal ?? JOURNAL_MUET;
  couperTracage();
  const depsAgent = { modele, catalogue, ...(options.recuperer === undefined ? {} : { recuperer: options.recuperer }) };

  // Phase 24 : la conversation. Son seul outil, « modifier_document », appelle la boucle de /agent.
  const memoire = options.memoire ?? new MemorySaver();
  // Phase 24, étape 4 : où en est la construction de chaque fil (lue par l'éditeur pendant l'attente).
  const progression = new Map<string, Progression>();
  const journaliser = (demande: Demande, resultat: Awaited<ReturnType<typeof executerAgent>>, contexte: { readonly fil: string }) =>
    journal.ecrire({ ...entreeJournal(demande, resultat, { modele: modele.nom, statut: 200, date: new Date() }), route: 'conversation', fil: contexte.fil });
  const conversation = creerConversation({
    memoire,
    appelerModele: options.appelerModele ?? appelerOllama(config),
    outils: [
      outilModifierDocument(catalogue, (demande) => executerAgent(demande, depsAgent), journaliser),
      outilAnnuler(catalogue),
      outilProposerPlan(),
      outilConstruireApplication(catalogue, (demande) => executerAgent(demande, depsAgent), { progression, apres: journaliser }),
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
  // Phase 24 bis : qui parle ? (null si la conversation est ouverte, sans comptes)
  const acces = options.acces;
  const qui = async (c: Context): Promise<Utilisateur | null> => {
    if (acces === undefined) return null;
    const jeton = getCookie(c, COOKIE_SESSION);
    return jeton === undefined ? null : acces.comptes.lireSession(jeton);
  };
  const nonConnecte = (c: Context) => c.json({ succes: false, erreurs: ['Non connecté.'] }, 401);

  app.post('/conversation', async (c) => {
    const utilisateur = await qui(c);
    if (acces !== undefined && utilisateur === null) return nonConnecte(c);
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
    if (acces !== undefined && utilisateur !== null) {
      // Le fil est à CET utilisateur (créé à son nom s'il est nouveau) ; celui d'un autre : 404.
      const r = await acces.fils.utiliser(utilisateur.id, fil, { applicationId: lu.data.application ?? null, titre: lu.data.message.slice(0, 80) });
      if (!r.ok) return c.json({ succes: false, erreurs: ['Fil de conversation introuvable.'] }, 404);
    }
    try {
      const { cahier } = lu.data;
      return c.json(await converser(conversation, { fil, message: lu.data.message, document: lu.data.document as DocumentImbrique, ...(cahier === undefined ? {} : { cahier }) }, c.req.raw.signal));
    } catch (e) {
      // L'auteur a arrêté la demande : le client est parti, la réponse ne sera pas lue.
      if (c.req.raw.signal.aborted) return c.json({ succes: false, fil, erreurs: ['Demande arrêtée.'] }, 503);
      return c.json({ succes: false, fil, erreurs: [`Le modèle ne répond pas : ${e instanceof Error ? e.message : String(e)}`] }, 503);
    }
  });

  // Phase 24, étape 3 : LIRE un cahier des charges (PDF, Word, texte, scan). Rend son texte, que
  // l'éditeur MONTRE à l'auteur (ce que l'IA a lu, surtout pour un scan) puis joint à un message.
  // Rien n'est gardé ici, ni dans le journal : un cahier des charges peut être confidentiel.
  // 400 : fichier refusé (avec la raison) ; 413 : trop lourd ; 503 : le modèle ne répond pas.
  const lireImageTexte = options.lireImageTexte ?? lireImageAvecModele(modele);
  const tropLourd = `Fichier trop lourd (${TAILLE_MAX_CAHIER / 1024 / 1024} Mo au plus).`;
  app.post(
    '/cahier',
    // Le base64 pèse 4/3 du fichier ; le reste du JSON, quelques octets.
    bodyLimit({ maxSize: Math.ceil((TAILLE_MAX_CAHIER * 4) / 3) + 64 * 1024, onError: (c) => c.json({ succes: false, erreurs: [tropLourd] }, 413) }),
    async (c) => {
      const utilisateur = await qui(c);
      if (acces !== undefined && utilisateur === null) return nonConnecte(c);
      let corps: unknown;
      try {
        corps = await c.req.json();
      } catch {
        return c.json({ succes: false, erreurs: ['Le corps de la demande doit être du JSON : {"nom": "…", "contenu": "<base64>"}.'] }, 400);
      }
      const lu = schemaCahier.safeParse(corps);
      if (!lu.success) return c.json({ succes: false, erreurs: lu.error.issues.map((i) => `${i.path.join('.') || 'demande'} : ${i.message}`) }, 400);
      const base64 = lu.data.contenu.trim().replace(/^data:[^,]*;base64,/, '').replace(/\s/g, '');
      if (!/^[A-Za-z0-9+/]*={0,2}$/.test(base64)) return c.json({ succes: false, erreurs: ['Le fichier doit être envoyé en base64.'] }, 400);
      try {
        const r = await lireCahier({ nom: lu.data.nom, octets: new Uint8Array(Buffer.from(base64, 'base64')) }, lireImageTexte, c.req.raw.signal);
        if (!r.succes) return c.json({ succes: false, erreurs: [r.erreur] }, c.req.raw.signal.aborted ? 503 : 400);
        const { cahier } = r;
        return c.json({
          succes: true,
          cahier: {
            nom: cahier.nom,
            sorte: cahier.sorte,
            pages: cahier.pages.map((p) => ({ numero: p.numero, lecture: p.lecture, caracteres: p.texte.length, dureeMs: p.dureeMs })),
            texte: cahier.texte,
            caracteres: cahier.caracteres,
            jetons: cahier.jetons,
            parties: cahierPourLeFil(cahier.nom, cahier.texte).parties.length,
            avertissements: cahier.avertissements,
            dureeMs: cahier.dureeMs,
          },
        });
      } catch (e) {
        if (c.req.raw.signal.aborted) return c.json({ succes: false, erreurs: ['Demande arrêtée.'] }, 503);
        return c.json({ succes: false, erreurs: [`Le modèle ne répond pas : ${e instanceof Error ? e.message : String(e)}`] }, 503);
      }
    },
  );

  // Phase 24 bis : MES fils (d'une application, si elle est donnée), les plus récents d'abord.
  app.get('/conversations', async (c) => {
    if (acces === undefined) return c.json({ succes: false, erreurs: ['Les fils ne sont listés qu’avec des comptes.'] }, 404);
    const utilisateur = await qui(c);
    if (utilisateur === null) return nonConnecte(c);
    const application = c.req.query('application');
    return c.json({ succes: true, fils: await acces.fils.lister(utilisateur.id, application) });
  });

  // Phase 24, étape 2 : relire un fil (le panneau de l'éditeur, à la réouverture). Avec les comptes :
  // seulement MON fil (celui d'un autre : 404, comme s'il n'existait pas). Sans comptes : ouvert,
  // comme POST /conversation (il faut connaître l'identifiant).
  app.get('/conversations/:fil', async (c) => {
    const fil = c.req.param('fil');
    if (!/^[A-Za-z0-9_-]{1,100}$/.test(fil)) return c.json({ succes: false, erreurs: ['Fil de conversation introuvable.'] }, 404);
    if (acces !== undefined) {
      const utilisateur = await qui(c);
      if (utilisateur === null) return nonConnecte(c);
      const lu = await acces.fils.lire(utilisateur.id, fil);
      if (lu === null) return c.json({ succes: false, erreurs: ['Fil de conversation introuvable.'] }, 404);
      return c.json({ succes: true, fil: lu, messages: await lireFil(conversation, fil) });
    }
    return c.json({ succes: true, fil: { id: fil }, messages: await lireFil(conversation, fil) });
  });

  // Phase 24, étape 4 : où en est la construction de ce fil (null : rien en cours). Mêmes règles
  // d'accès que GET /conversations/:fil.
  app.get('/conversations/:fil/progression', async (c) => {
    const fil = c.req.param('fil');
    if (acces !== undefined) {
      const utilisateur = await qui(c);
      if (utilisateur === null) return nonConnecte(c);
      if ((await acces.fils.lire(utilisateur.id, fil)) === null) return c.json({ succes: false, erreurs: ['Fil de conversation introuvable.'] }, 404);
    }
    return c.json({ succes: true, progression: progression.get(fil) ?? null });
  });

  // Phase 24 bis : supprimer un de MES fils, et tout son contenu (messages, documents gardés).
  app.delete('/conversations/:fil', async (c) => {
    if (acces === undefined) return c.json({ succes: false, erreurs: ['Les fils ne sont supprimés qu’avec des comptes.'] }, 404);
    const utilisateur = await qui(c);
    if (utilisateur === null) return nonConnecte(c);
    const fil = c.req.param('fil');
    if (!(await acces.fils.supprimer(utilisateur.id, fil))) return c.json({ succes: false, erreurs: ['Fil de conversation introuvable.'] }, 404);
    await memoire.deleteThread(fil);
    return c.json({ succes: true });
  });

  return app;
}
