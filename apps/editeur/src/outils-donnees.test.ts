import { describe, it, expect } from 'vitest';
import { borner, depuisGrille, depuisListe, versGrille, versListe } from './outils-donnees';

describe('phase 12 : conversions texte ↔ liste, texte ↔ grille', () => {
  it('liste : une option par ligne ; lignes vides ignorées', () => {
    expect(versListe('A\n\n B \nC')).toEqual(['A', 'B', 'C']);
    expect(depuisListe(['A', 'B\nC'])).toBe('A\nB C'); // un retour à la ligne DANS une option devient une espace
  });

  it('grille : chaque ligne a autant de cellules que d’en-têtes', () => {
    expect(versGrille('A;B;C', '1;2\n3;4;5;6')).toEqual({ entetes: ['A', 'B', 'C'], lignes: [['1', '2', ''], ['3', '4', '5']] });
  });

  it('grille → texte : un « ; » tapé dans une cellule devient une virgule (il séparerait deux cellules)', () => {
    expect(depuisGrille({ entetes: ['Nom', 'Prix; TTC'], lignes: [['Pain', '1;20']] })).toEqual({ entetes: 'Nom;Prix, TTC', lignes: 'Pain;1,20' });
  });

  it('aller-retour : autant de lignes et de colonnes qu’on veut', () => {
    const entetes = Array.from({ length: 12 }, (_, j) => `C${j}`);
    const lignes = Array.from({ length: 50 }, (_, i) => entetes.map((_, j) => `${i}-${j}`));
    const texte = depuisGrille({ entetes, lignes });
    expect(versGrille(texte.entetes, texte.lignes)).toEqual({ entetes, lignes });
  });

  it('borner', () => {
    expect(borner(50, 160, 560)).toBe(160);
    expect(borner(9999, 160, 560)).toBe(560);
    expect(borner(300.6, 160, 560)).toBe(301);
  });
});
