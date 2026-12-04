// Phase 23 : l'image reçue par POST /vision, vérifiée AVANT d'aller au modèle.
//
// Le type et les dimensions sont lus dans les OCTETS de l'image (signature et en-tête), jamais
// dans ce que le client annonce : un « image/png » qui n'en est pas une est refusé ici, avec
// un message clair, au lieu d'une erreur obscure d'Ollama.
// Aucune dépendance (pas de sharp) : on ne décode pas l'image, on lit seulement son en-tête.
// La réduction à 1024 px est faite AVANT l'envoi (l'éditeur, le jeu de test) ; ici, on vérifie.

export const TAILLE_MAX_OCTETS = 5 * 1024 * 1024;
/** Bord le plus long (D23-0b) : ≈ 1 000 jetons par image, textes encore lisibles (étape 0). */
export const COTE_MAX = 1024;
export const COTE_MIN = 16;

export type TypeImage = 'png' | 'jpeg' | 'webp' | 'gif';

export type ImageLue = {
  readonly type: TypeImage;
  readonly largeur: number;
  readonly hauteur: number;
  readonly octets: number;
  /** Le base64 SANS le préfixe « data:…;base64, » : la forme qu'attend Ollama. */
  readonly base64: string;
};

export type LectureImage = { readonly succes: true; readonly image: ImageLue } | { readonly succes: false; readonly erreur: string };

const u16le = (b: Uint8Array, i: number) => (b[i] ?? 0) | ((b[i + 1] ?? 0) << 8);
const u16be = (b: Uint8Array, i: number) => ((b[i] ?? 0) << 8) | (b[i + 1] ?? 0);
const u24le = (b: Uint8Array, i: number) => u16le(b, i) | ((b[i + 2] ?? 0) << 16);
const u32be = (b: Uint8Array, i: number) => u16be(b, i) * 0x10000 + u16be(b, i + 2);
const ascii = (b: Uint8Array, debut: number, fin: number) => String.fromCharCode(...b.subarray(debut, fin));

/** Le type et les dimensions, lus dans l'en-tête ; null si ce n'est pas une image reconnue. */
export function dimensions(b: Uint8Array): { type: TypeImage; largeur: number; hauteur: number } | null {
  // PNG : signature de 8 octets, puis le bloc IHDR (largeur, hauteur sur 4 octets, gros-boutiste).
  if (b.length >= 24 && b[0] === 0x89 && ascii(b, 1, 4) === 'PNG' && ascii(b, 12, 16) === 'IHDR') {
    return { type: 'png', largeur: u32be(b, 16), hauteur: u32be(b, 20) };
  }
  // GIF : « GIF87a » ou « GIF89a », puis largeur et hauteur sur 2 octets (petit-boutiste).
  if (b.length >= 10 && /^GIF8[79]a$/.test(ascii(b, 0, 6))) {
    return { type: 'gif', largeur: u16le(b, 6), hauteur: u16le(b, 8) };
  }
  // WebP : « RIFF » … « WEBP », puis un bloc VP8 (avec pertes), VP8L (sans pertes) ou VP8X (étendu).
  if (b.length >= 30 && ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 12) === 'WEBP') {
    const bloc = ascii(b, 12, 16);
    if (bloc === 'VP8 ') return { type: 'webp', largeur: u16le(b, 26) & 0x3fff, hauteur: u16le(b, 28) & 0x3fff };
    if (bloc === 'VP8L') {
      const [b1, b2, b3, b4] = [b[21] ?? 0, b[22] ?? 0, b[23] ?? 0, b[24] ?? 0];
      return { type: 'webp', largeur: 1 + (b1 | ((b2 & 0x3f) << 8)), hauteur: 1 + ((b2 >> 6) | (b3 << 2) | ((b4 & 0x0f) << 10)) };
    }
    if (bloc === 'VP8X') return { type: 'webp', largeur: 1 + u24le(b, 24), hauteur: 1 + u24le(b, 27) };
    return null;
  }
  // JPEG : FF D8, puis des segments ; les dimensions sont dans le premier segment SOF
  // (C0 à CF, sauf C4 = tables de Huffman, C8 = réservé, CC = codage arithmétique).
  if (b.length >= 4 && b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) return null;
      const marqueur = b[i + 1] ?? 0;
      if (marqueur === 0xff) {
        i += 1; // octet de remplissage
        continue;
      }
      if (marqueur >= 0xd0 && marqueur <= 0xd7) {
        i += 2; // marqueurs sans longueur
        continue;
      }
      if (marqueur >= 0xc0 && marqueur <= 0xcf && marqueur !== 0xc4 && marqueur !== 0xc8 && marqueur !== 0xcc) {
        return { type: 'jpeg', largeur: u16be(b, i + 7), hauteur: u16be(b, i + 5) };
      }
      i += 2 + u16be(b, i + 2);
    }
    return null;
  }
  return null;
}

/** Lit l'image envoyée en base64 (avec ou sans préfixe data:) et la vérifie. */
export function lireImage(texte: string): LectureImage {
  const base64 = texte.trim().replace(/^data:[^,]*;base64,/, '');
  if (base64 === '' || !/^[A-Za-z0-9+/\s]*={0,2}$/.test(base64)) return { succes: false, erreur: "L'image doit être du base64 (avec ou sans « data:image/…;base64, »)." };
  // Taille décodée, calculée AVANT de décoder : on ne décode pas 50 Mo pour les refuser.
  const propre = base64.replace(/\s/g, '');
  const octets = Math.floor((propre.length * 3) / 4) - (propre.endsWith('==') ? 2 : propre.endsWith('=') ? 1 : 0);
  if (octets > TAILLE_MAX_OCTETS) return { succes: false, erreur: `Image trop lourde : ${(octets / 1024 / 1024).toFixed(1)} Mo (5 Mo au plus).` };
  const d = dimensions(Buffer.from(propre, 'base64'));
  if (d === null) return { succes: false, erreur: 'Format non reconnu : PNG, JPEG, WebP ou GIF seulement.' };
  if (Math.max(d.largeur, d.hauteur) > COTE_MAX) {
    return { succes: false, erreur: `Image trop grande : ${d.largeur} × ${d.hauteur} px. Réduis-la à ${COTE_MAX} px au plus sur son plus grand côté.` };
  }
  if (Math.min(d.largeur, d.hauteur) < COTE_MIN) return { succes: false, erreur: `Image trop petite : ${d.largeur} × ${d.hauteur} px.` };
  return { succes: true, image: { ...d, octets, base64: propre } };
}
