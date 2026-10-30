// Phase 13 : préparer une image TÉLÉVERSÉE avant de la ranger dans le modèle.
// Adaptateur (navigateur) : lecture du fichier, réduction d'une grande photo avec
// un <canvas>. Les règles (formats, limites, dimensions) sont dans `outils-images.ts`.
import { COTE_MAX, LIMITE_ADRESSE, LIMITE_FICHIER, TYPES_IMAGES, dimensionsReduites, tailleLisible } from '../outils-images';

export type ImagePreparee = { readonly adresse: string } | { readonly erreur: string };

function lireEnAdresse(fichier: Blob): Promise<string> {
  return new Promise((resoudre, rejeter) => {
    const lecteur = new FileReader();
    lecteur.onload = () => resoudre(String(lecteur.result));
    lecteur.onerror = () => rejeter(lecteur.error ?? new Error('lecture impossible'));
    lecteur.readAsDataURL(fichier);
  });
}

/** Une photo trop grande, redessinée à `COTE_MAX` pixels au plus ; `null` si le navigateur ne sait pas le faire. */
async function reduire(fichier: File): Promise<string | null> {
  if (typeof createImageBitmap !== 'function') return null; // (environnement de test)
  const image = await createImageBitmap(fichier);
  const { largeur, hauteur } = dimensionsReduites(image.width, image.height);
  if (largeur === image.width && hauteur === image.height && fichier.size * 1.4 <= LIMITE_ADRESSE) {
    image.close();
    return null; // déjà assez petite : on garde le fichier tel quel
  }
  const toile = document.createElement('canvas');
  toile.width = largeur;
  toile.height = hauteur;
  const contexte = toile.getContext('2d');
  if (contexte === null) return null;
  contexte.drawImage(image, 0, 0, largeur, hauteur);
  image.close();
  // Le PNG garde la transparence ; s'il reste trop lourd, le WebP la garde aussi, en plus léger.
  const type = fichier.type === 'image/png' ? 'image/png' : fichier.type === 'image/webp' ? 'image/webp' : 'image/jpeg';
  const adresse = toile.toDataURL(type, 0.85);
  return adresse.length <= LIMITE_ADRESSE ? adresse : toile.toDataURL('image/webp', 0.85);
}

/**
 * Un fichier choisi ou déposé → l'adresse `data:` à ranger dans le modèle, ou un message.
 * Un SVG et un GIF (animé) sont gardés tels quels ; une photo de plus de 1 600 px est réduite.
 */
export async function preparerImage(fichier: File): Promise<ImagePreparee> {
  if (!TYPES_IMAGES.includes(fichier.type)) {
    return { erreur: `« ${fichier.name} » n’est pas une image prise en charge (PNG, JPEG, WebP, GIF, SVG, AVIF).` };
  }
  if (fichier.size > LIMITE_FICHIER) return { erreur: `« ${fichier.name} » est trop lourd (${tailleLisible(fichier.size)} ; 20 Mo au plus).` };
  try {
    const garderTelQuel = fichier.type === 'image/svg+xml' || fichier.type === 'image/gif';
    const adresse = (garderTelQuel ? null : await reduire(fichier)) ?? (await lireEnAdresse(fichier));
    if (adresse.length > LIMITE_ADRESSE) {
      return { erreur: `« ${fichier.name} » reste trop lourd pour être rangé dans le document (${tailleLisible(adresse.length)}), même réduit à ${COTE_MAX} px.` };
    }
    return { adresse };
  } catch {
    return { erreur: `« ${fichier.name} » n’a pas pu être lu : le fichier est peut-être abîmé.` };
  }
}
