// Les RÈGLES DE CORRESPONDANCE « composant du modèle → élément web ».
// Une règle par composant, rangées dans une table (patron Stratégie).
// Source UNIQUE pour le canevas et pour tous les générateurs web : la parité
// entre ce qu'on voit et ce qu'on exporte est garantie par construction.
//
// Phase 5 : 23 composants. Une règle peut produire des SOUS-ÉLÉMENTS (`interne`)
// et un parent peut PLACER ses enfants (la Zone libre leur donne une position).

import type { Catalogue, Noeud, NoeudId, ValeurPropriete } from '@plateforme/noyau';
import type { Attributs, ElementWeb, StyleWeb } from './element-web';
import { ICONES_SVG } from './icones';
import { PALETTE } from './palette';
import { analyserActions } from '@plateforme/noyau';
import { analyserTexteRiche, elementDePassage, estTexteRiche, texteOuLiaisons } from './texte-riche';
import { dessinDeForme } from './formes';
import { etConditions } from './arbre-web';

/**
 * Lecture typée d'une propriété : valeur du nœud, sinon valeur par défaut du
 * catalogue (propre au composant, ou ATTACHÉE par le parent).
 */
export class Lecteur {
  readonly #noeud: Noeud;
  readonly #catalogue: Catalogue;
  readonly #composantParent: string | undefined;
  readonly #contexte: ContexteRendu;

  constructor(noeud: Noeud, catalogue: Catalogue, composantParent?: string, contexte: ContexteRendu = {}) {
    this.#noeud = noeud;
    this.#catalogue = catalogue;
    this.#composantParent = composantParent;
    this.#contexte = contexte;
  }

  /** Phase 9 : la valeur d'une couleur nommée, selon le thème de l'application (sinon la palette). */
  couleur(nom: string): string {
    // Phase 10 : une couleur libre « #rrggbb » est écrite telle quelle.
    if (nom.startsWith('#')) return nom;
    const palette = this.#contexte.palette ?? PALETTE;
    return palette[nom] ?? palette['neutre'] ?? PALETTE['neutre'] ?? '#000000';
  }

  /** Phase 8 : le chemin de la page visée par une référence (`versPage`), ou undefined. */
  cheminVise(nom: string): string | undefined {
    const id = this.texte(nom);
    return id === '' ? undefined : this.#contexte.cheminDePage?.(id);
  }

  get id(): NoeudId {
    return this.#noeud.id;
  }

