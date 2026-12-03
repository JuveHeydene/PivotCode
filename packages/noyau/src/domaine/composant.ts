// Niveau M2 (métamodèle) : la description des composants disponibles.
// Un Noeud dit « je suis un Bouton dont le libellé est Valider » (M1) ;
// une DefinitionComposant dit « un Bouton a un libellé de type texte » (M2).

import type { ValeurPropriete } from './noeud';

export type TypePropriete = DefinitionPropriete['type'];

type BasePropriete = {
  readonly nom: string;
  /** Texte affiché dans le panneau de propriétés. */
  readonly libelle: string;
  /** Obligatoire = la clé doit être présente dans `proprietes`. */
  readonly obligatoire: boolean;
  /** Phase 10 : section du panneau (« Taille et fond » pour les propriétés communes). */
  readonly groupe?: string;
};

/** Noms des couleurs de la palette (D36). Le modèle ne contient que ces NOMS, ou une couleur libre. */
export const NOMS_COULEURS = ['primaire', 'secondaire', 'succes', 'danger', 'neutre', 'gris', 'clair', 'blanc'] as const;

/** Une couleur libre : #rrggbb. */
export const MOTIF_COULEUR = '^#[0-9a-fA-F]{6}$';

// Union discriminée par `type` : la valeur par défaut a forcément le bon type,
// et `choix` n'existe (et n'est obligatoire) que pour le type 'choix'.
export type DefinitionPropriete =
  | (BasePropriete & {
      readonly type: 'texte';
      readonly defaut: string;
      /** Texte sur plusieurs lignes (une valeur par ligne : options, lignes d'un tableau…). */
      readonly multiligne?: boolean;
      /** Phase 8 : forme imposée (expression régulière), par exemple un chemin « /contact ». */
      readonly motif?: string;
      /**
       * Présentation dans le panneau. Phase 9 : « couleur » (sélecteur de couleur).
       * Phase 12 : « liste » (une ligne par option, à ajouter, déplacer, supprimer),
       * « option » (une des lignes de la propriété `source`), « tableau » (une grille ;
       * `source` = la propriété des en-têtes). Phase 13 : « image » (une adresse, ou une
       * image téléversée, rangée DANS la valeur en adresse `data:`). Phase 15 : « texte-riche »
       * (des passages en **gras**, *italique*, __souligné__, ~~barré~~). Phase 19 : « variable »
       * (le NOM d'une variable de l'application, ou '') et « expression » (une expression
       * entière, ou '' : « visible si »). Les deux sont vérifiées par R11. La VALEUR reste un texte.
       */
      readonly presentation?: 'couleur' | 'liste' | 'option' | 'tableau' | 'image' | 'texte-riche' | 'actions' | 'variable' | 'expression';
      /** Phase 12 : la propriété liée (les options d'un choix, les en-têtes d'un tableau). */
      readonly source?: string;
      /**
       * Phase 8 : la valeur doit être UNIQUE parmi les nœuds du même composant
       * (deux pages ne peuvent pas avoir le même chemin). Règle GLOBALE (R10).
       */
      readonly unique?: boolean;
      /**
       * Phase 18 : le texte peut contenir des LIAISONS `{{ expression }}`, remplacées à
       * l'affichage par leur valeur (« Bonjour {{ nom }} »). Validées par R11.
       */
      readonly liaison?: boolean;
      /**
       * Phase 21 : des noms LOCAUX permis dans cette expression, en plus des variables
       * (« reponse » : la réponse d'une requête, dans « extraire »).
       */
      readonly locaux?: readonly string[];
    })
  | (BasePropriete & {
      readonly type: 'nombre';
      readonly defaut: number;
      /** Bornes facultatives, incluses. */
      readonly min?: number;
      readonly max?: number;
    })
  | (BasePropriete & {
      readonly type: 'booleen';
      readonly defaut: boolean;
      /**
       * Phase 15 : présenter la case comme un BOUTON BASCULE d'une barre d'outils, avec
       * ce symbole (« G » pour gras, « I » pour italique…), comme dans un traitement de texte.
       */
      readonly bouton?: string;
    })
  | (BasePropriete & {
      readonly type: 'choix';
      readonly defaut: string;
      readonly choix: readonly string[];
      /** Phase 16 : « formes » : le panneau montre un APERÇU de chaque choix (une grille de formes). */
      readonly presentation?: 'formes';
    })
  /**
   * Phase 10 : une COULEUR : un nom de la palette (« primaire », qui suit le thème),
   * ou une couleur libre « #rrggbb » ; et « aucun » si `aucunPermis` (un fond).
   */
  | (BasePropriete & { readonly type: 'couleur'; readonly defaut: string; readonly aucunPermis?: boolean })
  /**
   * Phase 8 : une RÉFÉRENCE vers un autre nœud, d'un composant donné (`cible`) :
   * la valeur est son identifiant, ou '' (aucun). Exemple : le bouton « Contact »
   * mène à la page `p-contact`. Règle RÉFÉRENTIELLE (R9) : le nœud doit exister.
   */
  | (BasePropriete & { readonly type: 'reference'; readonly cible: string; readonly defaut: '' });

