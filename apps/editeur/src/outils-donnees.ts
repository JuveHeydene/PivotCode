// Phase 12 : conversions PURES entre le texte du modèle (D90) et les structures
// éditées : une liste d'options, une grille de tableau. Testées sans navigateur.

/** Le séparateur des cellules : il ne peut pas figurer DANS une cellule (remplacé par une virgule). */
export const sansSeparateur = (texte: string) => texte.replace(/;/g, ',').replace(/\n/g, ' ');

/** Une option par ligne (texte) ↔ une liste. Les lignes vides sont ignorées, comme au rendu. */
export const versListe = (texte: string): string[] => texte.split('\n').map((l) => l.trim()).filter((l) => l !== '');
export const depuisListe = (liste: readonly string[]): string => liste.map((l) => l.replace(/\n/g, ' ')).join('\n');

/** Les données d'un tableau (texte) ↔ une grille : en-têtes et lignes de même largeur. */
export function versGrille(entetes: string, lignes: string): { entetes: string[]; lignes: string[][] } {
  const tetes = entetes.split(';').map((c) => c.trim());
  const corps = versListe(lignes).map((l) => {
    const cellules = l.split(';').map((c) => c.trim());
    return tetes.map((_, j) => cellules[j] ?? '');
  });
  return { entetes: tetes, lignes: corps };
}
export function depuisGrille(grille: { entetes: readonly string[]; lignes: readonly (readonly string[])[] }): { entetes: string; lignes: string } {
  return {
    entetes: grille.entetes.map(sansSeparateur).join(';'),
    lignes: grille.lignes.map((l) => l.map(sansSeparateur).join(';')).join('\n'),
  };
}

/** Une valeur ramenée entre min et max, arrondie (taille d'un panneau). */
export function borner(valeur: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.round(valeur)));
}
