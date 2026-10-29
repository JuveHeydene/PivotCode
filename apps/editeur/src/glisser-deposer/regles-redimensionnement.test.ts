import { describe, it, expect } from 'vitest';
import { TAILLE_MIN, tailleRedimensionnee } from './regles-redimensionnement';

describe('tailleRedimensionnee (phase 7)', () => {
  const depart = { largeur: 100, hauteur: 40 };

  it('chaque poignée ne change que son axe', () => {
    expect(tailleRedimensionnee('e', depart, { x: 23, y: 99 })).toEqual({ largeur: 123, hauteur: 40 });
    expect(tailleRedimensionnee('s', depart, { x: 99, y: 7 })).toEqual({ largeur: 100, hauteur: 47 });
    expect(tailleRedimensionnee('se', depart, { x: 23, y: 7 })).toEqual({ largeur: 123, hauteur: 47 });
  });

  it('avec la grille : arrondi à 8 px', () => {
    expect(tailleRedimensionnee('se', depart, { x: 23, y: 7 }, 8)).toEqual({ largeur: 120, hauteur: 48 });
  });

  it('jamais sous la taille minimale (on ne peut pas faire disparaître l’élément)', () => {
    expect(tailleRedimensionnee('se', depart, { x: -500, y: -500 })).toEqual({ largeur: TAILLE_MIN, hauteur: TAILLE_MIN });
  });
});
