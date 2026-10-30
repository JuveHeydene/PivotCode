import { describe, it, expect } from 'vitest';
import { redimensionner, TAILLE_MIN, tailleRedimensionnee } from './regles-redimensionnement';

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

describe('redimensionner : les huit poignées (phase 14)', () => {
  const depart = { largeur: 100, hauteur: 40 };

  it('bord gauche, bord haut : tirer vers l’extérieur agrandit ; le coin haut gauche se déplace d’autant', () => {
    expect(redimensionner('w', depart, { x: -20, y: 99 })).toEqual({ largeur: 120, hauteur: 40, decalage: { x: -20, y: 0 } });
    expect(redimensionner('n', depart, { x: 99, y: 10 })).toEqual({ largeur: 100, hauteur: 30, decalage: { x: 0, y: 10 } });
    expect(redimensionner('nw', depart, { x: 10, y: -5 })).toEqual({ largeur: 90, hauteur: 45, decalage: { x: 10, y: -5 } });
  });

  it('coins ne et sw : un axe vers l’avant, l’autre vers l’arrière', () => {
    expect(redimensionner('ne', depart, { x: 10, y: -5 })).toEqual({ largeur: 110, hauteur: 45, decalage: { x: 0, y: -5 } });
    expect(redimensionner('sw', depart, { x: -10, y: 5 })).toEqual({ largeur: 110, hauteur: 45, decalage: { x: -10, y: 0 } });
  });

  it('la taille minimale et la grille valent aussi pour les bords gauche et haut', () => {
    expect(redimensionner('w', depart, { x: 500, y: 0 })).toEqual({ largeur: TAILLE_MIN, hauteur: 40, decalage: { x: 100 - TAILLE_MIN, y: 0 } });
    expect(redimensionner('w', depart, { x: -21, y: 0 }, 8)).toEqual({ largeur: 120, hauteur: 40, decalage: { x: -20, y: 0 } });
  });

  it('élément placé : le bord gauche ou haut ne passe pas sous 0', () => {
    expect(redimensionner('nw', depart, { x: -50, y: -50 }, 1, { x: 16, y: 8 })).toEqual({ largeur: 116, hauteur: 48, decalage: { x: -16, y: -8 } });
  });
});
