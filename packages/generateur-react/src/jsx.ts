// Écriture du JSX à partir de l'arbre web (transformation modèle → texte, M2T).
// Parcours récursif : chaque nœud produit ses lignes, puis celles de ses enfants.
//
// Phase 5 : attributs HTML (traduits pour React par `attributsReact`), sous-éléments
// internes (étiquette + champ, cellules d'un tableau…) et enveloppe des enfants (<li>).
import { actionsJs, BALISES_VIDES, expressionJs, partieJs } from '@plateforme/rendu-web';
import type { ElementWeb, NoeudWeb, StyleWeb } from '@plateforme/rendu-web';

const INDENTATION = '  ';
/** Au-delà, une balise ouvrante est écrite sur plusieurs lignes (comme Prettier). */
const LARGEUR_MAX = 100;

/** Chaîne JavaScript entre apostrophes, échappée. */
export function chaineJs(valeur: string): string {
  return `'${valeur.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n')}'`;
}

/**
 * Texte d'un élément JSX. Écrit tel quel s'il est sans danger ; sinon sous forme
 * d'expression {"…"} : les caractères { } < > & seraient interprétés par JSX, et
 * les espaces en début ou en fin seraient supprimés.
 */
export function texteJsx(texte: string): string {
  const sansDanger = /^[^{}<>&\n\r]*$/.test(texte) && texte.trim() === texte && texte !== '';
  return sansDanger ? texte : `{${JSON.stringify(texte)}}`;
}

/** Un attribut pour React : nom React, valeur (true = attribut booléen sans valeur). */
export type AttributReact = readonly [nom: string, valeur: string | number | true];

/** Noms HTML → noms React, pour les cas qui ne suivent pas la règle générale. */
const NOMS_REACT: Readonly<Record<string, string>> = { class: 'className', for: 'htmlFor', readonly: 'readOnly' };

/**
 * Les attributs d'un élément, traduits pour React (D87). Utilisé par ce générateur
 * ET par le canevas de l'éditeur, pour qu'ils écrivent exactement la même chose :
 * - `value` d'un champ → `defaultValue`, `checked` → `defaultChecked` : React
 *   n'accepte `value` / `checked` que s'ils sont contrôlés par un état ;
 * - l'option `selected` devient `defaultValue` sur le <select> ;
 * - le texte d'un <textarea> devient `defaultValue` ;
 * - `stroke-width` → `strokeWidth` (sauf `aria-*` et `data-*`).
 */
export function attributsReact(e: ElementWeb): AttributReact[] {
  const liste: AttributReact[] = [];
  if (e.balise === 'button') liste.push(['type', 'button']);
  if (e.desactive === true) liste.push(['disabled', true]);
  for (const [nom, valeur] of Object.entries(e.attributs ?? {})) {
    if (nom === 'selected') continue;
    if (nom === 'value' && (e.balise === 'input' || e.balise === 'textarea' || e.balise === 'select')) liste.push(['defaultValue', valeur]);
    else if (nom === 'checked') liste.push(['defaultChecked', valeur]);
    else if (NOMS_REACT[nom] !== undefined) liste.push([NOMS_REACT[nom], valeur]);
    else if (nom.includes('-') && !nom.startsWith('aria-') && !nom.startsWith('data-')) {
      liste.push([nom.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase()), valeur]);
    } else liste.push([nom, valeur]);
  }
  if (e.balise === 'select') {
    const choisie = e.interne?.find((o) => o.attributs?.['selected'] === true);
    const valeur = choisie?.attributs?.['value'];
    if (valeur !== undefined) liste.push(['defaultValue', valeur]);
  }
  if (e.balise === 'textarea' && e.texte !== undefined) liste.push(['defaultValue', e.texte]);
  return liste;
}

/** Le texte affiché DANS l'élément pour React (celui d'un <textarea> est passé en defaultValue). */
export function texteReact(e: ElementWeb): string | undefined {
  return e.balise === 'textarea' ? undefined : e.texte;
}