/** Rubrique de la palette (phase 5). */
export type Categorie = 'conteneurs' | 'typographie' | 'formulaires' | 'actions' | 'donnees' | 'formes' | 'structure' | 'application';

/**
 * Une VARIANTE est une entrée de palette supplémentaire pour un même composant,
 * avec des valeurs de départ : « Ligne » = un Conteneur dont direction = ligne.
 * Elle n'existe que dans la palette : dans le modèle, c'est un Conteneur ordinaire.
 */
export type Variante = {
  readonly libelle: string;
  readonly proprietes: Readonly<Record<string, ValeurPropriete>>;
};

export type DefinitionComposant = {
  readonly nom: string;
  readonly libelle: string;
  readonly categorie: Categorie;
  readonly accepteEnfants: boolean;
  readonly proprietes: readonly DefinitionPropriete[];
  /**
   * PROPRIÉTÉS ATTACHÉES (phase 5) : propriétés que ce composant DONNE à chacun de
   * ses enfants. Exemple : un enfant d'une Zone libre a une position x et y, qu'il
   * n'aurait pas ailleurs. La propriété est stockée dans l'enfant, mais définie
   * par le parent (comme Canvas.Left en WPF ou Positioned en Flutter).
   */
  readonly proprietesEnfants?: readonly DefinitionPropriete[];
  readonly variantes?: readonly Variante[];
  /**
   * Phase 8 : RÈGLES D'IMBRICATION. `enfantsPermis` : les seuls composants que
   * ce composant accepte comme enfants (absent = tous ceux qui l'acceptent).
   * `parentsPermis` : les seuls parents possibles ([] = racine seulement ;
   * absent = n'importe quel conteneur, ou la racine).
   */
  readonly enfantsPermis?: readonly string[];
  readonly parentsPermis?: readonly string[];
  /**
   * Phase 18 : un composant NON VISUEL (une Variable) : il fait partie de l'application,
   * mais n'a rien à afficher ; le rendu l'ignore, la palette ne le propose pas.
   */
  readonly nonVisuel?: boolean;
};

/** Ce parent peut-il recevoir cet enfant ? (accepteEnfants, enfantsPermis, parentsPermis) */
export function enfantPermis(parent: DefinitionComposant, enfant: DefinitionComposant): boolean {
  return (
    parent.accepteEnfants &&
    (parent.enfantsPermis === undefined || parent.enfantsPermis.includes(enfant.nom)) &&
    (enfant.parentsPermis === undefined || enfant.parentsPermis.includes(parent.nom))
  );
}

/** Ce composant peut-il être la racine d'un document ? (une Page ne le peut pas) */
export function racinePermise(definition: DefinitionComposant): boolean {
  return definition.parentsPermis === undefined || definition.parentsPermis.length === 0;
}

