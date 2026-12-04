// Phase 23 : mesurer une reproduction (document produit) face au document VRAI (guide, B2).
// Fonctions pures, sans modèle : elles se testent et se rejouent sur des résultats gardés.
import type { NoeudImbrique } from '@plateforme/format-imbrique';

/** Les conteneurs de mise en page : plusieurs structures sont justes pour une même image. */
export const MISE_EN_PAGE: ReadonlySet<string> = new Set(['Application', 'Page', 'Conteneur', 'Section', 'Grille', 'ZoneLibre', 'Espace']);

/**
 * Les propriétés dont la valeur est un texte VISIBLE à l'écran, et comment la découper.
 * (Pas Application.nom, Page.titre, Image.description : on ne les voit pas sur l'image.)
 */
const TEXTES_VISIBLES: Readonly<Record<string, Readonly<Record<string, 'entier' | 'lignes' | 'cellules'>>>> = {
  '*': { contenu: 'entier', libelle: 'entier', texte: 'entier', indication: 'entier', initiales: 'entier' },
  // « valeur » : le texte saisi d'un champ. Ailleurs, ce n'est pas un texte affiché (la valeur
  // d'une BarreProgression est la longueur de la barre ; sa description n'est qu'un aria-label).
  ChampTexte: { valeur: 'entier' },
  ZoneTexte: { valeur: 'entier' },
  Carte: { titre: 'entier' },
  Section: { titre: 'entier' },
  ListeDeroulante: { selection: 'entier' },
  GroupeRadio: { options: 'lignes' },
  Onglets: { onglets: 'lignes' },
  Tableau: { entetes: 'cellules', lignes: 'cellules' },
};

function* noeuds(racine: NoeudImbrique): Generator<NoeudImbrique> {
  const pile = [racine];
  while (pile.length > 0) {
    const n = pile.pop() as NoeudImbrique;
    yield n;
    for (let i = (n.enfants?.length ?? 0) - 1; i >= 0; i--) pile.push(n.enfants?.[i] as NoeudImbrique);
  }
}

/** Les composants VISIBLES (hors mise en page), avec leur nombre. */
export function composantsVisibles(racine: NoeudImbrique): Map<string, number> {
  const compte = new Map<string, number>();
  for (const n of noeuds(racine)) if (!MISE_EN_PAGE.has(n.composant)) compte.set(n.composant, (compte.get(n.composant) ?? 0) + 1);
  return compte;
}

/** Les textes visibles, dans l'ordre du document, espaces normalisés, sans les vides. */
export function textesVisibles(racine: NoeudImbrique): string[] {
  const textes: string[] = [];
  for (const n of noeuds(racine)) {
    const regles = { ...TEXTES_VISIBLES['*'], ...TEXTES_VISIBLES[n.composant] };
    for (const [nom, decoupe] of Object.entries(regles)) {
      const v = n.proprietes[nom];
      if (typeof v !== 'string' && typeof v !== 'number') continue;
      const s = String(v);
      const morceaux = decoupe === 'entier' ? [s] : decoupe === 'lignes' ? s.split('\n') : s.split('\n').flatMap((l) => l.split(';'));
      for (const m of morceaux) {
        const propre = m.replace(/\s+/g, ' ').trim();
        if (propre !== '') textes.push(propre);
      }
    }
  }
  return textes;
}

/** Distance de Levenshtein (insertion, suppression, substitution : coût 1). O(a × b). */
export function levenshtein(a: string, b: string): number {
  const x = [...a];
  const y = [...b];
  let avant = Array.from({ length: y.length + 1 }, (_, j) => j);
  for (let i = 1; i <= x.length; i++) {
    const ligne = [i];
    for (let j = 1; j <= y.length; j++) ligne[j] = Math.min((avant[j] ?? 0) + 1, (ligne[j - 1] ?? 0) + 1, (avant[j - 1] ?? 0) + (x[i - 1] === y[j - 1] ? 0 : 1));
    avant = ligne;
  }
  return avant[y.length] ?? 0;
}

/** Ressemblance de 0 à 1 : 1 − distance / longueur du plus long. */
export const ressemblance = (a: string, b: string): number => (a === b ? 1 : 1 - levenshtein(a, b) / Math.max([...a].length, [...b].length));

export const SEUIL_TEXTE = 0.9;

