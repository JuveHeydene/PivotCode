// L'application HTTP (Hono), séparée du démarrage du serveur : les tests
// l'appellent directement avec `app.request(...)`, sans ouvrir de port.
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { z } from 'zod';
import { Catalogue, composantsDeBase } from '@plateforme/noyau';
import { executerAgent } from './agent';
import type { Recuperer } from './api';
import type { Config } from './config';
import { lireImage } from './image';
import { JOURNAL_MUET, entreeJournal, entreeJournalVision } from './journal';
import type { Journal } from './journal';
import type { Modele } from './modele';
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

export type OptionsApp = {
  /** Le réseau pour les API (injecté : les tests passent un faux). Défaut : fetch. */
  readonly recuperer?: Recuperer;
  /** Où écrire une ligne par demande à /agent. Défaut : nulle part (les tests). */
  readonly journal?: Journal;
};

export function creerApp(config: Config, modele: Modele, options: OptionsApp = {}): Hono {
  const app = new Hono();
  const catalogue = new Catalogue(composantsDeBase);
  const journal = options.journal ?? JOURNAL_MUET;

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
      const resultat = await executerAgent(demande, { modele, catalogue, ...(options.recuperer === undefined ? {} : { recuperer: options.recuperer }) });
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

  return app;
}
