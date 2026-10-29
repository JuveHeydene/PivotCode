import type { Catalogue } from './composant';
import { valeursParDefaut } from './composant';
import type { DocumentPivot, NoeudId } from './noeud';

/**
 * Composant utilisé pour la racine de tout nouveau document : une Application
 * (phase 8, D104), qui contient des pages. Phase 5 : une Zone libre (D83).
 */
export const COMPOSANT_RACINE = 'Application';

/** Composant des pages d'une application (phase 8). */
export const COMPOSANT_PAGE = 'Page';

/** Un nouveau document : une Application qui contient une page « Accueil » (chemin « / »). */
export function creerDocumentInitial(catalogue: Catalogue, nouvelId: () => NoeudId): DocumentPivot {
  const application = catalogue.trouver(COMPOSANT_RACINE);
  const page = catalogue.trouver(COMPOSANT_PAGE);
  if (application === undefined || page === undefined) {
    throw new Error(`Le catalogue doit contenir les composants « ${COMPOSANT_RACINE} » et « ${COMPOSANT_PAGE} ».`);
  }
  const id = nouvelId();
  const idPage = nouvelId();
  return {
    versionMetamodele: 1,
    racineId: id,
    noeuds: {
      [id]: { id, composant: COMPOSANT_RACINE, proprietes: valeursParDefaut(application), parentId: null, enfants: [idPage] },
      [idPage]: { id: idPage, composant: COMPOSANT_PAGE, proprietes: valeursParDefaut(page), parentId: id, enfants: [] },
    },
  };
}
