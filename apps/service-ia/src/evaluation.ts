// L'ÉVALUATION (étape 7) : ce qui doit être vrai à la fin d'un cas, vérifié AUTOMATIQUEMENT
// sur le document rendu par l'agent. Ces règles sont pures (testées) ; le lanceur est eval/lancer.ts.
//
// Une valeur attendue s'écrit :
//   "texte"           égalité exacte (comparée en texte : 2 et "2" sont égaux)
//   "~motif"          expression régulière, sans tenir compte de la casse
//   "couleur:rouge"   une couleur PROCHE de rouge : hexadécimal ou rôle du thème (danger…)
import type { NoeudImbrique } from '@plateforme/format-imbrique';
import { PALETTE_PAR_DEFAUT } from '@plateforme/noyau';
import { z } from 'zod';

const schemaVerificationSimple = z.union([
  /** Au moins (ou au plus) N composants de ce type (« * » : n'importe lequel ; « A|B » : l'un ou l'autre) ayant ces propriétés. */
  z.object({
    composant: z.string(),
    proprietes: z.record(z.string(), z.string()).optional(),
    auMoins: z.number().int().min(0).optional(),
    auPlus: z.number().int().min(0).optional(),
    /** Le composant doit être DANS un composant de ce type (à n'importe quelle profondeur). */
    dans: z.string().optional(),
  }),
  /** Le nœud à ce chemin (la sélection, en général) a ces propriétés. */
  z.object({ noeud: z.string(), proprietes: z.record(z.string(), z.string()) }),
  /** Une Requete dont l'adresse contient ce morceau. */
  z.object({ requeteVers: z.string() }),
  /** L'API choisie par l'agent (null : aucune). */
  z.object({ api: z.string().nullable() }),
]);
type VerificationSimple = z.infer<typeof schemaVerificationSimple>;
/**
 * Plusieurs façons CORRECTES de répondre : au moins une doit passer. Exemple : « en grand »
 * se dit `taille: grand` OU `tailleTexte: 24` (le catalogue offre les deux).
 */
const schemaVerification = z.union([schemaVerificationSimple, z.object({ unParmi: z.array(schemaVerificationSimple).min(2) })]);
export type Verification = VerificationSimple | { readonly unParmi: readonly VerificationSimple[] };

export const schemaCas = z.object({
  id: z.number().int(),
  niveau: z.enum(['facile', 'moyen', 'difficile']),
  depart: z.string(),
  selection: z.string().nullable(),
  instruction: z.string().min(1),
  verifications: z.array(schemaVerification).min(1),
});
export type Cas = z.infer<typeof schemaCas>;

export const schemaFichierCas = z.object({
  departs: z.record(z.string(), z.unknown()),
  cas: z.array(schemaCas).min(1),
});

// --- Les couleurs --------------------------------------------------------------------------

/**
 * Teinte (0–360), saturation et luminosité (0–1) d'un #rrggbb, et sa chroma c (0–1 : l'écart
 * entre la plus forte et la plus faible composante). Près du blanc, la saturation TSL grossit
 * de tout petits écarts (#f4f5f7 : s = 0,16) ; la chroma, non (0,01) : c'est elle qui dit « gris ».
 */