/**
 * Appariement GLOUTON des textes : chaque texte vrai prend le texte produit le plus ressemblant
 * encore libre (≥ SEUIL_TEXTE). Un texte produit ne sert qu'une fois : « Choisir » écrit une
 * fois ne compte pas pour deux boutons « Choisir ».
 */
export function apparierTextes(vrais: readonly string[], produits: readonly string[]): { trouves: number; manquants: string[]; inventes: string[] } {
  const libres = [...produits];
  const manquants: string[] = [];
  let trouves = 0;
  for (const v of vrais) {
    let meilleur = -1;
    let score = SEUIL_TEXTE;
    libres.forEach((p, i) => {
      const r = ressemblance(v, p);
      if (r >= score) {
        score = r;
        meilleur = i;
      }
    });
    if (meilleur >= 0) {
      trouves += 1;
      libres.splice(meilleur, 1);
    } else manquants.push(v);
  }
  return { trouves, manquants, inventes: libres };
}

export type MesuresVision = {
  /** Composants visibles : précision, rappel, F1 (multiensembles). */
  readonly composants: { readonly precision: number; readonly rappel: number; readonly f1: number };
  /** Textes : part des textes vrais retrouvés, et part des textes produits qui n'existent pas. */
  readonly textes: { readonly rappel: number; readonly inventes: number; readonly manquants: readonly string[] };
  /** Part des nœuds visibles placés en absolu (x / y, ou hors du premier enfant de la Page) : le piège n° 1 du guide. */
  readonly positionsAbsolues: number;
  /** Étape 5 : ressemblance des ARBRES (contenu de la Page), 1 − distance d'édition / taille. */
  readonly structure: number;
};

const part = (a: number, b: number) => (b === 0 ? 1 : a / b);

export function mesurer(vrai: NoeudImbrique, produit: NoeudImbrique): MesuresVision {
  const cv = composantsVisibles(vrai);
  const cp = composantsVisibles(produit);
  let communs = 0;
  for (const [c, nb] of cv) communs += Math.min(nb, cp.get(c) ?? 0);
  const totalV = [...cv.values()].reduce((a, b) => a + b, 0);
  const totalP = [...cp.values()].reduce((a, b) => a + b, 0);
  const precision = part(communs, totalP);
  const rappel = part(communs, totalV);
  const f1 = precision + rappel === 0 ? 0 : (2 * precision * rappel) / (precision + rappel);

  const tv = textesVisibles(vrai);
  const tp = textesVisibles(produit);
  const { trouves, manquants, inventes } = apparierTextes(tv, tp);

  // L'enfant direct de la Page DOIT être placé (règle 3) : il ne compte pas. Les AUTRES enfants
  // d'une Page sont placés en absolu même SANS x ni y (en (0, 0)) : eux et tout ce qu'ils
  // contiennent comptent comme placés (blocage 5 de l'étape 2 : la mesure ne les voyait pas).
  let visibles = 0;
  let places = 0;
  const parcourir = (n: NoeudImbrique, parent: string | null, horsFlux: boolean) => {
    if (!MISE_EN_PAGE.has(n.composant) || n.composant === 'ZoneLibre') {
      visibles += 1;
      if (horsFlux || (parent !== 'Page' && ('x' in n.proprietes || 'y' in n.proprietes))) places += 1;
    }
    (n.enfants ?? []).forEach((e, i) => parcourir(e, n.composant, horsFlux || (n.composant === 'Page' && i > 0)));
  };
  parcourir(produit, null, false);

  return {
    composants: { precision, rappel, f1 },
    textes: { rappel: part(trouves, tv.length), inventes: tp.length === 0 ? 0 : inventes.length / tp.length, manquants },
    positionsAbsolues: visibles === 0 ? 0 : places / visibles,
    structure: ressemblanceStructure(vrai, produit),
  };
}

// --- Étape 5 : la STRUCTURE (distance d'édition entre arbres, Zhang et Shasha, 1989) ---------

/** L'étiquette d'un nœud pour la structure : son composant (et le sens d'un Conteneur). */
const etiquette = (n: NoeudImbrique): string =>
  n.composant === 'Conteneur' ? `Conteneur:${String(n.proprietes['direction'] ?? 'colonne')}` : n.composant;