/** Une propriété trouvée pour un nœud : la sienne, ou une propriété attachée par son parent. */
export type ProprieteTrouvee = { readonly definition: DefinitionPropriete; readonly attachee: boolean };

/**
 * Registre des composants. Les définitions sont rangées dans des `Map` :
 * `trouver` et `trouverPropriete` sont en O(1).
 */
export class Catalogue {
  readonly #definitions: ReadonlyArray<DefinitionComposant>;
  readonly #parNom: ReadonlyMap<string, DefinitionComposant>;
  readonly #proprietes: ReadonlyMap<string, ReadonlyMap<string, DefinitionPropriete>>;
  readonly #attachees: ReadonlyMap<string, ReadonlyMap<string, DefinitionPropriete>>;
  readonly #nomsAttaches: ReadonlySet<string>;

  constructor(definitions: readonly DefinitionComposant[]) {
    const parNom = new Map<string, DefinitionComposant>();
    const proprietes = new Map<string, ReadonlyMap<string, DefinitionPropriete>>();
    const attachees = new Map<string, ReadonlyMap<string, DefinitionPropriete>>();
    for (const definition of definitions) {
      if (parNom.has(definition.nom)) {
        throw new Error(`Catalogue : le composant « ${definition.nom} » est défini deux fois.`);
      }
      proprietes.set(definition.nom, indexer(definition.nom, definition.proprietes));
      attachees.set(definition.nom, indexer(`${definition.nom} (enfants)`, definition.proprietesEnfants ?? []));
      parNom.set(definition.nom, definition);
    }
    // Une propriété attachée ne doit pas porter le nom d'une propriété propre d'un
    // composant : sinon « x » d'un enfant serait ambigu (la sienne ou celle du parent ?).
    const nomsAttaches = new Set([...attachees.values()].flatMap((m) => [...m.keys()]));
    for (const definition of definitions) {
      for (const p of definition.proprietes) {
        if (nomsAttaches.has(p.nom)) {
          throw new Error(`Catalogue : « ${definition.nom}.${p.nom} » porte le nom d'une propriété attachée.`);
        }
      }
      // Phase 8 : les noms cités par les règles d'imbrication et les références existent.
      const cites = [
        ...(definition.enfantsPermis ?? []),
        ...(definition.parentsPermis ?? []), 
        ...definition.proprietes.flatMap((p) => (p.type === 'reference' ? [p.cible] : [])),
      ];
      for (const nom of cites) {
        if (!parNom.has(nom)) throw new Error(`Catalogue : « ${definition.nom} » cite un composant inconnu : « ${nom} ».`);
      }
      // Les variantes ne peuvent utiliser que des propriétés existantes, avec des valeurs permises.
      for (const v of definition.variantes ?? []) {
        for (const [nom, valeur] of Object.entries(v.proprietes)) {
          const def = proprietes.get(definition.nom)?.get(nom);
          const probleme = def === undefined ? 'propriété inconnue' : verifierValeur(def, valeur);
          if (probleme !== null) {
            throw new Error(`Catalogue : variante « ${v.libelle} » de ${definition.nom}, « ${nom} » : ${probleme}`);
          }
        }
      }
    }
    this.#definitions = [...definitions];
    this.#parNom = parNom;
    this.#proprietes = proprietes;
    this.#attachees = attachees;
    this.#nomsAttaches = nomsAttaches;
  }

  lister(): readonly DefinitionComposant[] {
    return this.#definitions;
  }

  trouver(nom: string): DefinitionComposant | undefined {
    return this.#parNom.get(nom);
  }

  trouverPropriete(composant: string, propriete: string): DefinitionPropriete | undefined {
    return this.#proprietes.get(composant)?.get(propriete);
  }

