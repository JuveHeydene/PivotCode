// Point d'entrée : `pnpm dev` (rechargement automatique) ou `pnpm start`.
// La base doit tourner (`pnpm base` à la racine) ; les migrations manquantes sont appliquées ici.
import { serve } from '@hono/node-server';
import { basePostgres, creerApplications, creerComptes, migrer } from '@plateforme/base-de-donnees';
import { creerApp } from './app';
import { lireConfig } from './config';

const config = lireConfig();
const base = basePostgres(config.base);
const { appliquees } = await migrer(base);
const comptes = creerComptes(base, { dureeSessionMs: config.dureeSessionJours * 24 * 3600 * 1000 });
const app = creerApp(config, base, comptes, creerApplications(base));

// Les sessions expirées sont supprimées au démarrage, puis toutes les heures.
const purger = () => comptes.purgerSessions().catch((e: unknown) => console.error('purge des sessions :', e));
await purger();
setInterval(purger, 3600 * 1000).unref();

serve({ fetch: app.fetch, port: config.port, hostname: config.hote }, (info) => {
  console.log(`serveur : http://${config.hote}:${info.port} (base ${config.base.replace(/:[^:@/]*@/, ':***@')}, migrations appliquées : ${appliquees.length === 0 ? 'aucune' : appliquees.join(', ')})`);
});
