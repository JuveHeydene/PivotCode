// L'application HTTP (Hono), séparée du démarrage du serveur : les tests
// l'appellent directement avec `app.request(...)`, sans ouvrir de port.
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import type { Config } from './config';
import type { Modele } from './modele';

export function creerApp(config: Config, modele: Modele): Hono {
  const app = new Hono();

  // L'éditeur (Vite, port 5173) tourne sur une autre origine que le service :
  // sans CORS, le navigateur bloquerait ses requêtes.
  app.use('*', cors({ origin: [...config.origines] }));

  // Le service est en vie (ok) ; le modèle est-il prêt à répondre (pret) ?
  app.get('/sante', async (c) => {
    const ollama = await modele.etat();
    const pret = ollama.joignable && ollama.disponible;
    return c.json({ ok: true, service: 'service-ia', pret, ollama });
  });

  return app;
}
