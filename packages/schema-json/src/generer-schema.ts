// Traduit le CATALOGUE (notre format maison, M2) en JSON Schema (standard
// draft 2020-12), lisible par n'importe quel outil, dans n'importe quel langage,
// et par les modèles de langage (« sorties structurées »).
//
// Le schéma décrit la forme CANONIQUE d'un document : aucun champ en trop.
// Le noyau, lui, tolère des champs structurels en trop puis les retire (D17) :
// « tolérant dans ce qu'on accepte, strict dans ce qu'on produit ».
//
// Ce que JSON Schema ne PEUT PAS exprimer pour le format À PLAT (et que seul le
// noyau vérifie) : la clé d'un nœud égale à son id, l'existence de la racine, la
// cohérence parentId / enfants, l'absence de cycle. Voir la théorie de la phase 3.
// Le format IMBRIQUÉ (en bas du fichier) fait disparaître ces limites (phase 4).
import { enfantPermis, MOTIF_COULEUR, NOMS_COULEURS, racinePermise, VERSION_METAMODELE } from '@plateforme/noyau';
import type { Catalogue, DefinitionComposant, DefinitionPropriete } from '@plateforme/noyau';
import { FORMAT_IMBRIQUE } from '@plateforme/format-imbrique';

export const DIALECTE = 'https://json-schema.org/draft/2020-12/schema';
export const IDENTIFIANT_SCHEMA = 'https://plateforme-low-code.local/schemas/document-pivot/v1.schema.json';
export const IDENTIFIANT_SCHEMA_IMBRIQUE = 'https://plateforme-low-code.local/schemas/document-imbrique/v1.schema.json';

export type SchemaJson = { readonly [cle: string]: unknown };

// Phase 12 : l'éditeur montre une liste ou une grille, mais la valeur STOCKÉE reste un texte.
// Le schéma décrit ce format, pour qui lit le document hors de l'éditeur.
function formatDuTexte(p: DefinitionPropriete & { type: 'texte' }): SchemaJson {
  switch (p.presentation) {
    case 'liste':
      return { description: 'Une valeur par ligne (séparées par \\n).' };
    case 'tableau':
      return { description: 'Une ligne du tableau par ligne (\\n) ; cellules séparées par « ; ».' };
    case 'option':
      return { description: `L’une des lignes de la propriété « ${p.source ?? ''} », ou "".` };
    case 'texte-riche':
      // Phase 15 : des passages mis en forme, marqués dans le texte.
      return { description: 'Texte ; passages mis en forme : **gras**, *italique*, __souligné__, ~~barré~~ (\\* pour une étoile).' };
    case 'image':
      // Phase 13 : une image téléversée est rangée DANS le document ; l'export en fait un fichier.
      return { description: 'Une adresse web, ou une image intégrée au document (adresse data:image/…, par exemple après un téléversement).' };
    default:
      return {};
  }
}

function schemaPropriete(p: DefinitionPropriete): SchemaJson {
  const commun = { title: p.libelle, default: p.defaut };
  switch (p.type) {
    case 'texte':
      // Phase 8 : une forme imposée (chemin d'une page) est une contrainte LOCALE : exprimable.
      // L'unicité (`unique`), elle, compare des nœuds entre eux : non exprimable (R10).
      return { type: 'string', ...(p.motif === undefined ? {} : { pattern: p.motif }), ...formatDuTexte(p), ...commun };
    case 'couleur':
      // Phase 10 : un nom de la palette, une couleur libre #rrggbb, ou « aucun » pour un fond. Locale : exprimable.
      return {
        type: 'string',
        anyOf: [{ enum: [...(p.aucunPermis === true ? ['aucun'] : []), ...NOMS_COULEURS] }, { pattern: MOTIF_COULEUR }],
        ...commun,
      };
    case 'reference':
      // Phase 8 : l'existence du nœud visé est une règle RÉFÉRENTIELLE (R9) : non exprimable.
      return { type: 'string', description: `Identifiant d’un nœud ${p.cible}, ou "" (aucun).`, ...commun };
    case 'nombre':
      return {
        type: 'number',
        ...(p.min === undefined ? {} : { minimum: p.min }),
        ...(p.max === undefined ? {} : { maximum: p.max }),
        ...commun,
      };
    case 'booleen':
      return { type: 'boolean', ...commun };
    case 'choix':
      return { type: 'string', enum: [...p.choix], ...commun };
  }
}

/**
 * Les propriétés d'un composant, plus d'éventuelles propriétés ATTACHÉES par un
 * parent (phase 5) : x et y d'un enfant de Zone libre.
 */
