import { describe, expect, it } from 'vitest';
import { creerApp } from '../src/app';
import { lireConfig } from '../src/config';
import { Modele } from '../src/modele';
import { fauxOllama } from './outils';

const config = lireConfig({});
const appAvec = (o: Parameters<typeof fauxOllama>[0]) =>
  creerApp(config, new Modele(fauxOllama(o).client, config.modele, config.numCtx));

describe('GET /sante', () => {
  it('pret = true quand Ollama répond et que le modèle est téléchargé', async () => {
    const r = await appAvec({ modeles: ['qwen3-vl:8b-instruct'] }).request('/sante');
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({
      ok: true,
      service: 'service-ia',
      pret: true,
      ollama: { joignable: true, version: '0.40.19', modele: 'qwen3-vl:8b-instruct', disponible: true },
    });
  });

  it('pret = false si le modèle n’est pas téléchargé', async () => {
    const corps = await (await appAvec({ modeles: ['llama3:latest'] }).request('/sante')).json();
    expect(corps).toMatchObject({ ok: true, pret: false, ollama: { joignable: true, disponible: false } });
  });

  it('le service reste en vie (ok) même si Ollama est arrêté', async () => {
    const r = await appAvec({ enPanne: true }).request('/sante');
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ ok: true, pret: false, ollama: { joignable: false, erreur: 'fetch failed' } });
  });

  it("autorise l'éditeur (CORS) et lui seul", async () => {
    const app = appAvec({});
    const permis = await app.request('/sante', { headers: { Origin: 'http://localhost:5173' } });
    expect(permis.headers.get('access-control-allow-origin')).toBe('http://localhost:5173');
    const refuse = await app.request('/sante', { headers: { Origin: 'http://exemple.com' } });
    expect(refuse.headers.get('access-control-allow-origin')).toBeNull();
  });
});

describe('lireConfig', () => {
  it('a des valeurs par défaut sûres (écoute locale, grand contexte, modèle instruct)', () => {
    expect(config).toMatchObject({
      port: 4300,
      hote: '127.0.0.1',
      ollama: 'http://127.0.0.1:11434',
      modele: 'qwen3-vl:8b-instruct',
      numCtx: 32768,
    });
  });
  it('lit les variables d’environnement', () => {
    expect(lireConfig({ PORT: '5000', MODELE: 'gemma3:12b', NUM_CTX: '8192' })).toMatchObject({ port: 5000, modele: 'gemma3:12b', numCtx: 8192 });
  });
});
