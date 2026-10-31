import { describe, it, expect } from 'vitest';
import { appelerRequete, executerActions, texteLieAffiche } from './logique-canevas';

describe('phase 18 : la logique dans le canevas', () => {
  it('un texte lié affiché avec des valeurs', () => {
    expect(texteLieAffiche([{ texte: 'Bonjour ' }, { expression: 'nom' }, { texte: ' (' }, { expression: 'n + 1' }, { texte: ')' }], { nom: 'Awa', n: 1 })).toBe('Bonjour Awa (2)');
  });

  /** Un état en mémoire, et ce que les actions y font. */
  function acces(depart: Record<string, unknown>, appeler: (nom: string) => Promise<void> = async () => {}) {
    const etat = { ...depart };
    const messages: string[] = [];
    const historique: [string, unknown][] = [];
    return {
      etat,
      messages,
      historique,
      lire: () => etat,
      definir: (n: string, v: unknown) => {
        etat[n] = v;
        historique.push([n, v]);
      },
      notifier: (m: string) => messages.push(m),
      appeler,
    };
  }

  it('les actions s’enchaînent : la seconde voit l’effet de la première', async () => {
    const a = acces({ n: 1 });
    await executerActions(
      [
        { type: 'definir', variable: 'n', expression: 'n + 1' },
        { type: 'definir', variable: 'n', expression: 'n * 10' },
        { type: 'notifier', expression: '"n vaut " + n' },
      ],
      a,
    );
    expect(a.etat).toEqual({ n: 20 });
    expect(a.messages).toEqual(['n vaut 20']);
  });

  it('phase 21 : un appel est ATTENDU avant l’action suivante', async () => {
    const a = acces({ temps: null }, async () => {
      await new Promise((fin) => setTimeout(fin, 5));
      a.definir('temps', 31);
    });
    await executerActions([{ type: 'appeler', requete: 'meteo' }, { type: 'notifier', expression: '"Il fait " + temps' }], a);
    expect(a.messages).toEqual(['Il fait 31']);
  });

  it('phase 21 : une requête : adresse liée, corps, extraction, « en cours », erreur HTTP — comme le code généré', async () => {
    const a = acces({ ville: 'Dakar' });
    const vues: unknown[] = [];
    const requete = { nom: 'meteo', methode: 'POST', adresse: 'https://api/{{ ville }}', corps: '{ville: ville}', extraire: 'reponse.temp', resultat: 'temps', chargement: 'charge', erreur: 'erreur' };
    await appelerRequete('meteo', requete, a, async (adresse, options) => {
      vues.push([adresse, options]);
      return { ok: true, status: 200, text: async () => '{"temp": 31}' };
    });
    expect(vues).toEqual([['https://api/Dakar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"ville":"Dakar"}' }]]);
    expect(a.historique).toEqual([['charge', true], ['erreur', ''], ['temps', 31], ['charge', false]]);
    await appelerRequete('meteo', { ...requete, erreur: '' }, a, async () => ({ ok: false, status: 500, text: async () => '' }));
    expect(a.messages).toEqual(['La requête « meteo » a échoué : Erreur HTTP 500']);
  });
});