function schemaProprietes(d: DefinitionComposant, attachees: readonly DefinitionPropriete[] = []): SchemaJson {
  const obligatoires = d.proprietes.filter((p) => p.obligatoire).map((p) => p.nom);
  return {
    type: 'object',
    additionalProperties: false,
    ...(obligatoires.length > 0 ? { required: obligatoires } : {}),
    properties: Object.fromEntries([
      ...d.proprietes.map((p) => [p.nom, schemaPropriete(p)]),
      ...attachees.map((p) => [p.nom, { ...schemaPropriete(p), description: 'Propriété attachée : fournie par le parent.' }]),
    ]),
  };
}

/** Toutes les propriétés attachées du catalogue, sans doublon (pour le format à plat). */
function toutesLesAttachees(catalogue: Catalogue): DefinitionPropriete[] {
  const parNom = new Map<string, DefinitionPropriete>();
  for (const d of catalogue.lister()) for (const p of catalogue.proprietesAttachees(d.nom)) if (!parNom.has(p.nom)) parNom.set(p.nom, p);
  return [...parNom.values()];
}

function schemaComposant(d: DefinitionComposant, attachees: readonly DefinitionPropriete[]): SchemaJson {
  return {
    type: 'object',
    title: d.libelle,
    description: `Un nœud de type ${d.nom}.`,
    required: ['id', 'composant', 'proprietes', 'parentId', 'enfants'],
    additionalProperties: false,
    properties: {
      id: { type: 'string', description: 'Identifiant du nœud (égal à sa clé dans « noeuds »).' },
      composant: { const: d.nom },
      parentId: { type: ['string', 'null'], description: 'Identifiant du parent ; null uniquement pour la racine.' },
      enfants: d.accepteEnfants
        ? { type: 'array', items: { type: 'string' }, description: 'Identifiants des enfants, dans l’ordre d’affichage.' }
        : { type: 'array', maxItems: 0, description: `Un ${d.nom} n’accepte pas d’enfants.` },
      // À plat, un nœud ne connaît pas son parent LOCALEMENT : on permet donc les
      // propriétés attachées partout, et le noyau vérifie le contexte (R5 bis, D92).
      proprietes: schemaProprietes(d, attachees),
    },
  };
}

/**
 * Un nœud = l'une des définitions, choisie par la valeur de `composant`.
 * Phase 5 (D93, révise D65) : un AIGUILLAGE `if` / `then` plutôt qu'un `oneOf`.
 * Avec `oneOf`, un validateur essaie TOUTES les définitions, et, en format
 * imbriqué, recommence pour chaque enfant : 23^profondeur essais. Avec
 * l'aiguillage, seule la définition qui correspond est évaluée : coût linéaire.
 */
function aiguillage(definitions: readonly DefinitionComposant[], suffixe = ''): SchemaJson {
  return {
    type: 'object',
    required: ['composant'],
    properties: { composant: { enum: definitions.map((d) => d.nom) } },
    allOf: definitions.map((d) => ({
      if: { properties: { composant: { const: d.nom } } },
      // « then » est ici le mot-clé de JSON Schema, pas une promesse JavaScript.
      // oxlint-disable-next-line unicorn/no-thenable
      then: { $ref: `#/$defs/${d.nom}${suffixe}` },
    })),
  };
}

/** Le JSON Schema du document pivot, version 1 du métamodèle, pour ce catalogue. Fonction pure et déterministe. */
export function genererSchemaJson(catalogue: Catalogue): SchemaJson {
  const definitions = catalogue.lister();
  return {
    $schema: DIALECTE,
    $id: IDENTIFIANT_SCHEMA,
    title: 'Document pivot',
    description:
      'Modèle pivot d’une interface (version 1 du métamodèle). Produit automatiquement à partir du catalogue des composants.',
    type: 'object',
    required: ['versionMetamodele', 'racineId', 'noeuds'],
    additionalProperties: false,
    properties: {
      versionMetamodele: { const: VERSION_METAMODELE },
      racineId: { type: 'string', description: 'Identifiant du nœud racine.' },
      noeuds: {
        type: 'object',
        description: 'Table à plat : identifiant → nœud.',
        additionalProperties: { $ref: '#/$defs/Noeud' },
      },
    },
    $defs: {
      Noeud: aiguillage(definitions),
      ...Object.fromEntries(definitions.map((d) => [d.nom, schemaComposant(d, toutesLesAttachees(catalogue))])),
    },
  };
}

