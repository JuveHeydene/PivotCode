// Phase 16 : le DESSIN de chaque forme, en `clip-path` CSS. Les points sont en
// POURCENTAGES du cadre : la forme s'étire avec la largeur et la hauteur de
// l'élément (un cercle dans un cadre large devient une ellipse). Le modèle ne
// contient que le NOM de la forme (comme pour les icônes, D89).
// Les formes régulières et les courbes (cœur, cône, lune…) sont CALCULÉES, puis
// arrondies au centième : le résultat est déterministe.

type Point = readonly [number, number];

const arrondi = (v: number) => Math.round(v * 100) / 100;
const polygone = (points: readonly Point[]) => `polygon(${points.map(([x, y]) => `${arrondi(x)}% ${arrondi(y)}%`).join(', ')})`;
const rad = (degres: number) => (degres * Math.PI) / 180;

/** Un arc d'ellipse, de l'angle `de` à l'angle `a` (degrés ; 0 = à droite, 90 = en bas). */
function arc(cx: number, cy: number, rx: number, ry: number, de: number, a: number, pas = 24): Point[] {
  return Array.from({ length: pas + 1 }, (_, i) => {
    const t = rad(de + ((a - de) * i) / pas);
    return [cx + rx * Math.cos(t), cy + ry * Math.sin(t)] as const;
  });
}

/** Un polygone régulier à `n` côtés, pointe en haut. */
const regulier = (n: number): Point[] => Array.from({ length: n }, (_, i) => [50 + 50 * Math.cos(rad(-90 + (360 * i) / n)), 50 + 50 * Math.sin(rad(-90 + (360 * i) / n))] as const);

/** Une étoile à `n` branches ; `interieur` : rayon des creux (en % du rayon). */
const etoile = (n: number, interieur: number): Point[] =>
  Array.from({ length: 2 * n }, (_, i) => {
    const r = i % 2 === 0 ? 50 : 50 * interieur;
    const t = rad(-90 + (180 * i) / n);
    return [50 + r * Math.cos(t), 50 + r * Math.sin(t)] as const;
  });

/** Le cœur, d'après la courbe classique x = 16 sin³t, y = 13 cos t − 5 cos 2t − 2 cos 3t − cos 4t, remise dans le cadre. */
function coeur(): Point[] {
  const brut = Array.from({ length: 48 }, (_, i) => {
    const t = (2 * Math.PI * i) / 48;
    return [16 * Math.sin(t) ** 3, -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))] as const;
  });
  const xs = brut.map((p) => p[0]);
  const ys = brut.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  return brut.map(([x, y]) => [((x - x0) / (x1 - x0)) * 100, ((y - y0) / (y1 - y0)) * 100] as const);
}

/**
 * La lune (un croissant) : le grand cercle (centre 50 %, rayon 50 %) privé d'un cercle
 * décalé à droite (centre 72 %, rayon 42 %). Les deux cercles se coupent à ±56,3°
 * sur le premier et ±82,2° sur le second.
 */
const lune = (): Point[] => [...arc(50, 50, 50, 50, -56.3, -303.7, 32), ...arc(72, 50, 42, 42, 82.2, 277.8, 32)];

/** Les dessins, par nom de forme (les noms viennent du métamodèle : NOMS_FORMES). */
export const DESSINS_FORMES: Readonly<Record<string, string>> = {
  rectangle: 'none',
  'rectangle arrondi': 'inset(0 round 18%)',
  cercle: 'ellipse(50% 50% at 50% 50%)',
  'demi-cercle': polygone([...arc(50, 100, 50, 100, 180, 360, 32)]),
  triangle: polygone([[50, 0], [100, 100], [0, 100]]),
  'triangle rectangle': polygone([[0, 0], [100, 100], [0, 100]]),
  losange: polygone([[50, 0], [100, 50], [50, 100], [0, 50]]),
  trapèze: polygone([[22, 0], [78, 0], [100, 100], [0, 100]]),
  parallélogramme: polygone([[25, 0], [100, 0], [75, 100], [0, 100]]),
  pentagone: polygone(regulier(5)),
  hexagone: polygone([[25, 0], [75, 0], [100, 50], [75, 100], [25, 100], [0, 50]]),
  octogone: polygone([[30, 0], [70, 0], [100, 30], [100, 70], [70, 100], [30, 100], [0, 70], [0, 30]]),
  étoile: polygone(etoile(5, 0.4)),
  'étoile à 6 branches': polygone(etoile(6, 0.55)),
  croix: polygone([[35, 0], [65, 0], [65, 35], [100, 35], [100, 65], [65, 65], [65, 100], [35, 100], [35, 65], [0, 65], [0, 35], [35, 35]]),
  'flèche droite': polygone([[0, 30], [60, 30], [60, 0], [100, 50], [60, 100], [60, 70], [0, 70]]),
  'flèche gauche': polygone([[100, 30], [40, 30], [40, 0], [0, 50], [40, 100], [40, 70], [100, 70]]),
  'flèche haut': polygone([[30, 100], [30, 40], [0, 40], [50, 0], [100, 40], [70, 40], [70, 100]]),
  'flèche bas': polygone([[30, 0], [70, 0], [70, 60], [100, 60], [50, 100], [0, 60], [30, 60]]),
  chevron: polygone([[0, 0], [70, 0], [100, 50], [70, 100], [0, 100], [30, 50]]),
  bulle: polygone([[0, 0], [100, 0], [100, 75], [45, 75], [22, 100], [28, 75], [0, 75]]),
  cœur: polygone(coeur()),
  // Le cône : la pointe en haut, une base elliptique en bas (sa moitié avant).
  cône: polygone([[50, 0], ...arc(50, 85, 50, 15, 0, 180, 24)]),
  lune: polygone(lune()),
  // La goutte : une pointe en haut, un cercle en bas.
  goutte: polygone([[50, 0], ...arc(50, 62, 38, 38, -38, 218, 32)]),
  éclair: polygone([[40, 0], [85, 0], [60, 40], [90, 40], [25, 100], [42, 55], [12, 55]]),
};

/** Le `clip-path` d'une forme ; un nom inconnu donne un rectangle (un document d'une version future). */
export function dessinDeForme(nom: string): string {
  return DESSINS_FORMES[nom] ?? 'none';
}