  /** Les propriétés qu'un composant attache à ses enfants (vide le plus souvent). */
  proprietesAttachees(composantParent: string): readonly DefinitionPropriete[] {
    return [...(this.#attachees.get(composantParent)?.values() ?? [])];
  }

  /** Vrai si ce nom est une propriété attachée par AU MOINS un composant du catalogue. */
  estNomAttache(nom: string): boolean {
    return this.#nomsAttaches.has(nom);
  }

  /**
   * La définition d'une propriété POUR UN NŒUD : la sienne, sinon celle que son
   * parent lui attache. O(1). `composantParent` vaut undefined pour la racine.
   */
  proprieteDuNoeud(composant: string, composantParent: string | undefined, nom: string): ProprieteTrouvee | undefined {
    const propre = this.trouverPropriete(composant, nom);
    if (propre !== undefined) return { definition: propre, attachee: false };
    const attachee = composantParent === undefined ? undefined : this.#attachees.get(composantParent)?.get(nom);
    return attachee === undefined ? undefined : { definition: attachee, attachee: true };
  }
}

/** Range les propriétés par nom, en vérifiant l'unicité et les valeurs par défaut. */
function indexer(proprietaire: string, liste: readonly DefinitionPropriete[]): ReadonlyMap<string, DefinitionPropriete> {
  const parPropriete = new Map<string, DefinitionPropriete>();
  for (const propriete of liste) {
    if (parPropriete.has(propriete.nom)) {
      throw new Error(`Catalogue : la propriété « ${proprietaire}.${propriete.nom} » est définie deux fois.`);
    }
    const probleme = verifierValeur(propriete, propriete.defaut);
    if (probleme !== null) {
      throw new Error(`Catalogue : valeur par défaut de « ${proprietaire}.${propriete.nom} » : ${probleme}`);
    }
    parPropriete.set(propriete.nom, propriete);
  }
  return parPropriete;
}

/** Renvoie `null` si la valeur convient à la définition, sinon la raison du refus. */
export function verifierValeur(definition: DefinitionPropriete, valeur: unknown): string | null {
  switch (definition.type) {
    case 'texte':
      if (typeof valeur !== 'string') return 'un texte est attendu';
      if (definition.motif !== undefined && !new RegExp(definition.motif).test(valeur)) {
        return `forme non respectée (attendu : ${definition.motif})`;
      }
      return null;
    case 'couleur':
      if (typeof valeur !== 'string') return 'une couleur (texte) est attendue';
      if (definition.aucunPermis === true && valeur === 'aucun') return null;
      if ((NOMS_COULEURS as readonly string[]).includes(valeur) || new RegExp(MOTIF_COULEUR).test(valeur)) return null;
      return `couleur non reconnue (un nom : ${NOMS_COULEURS.join(', ')}, ou #rrggbb)`;
    case 'reference':
      // Ici, seulement la forme : l'existence du nœud visé est une règle du DOCUMENT (R9).
      return typeof valeur === 'string' ? null : 'un identifiant (texte) est attendu';
    case 'nombre':
      // NaN et Infinity sont exclus : JSON.stringify les transformerait en null.
      if (typeof valeur !== 'number' || !Number.isFinite(valeur)) return 'un nombre fini est attendu';
      if (definition.min !== undefined && valeur < definition.min) return `la valeur minimale est ${definition.min}`;
      if (definition.max !== undefined && valeur > definition.max) return `la valeur maximale est ${definition.max}`;
      return null;
    case 'booleen':
      return typeof valeur === 'boolean' ? null : 'un booléen (true ou false) est attendu';
    case 'choix':
      if (typeof valeur !== 'string') return 'un texte est attendu';
      return definition.choix.includes(valeur)
        ? null
        : `valeur non permise (choix possibles : ${definition.choix.join(', ')})`;
  }
}

/** Les valeurs par défaut d'un composant, utilisées à la création d'un nœud. */
export function valeursParDefaut(definition: DefinitionComposant): Record<string, ValeurPropriete> {
  const valeurs: Record<string, ValeurPropriete> = {};
  for (const propriete of definition.proprietes) {
    valeurs[propriete.nom] = propriete.defaut;
  }
  return valeurs;
}