// --- Le format d'échange IMBRIQUÉ (phase 4, D72) -----------------------------
// Chaque nœud CONTIENT ses enfants : le schéma est récursif ($ref vers Noeud).
// Plus de références entre nœuds, donc plus de liens cassés, de cycles ni de
// racine absente : JSON Schema vérifie TOUT, sauf l'unicité des `id` facultatifs.

/**
 * Un parent a-t-il besoin de sa PROPRE définition d'enfant ? Oui s'il attache des
 * propriétés (phase 5 : x, y…) ou s'il restreint ses enfants (phase 8 : une
 * Application ne contient que des Pages, une Page n'est que dans une Application).
 */
function enfantsParticuliers(catalogue: Catalogue, parent: DefinitionComposant): boolean {
  const ordinaires = catalogue.lister().filter((d) => d.parentsPermis === undefined);
  const permis = catalogue.lister().filter((d) => enfantPermis(parent, d));
  const memes = permis.length === ordinaires.length && permis.every((d) => d.parentsPermis === undefined);
  return catalogue.proprietesAttachees(parent.nom).length > 0 || !memes;
}

/** Les enfants d'un parent : des `Noeud` ordinaires, ou des `Noeud_dans_<Parent>`. */
const refEnfants = (catalogue: Catalogue, parent: DefinitionComposant): string =>
  enfantsParticuliers(catalogue, parent) ? `#/$defs/Noeud_dans_${parent.nom}` : '#/$defs/Noeud';

function schemaComposantImbrique(catalogue: Catalogue, d: DefinitionComposant, attachees: readonly DefinitionPropriete[] = []): SchemaJson {
  return {
    type: 'object',
    title: d.libelle,
    description: `Un nœud de type ${d.nom}.`,
    required: ['composant', 'proprietes'],
    additionalProperties: false,
    properties: {
      id: { type: 'string', description: 'Facultatif. S’il est absent, il est fabriqué à l’import. Doit être unique dans le document.' },
      composant: { const: d.nom },
      proprietes: schemaProprietes(d, attachees),
      // Un composant sans enfants n'a PAS de champ « enfants » (additionalProperties: false).
      ...(d.accepteEnfants
        ? { enfants: { type: 'array', items: { $ref: refEnfants(catalogue, d) }, description: 'Les enfants, dans l’ordre d’affichage. Absent = aucun.' } }
        : {}),
    },
  };
}

/** Le JSON Schema du format d'échange imbriqué, pour ce catalogue. Fonction pure et déterministe. */
export function genererSchemaImbrique(catalogue: Catalogue): SchemaJson {
  const definitions = catalogue.lister();
  return {
    $schema: DIALECTE,
    $id: IDENTIFIANT_SCHEMA_IMBRIQUE,
    title: 'Document pivot (format d’échange imbriqué)',
    description:
      'Le même modèle pivot, chaque nœud contenant ses enfants. Format d’échange (humains, outils, IA). Produit automatiquement à partir du catalogue.',
    type: 'object',
    required: ['format', 'versionMetamodele', 'racine'],
    additionalProperties: false,
    properties: {
      format: { const: FORMAT_IMBRIQUE },
      versionMetamodele: { const: VERSION_METAMODELE },
      racine: { $ref: '#/$defs/Racine' },
    },
    $defs: {
      // Phase 8 : la racine ne peut être qu'un composant permis à la racine (pas une Page).
      Racine: aiguillage(definitions.filter(racinePermise)),
      // Un nœud ORDINAIRE : tous les composants sans parent imposé.
      Noeud: aiguillage(definitions.filter((d) => d.parentsPermis === undefined)),
      ...Object.fromEntries(definitions.map((d) => [d.nom, schemaComposantImbrique(catalogue, d)])),
      // Imbriqué, le PARENT est connu localement : chaque parent particulier a sa
      // définition d'enfant. Zone libre, Page : x, y… (D92) ; Application : seulement
      // des Pages (phase 8). Ces règles, invérifiables à plat, deviennent exactes.
      ...Object.fromEntries(
        definitions
          .filter((parent) => parent.accepteEnfants && enfantsParticuliers(catalogue, parent))
          .flatMap((parent) => {
            const attachees = catalogue.proprietesAttachees(parent.nom);
            const permis = definitions.filter((d) => enfantPermis(parent, d));
            if (attachees.length === 0) return [[`Noeud_dans_${parent.nom}`, aiguillage(permis)]];
            return [
              [`Noeud_dans_${parent.nom}`, aiguillage(permis, `_dans_${parent.nom}`)],
              ...permis.map((d) => [`${d.nom}_dans_${parent.nom}`, schemaComposantImbrique(catalogue, d, attachees)]),
            ];
          }),
      ),
    },
  };
}
