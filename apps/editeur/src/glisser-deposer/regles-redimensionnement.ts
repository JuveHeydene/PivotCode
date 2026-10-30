// Phase 7 : la règle PURE du redimensionnement (aucun DOM), testable seule.
// Phase 14 : huit poignées (les quatre bords, les quatre coins).

/**
 * Quelle poignée est tirée, par les points cardinaux : bords droit (e), gauche (w),
 * haut (n), bas (s) ; coins (ne, nw, se, sw).
 */
export type Sens = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';

export const SENS: readonly Sens[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];

export type Taille = { readonly largeur: number; readonly hauteur: number };

/** Le résultat d'un geste : la nouvelle taille, et de combien le coin haut gauche s'est déplacé. */
export type Redimensionnement = Taille & { readonly decalage: { readonly x: number; readonly y: number } };

/** Taille minimale d'un cadre : assez pour rester visible et attrapable. */
export const TAILLE_MIN = 8;

/** Vrai si la poignée change la largeur (un bord gauche ou droit, ou un coin). */
export const changeLargeur = (sens: Sens) => sens.includes('e') || sens.includes('w');
/** Vrai si la poignée change la hauteur (un bord haut ou bas, ou un coin). */
export const changeHauteur = (sens: Sens) => sens.includes('n') || sens.includes('s');

/**
 * Nouvelle taille quand on tire une poignée de (dx, dy) pixels.
 * - Seuls les axes de la poignée changent (e, w : largeur ; n, s : hauteur ; un coin : les deux).
 * - Tirer le bord GAUCHE (w) vers la gauche agrandit ; de même le bord HAUT (n) vers le haut.
 *   Le bord OPPOSÉ reste en place : le coin haut gauche se déplace d'autant (`decalage`),
 *   ce qui compte pour un élément placé librement (x, y). En flux, la mise en page décide.
 * - La taille est arrondie au `pas` (1 = au pixel ; 8 = grille) et jamais sous TAILLE_MIN.
 * - `position` (élément placé librement) : le bord gauche ou haut ne passe pas sous 0.
 */
export function redimensionner(
  sens: Sens,
  depart: Taille,
  deplacement: { x: number; y: number },
  pas = 1,
  position?: { x: number; y: number },
): Redimensionnement {
  const arrondir = (v: number) => Math.max(TAILLE_MIN, Math.round(v / pas) * pas);
  const axe = (taille: number, delta: number, change: boolean, avant: boolean, origine: number | undefined) => {
    if (!change) return { taille, decalage: 0 };
    let nouvelle = arrondir(avant ? taille - delta : taille + delta);
    // Bord gauche ou haut d'un élément placé : il ne sort pas du parent (x, y ≥ 0).
    if (avant && origine !== undefined) nouvelle = Math.min(nouvelle, Math.max(TAILLE_MIN, origine + taille));
    return { taille: nouvelle, decalage: avant ? taille - nouvelle : 0 };
  };
  const h = axe(depart.largeur, deplacement.x, changeLargeur(sens), sens.includes('w'), position?.x);
  const v = axe(depart.hauteur, deplacement.y, changeHauteur(sens), sens.includes('n'), position?.y);
  return { largeur: h.taille, hauteur: v.taille, decalage: { x: h.decalage, y: v.decalage } };
}

/** Phase 7 : la taille seule (poignées droite, bas, coin bas droit). */
export function tailleRedimensionnee(sens: Sens, depart: Taille, deplacement: { x: number; y: number }, pas = 1): Taille {
  const { largeur, hauteur } = redimensionner(sens, depart, deplacement, pas);
  return { largeur, hauteur };
}
