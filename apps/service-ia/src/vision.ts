// Phase 23 : d'une IMAGE d'interface (capture, maquette, croquis) à un document pivot VALIDE.
//
// Le même chemin que l'agent de la phase 22, avec une image au lieu d'une instruction :
//   image vérifiée (image.ts) → modèle + manuel vision → réparations → NOYAU → correction (≤ 3)
// La boucle est PARTAGÉE avec /agent (produireDocument) : mêmes réparations, même juge.
import type { Message } from 'ollama';
import type { DocumentImbrique, NoeudImbrique } from '@plateforme/format-imbrique';
import { IMAGE_PAR_DEFAUT } from '@plateforme/noyau';
import { produireDocument } from './agent';
import type { Dependances, Etape } from './agent';
import type { Exemple } from './exemples';
import type { ImageLue } from './image';
import { genererManuel } from './manuel';
import type { Reparation } from './reparer';

const INTRO_VISION = `Tu es l'assistant d'un éditeur d'applications sans code. Tu reçois l'IMAGE d'une interface (capture d'écran, maquette ou croquis). Tu rends un « document pivot » : un arbre JSON qui REPRODUIT cette interface avec les composants du catalogue, pour que l'utilisateur la modifie ensuite à la souris.`;

/** Le texte que le modèle met à la place d'une photo : remplacé ensuite par IMAGE_PAR_DEFAUT. */
export const JETON_IMAGE = 'IMAGE';

export const REGLES_VISION = `1. Réponds UNIQUEMENT par un objet JSON : {"resume": "…", "document": {…}}.
2. "document" = {"format": "pivot-imbrique", "versionMetamodele": 3, "racine": {…}}. Un nœud = {"composant", "proprietes", "enfants"}. Aucun "id".
3. La racine est une Application ({"nom": un nom court tiré de l'image}) avec UNE Page ({"titre", "chemin": "/"}). La Page a UN SEUL enfant : un Conteneur "direction": "colonne", avec "x": 0 et "y": 0, qui contient toute l'interface, de haut en bas.
4. Découpe l'image en bandes, de haut en bas (en-tête, contenu, pied de page). Plusieurs éléments côte à côte → un Conteneur "direction": "ligne". Des cartes ou des cases répétées sur plusieurs colonnes → une Grille ("colonnes": leur nombre). Un cadre avec un titre → une Carte (ou une Section).
5. Choisis le composant le plus proche : gros texte → Titre ("niveau" "1" à "3" selon la taille) ; paragraphe → Texte ; rectangle cliquable avec un mot → Bouton ; mot souligné cliquable → Lien ; cadre de saisie avec son libellé → ChampTexte (grand cadre sur plusieurs lignes → ZoneTexte) ; menu à flèche → ListeDeroulante ; ronds à choisir → GroupeRadio ; case carrée → CaseACocher ; petite pastille colorée avec un mot → Badge ; rond avec des initiales → Avatar ; barre à moitié remplie → BarreProgression ; grille de lignes et de colonnes de texte → Tableau ; liste à puces ou numérotée → Liste de Texte ; trait horizontal → Separateur ; photo ou illustration → Image ; onglets → Onglets.
6. Recopie les textes EXACTEMENT, accents, majuscules et ponctuation compris. Un texte illisible devient "…". N'invente AUCUN texte.
7. Une Image a "source": "${JETON_IMAGE}" et une "description" de ce qu'elle montre.
8. Couleurs : le nom de la palette le plus proche ; "#rrggbb" seulement pour un fond ou un bouton dont la couleur domine.
9. "x" et "y" seulement sur l'enfant de la Page. Exception : des éléments qui se chevauchent ou sont posés librement (affiche, bannière) vont dans une ZoneLibre, et ses enfants ont "x" et "y".
10. Aucune logique : pas de Variable, de Requete, d'"actions", de "lieA" ni de {{ }}. On reproduit l'APPARENCE.
11. N'utilise que les composants, propriétés et choix du catalogue, écrits exactement (accents compris). Les nombres sont des nombres JSON (24), les booléens true ou false, les choix des textes ("2").
12. "resume" : 1 à 3 phrases en français : ce que tu as reconnu, et ce que tu n'as pas pu reproduire.`;

