// Phase 23 (étape 3) : préparer une CAPTURE avant de l'envoyer au service IA.
// Adaptateur (navigateur) : l'image est redessinée en PNG, le côté le plus long ramené à
// 1 024 px (la limite du service). Le PNG garde le texte net : c'est lui que le modèle lit.
import { LIMITE_FICHIER, tailleLisible } from '../outils-images';
import { TYPES_VISION, dimensionsVision } from '../outils-vision';

export type ImageVision = { readonly image: string; readonly largeur: number; readonly hauteur: number } | { readonly erreur: string };

function lireEnAdresse(fichier: Blob): Promise<string> {
  return new Promise((resoudre, rejeter) => {
    const lecteur = new FileReader();
    lecteur.onload = () => resoudre(String(lecteur.result));
    lecteur.onerror = () => rejeter(lecteur.error ?? new Error('lecture impossible'));
    lecteur.readAsDataURL(fichier);
  });
}

export async function preparerImageVision(fichier: File): Promise<ImageVision> {
  if (!TYPES_VISION.includes(fichier.type)) return { erreur: `« ${fichier.name} » n’est pas une image prise en charge (PNG, JPEG, WebP, GIF, AVIF).` };
  if (fichier.size > LIMITE_FICHIER) return { erreur: `« ${fichier.name} » est trop lourd (${tailleLisible(fichier.size)} ; 20 Mo au plus).` };
  try {
    // (environnement de test : pas de <canvas> ; le fichier part tel quel, le service vérifie)
    if (typeof createImageBitmap !== 'function') return { image: await lireEnAdresse(fichier), largeur: 0, hauteur: 0 };
    const bitmap = await createImageBitmap(fichier);
    const { largeur, hauteur } = dimensionsVision(bitmap.width, bitmap.height);
    if (Math.min(largeur, hauteur) < 16) {
      bitmap.close();
      return { erreur: `« ${fichier.name} » est trop petite (${bitmap.width} × ${bitmap.height} px) pour être lue.` };
    }
    const toile = document.createElement('canvas');
    toile.width = largeur;
    toile.height = hauteur;
    const contexte = toile.getContext('2d');
    if (contexte === null) return { erreur: 'Le navigateur ne sait pas redessiner cette image.' };
    contexte.fillStyle = '#ffffff'; // une capture transparente se lit sur fond blanc
    contexte.fillRect(0, 0, largeur, hauteur);
    contexte.drawImage(bitmap, 0, 0, largeur, hauteur);
    bitmap.close();
    return { image: toile.toDataURL('image/png'), largeur, hauteur };
  } catch {
    return { erreur: `« ${fichier.name} » n’a pas pu être lue : le fichier est peut-être abîmé.` };
  }
}