/** Le sous-arbre comparé : le contenu de la (première) Page ; sinon toute la racine. */
const contenuDePage = (racine: NoeudImbrique): NoeudImbrique => (racine.composant === 'Page' ? racine : racine.enfants?.find((e) => e.composant === 'Page')) ?? racine;

/**
 * Distance d'édition entre deux arbres ORDONNÉS : le nombre minimal d'insertions, de suppressions
 * et de renommages de nœuds pour passer de l'un à l'autre (coût 1 chacun). Algorithme de Zhang et
 * Shasha, O(n² · m²) au pire : nos arbres ont quelques dizaines de nœuds.
 */
export function distanceArbres(a: NoeudImbrique, b: NoeudImbrique): number {
  type Plat = { etiquettes: string[]; gauche: number[]; clefs: number[] };
  const aplatir = (racine: NoeudImbrique): Plat => {
    const etiquettes: string[] = [];
    const gauche: number[] = [];
    // ordre postfixe ; gauche[i] = la feuille la plus à gauche du sous-arbre de i
    const visiter = (n: NoeudImbrique): number => {
      let premiere = -1;
      for (const e of n.enfants ?? []) {
        const f = visiter(e);
        if (premiere === -1) premiere = gauche[f] as number;
      }
      etiquettes.push(etiquette(n));
      const i = etiquettes.length - 1;
      gauche.push(premiere === -1 ? i : premiere);
      return i;
    };
    visiter(racine);
    // les « racines-clés » : le plus haut nœud de chaque feuille gauche
    const vu = new Set<number>();
    const clefs: number[] = [];
    for (let i = etiquettes.length - 1; i >= 0; i--) {
      if (!vu.has(gauche[i] as number)) {
        clefs.push(i);
        vu.add(gauche[i] as number);
      }
    }
    return { etiquettes, gauche, clefs: clefs.sort((x, y) => x - y) };
  };
  const A = aplatir(a);
  const B = aplatir(b);
  const td: number[][] = A.etiquettes.map(() => B.etiquettes.map(() => 0));
  for (const i of A.clefs) {
    for (const j of B.clefs) {
      const li = A.gauche[i] as number;
      const lj = B.gauche[j] as number;
      const m = i - li + 2;
      const n = j - lj + 2;
      const fd: number[][] = Array.from({ length: m }, () => Array.from({ length: n }, () => 0));
      for (let x = 1; x < m; x++) (fd[x] as number[])[0] = (fd[x - 1] as number[])[0] as number + 1;
      for (let y = 1; y < n; y++) (fd[0] as number[])[y] = ((fd[0] as number[])[y - 1] as number) + 1;
      for (let x = 1; x < m; x++) {
        for (let y = 1; y < n; y++) {
          const ix = li + x - 1;
          const jy = lj + y - 1;
          const sup = ((fd[x - 1] as number[])[y] as number) + 1;
          const ins = ((fd[x] as number[])[y - 1] as number) + 1;
          if (A.gauche[ix] === li && B.gauche[jy] === lj) {
            const ren = ((fd[x - 1] as number[])[y - 1] as number) + (A.etiquettes[ix] === B.etiquettes[jy] ? 0 : 1);
            (fd[x] as number[])[y] = Math.min(sup, ins, ren);
            (td[ix] as number[])[jy] = (fd[x] as number[])[y] as number;
          } else {
            const p = (A.gauche[ix] as number) - li;
            const q = (B.gauche[jy] as number) - lj;
            (fd[x] as number[])[y] = Math.min(sup, ins, ((fd[p] as number[])[q] as number) + ((td[ix] as number[])[jy] as number));
          }
        }
      }
    }
  }
  return (td[A.etiquettes.length - 1] as number[])[B.etiquettes.length - 1] as number;
}

/** 1 = même arbre ; 0 = rien de commun. 1 − distance / taille du plus grand des deux (contenu de la Page). */
export function ressemblanceStructure(vrai: NoeudImbrique, produit: NoeudImbrique): number {
  const a = contenuDePage(vrai);
  const b = contenuDePage(produit);
  const taille = (n: NoeudImbrique): number => 1 + (n.enfants ?? []).reduce((s, e) => s + taille(e), 0);
  return 1 - distanceArbres(a, b) / Math.max(taille(a), taille(b));
}
