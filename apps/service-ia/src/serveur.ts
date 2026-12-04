// Point d'entrée : `pnpm dev` (rechargement automatique) ou `pnpm start`.
//
// Phase 24 bis : par défaut, le service rejoint la PLATEFORME — la conversation exige d'être
// connecté (session du serveur de PivotCode) et ses fils sont gardés dans PostgreSQL (ils
// survivent au redémarrage). SANS_COMPTE=oui : comme à la phase 24 (ouvert, fils en mémoire).
import { serve } from '@hono/node-server';
import { Ollama } from 'ollama';
import { basePostgres, creerComptes, creerFils, migrer } from '@plateforme/base-de-donnees';
import { creerApp } from './app';
import type { OptionsApp } from './app';
import { lireConfig } from './config';
import { creerJournal } from './journal';
import { memoirePostgres } from './memoire-postgres';
import { Modele } from './modele';

const config = lireConfig();
const modele = new Modele(new Ollama({ host: config.ollama }), config.modele, config.numCtx);
let options: OptionsApp = config.journal === null ? {} : { journal: creerJournal(config.journal) };
let comptes = 'désactivés (SANS_COMPTE=oui) — fils en mémoire vive';
if (!config.sansCompte) {
  const base = basePostgres(config.base);
  await migrer(base);
  options = { ...options, acces: { comptes: creerComptes(base), fils: creerFils(base) }, memoire: await memoirePostgres(base.pool) };
  comptes = `actifs — fils dans PostgreSQL (${config.base.replace(/:[^:@/]*@/, ':***@')})`;
}
const app = creerApp(config, modele, options);

serve({ fetch: app.fetch, port: config.port, hostname: config.hote }, (info) => {
  console.log(`service-ia : http://${config.hote}:${info.port} (modèle ${config.modele}, Ollama ${config.ollama}, journal ${config.journal ?? 'désactivé'}, comptes ${comptes})`);
});
