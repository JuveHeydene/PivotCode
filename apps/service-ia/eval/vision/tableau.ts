// Le tableau résumé d'un réglage vision : une rangée par variante (regler.ts, renoter.ts).
import type { MesuresVision } from '../../src/mesures-vision';

export type LigneVision = {
  readonly variante: string;
  readonly cas: string;
  readonly valide: boolean;
  readonly tours: number;
  readonly dureeMs: number;
  readonly jetonsSortie: number;
  readonly mesures: MesuresVision | null;
};

const moyenne = (xs: number[]) => (xs.length === 0 ? NaN : xs.reduce((a, b) => a + b, 0) / xs.length);
const mediane = (xs: number[]) => {
  const t = [...xs].sort((a, b) => a - b);
  const m = Math.floor(t.length / 2);
  return t.length === 0 ? NaN : t.length % 2 === 1 ? (t[m] as number) : ((t[m - 1] as number) + (t[m] as number)) / 2;
};
const pct = (x: number) => (Number.isNaN(x) ? '–' : `${Math.round(x * 100)} %`);

export function tableauVision(lignes: readonly LigneVision[]): string {
  const variantes = [...new Set(lignes.map((l) => l.variante))];
  const entete = '| Variante | Cas | Valides | Composants F1 | Textes retrouvés | Textes inventés | Positions x/y | Structure | Tours moy. | Durée médiane | Jetons sortie moy. |\n|---|---|---|---|---|---|---|---|---|---|---|';
  const rangs = variantes.map((v) => {
    const ls = lignes.filter((l) => l.variante === v);
    const ms = ls.flatMap((l) => (l.mesures === null ? [] : [l.mesures]));
    return `| ${v} | ${ls.length} | ${pct(ls.filter((l) => l.valide).length / ls.length)} | ${pct(moyenne(ms.map((m) => m.composants.f1)))} | ${pct(moyenne(ms.map((m) => m.textes.rappel)))} | ${pct(moyenne(ms.map((m) => m.textes.inventes)))} | ${pct(moyenne(ms.map((m) => m.positionsAbsolues)))} | ${pct(moyenne(ms.flatMap((m) => (m.structure === undefined ? [] : [m.structure]))))} | ${moyenne(ls.map((l) => l.tours)).toFixed(2)} | ${Math.round(mediane(ls.map((l) => l.dureeMs)) / 1000)} s | ${Math.round(moyenne(ls.map((l) => l.jetonsSortie)))} |`;
  });
  return `${entete}\n${rangs.join('\n')}\n\nLes mesures (F1, textes, positions, structure) portent sur les documents VALIDES seulement.`;
}
