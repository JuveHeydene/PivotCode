// Phase 15 : le TEXTE RICHE. Un texte du modèle peut contenir des passages mis en forme,
// marqués comme en Markdown : **gras**, *italique*, __souligné__, ~~barré~~.
// La valeur stockée reste un TEXTE (comme les listes et tableaux, phase 12) ; ce module
// la découpe en PASSAGES, que le rendu transforme en éléments web. Fonctions pures.
import { decouperLiaisons } from '@plateforme/noyau';
import type { PartieTexte } from '@plateforme/noyau';
import type { ElementWeb, StyleWeb } from './element-web';

/** Un passage : du texte et sa mise en forme. */
export type Passage = {
  readonly texte: string;
  readonly gras: boolean;
  readonly italique: boolean;
  readonly souligne: boolean;
  readonly barre: boolean;
};

type Marque = 'gras' | 'italique' | 'souligne' | 'barre';

/** Les marqueurs, du plus long au plus court (« ** » avant « * »). */
const MARQUEURS: readonly (readonly [string, Marque])[] = [
  ['**', 'gras'],
  ['__', 'souligne'],
  ['~~', 'barre'],
  ['*', 'italique'],
];

type Jeton = { readonly texte: string } | { readonly marque: Marque; readonly brut: string };

/** Découpe en texte et marqueurs ; « \* » (barre oblique inverse) donne un « * » littéral. */
function jetons(source: string): Jeton[] {
  const resultat: Jeton[] = [];
  let texte = '';
  for (let i = 0; i < source.length; ) {
    if (source[i] === '\\' && i + 1 < source.length && '*_~\\'.includes(source[i + 1] ?? '')) {
      texte += source[i + 1];
      i += 2;
      continue;
    }
    // Phase 18 : une liaison {{ … }} est opaque : « {{ prix * 2 }} » n'est pas de l'italique.
    const finLiaison = source.startsWith('{{', i) ? source.indexOf('}}', i + 2) : -1;
    if (finLiaison >= 0) {
      texte += source.slice(i, finLiaison + 2);
      i = finLiaison + 2;
      continue;
    }
    const trouve = MARQUEURS.find(([m]) => source.startsWith(m, i));
    if (trouve === undefined) {
      texte += source[i];
      i++;
      continue;
    }
    if (texte !== '') resultat.push({ texte });
    texte = '';
    resultat.push({ marque: trouve[1], brut: trouve[0] });
    i += trouve[0].length;
  }
  if (texte !== '') resultat.push({ texte });
  return resultat;
}

/** Vrai si le texte contient au moins un passage mis en forme (sinon, il s'affiche tel quel). */
export function estTexteRiche(source: string): boolean {
  return analyserTexteRiche(source).some((p) => p.gras || p.italique || p.souligne || p.barre);
}

/**
 * Le texte en passages. Un marqueur ouvre, le suivant de même sorte ferme ; un
 * marqueur resté SEUL (« 5 * 3 ») est du texte ordinaire. Les passages voisins de
 * même mise en forme sont fusionnés.
 */
export function analyserTexteRiche(source: string): Passage[] {
  const liste = jetons(source);
  // Les marqueurs appariés : par sorte, le 1er avec le 2e, le 3e avec le 4e… ; un dernier impair reste du texte.
  const apparies = new Set<number>();
  for (const [, marque] of MARQUEURS) {
    const positions = liste.flatMap((j, i) => ('marque' in j && j.marque === marque ? [i] : []));
    for (let k = 0; k + 1 < positions.length; k += 2) {
      apparies.add(positions[k] as number);
      apparies.add(positions[k + 1] as number);
    }
  }
  const actif: Record<Marque, boolean> = { gras: false, italique: false, souligne: false, barre: false };
  const passages: Passage[] = [];
  const ajouter = (texte: string) => {
    const dernier = passages.at(-1);
    const forme = { gras: actif.gras, italique: actif.italique, souligne: actif.souligne, barre: actif.barre };
    if (dernier !== undefined && (Object.keys(forme) as Marque[]).every((m) => dernier[m] === forme[m])) {
      passages[passages.length - 1] = { ...dernier, texte: dernier.texte + texte };
    } else passages.push({ texte, ...forme });
  };
  liste.forEach((j, i) => {
    if ('texte' in j) ajouter(j.texte);
    else if (apparies.has(i)) actif[j.marque] = !actif[j.marque];
    else ajouter(j.brut);
  });
  return passages.filter((p) => p.texte !== '');
}

/**
 * Un passage en élément web. La balise dit le SENS (strong : important, em : accentué,
 * u, s) ; le style rend CHAQUE mise en forme explicite, pour les combinaisons
 * (gras ET italique) et pour un rendu identique partout.
 */
export function elementDePassage(p: Passage): ElementWeb {
  const decorations = [p.souligne ? 'underline' : '', p.barre ? 'line-through' : ''].filter((d) => d !== '');
  const style: StyleWeb = {
    ...(p.gras ? { fontWeight: '700' } : {}),
    ...(p.italique ? { fontStyle: 'italic' } : {}),
    ...(decorations.length > 0 ? { textDecorationLine: decorations.join(' ') } : {}),
  };
  const balise = p.gras ? 'strong' : p.italique ? 'em' : p.souligne ? 'u' : p.barre ? 's' : 'span';
  return { balise, style, ...texteOuLiaisons(p.texte) };
}

/** Phase 18 : `texte`, ou `texteLie` si le texte contient des liaisons {{ … }}. */
export function texteOuLiaisons(texte: string): { texte: string } | { texteLie: readonly PartieTexte[] } {
  if (!texte.includes('{{')) return { texte };
  const parties = decouperLiaisons(texte);
  // Sans expression (« \{{ » échappé, ou « {{ » sans fin) : un texte simple, sans l'échappement.
  return parties.some((p) => 'expression' in p) ? { texteLie: parties } : { texte: parties.map((p) => ('texte' in p ? p.texte : '')).join('') };
}

/** Le texte SANS ses marqueurs (le résumé de l'arbre, un texte alternatif…). */
export function texteSansMarques(source: string): string {
  return analyserTexteRiche(source)
    .map((p) => p.texte)
    .join('');
}
