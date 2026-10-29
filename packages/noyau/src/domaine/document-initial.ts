import type { Catalogue } from './composant';
import { valeursParDefaut } from './composant';
import type { DocumentPivot, NoeudId } from './noeud';

/**
 * Composant utilisé pour la racine de tout nouveau document. Depuis la phase 5,
 * une Zone libre : on pose chaque élément où l'on veut (décision D83).
 */
export const COMPOSANT_RACINE = 'ZoneLibre';

/** Un document qui ne contient qu'une racine (Zone libre) avec ses valeurs par défaut. */
export function creerDocumentInitial(catalogue: Catalogue, nouvelId: () => NoeudId): DocumentPivot {
  const definition = catalogue.trouver(COMPOSANT_RACINE);
  if (definition === undefined || !definition.accepteEnfants) {
    throw new Error(`Le catalogue doit contenir un composant « ${COMPOSANT_RACINE} » qui accepte des enfants.`);
  }
  const id = nouvelId();
  return {
    versionMetamodele: 1,
    racineId: id,
    noeuds: {
      [id]: { id, composant: COMPOSANT_RACINE, proprietes: valeursParDefaut(definition), parentId: null, enfants: [] },
    },
  };
}
