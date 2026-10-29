// Règles du glisser-déposer : fonctions PURES (aucun DOM, aucun React), testables seules.
// Elles répondent à trois questions :
//   1. Où la souris se trouve-t-elle dans l'élément survolé ? (zone : avant, après, dedans)
//   2. Qu'est-ce que cela veut dire dans le modèle ? (parent + position)
//   3. Ce dépôt est-il permis ? (parent qui accepte des enfants, pas de cycle)
import { enfantPermis, estDansSousArbre, trouverNoeud } from '@plateforme/noyau';
import type { DocumentPivot, NoeudId, ValeurPropriete } from '@plateforme/noyau';
import type { IndexCatalogue } from '../outils-editeur';

/**
 * Ce que l'utilisateur fait glisser. Un nouvel élément peut venir d'une VARIANTE
 * de la palette (« Ligne ») : il emporte alors ses valeurs de départ (phase 5).
 */
export type Glisse =
  | { readonly type: 'nouveau'; readonly composant: string; readonly proprietes?: Readonly<Record<string, ValeurPropriete>> }
  | { readonly type: 'deplacer'; readonly id: NoeudId };

/** `libre` (phase 5) : dans une Zone libre, l'élément est posé là où la souris est relâchée. */
export type Zone = 'avant' | 'apres' | 'dedans' | 'libre';

/** Sens dans lequel les frères de l'élément survolé sont rangés. */
export type Axe = 'vertical' | 'horizontal';

export type Rectangle = { readonly left: number; readonly top: number; readonly width: number; readonly height: number };

/** Part de l'élément, à chaque bord, qui signifie « avant » ou « après » pour un conteneur. */
const BORD = 0.25;

/**
 * Zone visée selon la position de la souris dans l'élément.
 * - Conteneur : le quart du début = avant, le quart de la fin = après, le milieu = dedans.
 * - Autre élément : première moitié = avant, seconde moitié = après.
 * Un élément sans taille (cas des tests sans mise en page) est considéré « au milieu ».
 */
export function zoneDepot(rect: Rectangle, point: { x: number; y: number }, axe: Axe, accepteEnfants: boolean): Zone {
  const debut = axe === 'vertical' ? rect.top : rect.left;
  const taille = axe === 'vertical' ? rect.height : rect.width;
  const position = axe === 'vertical' ? point.y : point.x;
  const ratio = taille > 0 ? (position - debut) / taille : 0.5;
  if (accepteEnfants) {
    if (ratio < BORD) return 'avant';
    if (ratio > 1 - BORD) return 'apres';
    return 'dedans';
  }
  return ratio < 0.5 ? 'avant' : 'apres';
}

/** Sens de rangement des enfants d'un nœud (sa propriété `direction`). */
export function axeDesEnfants(document: DocumentPivot, parentId: NoeudId | null): Axe {
  const parent = parentId === null ? undefined : trouverNoeud(document, parentId);
  return parent?.proprietes['direction'] === 'ligne' ? 'horizontal' : 'vertical';
}

export type Cible = { readonly parentId: NoeudId; readonly position: number; readonly zone: Zone };

/**
 * Traduit « déposé dans la zone Z de l'élément C » en « parent + position ».
 * Les positions sont comptées SANS l'élément déplacé (même convention que la
 * commande deplacer-noeud). Avant ou après la racine n'a pas de sens : on dépose dedans.
 */
export function cibleDepot(document: DocumentPivot, cibleId: NoeudId, zone: Zone, idDeplace?: NoeudId): Cible | null {
  const cible = trouverNoeud(document, cibleId);
  if (cible === undefined) return null;
  const sans = (ids: readonly NoeudId[]) => ids.filter((id) => id !== idDeplace);
  if (zone === 'dedans' || cible.parentId === null) {
    return { parentId: cible.id, position: sans(cible.enfants).length, zone: 'dedans' };
  }
  const parent = trouverNoeud(document, cible.parentId);
  if (parent === undefined) return null;
  const freres = sans(parent.enfants);
  const index = freres.indexOf(cibleId);
  if (index === -1) return null; // on survole l'élément déplacé lui-même
  return { parentId: parent.id, position: zone === 'avant' ? index : index + 1, zone };
}

/** Le dépôt est-il permis ? Le parent doit accepter des enfants, et un déplacement ne doit pas créer de cycle. */
export function depotPermis(document: DocumentPivot, index: IndexCatalogue, glisse: Glisse, parentId: NoeudId): boolean {
  const parent = trouverNoeud(document, parentId);
  const dParent = parent === undefined ? undefined : index.get(parent.composant);
  if (parent === undefined || dParent === undefined || !dParent.accepteEnfants) return false;
  // Phase 8 : règles d'imbrication (une Page ne va que dans l'Application, et inversement).
  const composant = glisse.type === 'deplacer' ? trouverNoeud(document, glisse.id)?.composant : glisse.composant;
  const dEnfant = composant === undefined ? undefined : index.get(composant);
  if (dEnfant === undefined || !enfantPermis(dParent, dEnfant)) return false;
  return glisse.type === 'deplacer' ? !estDansSousArbre(document, glisse.id, parentId) : true;
}

// ---------------------------------------------------------------------------
// Phase 5 : le placement LIBRE (Zone libre).
// ---------------------------------------------------------------------------

/**
 * Pas de la grille magnétique, quand elle est active : les positions sont alors
 * arrondies au multiple de 8 px le plus proche. Sans grille : au pixel (phase 6, D96).
 */
export const GRILLE = 8;

export type Point = { readonly x: number; readonly y: number };

/**
 * Un parent « libre » place ses enfants en x / y : c'est un composant qui leur
 * ATTACHE les propriétés x et y (lu dans le catalogue, aucun nom en dur).
 */
export function estLibre(index: IndexCatalogue, composant: string | undefined): boolean {
  const attachees = composant === undefined ? undefined : index.get(composant)?.proprietesEnfants;
  return attachees !== undefined && attachees.some((p) => p.nom === 'x') && attachees.some((p) => p.nom === 'y');
}

/**
 * Position (x, y) d'un élément lâché dans une zone libre.
 * - `rect`, `bordure` : la zone (son cadre à l'écran, l'épaisseur de sa bordure) ;
 * - `point` : la souris au moment du lâcher ;
 * - `prise` : où l'élément était tenu (depuis son coin haut gauche, marge comprise),
 *   pour que l'élément ne « saute » pas sous la souris.
 * - `pas` : 1 = au pixel près ; GRILLE = magnétisme sur la grille de 8 px.
 * Le résultat est arrondi au pas et jamais négatif (x, y ≥ 0 dans le catalogue).
 */
export function positionLibre(rect: Rectangle, bordure: Point, point: Point, prise: Point, pas = 1): Point {
  const arrondir = (v: number) => Math.max(0, Math.round(v / pas) * pas);
  return {
    x: arrondir(point.x - rect.left - bordure.x - prise.x),
    y: arrondir(point.y - rect.top - bordure.y - prise.y),
  };
}

/**
 * Position proposée quand on ajoute un élément dans une zone libre SANS souris
 * (clic dans la palette, dépôt dans l'arbre) : en cascade, pour que les
 * éléments ne s'empilent pas tous au même endroit.
 */
export function positionEnCascade(document: DocumentPivot, parentId: NoeudId): Point {
  const n = trouverNoeud(document, parentId)?.enfants.length ?? 0;
  return { x: 16 + Math.floor(n / 10) * 200, y: 16 + (n % 10) * 44 };
}
