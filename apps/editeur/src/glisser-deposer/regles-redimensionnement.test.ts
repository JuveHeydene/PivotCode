import { describe, it, expect } from 'vitest';
import { angleVers, decalageTourne, normaliserAngle, redimensionner, TAILLE_MIN, tailleRedimensionnee, versAxesElement } from './regles-redimensionnement';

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

describe('rotation (phase 17)', () => {
  const centre = { x: 100, y: 100 };
  it('angle de la poignée : 0° au-dessus, 90° à droite, 180° en dessous, −90° à gauche', () => {
    expect(angleVers(centre, { x: 100, y: 20 })).toBe(0);
    expect(angleVers(centre, { x: 180, y: 100 })).toBe(90);
    expect(angleVers(centre, { x: 100, y: 180 })).toBe(180);
    expect(angleVers(centre, { x: 20, y: 100 })).toBe(-90);
  });

  it('Maj : par pas de 15° ; les angles restent entre −180 et 180', () => {
    expect(angleVers(centre, { x: 150, y: 20 }, 15)).toBe(30); // 32° → 30°
    expect(normaliserAngle(270)).toBe(-90);
    expect(normaliserAngle(-190)).toBe(170);
    expect(normaliserAngle(180)).toBe(180);
  });

  it('un déplacement de la souris lu dans les axes de l’élément tourné', () => {
    expect(versAxesElement({ x: 10, y: 0 }, 0)).toEqual({ x: 10, y: 0 });
    // Tourné de 90° : son bord droit est en bas ; descendre de 10, c'est l'agrandir de 10.
    expect(versAxesElement({ x: 0, y: 10 }, 90)).toEqual({ x: 10, y: 0 });
    expect(versAxesElement({ x: 10, y: 0 }, 180)).toEqual({ x: -10, y: 0 });
  });
});

describe('redimensionner un élément TOURNÉ (phase 17)', () => {
  const depart = { largeur: 100, hauteur: 40 };
  it('sans rotation : le décalage de la phase 14, inchangé', () => {
    expect(decalageTourne(redimensionner('w', depart, { x: -20, y: 0 }), depart, 0)).toEqual({ x: -20, y: 0 });
    expect(decalageTourne(redimensionner('e', depart, { x: 20, y: 0 }), depart, 0)).toEqual({ x: 0, y: 0 });
  });

  it('tourné de 90° : agrandir de 40 par le bord droit (en bas à l’écran) déplace la boîte de (−20, +20) ; le bord du haut reste', () => {
    const r = redimensionner('e', depart, { x: 40, y: 0 });
    expect(decalageTourne(r, depart, 90)).toEqual({ x: -20, y: 20 });
  });

  it('tourné de 180° : agrandir par la droite (à gauche à l’écran) recule la boîte de toute la croissance', () => {
    expect(decalageTourne(redimensionner('e', depart, { x: 40, y: 0 }), depart, 180)).toEqual({ x: -40, y: 0 });
  });
});

