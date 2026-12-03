import { describe, expect, it } from 'vitest';
import { Modele } from '../src/modele';
import { fauxOllama } from './outils';

describe('Modele.discuter', () => {
  it('envoie TOUJOURS num_ctx, think: false et stream: false', async () => {
    const { client, requetes } = fauxOllama();
    await new Modele(client, 'qwen3-vl:8b-instruct', 32768).discuter({ messages: [{ role: 'user', content: 'Salut' }] });
    expect(requetes[0]).toMatchObject({
      model: 'qwen3-vl:8b-instruct',
      stream: false,
      think: false,
      options: { num_ctx: 32768, temperature: 0.2 },
    });
    expect(requetes[0]).not.toHaveProperty('format');
  });

  it('transmet le format (JSON imposé) et la température', async () => {
    const { client, requetes } = fauxOllama();
    const schema = { type: 'object', properties: { api: { type: 'string' } }, required: ['api'] };
    await new Modele(client, 'm', 1024).discuter({ messages: [], format: schema, temperature: 0 });
    expect(requetes[0]).toMatchObject({ format: schema, options: { temperature: 0 } });
  });

  it('rend le texte et les mesures (durées en ms, vitesse en jetons/s)', async () => {
    const { client } = fauxOllama({ contenu: 'Bonjour !' });
    const r = await new Modele(client, 'm', 1024).discuter({ messages: [] });
    expect(r.mesures.horlogeMs).toBeGreaterThanOrEqual(0); // mesurée en vrai : valeur imprévisible
    expect(r).toEqual({
      texte: 'Bonjour !',
      mesures: {
        modele: 'm',
        jetonsEntree: 17,
        jetonsSortie: 50,
        dureeMs: 2000,
        chargementMs: 500,
        lectureMs: 100,
        ecritureMs: 1000,
        autreMs: 400, // 2000 − 500 − 100 − 1000 : le temps que rien n'explique
        horlogeMs: r.mesures.horlogeMs,
        jetonsParSeconde: 50,
        coupee: false,
        reflexionCaracteres: 0,
      },
    });
  });

  it('signale une réponse coupée (done_reason = length)', async () => {
    const { client } = fauxOllama({ doneReason: 'length' });
    const r = await new Modele(client, 'm', 1024).discuter({ messages: [] });
    expect(r.mesures.coupee).toBe(true);
  });
});