export function tsl(hex: string): { t: number; s: number; l: number; c: number } | null {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (m === null) return null;
  const [r, v, b] = [m[1], m[2], m[3]].map((x) => parseInt(x as string, 16) / 255) as [number, number, number];
  const max = Math.max(r, v, b);
  const min = Math.min(r, v, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return { t: 0, s: 0, l, c: 0 };
  const s = d / (1 - Math.abs(2 * l - 1));
  let t = max === r ? ((v - b) / d) % 6 : max === v ? (b - r) / d + 2 : (r - v) / d + 4;
  t *= 60;
  if (t < 0) t += 360;
  return { t, s, l, c: d };
}

const TEINTES: Record<string, (c: { t: number; s: number; l: number; c: number }) => boolean> = {
  rouge: ({ t, s, l }) => s > 0.4 && l > 0.2 && l < 0.75 && (t < 15 || t > 340),
  vert: ({ t, s, l }) => s > 0.25 && l > 0.15 && l < 0.8 && t > 80 && t < 170,
  bleu: ({ t, s, l }) => s > 0.3 && l > 0.15 && l < 0.8 && t > 190 && t < 250,
  jaune: ({ t, s, l }) => s > 0.5 && l > 0.3 && t > 40 && t < 65,
  orange: ({ t, s, l }) => s > 0.5 && l > 0.3 && t >= 15 && t <= 40,
  noir: ({ l }) => l < 0.15,
  blanc: ({ l }) => l > 0.95,
  // 0,12 et pas 0,08 : le « gris » du thème (#6b7280, légèrement bleuté) a une chroma de 0,082.
  gris: ({ c, l }) => c < 0.12 && l >= 0.15 && l <= 0.97,
};

/** Une valeur de propriété couleur (hexadécimal, ou rôle du thème) est-elle de cette teinte ? */
export function estDeCouleur(valeur: string, nom: string): boolean {
  const hex = (PALETTE_PAR_DEFAUT as Record<string, string>)[valeur] ?? valeur;
  const c = tsl(hex);
  const teinte = TEINTES[nom];
  return c !== null && teinte !== undefined && teinte(c);
}

export function correspond(valeur: unknown, attendu: string): boolean {
  if (valeur === undefined || valeur === null) return false;
  const texte = String(valeur);
  if (attendu.startsWith('~')) return new RegExp(attendu.slice(1), 'iu').test(texte);
  if (attendu.startsWith('couleur:')) return estDeCouleur(texte, attendu.slice('couleur:'.length));
  return texte === attendu;
}

// --- Le parcours ---------------------------------------------------------------------------

type Entree = { readonly noeud: NoeudImbrique; readonly ancetres: readonly string[] };

function parcourir(racine: NoeudImbrique): Entree[] {
  const sortie: Entree[] = [];
  const pile: Entree[] = [{ noeud: racine, ancetres: [] }];
  while (pile.length > 0) {
    const e = pile.pop() as Entree;
    sortie.push(e);
    for (const enfant of e.noeud.enfants ?? []) pile.push({ noeud: enfant, ancetres: [...e.ancetres, e.noeud.composant] });
  }
  return sortie;
}

export function noeudAuChemin(racine: NoeudImbrique, chemin: string): NoeudImbrique | null {
  if (!/^racine(\.enfants\[\d+\])*$/.test(chemin)) return null;
  let noeud: NoeudImbrique | undefined = racine;
  for (const m of chemin.matchAll(/\[(\d+)\]/g)) noeud = noeud?.enfants?.[Number(m[1])];
  return noeud ?? null;
}

const resumer = (p: Record<string, string> | undefined) =>
  p === undefined ? '' : ` {${Object.entries(p).map(([k, v]) => `${k}: ${v}`).join(', ')}}`;

/** Vérifie un cas. Renvoie la liste des vérifications ÉCHOUÉES (vide = réussi). */
export function verifier(document: { readonly racine: NoeudImbrique }, api: string | null, verifications: readonly Verification[]): string[] {
  const echecs: string[] = [];
  for (const v of verifications) {
    if ('unParmi' in v) {
      const raisons = v.unParmi.map((x) => verifierUne(document, api, x));
      if (raisons.every((r) => r !== null)) echecs.push(`aucune des ${v.unParmi.length} façons : ${raisons.join(' / ')}`);
    } else {
      const r = verifierUne(document, api, v);
      if (r !== null) echecs.push(r);
    }
  }
  return echecs;
}

/**
 * Les enfants de l'Application, Pages D'ABORD (dans leur ordre). Le modèle place parfois une
 * Variable avant la Page : cela ne change rien à l'écran, mais décalait tous les chemins
 * « racine.enfants[0]… » des vérifications (évaluation, cas 8). Les départs ont leurs Pages en tête.
 */
function pagesDabord(racine: NoeudImbrique): NoeudImbrique {
  if (racine.composant !== 'Application' || racine.enfants === undefined) return racine;
  const pages = racine.enfants.filter((e) => e.composant === 'Page');
  return { ...racine, enfants: [...pages, ...racine.enfants.filter((e) => e.composant !== 'Page')] };
}

/** « ChampTexte|ZoneTexte » : l'un ou l'autre composant convient. */
const estDuComposant = (composant: string, attendu: string) => attendu === '*' || attendu.split('|').includes(composant);

/** Une vérification simple : null si elle passe, sinon la raison. */
function verifierUne(document: { readonly racine: NoeudImbrique }, api: string | null, v: VerificationSimple): string | null {
  document = { racine: pagesDabord(document.racine) };
  const tous = parcourir(document.racine);
  const echecs: string[] = [];
  {
    if ('composant' in v) {
      const n = tous.filter(
        ({ noeud, ancetres }) =>
          estDuComposant(noeud.composant, v.composant) &&
          (v.dans === undefined || ancetres.includes(v.dans)) &&
          Object.entries(v.proprietes ?? {}).every(([k, attendu]) => correspond(noeud.proprietes[k], attendu)),
      ).length;
      const min = v.auMoins ?? (v.auPlus === undefined ? 1 : 0);
      if (n < min || (v.auPlus !== undefined && n > v.auPlus)) {
        echecs.push(`${v.composant}${resumer(v.proprietes)}${v.dans === undefined ? '' : ` dans ${v.dans}`} : ${n} trouvé(s), attendu ${v.auPlus === undefined ? `≥ ${min}` : `${min} à ${v.auPlus}`}`);
      }
    } else if ('noeud' in v) {
      const noeud = noeudAuChemin(document.racine, v.noeud);
      const fautifs = Object.entries(v.proprietes).filter(([k, attendu]) => !correspond(noeud?.proprietes[k], attendu));
      if (noeud === null) echecs.push(`${v.noeud} : nœud absent`);
      else if (fautifs.length > 0) echecs.push(`${v.noeud} (${noeud.composant}) : ${fautifs.map(([k, a]) => `${k} = ${JSON.stringify(noeud.proprietes[k])}, attendu ${a}`).join(' ; ')}`);
    } else if ('requeteVers' in v) {
      const ok = tous.some(({ noeud }) => noeud.composant === 'Requete' && String(noeud.proprietes['adresse'] ?? '').includes(v.requeteVers));
      if (!ok) echecs.push(`aucune Requete vers ${v.requeteVers}`);
    } else if (api !== v.api) {
      echecs.push(`API choisie : ${api ?? 'aucune'}, attendu ${v.api ?? 'aucune'}`);
    }
  }
  return echecs[0] ?? null;
}

// --- Le tableau des résultats ----------------------------------------------------------------

/** Ce que le tableau lit d'un résultat (une ligne de eval/resultats/*.jsonl). */
export type LigneResultat = {
  readonly configuration: string;
  readonly niveau: Cas['niveau'];
  readonly valide: boolean;
  readonly reussi: boolean;
  readonly tours: number;
  readonly reparations: number;
  readonly dureeMs: number;
  readonly jetonsEntree: number;
  readonly jetonsSortie: number;
};

const pourcent = (n: number, total: number) => (total === 0 ? '—' : `${Math.round((100 * n) / total)} %`);
const moyenne = (xs: readonly number[]) => (xs.length === 0 ? 0 : xs.reduce((a, b) => a + b, 0) / xs.length);
export const mediane = (xs: readonly number[]): number => {
  const t = [...xs].sort((a, b) => a - b);
  if (t.length === 0) return 0;
  const m = Math.floor(t.length / 2);
  return t.length % 2 === 1 ? (t[m] as number) : ((t[m - 1] as number) + (t[m] as number)) / 2;
};

/** Le tableau Markdown : une rangée par configuration et par niveau, puis « tous ». */
export function tableauResultats(lignes: readonly LigneResultat[]): string {
  const configurations = [...new Set(lignes.map((l) => l.configuration))];
  const rangees = ['| Configuration | Niveau | Cas | Valides | Réussis | Tours moy. | Réparations moy. | Durée médiane | Jetons entrée moy. | Jetons sortie moy. |', '|---|---|---|---|---|---|---|---|---|---|'];
  for (const configuration of configurations) {
    for (const niveau of ['facile', 'moyen', 'difficile', 'tous'] as const) {
      const l = lignes.filter((x) => x.configuration === configuration && (niveau === 'tous' || x.niveau === niveau));
      if (l.length === 0) continue;
      rangees.push(
        `| ${configuration} | ${niveau} | ${l.length} | ${pourcent(l.filter((x) => x.valide).length, l.length)} | ${pourcent(l.filter((x) => x.reussi).length, l.length)} | ${moyenne(l.map((x) => x.tours)).toFixed(2)} | ${moyenne(l.map((x) => x.reparations)).toFixed(2)} | ${(mediane(l.map((x) => x.dureeMs)) / 1000).toFixed(0)} s | ${Math.round(moyenne(l.map((x) => x.jetonsEntree)))} | ${Math.round(moyenne(l.map((x) => x.jetonsSortie)))} |`,
      );
    }
  }
  return `${rangees.join('\n')}\n`;
}
