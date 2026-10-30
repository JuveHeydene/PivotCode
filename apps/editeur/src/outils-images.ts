// Phase 13 : règles PURES sur les images téléversées (formats, taille, affichage).
// Le travail qui demande le navigateur (lire le fichier, réduire l'image) est dans
// `adaptateurs/preparer-image.ts`.

/** Les formats acceptés : ceux que tous les navigateurs affichent, et que Vite sait importer. */
export const TYPES_IMAGES: readonly string[] = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/svg+xml', 'image/avif'];

/** Au-delà de ce côté (en pixels), une photo est réduite : l'écran n'en montre pas plus. */
export const COTE_MAX = 1600;

/** Un fichier plus lourd est refusé d'emblée (avant même de le lire). */
export const LIMITE_FICHIER = 20 * 1024 * 1024;

/**
 * Longueur maximale de l'adresse `data:` rangée dans le modèle (≈ 1,1 Mo d'image).
 * Le document vit dans le stockage du navigateur, limité à quelques Mo : une seule
 * image ne doit pas le remplir.
 */
export const LIMITE_ADRESSE = 1_500_000;

/** Les dimensions d'une image réduite pour que son plus grand côté tienne dans `max` ; jamais agrandie. */
export function dimensionsReduites(largeur: number, hauteur: number, max = COTE_MAX): { largeur: number; hauteur: number } {
  const facteur = Math.min(1, max / Math.max(largeur, hauteur, 1));
  return { largeur: Math.max(1, Math.round(largeur * facteur)), hauteur: Math.max(1, Math.round(hauteur * facteur)) };
}

/** « 812 o », « 312 Ko », « 1,4 Mo ». */
export function tailleLisible(octets: number): string {
  if (octets < 1024) return `${octets} o`;
  if (octets < 1024 * 1024) return `${Math.round(octets / 1024)} Ko`;
  return `${(octets / (1024 * 1024)).toFixed(1).replace('.', ',')} Mo`;
}

/** Vrai pour une image INTÉGRÉE au modèle (téléversée), faux pour une adresse web. */
export const estImageIntegree = (valeur: string) => valeur.startsWith('data:');

/** Le poids de l'image d'une adresse `data:` (base64 : 3 octets pour 4 caractères, sans le remplissage « = »). */
export function poidsAdresse(adresse: string): number {
  const virgule = adresse.indexOf(',');
  const donnees = adresse.slice(virgule + 1);
  if (!adresse.slice(0, virgule).includes(';base64')) return donnees.length;
  const remplissage = donnees.endsWith('==') ? 2 : donnees.endsWith('=') ? 1 : 0;
  return Math.floor((donnees.length * 3) / 4) - remplissage;
}

/** Une petite image intégrée (moins de 1 000 caractères, comme le dessin par défaut) reste lisible en entier. */
const SEUIL_ABREGE = 1000;

/**
 * Pour AFFICHER le modèle (panneau JSON) : chaque longue adresse `data:` est abrégée
 * en « data:image/png;base64,iVBORw0KGgo… (312 Ko) ». Le modèle, lui, n'est pas touché.
 */
export function abregerAdressesData(valeur: unknown): unknown {
  if (typeof valeur === 'string') {
    return estImageIntegree(valeur) && valeur.length > SEUIL_ABREGE ? `${valeur.slice(0, valeur.indexOf(',') + 13)}… (${tailleLisible(poidsAdresse(valeur))})` : valeur;
  }
  if (Array.isArray(valeur)) return valeur.map(abregerAdressesData);
  if (valeur !== null && typeof valeur === 'object') {
    return Object.fromEntries(Object.entries(valeur).map(([cle, v]) => [cle, abregerAdressesData(v)]));
  }
  return valeur;
}
