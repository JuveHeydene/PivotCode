import type { Action, NoeudId, PartieTexte } from '@plateforme/noyau';

/** Les balises HTML (et SVG) que les règles peuvent produire. */
export type Balise =
  | 'div'
  | 'p'
  | 'span'
  | 'button'
  | 'section'
  | 'article'
  | 'h1'
  | 'h2'
  | 'h3'
  | 'h4'
  | 'h5'
  | 'h6'
  | 'a'
  | 'label'
  | 'input'
  | 'textarea'
  | 'select'
  | 'option'
  | 'fieldset'
  | 'legend'
  | 'img'
  | 'ul'
  | 'ol'
  | 'li'
  | 'table'
  | 'thead'
  | 'tbody'
  | 'tr'
  | 'th'
  | 'td'
  | 'hr'
  | 'svg'
  | 'path'
  // Phase 15 : les passages d'un texte riche.
  | 'strong'
  | 'em'
  | 'u'
  | 's';

/** Éléments sans contenu : ils s'écrivent `<input … />`. */
export const BALISES_VIDES: ReadonlySet<Balise> = new Set<Balise>(['input', 'img', 'hr', 'path']);

/** Propriétés CSS en camelCase (fontSize) → valeur. L'ordre des clés est significatif (déterminisme). */
export type StyleWeb = Readonly<Record<string, string>>;

/**
 * Attributs HTML, avec leurs NOMS HTML (`value`, `checked`, `stroke-width`…).
 * `true` = attribut booléen présent (`required`). Chaque cible les traduit
 * si besoin : React écrit `defaultValue`, `strokeWidth`… (phase 5, D87).
 */
export type Attributs = Readonly<Record<string, string | number | true>>;

/**
 * Un nœud du modèle traduit en élément web, INDÉPENDAMMENT de React ou de Vue.
 * C'est la représentation intermédiaire commune aux cibles web.
 */
export type ElementWeb = {
  readonly balise: Balise;
  readonly style: StyleWeb;
  /** Texte affiché dans l'élément (déjà résolu, non échappé). */
  readonly texte?: string;
  /** Élément désactivé (bouton, champ) : chaque consommateur choisit comment l'exprimer. */
  readonly desactive?: boolean;
  /** Autres attributs HTML (phase 5). */
  readonly attributs?: Attributs;
  /**
   * SOUS-ÉLÉMENTS produits par la règle elle-même (phase 5) : l'étiquette et le
   * champ d'un formulaire, les cellules d'un tableau, le dessin d'une icône…
   * Ils ne correspondent à aucun nœud du modèle et précèdent les enfants du modèle.
   */
  readonly interne?: readonly ElementWeb[];
  /** Si présent, chaque enfant du modèle est placé dans cet élément (les `<li>` d'une Liste). */
  readonly enveloppe?: { readonly balise: Balise; readonly style: StyleWeb };
  /**
   * Phase 8 : au clic, aller à la page de ce CHEMIN (« /contact »). Chaque cible
   * l'exprime à sa façon : `onClick` en React, `@click` en Vue, changement de page
   * dans l'aperçu du canevas.
   */
  readonly navigation?: string;
  /**
   * Phase 13 : attributs dont la valeur est une RESSOURCE du projet exporté
   * (`{ src: 'image1' }` : l'image importée sous ce nom). Seuls les générateurs
   * les rencontrent, après `extraireImages` ; le canevas garde l'adresse `data:`.
   */
  readonly ressources?: Readonly<Record<string, string>>;
  /**
   * Phase 18 : un texte avec des LIAISONS (« Bonjour {{ nom }} »), à la place de `texte` :
   * des parties fixes et des expressions. Le canevas les évalue ; React écrit
   * `{L.afficher(etat.nom)}`, Vue `{{ L.afficher(L.etat.nom) }}`.
   */
  readonly texteLie?: readonly PartieTexte[];
  /** Phase 18 : les ACTIONS à exécuter au clic (avant la navigation éventuelle). */
  readonly actions?: readonly Action[];
};

export type NoeudWeb = ElementWeb & {
  readonly id: NoeudId;
  readonly composant: string;
  readonly enfants: readonly NoeudWeb[];
};
