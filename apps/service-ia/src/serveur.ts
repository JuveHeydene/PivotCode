// Point d'entrée : `pnpm dev` (rechargement automatique) ou `pnpm start`.
import { serve } from '@hono/node-server';
import { Ollama } from 'ollama';
import { creerApp } from './app';
import { lireConfig } from './config';
import { Modele } from './modele';

const config = lireConfig();
const modele = new Modele(new Ollama({ host: config.ollama }), config.modele, config.numCtx);
const app = creerApp(config, modele);

serve({ fetch: app.fetch, port: config.port, hostname: config.hote }, (info) => {
  console.log(`service-ia : http://${config.hote}:${info.port} (modèle ${config.modele}, Ollama ${config.ollama})`);
});