  #valeur(nom: string): ValeurPropriete | undefined {
    if (Object.hasOwn(this.#noeud.proprietes, nom)) return this.#noeud.proprietes[nom];
    return this.#catalogue.proprieteDuNoeud(this.#noeud.composant, this.#composantParent, nom)?.definition.defaut;
  }

  texte(nom: string): string {
    const v = this.#valeur(nom);
    return typeof v === 'string' ? v : '';
  }

  nombre(nom: string): number {
    const v = this.#valeur(nom);
    return typeof v === 'number' ? v : 0;
  }

  booleen(nom: string): boolean {
    return this.#valeur(nom) === true;
  }

  /** Les lignes non vides d'un texte multiligne (options, lignes d'un tableau). */
  lignes(nom: string): string[] {
    return this.texte(nom)
      .split('\n')
      .map((ligne) => ligne.trim())
      .filter((ligne) => ligne !== '');
  }
}

/** Ce que le rendu sait du DOCUMENT, au-delà du nœud lu (phase 8). */
export type ContexteRendu = {
  /** Le chemin d'une page à partir de son identifiant (« p-contact » → « /contact »). */
  readonly cheminDePage?: (id: NoeudId) => string | undefined;
  /** Phase 9 : le THÈME de l'application (nom → valeur), à la place de la palette par défaut. */
  readonly palette?: Readonly<Record<string, string>>;
};

const px = (n: number): string => `${n}px`;

/** Phase 19 : la liaison d'un champ à une variable (propriété `lieA`), ou rien. */
function lie(l: Lecteur, sorte: NonNullable<ElementWeb['champLie']>['sorte'], valeur?: string): { champLie?: ElementWeb['champLie'] } {
  const variable = l.texte('lieA');
  return variable === '' ? {} : { champLie: { variable, sorte, ...(valeur === undefined ? {} : { valeur }) } };
}

/**
 * Phase 18 : les actions « au clic » d'un nœud (propriété `actions`). Un texte incorrect
 * n'arrive pas ici (R11 le refuse) ; par prudence, il ne produit aucune action.
 */
function actionsDe(l: Lecteur, propriete = 'actions'): { actions?: ElementWeb['actions'] } {
  const source = l.texte(propriete);
  if (source.trim() === '') return {};
  try {
    const actions = analyserActions(source);
    return actions.length === 0 ? {} : { actions };
  } catch {
    return {};
  }
}
/** Cellules d'une ligne de tableau : séparées par « ; ». */
const cellules = (ligne: string): string[] => ligne.split(';').map((c) => c.trim());

const TAILLES: Readonly<Record<string, string>> = { petit: '0.85rem', moyen: '1rem', grand: '1.6rem' };
const TAILLES_TITRE: Readonly<Record<string, string>> = {
  '1': '2rem',
  '2': '1.6rem',
  '3': '1.35rem',
  '4': '1.15rem',
  '5': '1rem',
  '6': '0.9rem',
};
const ALIGNEMENT_TEXTE: Readonly<Record<string, string>> = { gauche: 'left', centre: 'center', droite: 'right', justifie: 'justify' };

/** Phase 15 : chaque police proposée, avec ses polices de secours (présentes sur tous les systèmes). */
const PILES_POLICES: Readonly<Record<string, string>> = {
  Arial: 'Arial, Helvetica, sans-serif',
  Verdana: 'Verdana, Geneva, sans-serif',
  'Trebuchet MS': "'Trebuchet MS', Tahoma, sans-serif",
  Georgia: "Georgia, 'Times New Roman', serif",
  'Times New Roman': "'Times New Roman', Times, serif",
  'Courier New': "'Courier New', Courier, monospace",
  Monospace: 'ui-monospace, Menlo, Consolas, monospace',
  Manuscrite: "'Comic Sans MS', 'Segoe Print', cursive",
};
const CASSES: Readonly<Record<string, string>> = { majuscules: 'uppercase', minuscules: 'lowercase', 'capitales initiales': 'capitalize' };
const ALIGNEMENT: Readonly<Record<string, string>> = { debut: 'flex-start', centre: 'center', fin: 'flex-end', etirer: 'stretch' };
const JUSTIFICATION: Readonly<Record<string, string>> = {
  debut: 'flex-start',
  centre: 'center',
  fin: 'flex-end',
  espace: 'space-between',
};
const GENRES_SAISIE: Readonly<Record<string, string>> = {
  texte: 'text',
  email: 'email',
  motDePasse: 'password',
  nombre: 'number',
  date: 'date',
  telephone: 'tel',
};

// --- Morceaux de style partagés ---------------------------------------------

/** Bordure et arrondi des conteneurs. (Le fond est une propriété COMMUNE depuis la phase 10.) */
function decor(l: Lecteur): StyleWeb {
  const arrondi = l.nombre('arrondi');
  return {
    ...(l.booleen('bordure') ? { border: '1px solid #d8dce3' } : {}),
    ...(arrondi > 0 ? { borderRadius: px(arrondi) } : {}),
  };
}

/** Style commun des zones de saisie (input, textarea, select). */
const STYLE_SAISIE: StyleWeb = {
  padding: '6px 10px',
  border: '1px solid #c9ced6',
  borderRadius: '6px',
  fontFamily: 'inherit',
  fontSize: '1rem',
  lineHeight: '1.4',
  color: '#1d2129',
  backgroundColor: '#ffffff',
};

/** Un champ de formulaire : une étiquette qui contient son texte puis la zone de saisie. */
function champ(l: Lecteur, saisie: ElementWeb, suffixe = ''): ElementWeb {
  return {
    balise: 'label',
    style: {
      display: 'flex',
      flexDirection: 'column',
      gap: '4px',
      margin: px(l.nombre('marge')),
      fontSize: '0.9rem',
      color: '#1d2129',
      ...(l.booleen('pleineLargeur') ? { width: '100%' } : {}),
    },
    interne: [{ balise: 'span', style: { fontWeight: '600' }, texte: `${l.texte('libelle')}${suffixe}` }, saisie],
  };
}

/** Une option cochée ou choisie au départ. */
const cochee = (option: string, l: Lecteur): boolean => option === l.texte('selection');

type Regle = (l: Lecteur) => ElementWeb;

const regles: Readonly<Record<string, Regle>> = {
  // ======================= Conteneurs =======================
  Conteneur: (l) => ({
    balise: 'div',
    style: {
      display: 'flex',
      flexDirection: l.texte('direction') === 'ligne' ? 'row' : 'column',
      gap: px(l.nombre('espacement')),
      alignItems: ALIGNEMENT[l.texte('alignement')] ?? 'flex-start',
      justifyContent: JUSTIFICATION[l.texte('justification')] ?? 'flex-start',
      padding: px(l.nombre('margeInterne')),
      margin: px(l.nombre('marge')),
      ...decor(l),
    },
  }),

  // Phase 8 : l'application contient ses pages. Le canevas et les générateurs
  // affichent UNE page à la fois ; cette règle ne sert que si l'on rend tout le document.
  Application: () => ({ balise: 'div', style: { display: 'flex', flexDirection: 'column', gap: '24px' } }),

  // Une page place ses enfants librement, comme une Zone libre.
  Page: (l) => {
    // Phase 21 : « au chargement » : les actions exécutées quand la page s'affiche.
    const { actions } = actionsDe(l, 'auChargement');
    return {
      balise: 'div',
      style: { position: 'relative', ...decor(l) }, // hauteur : propriété commune (hauteur minimale)
      ...(actions === undefined ? {} : { auChargement: actions }),
    };
  },

  ZoneLibre: (l) => ({
    balise: 'div',
    style: {
      position: 'relative', // hauteur : propriété commune (hauteur minimale, 480 par défaut)
      margin: px(l.nombre('marge')),
      ...decor(l),
    },
  }),

  Grille: (l) => ({
    balise: 'div',
    style: {
      display: 'grid',
      gridTemplateColumns: `repeat(${Math.max(1, Math.trunc(l.nombre('colonnes')))}, minmax(0, 1fr))`,
      gap: px(l.nombre('espacement')),
      padding: px(l.nombre('margeInterne')),
      margin: px(l.nombre('marge')),
      ...decor(l),
    },
  }),

  Section: (l) => {
    const titre = l.texte('titre');
    return {
      balise: 'section',
      style: {
        display: 'flex',
        flexDirection: 'column',
        gap: px(l.nombre('espacement')),
        padding: px(l.nombre('margeInterne')),
        margin: px(l.nombre('marge')),
        ...decor(l),
      },
      ...(titre === ''
        ? {}
        : { interne: [{ balise: 'h2', style: { margin: '0px', fontSize: '1.35rem', fontWeight: '700', lineHeight: '1.25' }, texte: titre }] }),
    };
  },

  Espace: (l) => ({ balise: 'div', style: { flex: `0 0 ${px(l.nombre('taille'))}` } }),

  // ======================= Typographie =======================
  Texte: (l) => ({
    balise: 'p',
    // Phase 15 : un texte avec des passages mis en forme devient une suite d'éléments ;
    // sans marqueur, il reste un simple texte (le code généré ne change pas).
    // Phase 18 : un passage (ou le texte entier) peut contenir des liaisons {{ … }}.
    ...(estTexteRiche(l.texte('contenu')) ? { interne: analyserTexteRiche(l.texte('contenu')).map(elementDePassage) } : texteOuLiaisons(l.texte('contenu'))),
    style: {
      margin: px(l.nombre('marge')),
      fontSize: TAILLES[l.texte('taille')] ?? '1rem',
      fontWeight: l.booleen('gras') ? '700' : '400',
      color: l.couleur(l.texte('couleur')),
      textAlign: ALIGNEMENT_TEXTE[l.texte('alignementTexte')] ?? 'left',
      whiteSpace: 'pre-line', // phase 15 : un retour à la ligne tapé dans le texte est gardé
    },
  }),

  Titre: (l) => {
    const niveau = TAILLES_TITRE[l.texte('niveau')] === undefined ? '2' : l.texte('niveau');
    return {
      balise: `h${niveau}` as ElementWeb['balise'],
      ...texteOuLiaisons(l.texte('contenu')),
      style: {
        margin: px(l.nombre('marge')),
        fontSize: TAILLES_TITRE[niveau] ?? '1.6rem',
        fontWeight: '700',
        lineHeight: '1.25',
        color: l.couleur(l.texte('couleur')),
        textAlign: ALIGNEMENT_TEXTE[l.texte('alignementTexte')] ?? 'left',
      },
    };
  },

  Lien: (l) => {
    // Phase 8 : un lien vers une PAGE de l'application est une adresse interne « #/contact »
    // (elle fonctionne sans JavaScript, et le bouton « précédent » du navigateur la suit).
    const page = l.cheminVise('versPage');
    return {
      balise: 'a',
      ...texteOuLiaisons(l.texte('texte')),
      ...(page === undefined ? {} : { navigation: page }),
      attributs:
        page !== undefined
          ? { href: `#${page}` }
          : {
              href: l.texte('adresse'),
              ...(l.booleen('nouvelOnglet') ? { target: '_blank', rel: 'noopener noreferrer' } : {}),
            },
      style: {
        margin: px(l.nombre('marge')),
        fontSize: '1rem',
        color: l.couleur(l.texte('couleur')),
        cursor: 'pointer', // soulignement : mise en forme du texte (phase 15)
      },
    };
  },

  // ======================= Formulaires =======================
  ChampTexte: (l) => {
    const attributs: Record<string, string | true> = { type: GENRES_SAISIE[l.texte('genre')] ?? 'text' };
    if (l.texte('indication') !== '') attributs['placeholder'] = l.texte('indication');
    // Phase 19 : relié à une variable, le champ montre SA valeur (pas de valeur de départ).
    if (l.texte('valeur') !== '' && l.texte('lieA') === '') attributs['value'] = l.texte('valeur');
    if (l.booleen('requis')) attributs['required'] = true;
    return champ(
      l,
      { balise: 'input', style: STYLE_SAISIE, attributs, ...(l.booleen('desactive') ? { desactive: true } : {}), ...lie(l, l.texte('genre') === 'nombre' ? 'nombre' : 'texte') },
      l.booleen('requis') ? ' *' : '',
    );
  },

  ZoneTexte: (l) =>
    champ(l, {
      balise: 'textarea',
      style: { ...STYLE_SAISIE, resize: 'vertical' },
      attributs: { rows: Math.trunc(l.nombre('lignes')), ...(l.texte('indication') === '' ? {} : { placeholder: l.texte('indication') }) },
      // Le contenu de départ est le TEXTE du textarea (React l'écrira defaultValue, D87).
      ...(l.texte('valeur') === '' || l.texte('lieA') !== '' ? {} : { texte: l.texte('valeur') }),
      ...(l.booleen('desactive') ? { desactive: true } : {}),
      ...lie(l, 'texte'),
    }),

  CaseACocher: (l) => {
    const caseACocher: ElementWeb = {
      balise: 'input',
      style: { margin: '0px', width: '16px', height: '16px' },
      attributs: { type: 'checkbox', ...(l.booleen('coche') && l.texte('lieA') === '' ? { checked: true as const } : {}) },
      ...(l.booleen('desactive') ? { desactive: true } : {}),
      ...lie(l, 'case'),
    };
    const texte: ElementWeb = { balise: 'span', style: {}, texte: l.texte('libelle') };
    return {
      balise: 'label',
      style: { display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '8px', margin: px(l.nombre('marge')), fontSize: '1rem' },
      interne: [caseACocher, texte],
    };
  },

  GroupeRadio: (l) => ({
    balise: 'fieldset',
    style: {
      display: 'flex',
      flexDirection: l.texte('direction') === 'ligne' ? 'row' : 'column',
      gap: l.texte('direction') === 'ligne' ? '16px' : '6px',
      border: 'none',
      padding: '0px',
      margin: px(l.nombre('marge')),
      fontSize: '1rem',
    },
    interne: [
      { balise: 'legend', style: { padding: '0px', marginBottom: '6px', fontSize: '0.9rem', fontWeight: '600' }, texte: l.texte('libelle') },
      ...l.lignes('options').map(
        (option): ElementWeb => ({
          balise: 'label',
          style: { display: 'flex', alignItems: 'center', gap: '6px' },
          interne: [
            {
              balise: 'input',
              style: { margin: '0px' },
              // Le nom regroupe les boutons : un seul choisi à la fois. L'identifiant du nœud le rend unique.
              attributs: { type: 'radio', name: `groupe-${l.id}`, value: option, ...(cochee(option, l) && l.texte('lieA') === '' ? { checked: true as const } : {}) },
              ...(l.booleen('desactive') ? { desactive: true } : {}),
              ...lie(l, 'radio', option),
            },
            { balise: 'span', style: {}, texte: option },
          ],
        }),
      ),
    ],
  }),

  ListeDeroulante: (l) =>
    champ(l, {
      balise: 'select',
      style: STYLE_SAISIE,
      ...(l.booleen('desactive') ? { desactive: true } : {}),
      ...lie(l, 'liste'),
      interne: l.lignes('options').map(
        (option): ElementWeb => ({
          balise: 'option',
          style: {},
          texte: option,
          attributs: { value: option, ...(cochee(option, l) && l.texte('lieA') === '' ? { selected: true as const } : {}) },
        }),
      ),
    }),

  // ======================= Actions =======================
  Bouton: (l) => {
    const c = l.couleur(l.texte('couleur'));
    const plein = l.texte('variante') !== 'secondaire';
    const desactive = l.booleen('desactive');
    const page = l.cheminVise('versPage');
    return {
      balise: 'button',
      ...texteOuLiaisons(l.texte('libelle')),
      desactive,
      ...actionsDe(l),
      ...(page === undefined ? {} : { navigation: page }),
      style: {
        margin: px(l.nombre('marge')),
        padding: '6px 14px',
        fontFamily: 'inherit',
        fontSize: '1rem',
        lineHeight: '1.4',
        color: plein ? '#ffffff' : c,
        backgroundColor: plein ? c : '#ffffff',
        border: `1px solid ${c}`,
        borderRadius: '6px',
        cursor: desactive ? 'not-allowed' : 'pointer',
        ...(desactive ? { opacity: '0.45' } : {}),
        ...(l.booleen('pleineLargeur') ? { width: '100%' } : {}),
      },
    };
  },

  Icone: (l) => {
    const taille = l.nombre('taille');
    const description = l.texte('description');
    return {
      // Un <span> porte l'icône : il peut être sélectionné et glissé (un <svg> ne le peut pas partout).
      balise: 'span',
      style: { display: 'inline-flex', lineHeight: '0', color: l.couleur(l.texte('couleur')), margin: px(l.nombre('marge')) },
      ...(description === '' ? {} : { attributs: { role: 'img', 'aria-label': description } }),
      interne: [
        {
          balise: 'svg',
          style: {},
          attributs: {
            viewBox: '0 0 24 24',
            width: taille,
            height: taille,
            fill: 'none',
            stroke: 'currentColor',
            'stroke-width': 2,
            'stroke-linecap': 'round',
            'stroke-linejoin': 'round',
            'aria-hidden': 'true',
          },
          interne: [{ balise: 'path', style: {}, attributs: { d: ICONES_SVG[l.texte('icone')] ?? ICONES_SVG['etoile'] ?? '' } }],
        },
      ],
    };
  },

  // ======================= Affichage de données =======================
  Image: (l) => {
    // Largeur et hauteur sont COMMUNES (phase 10). Pour une image, 0 a un sens propre :
    // largeur 0 = toute la place, hauteur 0 = automatique (proportions gardées).
    // Phase 13 : un CADRE (qui coupe ce qui dépasse) contient l'image ; le cadrage
    // (point visible, zoom) ne modifie pas l'image, seulement ce qu'on en voit.
    const arrondi = l.nombre('arrondi');
    const point = `${l.nombre('cadrageX')}% ${l.nombre('cadrageY')}%`;
    const zoom = l.nombre('zoom');
    return {
      balise: 'div',
      style: {
        display: 'block',
        ...(l.nombre('largeur') > 0 ? {} : { width: '100%' }),
        maxWidth: '100%',
        overflow: 'hidden',
        margin: px(l.nombre('marge')),
        ...(arrondi > 0 ? { borderRadius: px(arrondi) } : {}),
      },
      interne: [
        {
          balise: 'img',
          attributs: { src: l.texte('source'), alt: l.texte('description') },
          style: {
            display: 'block',
            width: '100%',
            height: l.nombre('hauteur') > 0 ? '100%' : 'auto',
            objectFit: l.texte('ajustement') === 'contenir' ? 'contain' : 'cover',
            objectPosition: point,
            ...(zoom > 100 ? { transform: `scale(${zoom / 100})`, transformOrigin: point } : {}),
          },
        },
      ],
    };
  },

  Liste: (l) => ({
    balise: l.booleen('numerotee') ? 'ol' : 'ul',
    style: { margin: px(l.nombre('marge')), padding: '0px 0px 0px 24px' },
    // Chaque enfant du modèle est placé dans un <li> (élément d'enveloppe, D86).
    enveloppe: { balise: 'li', style: { marginBottom: px(l.nombre('espacement')) } },
  }),

  Tableau: (l) => {
    const entetes = cellules(l.texte('entetes'));
    const cellule = { padding: '8px 12px', textAlign: 'left', borderBottom: '1px solid #e5e7eb' };
    return {
      balise: 'table',
      style: {
        borderCollapse: 'collapse',
        margin: px(l.nombre('marge')),
        fontSize: '0.95rem',
        ...(l.booleen('pleineLargeur') ? { width: '100%' } : {}),
      },
      interne: [
        {
          balise: 'thead',
          style: {},
          interne: [
            {
              balise: 'tr',
              style: { backgroundColor: '#f4f5f7' },
              interne: entetes.map((t): ElementWeb => ({
                balise: 'th',
                style: { ...cellule, fontWeight: '600', borderBottom: '2px solid #d8dce3' },
                ...(t === '' ? {} : { texte: t }),
              })),
            },
          ],
        },
        // Phase 20 : avec des DONNÉES (une liste d'objets), le corps est UNE ligne modèle,
        // répétée ; chaque cellule lit le champ de son en-tête, et la rayure suit l'index.
        l.texte('donnees').trim() !== ''
          ? {
              balise: 'tbody',
              style: {},
              repeter: l.texte('donnees').trim(),
              interne: [
                {
                  balise: 'tr',
                  style: { backgroundColor: '#ffffff' },
                  ...(l.booleen('rayures') ? { styleSi: [{ condition: 'index % 2 == 1', style: { backgroundColor: '#f9fafb' } }] } : {}),
                  interne: entetes.map((t): ElementWeb => ({ balise: 'td', style: cellule, texteLie: [{ expression: `element[${JSON.stringify(t)}]` }] })),
                },
              ],
            }
          : {
          balise: 'tbody',
          style: {},
          interne: l.lignes('lignes').map((ligne, i): ElementWeb => {
            const valeurs = cellules(ligne);
            return {
              balise: 'tr',
              style: { backgroundColor: l.booleen('rayures') && i % 2 === 1 ? '#f9fafb' : '#ffffff' },
              // Autant de cellules que d'en-têtes : une ligne trop courte est complétée.
              interne: entetes.map((_, j): ElementWeb => {
                const t = valeurs[j] ?? '';
                return { balise: 'td', style: cellule, ...(t === '' ? {} : { texte: t }) };
              }),
            };
          }),
        },
      ],
    };
  },

  Carte: (l) => {
    const titre = l.texte('titre');
    return {
      balise: 'article',
      style: {
        display: 'flex',
        flexDirection: 'column',
        gap: px(l.nombre('espacement')),
        padding: px(l.nombre('margeInterne')),
        margin: px(l.nombre('marge')),
        border: '1px solid #e5e7eb',
        ...(l.nombre('arrondi') > 0 ? { borderRadius: px(l.nombre('arrondi')) } : {}),
        ...(l.booleen('ombre') ? { boxShadow: '0 2px 8px rgba(16, 24, 40, 0.08)' } : {}),
      },
      ...(titre === ''
        ? {}
        : { interne: [{ balise: 'h3', style: { margin: '0px', fontSize: '1.15rem', fontWeight: '700', lineHeight: '1.25' }, texte: titre }] }),
    };
  },

  Badge: (l) => {
    const c = l.couleur(l.texte('couleur'));
    const plein = l.texte('variante') !== 'contour';
    return {
      balise: 'span',
      ...texteOuLiaisons(l.texte('texte')),
      style: {
        display: 'inline-block',
        alignSelf: 'flex-start',
        padding: '2px 10px',
        margin: px(l.nombre('marge')),
        borderRadius: '999px',
        fontSize: '0.8rem',
        fontWeight: '600',
        lineHeight: '1.6',
        color: plein ? '#ffffff' : c,
        backgroundColor: plein ? c : '#ffffff',
        border: `1px solid ${c}`,
      },
    };
  },

  Avatar: (l) => {
    const taille = l.nombre('taille');
    const image = l.texte('image');
    return {
      balise: 'div',
      style: {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: '0',
        width: px(taille),
        height: px(taille),
        margin: px(l.nombre('marge')),
        borderRadius: '50%',
        overflow: 'hidden',
        backgroundColor: l.couleur(l.texte('couleur')),
        color: '#ffffff',
        fontSize: px(Math.round(taille * 0.4)),
        fontWeight: '600',
      },
      ...(image === ''
        ? { texte: l.texte('initiales') }
        : {
            interne: [
              {
                balise: 'img',
                style: { width: '100%', height: '100%', objectFit: 'cover' },
                attributs: { src: image, alt: l.texte('initiales') },
              },
            ],
          }),
    };
  },

  // ======================= Fenêtres et onglets (phase 19) =======================
  Modale: (l): ElementWeb => {
    // Une fenêtre FIXE au centre de l'écran ; l'ombre immense fait le voile sur la page.
    // Visible quand sa variable d'ouverture est vraie ; « ✕ » la remet à faux.
    const ouverture = l.texte('ouverture');
    return {
      balise: 'div',
      ...(ouverture === '' ? {} : { visibleSi: ouverture }),
      attributs: { role: 'dialog', 'aria-modal': 'true' },
      style: {
        position: 'fixed',
        top: '50%',
        left: '50%',
        transform: 'translate(-50%, -50%)',
        zIndex: '900',
        display: 'flex',
        flexDirection: 'column',
        gap: px(l.nombre('espacement')),
        padding: px(l.nombre('margeInterne')),
        borderRadius: '12px',
        maxWidth: 'calc(100vw - 32px)',
        boxShadow: '0 0 0 100vmax rgba(0, 0, 0, 0.45), 0 12px 32px rgba(0, 0, 0, 0.3)',
      },
      interne: [
        {
          balise: 'div',
          style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' },
          interne: [
            { balise: 'h2', style: { margin: '0px', fontSize: '1.25rem', fontWeight: '700' }, ...texteOuLiaisons(l.texte('titre')) },
            ...(ouverture === ''
              ? []
              : [
                  {
                    balise: 'button' as const,
                    attributs: { 'aria-label': 'Fermer' },
                    texte: '✕',
                    actions: [{ type: 'definir' as const, variable: ouverture, expression: 'faux' }],
                    style: { border: 'none', background: 'none', fontSize: '1.1rem', cursor: 'pointer', padding: '4px 8px', fontFamily: 'inherit' },
                  },
                ]),
          ],
        },
      ],
    };
  },

  Onglets: (l): ElementWeb => {
    // La barre d'onglets ; l'enfant n° i est le contenu de l'onglet n° i. Reliés à une
    // variable : un clic la change, l'onglet actif est souligné, et seul son contenu s'affiche.
    const onglets = l.lignes('onglets');
    const variable = l.texte('variable');
    const c = l.couleur(l.texte('couleur'));
    const actif: StyleWeb = { color: c, borderBottomColor: c, fontWeight: '600' };
    const estActif = (o: string) => `${variable} == ${JSON.stringify(o)}`;
    return {
      balise: 'div',
      style: { display: 'flex', flexDirection: 'column', gap: '12px', margin: px(l.nombre('marge')) },
      interne: [
        {
          balise: 'div',
          attributs: { role: 'tablist' },
          style: { display: 'flex', gap: '4px', borderBottom: '2px solid #e5e7eb' },
          interne: onglets.map(
            (o, i): ElementWeb => ({
              balise: 'button',
              attributs: { role: 'tab' },
              texte: o,
              style: {
                padding: '8px 14px',
                border: 'none',
                borderBottom: '2px solid transparent',
                marginBottom: '-2px',
                background: 'none',
                fontFamily: 'inherit',
                fontSize: '1rem',
                color: '#6b7280',
                cursor: 'pointer',
                // Sans variable, le premier onglet est actif (et le reste affiché : rien ne change).
                ...(variable === '' && i === 0 ? actif : {}),
              },
              ...(variable === '' ? {} : { actions: [{ type: 'definir', variable, expression: JSON.stringify(o) }], styleSi: [{ condition: estActif(o), style: actif }] }),
            }),
          ),
        },
      ],
      ...(variable === '' ? {} : { visibiliteEnfants: onglets.map(estActif) }),
    };
  },

  // ======================= Formes (phase 16) =======================
  Forme: (l) => {
    // Deux éléments : le CADRE (taille, contour, ombre, rotation, opacité) et, dedans,
    // la FORME découpée par `clip-path`. Le contour est dessiné par des ombres sans flou
    // (`drop-shadow`) sur le cadre : elles suivent la forme découpée (la rotation, commune
    // depuis la phase 17, est elle aussi sur le cadre). Sur l'élément
    // découpé lui-même, elles seraient coupées avec lui.
    const c1 = l.couleur(l.texte('couleur'));
    const c2 = l.couleur(l.texte('couleur2'));
    const angle = l.nombre('angleDegrade');
    const remplissage: StyleWeb =
      l.texte('remplissage') === 'dégradé linéaire'
        ? { backgroundImage: `linear-gradient(${angle}deg, ${c1}, ${c2})` }
        : l.texte('remplissage') === 'dégradé radial'
          ? { backgroundImage: `radial-gradient(circle, ${c1}, ${c2})` }
          : l.texte('remplissage') === 'dégradé conique'
            ? { backgroundImage: `conic-gradient(from ${angle}deg, ${c1}, ${c2}, ${c1})` }
            : { backgroundColor: c1 };
    const t = l.nombre('contour');
    const cc = l.couleur(l.texte('couleurContour'));
    const filtres = [
      ...(t > 0 ? [`${t}px 0 0`, `-${t}px 0 0`, `0 ${t}px 0`, `0 -${t}px 0`].map((d) => `drop-shadow(${d} ${cc})`) : []),
      ...(l.booleen('ombre') ? ['drop-shadow(0 6px 8px rgba(0, 0, 0, 0.35))'] : []),
    ];
    const opacite = l.nombre('opacite');
    const dessin = dessinDeForme(l.texte('forme'));
    const texte = l.texte('texte');
    return {
      balise: 'div',
      style: {
        display: 'block',
        // Une forme de largeur choisie garde ses PROPORTIONS : dans une ligne trop étroite,
        // elle ne se laisse pas comprimer (un cercle resterait sinon une ellipse).
        ...(l.nombre('largeur') > 0 ? { flexShrink: '0' } : { width: '100%' }),
        margin: px(l.nombre('marge')),
        color: '#ffffff', // le texte dans la forme ; « Couleur du texte » le remplace
        ...(filtres.length > 0 ? { filter: filtres.join(' ') } : {}),
        ...(opacite < 100 ? { opacity: String(opacite / 100) } : {}),
      },
      interne: [
        {
          balise: 'div',
          style: {
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: '100%',
            height: '100%',
            minHeight: '24px',
            padding: '8px',
            textAlign: 'center',
            ...remplissage,
            ...(dessin === 'none' ? {} : { clipPath: dessin }),
          },
          ...(texte === '' ? {} : texteOuLiaisons(texte)),
        },
      ],
    };
  },

  // ======================= Structure =======================
  Separateur: (l) => ({
    balise: 'hr',
    style: {
      alignSelf: 'stretch',
      width: '100%',
      border: 'none',
      borderTop: `${px(l.nombre('epaisseur'))} solid ${l.couleur(l.texte('couleur'))}`,
      margin: `${px(l.nombre('marge'))} 0px`,
    },
  }),

  BarreProgression: (l) => {
    const valeur = Math.min(100, Math.max(0, l.nombre('valeur')));
    const attributs: Attributs = {
      role: 'progressbar',
      'aria-valuenow': valeur,
      'aria-valuemin': 0,
      'aria-valuemax': 100,
      ...(l.texte('description') === '' ? {} : { 'aria-label': l.texte('description') }),
    };
    return {
      balise: 'div',
      attributs,
      style: {
        alignSelf: 'stretch',
        width: '100%', // l'épaisseur est la hauteur COMMUNE (8 px par défaut)
        margin: px(l.nombre('marge')),
        overflow: 'hidden',
        borderRadius: '999px',
        backgroundColor: '#e5e7eb',
      },
      interne: [
        { balise: 'div', style: { width: `${valeur}%`, height: '100%', borderRadius: '999px', backgroundColor: l.couleur(l.texte('couleur')) } },
      ],
    };
  },
};

/**
 * Règles de PLACEMENT : comment un parent place chacun de ses enfants, à partir
 * des propriétés qu'il leur ATTACHE (phase 5). La Zone libre lit x et y.
 */
/**
 * Position d'un enfant : propriétés attachées x, y. (Sa taille est commune depuis la phase 10.)
 * Phase 12 : placé à x, un élément « pleine largeur » va jusqu'au bord DROIT du parent,
 * et non 100 % à partir de x (il déborderait de x pixels).
 */
const placementLibre = (enfant: Lecteur, style: StyleWeb): StyleWeb => {
  const x = enfant.nombre('x');
  return {
    position: 'absolute',
    left: px(x),
    top: px(enfant.nombre('y')),
    ...(style['width'] === '100%' && x !== 0 ? { width: `calc(100% - ${px(x)})` } : {}),
  };
};

/**
 * Phase 10 : le style des propriétés COMMUNES, le même pour tous les composants,
 * appliqué APRÈS la règle (une largeur choisie l'emporte sur « pleine largeur »).
 * 0 = taille naturelle ; pour un conteneur, la hauteur est une hauteur MINIMALE.
 */
/**
 * Phase 15 : la MISE EN FORME DU TEXTE, pour les composants qui la déclarent (police dans
 * le catalogue). Appliquée après la règle : une valeur neutre (police « défaut », taille 0…)
 * n'écrit rien et laisse le style du composant. Le gras garde le poids du composant
 * (600 d'un badge) ; sans gras, le poids est normal. Seul ce qui CHANGE le rendu est écrit.
 */
function styleTypographie(l: Lecteur, regle: ElementWeb): StyleWeb {
  const police = PILES_POLICES[l.texte('police')];
  const taille = l.nombre('tailleTexte');
  const couleur = l.texte('couleurTexte');
  const interligne = l.nombre('interligne');
  const espacement = l.nombre('espacementLettres');
  const casse = CASSES[l.texte('casse')];
  const poids = Number(regle.style['fontWeight'] ?? '400');
  const gras = l.booleen('gras');
  const decorations = [l.booleen('souligne') ? 'underline' : '', l.booleen('barre') ? 'line-through' : ''].filter((d) => d !== '');
  return {
    ...(police === undefined ? {} : { fontFamily: police }),
    ...(taille > 0 ? { fontSize: px(taille) } : {}),
    ...(gras && poids < 600 ? { fontWeight: '700' } : !gras && poids >= 600 ? { fontWeight: '400' } : {}),
    ...(l.booleen('italique') ? { fontStyle: 'italic' } : {}),
    // Un lien est souligné par le navigateur : « non souligné » doit être écrit.
    ...(decorations.length > 0 ? { textDecorationLine: decorations.join(' ') } : regle.balise === 'a' ? { textDecorationLine: 'none' } : {}),
    ...(couleur !== '' && couleur !== 'aucun' ? { color: l.couleur(couleur) } : {}),
    ...(interligne > 0 ? { lineHeight: String(interligne / 100) } : {}),
    ...(espacement !== 0 ? { letterSpacing: px(espacement) } : {}),
    ...(casse === undefined ? {} : { textTransform: casse }),
  };
}

function styleCommun(l: Lecteur, conteneur: boolean): StyleWeb {
  const largeur = l.nombre('largeur');
  const hauteur = l.nombre('hauteur');
  const fond = l.texte('fond');
  const rotation = l.nombre('rotation');
  return {
    ...(largeur > 0 ? { width: px(largeur) } : {}),
    ...(hauteur > 0 ? (conteneur ? { minHeight: px(hauteur) } : { height: px(hauteur) }) : {}),
    ...(fond !== '' && fond !== 'aucun' ? { backgroundColor: l.couleur(fond) } : {}),
    // Phase 17 : une rotation autour du CENTRE (le défaut du navigateur) ; la place occupée
    // dans la mise en page ne change pas, comme dans les outils de dessin.
    ...(rotation !== 0 ? { transform: `rotate(${rotation}deg)` } : {}),
  };
}

const placements: Readonly<Record<string, (enfant: Lecteur, style: StyleWeb) => StyleWeb>> = {
  ZoneLibre: placementLibre,
  Page: placementLibre, // phase 8
};

/** Vrai si une règle de rendu web existe pour ce composant. */
export function aUneRegle(composant: string): boolean {
  return Object.hasOwn(regles, composant);
}

/**
 * Traduit UN nœud en élément web, ou `null` si aucune règle n'existe pour son composant.
 * `composantParent` permet d'appliquer le placement décidé par le parent.
 */
export function decrireNoeud(noeud: Noeud, catalogue: Catalogue, composantParent?: string, contexte: ContexteRendu = {}): ElementWeb | null {
  const regle = Object.hasOwn(regles, noeud.composant) ? regles[noeud.composant] : undefined;
  if (regle === undefined) return null;
  const lecteur = new Lecteur(noeud, catalogue, composantParent, contexte);
  const element = regle(lecteur);
  const conteneur = catalogue.trouver(noeud.composant)?.accepteEnfants === true;
  const placer = composantParent !== undefined && Object.hasOwn(placements, composantParent) ? placements[composantParent] : undefined;
  const typographie = catalogue.trouverPropriete(noeud.composant, 'police') === undefined ? {} : styleTypographie(lecteur, element);
  const style = { ...element.style, ...typographie, ...styleCommun(lecteur, conteneur) };
  // Phase 19 : la condition COMMUNE « visible si », réunie à celle de la règle (une modale).
  const visibleSi = etConditions(element.visibleSi, lecteur.texte('visibleSi').trim() || undefined);
  // Phase 20 : « répéter pour » (commun aux conteneurs qui le déclarent).
  const repeter = lecteur.texte('repeterPour').trim();
  const avecCondition = { ...element, ...(visibleSi === undefined ? {} : { visibleSi }), ...(repeter === '' ? {} : { repeter }) };
  // Un élément FIXE (une modale) n'est pas placé par son parent : il est au-dessus de tout.
  const place = placer === undefined || style['position'] === 'fixed' ? {} : placer(lecteur, style);
  return { ...avecCondition, style: { ...style, ...place } };
}
