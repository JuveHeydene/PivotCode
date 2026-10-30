// Fonctions pures propres à l'ÉDITEUR (pas au modèle) : elles décident
// comment l'interface se comporte, à partir du document et du catalogue.
import { COMPOSANT_PAGE, COMPOSANT_RACINE, enfantPermis, trouverNoeud } from '@plateforme/noyau';
import type { DefinitionComposant, DocumentPivot, Noeud, NoeudId, ValeurPropriete } from '@plateforme/noyau';
import { texteSansMarques } from '@plateforme/rendu-web';
import { estLibre, positionEnCascade } from './glisser-deposer/regles-depot';

/** Index nom → définition, construit une fois : recherche en O(1). */
export type IndexCatalogue = ReadonlyMap<string, DefinitionComposant>;

export function indexerCatalogue(definitions: readonly DefinitionComposant[]): IndexCatalogue {
  return new Map(definitions.map((d) => [d.nom, d]));
}

/**
 * Où ajouter un nouveau composant ?
 * - la sélection accepte des enfants → dedans, à la fin ;
 * - sinon → à côté, juste après elle (dans son parent) ;
 * - sans sélection → à la fin de la racine.
 */
export function cibleAjout(
  document: DocumentPivot,
  selectionId: NoeudId | null,
  index: IndexCatalogue,
  options: { composant?: string; racine?: NoeudId } = {},
): { parentId: NoeudId; position?: number; proprietes?: Record<string, ValeurPropriete> } {
  const cible = cibleSansPlacement(document, selectionId, index, options.composant, options.racine ?? document.racineId);
  // Phase 5 : dans une zone libre, il faut aussi une position x / y (en cascade).
  const parent = trouverNoeud(document, cible.parentId);
  return estLibre(index, parent?.composant) ? { ...cible, proprietes: { ...positionEnCascade(document, cible.parentId) } } : cible;
}

/**
 * `racine` : là où l'on ajoute sans sélection (la PAGE affichée, phase 8).
 * `composant` : ce qu'on ajoute ; s'il est donné, les règles d'imbrication
 * (enfantPermis) décident : on n'ajoute pas un Texte dans une Application.
 */
function cibleSansPlacement(
  document: DocumentPivot,
  selectionId: NoeudId | null,
  index: IndexCatalogue,
  composant: string | undefined,
  racine: NoeudId,
): { parentId: NoeudId; position?: number } {
  const accepte = (parent: Noeud) => {
    const dParent = index.get(parent.composant);
    const dEnfant = composant === undefined ? undefined : index.get(composant);
    if (dParent === undefined) return false;
    return dEnfant === undefined ? dParent.accepteEnfants : enfantPermis(dParent, dEnfant);
  };
  const selection = selectionId === null ? undefined : trouverNoeud(document, selectionId);
  if (selection === undefined) return { parentId: racine };
  if (accepte(selection)) return { parentId: selection.id };
  const parent = selection.parentId === null ? undefined : trouverNoeud(document, selection.parentId);
  if (parent === undefined || !accepte(parent)) return { parentId: racine };
  return { parentId: parent.id, position: parent.enfants.indexOf(selection.id) + 1 };
}

/**
 * Court résumé d'un nœud pour l'arbre : la valeur de sa première propriété de
 * type texte (piloté par le catalogue, aucun nom de composant en dur).
 */
export function resume(noeud: Noeud, index: IndexCatalogue, longueur = 24): string {
  const definition = index.get(noeud.composant);
  // Phase 6 : une ADRESSE (image, lien) ne dit rien à l'utilisateur : on prend
  // la première propriété texte non vide qui n'en est pas une (la description d'une Image).
  const estAdresse = (v: string) => v.startsWith('data:') || v.includes('://');
  const valeur = (definition?.proprietes ?? [])
    .filter((p) => p.type === 'texte')
    .map((p) => noeud.proprietes[p.nom])
    .find((v): v is string => typeof v === 'string' && v !== '' && !estAdresse(v));
  if (valeur === undefined) return '';
  const texte = texteSansMarques(valeur); // phase 15 : « Un **mot** » se lit « Un mot »
  return texte.length > longueur ? `${texte.slice(0, longueur - 1)}…` : texte;
}

/** Les valeurs par défaut d'un composant, lues dans le catalogue. */
function defauts(index: IndexCatalogue, composant: string): Record<string, ValeurPropriete> {
  return Object.fromEntries((index.get(composant)?.proprietes ?? []).map((p) => [p.nom, p.defaut]));
}

/** Un document neuf : une Application et sa page « Accueil » (phase 8), construit à partir du catalogue. */
export function documentVide(index: IndexCatalogue, id: NoeudId, idPage: NoeudId): DocumentPivot {
  return {
    versionMetamodele: 2,
    racineId: id,
    noeuds: {
      [id]: { id, composant: COMPOSANT_RACINE, proprietes: defauts(index, COMPOSANT_RACINE), parentId: null, enfants: [idPage] },
      [idPage]: { id: idPage, composant: COMPOSANT_PAGE, proprietes: defauts(index, COMPOSANT_PAGE), parentId: id, enfants: [] },
    },
  };
}

/** Phase 8 : un chemin de page libre (« /page-2 », « /page-3 »…) et son titre. */
export function nouvellePage(document: DocumentPivot): { titre: string; chemin: string } {
  const pris = new Set(Object.values(document.noeuds).filter((n) => n.composant === COMPOSANT_PAGE).map((n) => n.proprietes['chemin']));
  let k = 2;
  while (pris.has(`/page-${k}`)) k++;
  return { titre: `Page ${k}`, chemin: `/page-${k}` };
}

/** Le document de l'étape 2 : sert de démonstration (bouton « Charger l'exemple »). */
export const documentExemple: DocumentPivot = {
  versionMetamodele: 2,
  racineId: 'racine',
  noeuds: {
    racine: { id: 'racine', composant: 'Conteneur', proprietes: { direction: 'colonne', espacement: 8 }, parentId: null, enfants: ['t1', 'c1'] },
    t1: { id: 't1', composant: 'Texte', proprietes: { contenu: 'Bienvenue', taille: 'moyen' }, parentId: 'racine', enfants: [] },
    c1: { id: 'c1', composant: 'Conteneur', proprietes: { direction: 'ligne', espacement: 8 }, parentId: 'racine', enfants: ['b1', 'b2'] },
    b1: { id: 'b1', composant: 'Bouton', proprietes: { libelle: 'Valider', variante: 'principal' }, parentId: 'c1', enfants: [] },
    b2: { id: 'b2', composant: 'Bouton', proprietes: { libelle: 'Annuler', variante: 'secondaire' }, parentId: 'c1', enfants: [] },
  },
};
