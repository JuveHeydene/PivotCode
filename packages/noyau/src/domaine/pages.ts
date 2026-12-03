// Phase 8 : requêtes sur les PAGES d'un document. Fonctions pures, en lecture seule.
// Un document a des pages quand sa racine est une Application ; sinon, c'est un
// document d'une seule page (phases 1 à 7), et ces fonctions renvoient « aucune page ».
import { COMPOSANT_PAGE, COMPOSANT_RACINE } from './document-initial';
import type { DocumentPivot, Noeud, NoeudId } from './noeud';
import { trouverNoeud } from './noeud';

/** Les pages, dans l'ordre (la première est la page d'accueil). O(nombre de pages). */
export function pagesDuDocument(document: DocumentPivot): Noeud[] {
  const racine = trouverNoeud(document, document.racineId);
  if (racine === undefined || racine.composant !== COMPOSANT_RACINE) return [];
  return racine.enfants.map((id) => trouverNoeud(document, id)).filter((n): n is Noeud => n?.composant === COMPOSANT_PAGE);
}

/** La page qui contient ce nœud (ou le nœud lui-même s'il est une page). O(profondeur). */
export function pageDuNoeud(document: DocumentPivot, id: NoeudId): NoeudId | undefined {
  let courant = trouverNoeud(document, id);
  for (let pas = Object.keys(document.noeuds).length; courant !== undefined && pas >= 0; pas--) {
    if (courant.composant === COMPOSANT_PAGE) return courant.id;
    courant = courant.parentId === null ? undefined : trouverNoeud(document, courant.parentId);
  }
  return undefined;
} 
