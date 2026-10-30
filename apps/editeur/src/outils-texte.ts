// Phase 15 : mettre en forme un PASSAGE d'un texte riche. Fonction PURE, testée sans navigateur :
// on lui donne le texte, la sélection et la mise en forme ; elle rend le nouveau texte et
// la sélection à rétablir (le même passage, sans ou avec ses marqueurs).

export type Marque = 'gras' | 'italique' | 'souligne' | 'barre';

/** Les mises en forme proposées, avec leur marqueur, leur bouton et leur raccourci. */
export const MARQUES: readonly { readonly marque: Marque; readonly marqueur: string; readonly libelle: string; readonly bouton: string; readonly raccourci: string }[] = [
  { marque: 'gras', marqueur: '**', libelle: 'Gras', bouton: 'G', raccourci: 'Ctrl+B' },
  { marque: 'italique', marqueur: '*', libelle: 'Italique', bouton: 'I', raccourci: 'Ctrl+I' },
  { marque: 'souligne', marqueur: '__', libelle: 'Souligné', bouton: 'S', raccourci: 'Ctrl+U' },
  { marque: 'barre', marqueur: '~~', libelle: 'Barré', bouton: 'ab', raccourci: 'Ctrl+Maj+X' },
];

/**
 * Met en forme la sélection [debut, fin[ — ou retire la mise en forme si le passage
 * est DÉJÀ entouré de ces marqueurs (bouton bascule). Les espaces au bord de la
 * sélection restent hors des marqueurs (« **mot** » et non « **mot ** », que le
 * lecteur ne comprendrait pas). Sans sélection, des marqueurs vides sont insérés et
 * le curseur est placé entre eux : on tape le texte mis en forme.
 */
export function basculerMarque(texte: string, debut: number, fin: number, marque: Marque): { texte: string; debut: number; fin: number } {
  const m = MARQUES.find((x) => x.marque === marque)?.marqueur ?? '';
  let d = Math.min(debut, fin);
  let f = Math.max(debut, fin);
  while (d < f && /\s/.test(texte[d] ?? '')) d++;
  while (f > d && /\s/.test(texte[f - 1] ?? '')) f--;
  // Déjà entouré ? (« ** » autour de la sélection ; pour l'italique, pas une partie de « ** »)
  const avant = texte.slice(d - m.length, d);
  const apres = texte.slice(f, f + m.length);
  const isole = m !== '*' || (texte[d - m.length - 1] !== '*' && texte[f + m.length] !== '*');
  if (avant === m && apres === m && isole) {
    return { texte: texte.slice(0, d - m.length) + texte.slice(d, f) + texte.slice(f + m.length), debut: d - m.length, fin: f - m.length };
  }
  // La sélection contient elle-même les marqueurs (« **mot** » sélectionné en entier) ?
  const interieur = texte.slice(d, f);
  if (interieur.length >= 2 * m.length && interieur.startsWith(m) && interieur.endsWith(m) && (m !== '*' || !interieur.startsWith('**') || interieur.startsWith('***'))) {
    const nu = interieur.slice(m.length, interieur.length - m.length);
    return { texte: texte.slice(0, d) + nu + texte.slice(f), debut: d, fin: d + nu.length };
  }
  return { texte: texte.slice(0, d) + m + interieur + m + texte.slice(f), debut: d + m.length, fin: f + m.length };
}
