// Phase 7 : la règle PURE du redimensionnement (aucun DOM), testable seule.

/** Quelle poignée est tirée : bord droit (e), bord bas (s), coin bas droit (se). */
export type Sens = 'e' | 's' | 'se';

export type Taille = { readonly largeur: number; readonly hauteur: number };

/** Taille minimale d'un cadre : assez pour rester visible et attrapable. */
export const TAILLE_MIN = 8;

/**
 * Nouvelle taille quand on tire une poignée de (dx, dy) pixels.
 * - Seul l'axe de la poignée change (e : largeur ; s : hauteur ; se : les deux).
 * - La taille est arrondie au `pas` (1 = au pixel ; 8 = grille) et jamais sous TAILLE_MIN.
 */
export function tailleRedimensionnee(sens: Sens, depart: Taille, deplacement: { x: number; y: number }, pas = 1): Taille {
  const arrondir = (v: number) => Math.max(TAILLE_MIN, Math.round(v / pas) * pas);
  return {
    largeur: sens === 's' ? depart.largeur : arrondir(depart.largeur + deplacement.x),
    hauteur: sens === 'e' ? depart.hauteur : arrondir(depart.hauteur + deplacement.y),
  };
}
