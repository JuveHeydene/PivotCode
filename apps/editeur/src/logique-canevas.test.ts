import { describe, it, expect } from 'vitest';
import { executerActions, texteLieAffiche } from './logique-canevas';

describe('phase 18 : la logique dans le canevas', () => {
  it('un texte lié affiché avec des valeurs', () => {
    expect(texteLieAffiche([{ texte: 'Bonjour ' }, { expression: 'nom' }, { texte: ' (' }, { expression: 'n + 1' }, { texte: ')' }], { nom: 'Awa', n: 1 })).toBe('Bonjour Awa (2)');
  });

  it('les actions s’enchaînent : la seconde voit l’effet de la première', () => {
    const r = executerActions(
      [
        { type: 'definir', variable: 'n', expression: 'n + 1' },
        { type: 'definir', variable: 'n', expression: 'n * 10' },
        { type: 'notifier', expression: '"n vaut " + n' },
      ],
      { n: 1 },
    );
    expect(r).toEqual({ valeurs: { n: 20 }, messages: ['n vaut 20'] });
  });
});