export type OptionsManuelVision = { readonly exemples?: readonly Exemple[] };

/** Le manuel vision : catalogue complet, règles de la vision, sans la partie logique (règle 10). */
export const genererManuelVision = (options: OptionsManuelVision = {}): string =>
  genererManuel({ intro: INTRO_VISION, regles: REGLES_VISION, logique: false, exemples: options.exemples ?? [] });

export const MANUEL_VISION = genererManuelVision();

export function messageVision(image: Pick<ImageLue, 'largeur' | 'hauteur'>, consigne: string | undefined): string {
  return [
    `Reproduis l'interface de cette image (${image.largeur} × ${image.hauteur} px).`,
    ...(consigne === undefined || consigne.trim() === '' ? [] : [`Précision de l'utilisateur : « ${consigne.trim()} »`]),
  ].join('\n');
}

/**
 * Après la validation : chaque Image dont la source n'est pas une vraie adresse (le jeton
 * « IMAGE », ou autre chose inventée par le modèle) reçoit l'image par défaut, pour qu'elle
 * s'AFFICHE. Le modèle n'a pas à recopier les ~500 caractères de IMAGE_PAR_DEFAUT.
 */
export function completerImages(document: DocumentImbrique): { document: DocumentImbrique; remplacees: number } {
  let remplacees = 0;
  const vraieAdresse = (v: unknown) => typeof v === 'string' && /^(https?:|data:image\/)/.test(v);
  const parcourir = (n: NoeudImbrique): NoeudImbrique => {
    let proprietes = n.proprietes;
    if (n.composant === 'Image' && !vraieAdresse(n.proprietes['source'])) {
      proprietes = { ...proprietes, source: IMAGE_PAR_DEFAUT };
      remplacees += 1;
    }
    return { ...n, proprietes, ...(n.enfants === undefined ? {} : { enfants: n.enfants.map(parcourir) }) };
  };
  return { document: { ...document, racine: parcourir(document.racine) }, remplacees };
}

export type DependancesVision = Pick<Dependances, 'modele' | 'catalogue' | 'reparations'> & {
  /** Le manuel envoyé au modèle. Défaut : MANUEL_VISION (l'évaluation en compare d'autres). */
  readonly manuel?: string;
};

export type ResultatVision = (
  | {
      readonly succes: true;
      readonly document: DocumentImbrique;
      readonly resume: string;
      readonly reparations: readonly Reparation[];
      readonly avertissements: readonly string[];
      readonly imagesRemplacees: number;
      readonly tours: number;
    }
  | { readonly succes: false; readonly erreurs: readonly string[]; readonly tours: number }
) & { readonly image: { readonly type: string; readonly largeur: number; readonly hauteur: number }; readonly etapes: readonly Etape[]; readonly dureeMs: number };

export async function executerVision(image: ImageLue, consigne: string | undefined, deps: DependancesVision): Promise<ResultatVision> {
  const debut = performance.now();
  const etapes: Etape[] = [];
  const messages: Message[] = [
    { role: 'system', content: deps.manuel ?? MANUEL_VISION },
    // L'image reste dans ce PREMIER message : aux tours de correction, le modèle la voit toujours.
    { role: 'user', content: messageVision(image, consigne), images: [image.base64] },
  ];
  const fin = await produireDocument(messages, deps, etapes);
  const decrite = { type: image.type, largeur: image.largeur, hauteur: image.hauteur };
  const dureeMs = Math.round(performance.now() - debut);
  if (!fin.succes) return { ...fin, image: decrite, etapes, dureeMs };
  const { document, remplacees } = completerImages(fin.document);
  return { ...fin, document, imagesRemplacees: remplacees, image: decrite, etapes, dureeMs };
}