/** Un attribut écrit en JSX. Une chaîne avec " ou & passe en expression : JSX décoderait &amp;. */
function attributJsx([nom, valeur]: AttributReact): string {
  if (valeur === true) return nom;
  if (typeof valeur === 'number') return `${nom}={${valeur}}`;
  return /["&\n\r]/.test(valeur) ? `${nom}={${chaineJs(valeur)}}` : `${nom}="${valeur}"`;
}

function styleSurUneLigne(style: StyleWeb, conditionnels: readonly string[] = []): string {
  const paires = Object.entries(style).map(([cle, valeur]) => `${cle}: ${chaineJs(valeur)}`);
  return `style={{ ${[...paires, ...conditionnels].join(', ')} }}`;
}

/** Phase 19 : un style CONDITIONNEL, étalé dans l'objet style : `...(cond ? { color: '…' } : {})`. */
function stylesSi(e: ElementWeb): string[] {
  return (e.styleSi ?? []).map((s) => {
    const paires = Object.entries(s.style).map(([cle, valeur]) => `${cle}: ${chaineJs(valeur)}`);
    return `...(${expressionJs(s.condition, 'etat')} ? { ${paires.join(', ')} } : {})`;
  });
}

/**
 * Phase 19 : un champ RELIÉ à une variable est CONTRÔLÉ par l'état : il montre la valeur de
 * la variable, et chaque saisie la change (`L.definir`).
 */
function attributsLies(e: ElementWeb): string[] {
  const c = e.champLie;
  if (c === undefined) return [];
  const v = expressionJs(c.variable, 'etat');
  const nom = JSON.stringify(c.variable);
  switch (c.sorte) {
    case 'case':
      return [`checked={Boolean(${v})}`, `onChange={(ev) => L.definir(${nom}, ev.target.checked)}`];
    case 'radio':
      return [`checked={${v} === ${JSON.stringify(c.valeur ?? '')}}`, `onChange={() => L.definir(${nom}, ${JSON.stringify(c.valeur ?? '')})}`];
    case 'nombre':
      return [`value={L.afficher(${v})}`, `onChange={(ev) => L.definir(${nom}, L.nb(ev.target.value))}`];
    default:
      return [`value={L.afficher(${v})}`, `onChange={(ev) => L.definir(${nom}, ev.target.value)}`];
  }
}

/** Les lignes JSX d'un nœud et de ses descendants, indentées au niveau donné. */
export function lignesJsx(n: NoeudWeb, niveau: number): string[] {
  return lignesElement(n, n.enfants, niveau);
}

/** Les enfants à écrire : les sous-éléments internes, puis ceux du modèle (enveloppés au besoin). */
type Contenu = { readonly element: ElementWeb; readonly enfants: readonly NoeudWeb[] };

function contenus(e: ElementWeb, enfants: readonly NoeudWeb[]): Contenu[] {
  const internes = (e.interne ?? []).map((i): Contenu => ({ element: i, enfants: [] }));
  const modele = enfants.map((enfant): Contenu =>
    e.enveloppe === undefined
      ? { element: enfant, enfants: enfant.enfants }
      : { element: { balise: e.enveloppe.balise, style: e.enveloppe.style }, enfants: [enfant] },
  );
  return [...internes, ...modele];
}

function lignesElement(e: ElementWeb, enfantsModele: readonly NoeudWeb[], niveau: number): string[] {
  const ind = INDENTATION.repeat(niveau);
  // Phase 19 : affichage CONDITIONNEL. `cond ? (…) : null` plutôt que `cond && …`, qui
  // afficherait « 0 » quand la condition vaut 0.
  if (e.visibleSi !== undefined) {
    return [`${ind}{${expressionJs(e.visibleSi, 'etat')} ? (`, ...lignesElement({ ...e, visibleSi: undefined }, enfantsModele, niveau + 1), `${ind}) : null}`];
  }
  const fermeture = `</${e.balise}>`;
  const texte = texteReact(e);
  // Phase 18 : un texte LIÉ s'écrit en parties : le texte fixe, puis {L.afficher(etat.nom)}.
  const contenu =
    e.texteLie !== undefined
      ? e.texteLie.map((p) => ('expression' in p ? `{${partieJs(p, 'etat')}}` : texteJsx(p.texte))).join('')
      : texte === undefined || texte === ''
        ? null
        : texteJsx(texte);
  const sousElements = contenus(e, enfantsModele);
  const sansEnfant = sousElements.length === 0;
  const vide = sansEnfant && contenu === null;
  // Phase 13 : une image du projet (importée sous ce nom), puis les attributs ordinaires.
  const attributs = [...Object.entries(e.ressources ?? {}).map(([nom, variable]) => `${nom}={${variable}}`), ...attributsReact(e).map(attributJsx), ...attributsLies(e)];
  // Phase 8 : au clic, aller à une autre page (un lien, lui, a déjà son adresse « #/… »).
  // Phase 18 : d'abord les ACTIONS (elles lisent l'état le plus récent : L.etatActuel()), puis la page.
  const instructions = [
    ...actionsJs(e.actions ?? [], 'L.etatActuel()'),
    ...(e.navigation !== undefined && e.balise !== 'a' ? [`naviguer(${chaineJs(e.navigation)});`] : []),
  ];
  if (instructions.length === 1) attributs.push(`onClick={() => ${instructions[0]?.slice(0, -1)}}`);
  else if (instructions.length > 1) attributs.push(`onClick={() => { ${instructions.join(' ')} }}`);
  const conditionnels = stylesSi(e);
  const avecStyle = Object.keys(e.style).length > 0 || conditionnels.length > 0;

  // 1. Tentative sur une seule ligne.
  const ouvrante = `<${e.balise}${[...attributs, ...(avecStyle ? [styleSurUneLigne(e.style, conditionnels)] : [])].map((a) => ` ${a}`).join('')}`;
  if (sansEnfant) {
    const ligne = vide ? `${ind}${ouvrante} />` : `${ind}${ouvrante}>${contenu}${fermeture}`;
    if (ligne.length <= LARGEUR_MAX) return [ligne];
  }

  // 2. Balise ouvrante (une ligne si elle tient, sinon un attribut par ligne).
  const lignes: string[] = [];
  if (`${ind}${ouvrante}>`.length <= LARGEUR_MAX) {
    lignes.push(`${ind}${ouvrante}${vide ? ' />' : '>'}`);
  } else {
    const ind2 = ind + INDENTATION;
    lignes.push(`${ind}<${e.balise}`);
    for (const a of attributs) lignes.push(`${ind2}${a}`);
    if (avecStyle) {
      lignes.push(`${ind2}style={{`);
      for (const [cle, valeur] of Object.entries(e.style)) lignes.push(`${ind2}${INDENTATION}${cle}: ${chaineJs(valeur)},`);
      for (const c of conditionnels) lignes.push(`${ind2}${INDENTATION}${c},`);
      lignes.push(`${ind2}}}`);
    }
    lignes.push(vide ? `${ind}/>` : `${ind}>`);
  }
  if (vide || BALISES_VIDES.has(e.balise)) return lignes;

  // 3. Contenu : texte, sous-éléments, puis enfants du modèle, un niveau plus loin.
  if (contenu !== null) lignes.push(`${ind}${INDENTATION}${contenu}`);
  if (e.repeter !== undefined) {
    // Phase 20 : le contenu, une fois par élément de la liste ; `element` et `index` sont les
    // paramètres de la fonction ; un Fragment porte la clé (le contenu peut avoir plusieurs éléments).
    const i1 = ind + INDENTATION;
    lignes.push(`${i1}{L.liste(${expressionJs(e.repeter, 'etat')}).map((element, index) => (`, `${i1}${INDENTATION}<Fragment key={index}>`);
    for (const c of sousElements) lignes.push(...lignesElement(c.element, c.enfants, niveau + 3));
    lignes.push(`${i1}${INDENTATION}</Fragment>`, `${i1}))}`);
  } else for (const c of sousElements) lignes.push(...lignesElement(c.element, c.enfants, niveau + 1));
  lignes.push(`${ind}${fermeture}`);
  return lignes;
}
