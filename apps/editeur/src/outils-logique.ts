// Phase 18 : conversions PURES entre le texte des actions (stocké dans le modèle) et les
// lignes de l'éditeur d'actions. Tolérant : une ligne en cours de frappe, même incorrecte,
// garde sa place (le noyau la refusera avec un message, R11).

export type LigneAction = { readonly type: 'definir' | 'notifier'; readonly variable: string; readonly expression: string };

/** Le texte des actions → des lignes. Une ligne non reconnue devient une notification (son texte est gardé). */
export function lignesActions(texte: string): LigneAction[] {
  return texte
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l !== '' && !l.startsWith('#'))
    .map((l): LigneAction => {
      const d = /^d[ée]finir\s+([^=\s]*)\s*=\s*(.*)$/u.exec(l);
      if (d !== null) return { type: 'definir', variable: d[1] ?? '', expression: d[2] ?? '' };
      const n = /^notifier\s*(.*)$/u.exec(l);
      return { type: 'notifier', variable: '', expression: n === null ? l : (n[1] ?? '') };
    });
}

/** Les lignes → le texte des actions, une par ligne. */
export function texteActions(lignes: readonly LigneAction[]): string {
  return lignes.map((l) => (l.type === 'definir' ? `définir ${l.variable} = ${l.expression}` : `notifier ${l.expression}`)).join('\n');
}

/** Un nom de variable libre : « variable1 », « variable2 »… */
export function nomDeVariableLibre(pris: Iterable<string>): string {
  const deja = new Set(pris);
  let i = 1;
  while (deja.has(`variable${i}`)) i++;
  return `variable${i}`;
}
