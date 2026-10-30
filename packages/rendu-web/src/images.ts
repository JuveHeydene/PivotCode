// Phase 13 : les images INTÉGRÉES au modèle (adresse `data:`, après un téléversement)
// deviennent de vrais FICHIERS dans le projet exporté (`src/assets/image-1.png`),
// importés par les pages qui les affichent. Fonctions pures, communes à React et à Vue.
import type { ElementWeb, NoeudWeb } from './element-web';

/** Une image extraite : le nom de la variable qui l'importe, son fichier, son contenu. */
export type ImageExtraite = { readonly variable: string; readonly fichier: string; readonly octets: Uint8Array };

/**
 * Le registre des images d'UN export : une adresse `data:` → son image extraite.
 * Partagé par toutes les pages, pour qu'une image utilisée deux fois ne fasse qu'un fichier.
 */
export type RegistreImages = Map<string, ImageExtraite>;

const EXTENSIONS: Readonly<Record<string, string>> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/svg+xml': 'svg',
  'image/avif': 'avif',
};

const BASE64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function depuisBase64(texte: string): Uint8Array | null {
  const propre = texte.replace(/=+$/, '');
  if (!/^[A-Za-z0-9+/]*$/.test(propre) || propre.length % 4 === 1) return null;
  const octets = new Uint8Array(Math.floor((propre.length * 3) / 4));
  let tampon = 0;
  let bits = 0;
  let i = 0;
  for (const c of propre) {
    tampon = (tampon << 6) | BASE64.indexOf(c);
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      octets[i++] = (tampon >> bits) & 0xff;
    }
  }
  return octets;
}

/** Texte « encodé pour une adresse » (%3Csvg…) → octets : %XX donne un octet, le reste son UTF-8. */
function depuisPourcent(texte: string): Uint8Array {
  const octets: number[] = [];
  for (let i = 0; i < texte.length; i++) {
    const hexa = texte.slice(i + 1, i + 3);
    if (texte[i] === '%' && /^[0-9a-fA-F]{2}$/.test(hexa)) {
      octets.push(parseInt(hexa, 16));
      i += 2;
      continue;
    }
    const code = texte.codePointAt(i) ?? 0;
    if (code > 0xffff) i++; // un caractère sur deux unités UTF-16
    if (code < 0x80) octets.push(code);
    else if (code < 0x800) octets.push(0xc0 | (code >> 6), 0x80 | (code & 63));
    else if (code < 0x10000) octets.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 63), 0x80 | (code & 63));
    else octets.push(0xf0 | (code >> 18), 0x80 | ((code >> 12) & 63), 0x80 | ((code >> 6) & 63), 0x80 | (code & 63));
  }
  return Uint8Array.from(octets);
}

/** Une adresse `data:image/…` → son type et ses octets ; `null` si ce n'est pas une image intégrée lisible. */
export function decoderAdresseData(adresse: string): { type: string; octets: Uint8Array } | null {
  const m = /^data:([^;,]+)((?:;[^;,]*)*),(.*)$/s.exec(adresse);
  if (m === null) return null;
  const type = (m[1] ?? '').toLowerCase();
  if (EXTENSIONS[type] === undefined) return null;
  const enBase64 = (m[2] ?? '').split(';').includes('base64');
  const octets = enBase64 ? depuisBase64(m[3] ?? '') : depuisPourcent(m[3] ?? '');
  return octets === null ? null : { type, octets };
}

/** L'image d'une adresse `data:`, enregistrée au besoin (numérotée dans l'ordre de rencontre : déterministe). */
function imageDe(adresse: string, registre: RegistreImages): ImageExtraite | null {
  const connue = registre.get(adresse);
  if (connue !== undefined) return connue;
  const decodee = decoderAdresseData(adresse);
  if (decodee === null) return null;
  const n = registre.size + 1;
  const image = { variable: `image${n}`, fichier: `image-${n}.${EXTENSIONS[decodee.type]}`, octets: decodee.octets };
  registre.set(adresse, image);
  return image;
}

/**
 * L'arbre web d'une page, avec chaque `src` intégré remplacé par une RESSOURCE
 * (`ressources: { src: 'image1' }`) : React écrira `src={image1}`, Vue `:src="image1"`.
 * Renvoie aussi les images utilisées par cette page, dans l'ordre, sans doublon.
 */
export function extraireImages(arbre: NoeudWeb, registre: RegistreImages): { arbre: NoeudWeb; images: ImageExtraite[] } {
  const utilisees = new Set<ImageExtraite>();
  const element = <T extends ElementWeb>(e: T): T => {
    const src = e.attributs?.['src'];
    const image = typeof src === 'string' && src.startsWith('data:') ? imageDe(src, registre) : null;
    let resultat: T = e;
    if (image !== null) {
      utilisees.add(image);
      const autres = Object.fromEntries(Object.entries(e.attributs ?? {}).filter(([nom]) => nom !== 'src'));
      resultat = { ...resultat, attributs: autres, ressources: { ...e.ressources, src: image.variable } };
    }
    if (e.interne !== undefined) resultat = { ...resultat, interne: e.interne.map(element) };
    return resultat;
  };
  const noeud = (n: NoeudWeb): NoeudWeb => ({ ...element(n), enfants: n.enfants.map(noeud) });
  const resultat = noeud(arbre);
  return { arbre: resultat, images: [...utilisees] };
}
