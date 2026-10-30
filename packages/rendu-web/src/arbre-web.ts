import { COMPOSANT_PAGE, COMPOSANT_RACINE, COULEURS, proprieteDeTheme, trouverNoeud } from '@plateforme/noyau';
import type { Catalogue, DocumentPivot, NoeudId } from '@plateforme/noyau';
import type { NoeudWeb } from './element-web';
import { PALETTE } from './palette';
import { decrireNoeud } from './regles';
import type { ContexteRendu } from './regles';

export class ErreurRendu extends Error {}

/** Phase 19 : deux conditions réunies (« et ») ; une seule si l'autre est absente. */
export function etConditions(a: string | undefined, b: string | undefined): string | undefined {
  if (a === undefined || a === '') return b;
  if (b === undefined || b === '') return a;
  return `(${a}) && (${b})`;
}

export type OptionsArbre = {
  /**
   * Que faire d'un composant sans règle ?
   * - 'erreur' (générateurs) : refuser, plutôt que produire du code faux ;
   * - 'remplacer' (canevas) : afficher un encadré « Composant inconnu ».
   */
  readonly inconnu: 'erreur' | 'remplacer';
};

/** Traduit tout le document en arbre d'éléments web, depuis la racine. O(n). */
export function arbreWeb(document: DocumentPivot, catalogue: Catalogue, options: OptionsArbre): NoeudWeb {
  return traduire(document, document.racineId, catalogue, options, undefined, contexteDu(document));
}

/**
 * Phase 8 : traduit UNE page (ou n'importe quel sous-arbre) en arbre web. Le
 * canevas et les générateurs affichent une page à la fois. O(taille de la page).
 */
export function arbreWebPage(document: DocumentPivot, catalogue: Catalogue, pageId: NoeudId, options: OptionsArbre): NoeudWeb {
  const page = trouverNoeud(document, pageId);
  if (page === undefined) throw new ErreurRendu(`La page « ${pageId} » n'existe pas.`);
  const parent = page.parentId === null ? undefined : trouverNoeud(document, page.parentId);
  return traduire(document, pageId, catalogue, options, parent?.composant, contexteDu(document));
}

/**
 * Ce que les règles doivent savoir du document : le chemin de chaque page (navigation,
 * phase 8) et le THÈME de l'application (phase 9), lu dans la racine Application.
 */
function contexteDu(document: DocumentPivot): ContexteRendu {
  const racine = trouverNoeud(document, document.racineId);
  const theme =
    racine?.composant === COMPOSANT_RACINE
      ? Object.fromEntries(
          COULEURS.flatMap((nom) => {
            const valeur = racine.proprietes[proprieteDeTheme(nom)];
            return typeof valeur === 'string' ? [[nom, valeur]] : [];
          }),
        )
      : {};
  return {
    palette: { ...PALETTE, ...theme },
    cheminDePage: (id) => {
      const page = trouverNoeud(document, id);
      const chemin = page?.composant === COMPOSANT_PAGE ? page.proprietes['chemin'] : undefined;
      return typeof chemin === 'string' ? chemin : undefined;
    },
  };
}

function traduire(
  document: DocumentPivot,
  id: NoeudId,
  catalogue: Catalogue,
  options: OptionsArbre,
  composantParent: string | undefined,
  contexte: ContexteRendu,
): NoeudWeb {
  const noeud = trouverNoeud(document, id);
  if (noeud === undefined) throw new ErreurRendu(`Le nœud « ${id} » n'existe pas.`);
  // Phase 18 : un enfant NON VISUEL (une Variable) n'a rien à afficher.
  const enfants = noeud.enfants
    .filter((enfantId) => {
      const enfant = trouverNoeud(document, enfantId);
      return enfant === undefined || catalogue.trouver(enfant.composant)?.nonVisuel !== true;
    })
    .map((enfantId) => traduire(document, enfantId, catalogue, options, noeud.composant, contexte));
  // Le parent est transmis : c'est lui qui place l'enfant (Zone libre, phase 5).
  const element = decrireNoeud(noeud, catalogue, composantParent, contexte);
  if (element !== null) {
    // Phase 19 : un parent peut imposer une condition à chaque enfant (les onglets).
    const conditions = element.visibiliteEnfants;
    const visibles = conditions === undefined ? enfants : enfants.map((e, i) => (conditions[i] === undefined ? e : { ...e, visibleSi: etConditions(e.visibleSi, conditions[i]) }));
    return { ...element, id, composant: noeud.composant, enfants: visibles };
  }
  if (options.inconnu === 'erreur') {
    throw new ErreurRendu(`Aucune règle de rendu web pour le composant « ${noeud.composant} ».`);
  }
  return {
    balise: 'div',
    texte: `Composant inconnu : ${noeud.composant}`,
    style: { color: PALETTE['danger'] ?? 'red' },
    id,
    composant: noeud.composant,
    enfants,
  };
}

/** Phase 11 : un élément de cet arbre (autre qu'un lien) mène-t-il à une page ? (le fichier importe alors `naviguer`) */
export function utiliseNavigation(arbre: NoeudWeb): boolean {
  const pile: NoeudWeb[] = [arbre];
  while (pile.length > 0) {
    const n = pile.pop() as NoeudWeb;
    if (n.navigation !== undefined && n.balise !== 'a') return true;
    pile.push(...n.enfants);
  }
  return false;
}
