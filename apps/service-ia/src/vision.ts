// Phase 23 : d'une IMAGE d'interface (capture, maquette, croquis) à un document pivot VALIDE.
//
// Le même chemin que l'agent de la phase 22, avec une image au lieu d'une instruction :
//   image vérifiée (image.ts) → modèle + manuel vision → réparations → NOYAU → correction (≤ 3)
// La boucle est PARTAGÉE avec /agent (produireDocument) : mêmes réparations, même juge.
import type { Message } from 'ollama';
import type { DocumentImbrique, NoeudImbrique } from '@plateforme/format-imbrique';
import { IMAGE_PAR_DEFAUT } from '@plateforme/noyau';
import type { ValeurPropriete } from '@plateforme/noyau';
import { produireDocument } from './agent';
import type { Dependances, Etape } from './agent';
import type { Exemple } from './exemples';
import type { ImageLue } from './image';
import { genererManuel } from './manuel';
import type { Reparation } from './reparer';

export const INTRO_VISION = `Tu es l'assistant d'un éditeur d'applications sans code. Tu reçois l'IMAGE d'une interface (capture d'écran, maquette ou croquis). Tu rends un « document pivot » : un arbre JSON qui REPRODUIT cette interface avec les composants du catalogue, pour que l'utilisateur la modifie ensuite à la souris.`;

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
12. "resume" : 1 à 3 phrases en français : ce que tu as reconnu, et ce que tu n'as pas pu reproduire.
13. N'écris QUE les propriétés que l'image montre. Omets celles qui gardent leur valeur par défaut : pas de police, d'interligne, de marge, d'espacementLettres, de casse ni de visibleSi.
14. Jamais de "largeur" ni de "hauteur" (en px), sauf pour une Image ou une Forme : la mise en page en flux donne les tailles. Un champ, une liste déroulante, un tableau ou un bouton qui occupe TOUTE la largeur → "pleineLargeur": true.
15. Un champ de saisie : le texte gris DANS le cadre → "indication" ; un texte noir déjà saisi → "valeur". Un libellé qui finit par « * » : écris-le SANS l'astérisque, et ajoute "requis": true.
16. Une Carte ou une Section sans titre visible : "titre": "".
17. Des boutons côte à côte → un Conteneur "direction": "ligne" ; s'ils sont à droite, "justification": "fin". Un bouton plein et coloré est "principal" (le défaut), un bouton blanc à bordure est "variante": "secondaire".`;

export type OptionsManuelVision = { readonly exemples?: readonly Exemple[] };

const n = (composant: string, proprietes: Record<string, ValeurPropriete>, enfants?: NoeudImbrique[]): NoeudImbrique => ({ composant, proprietes, ...(enfants === undefined ? {} : { enfants }) });

/**
 * L'exemple du manuel vision (variante v3 de l'étape 2, retenue après mesure). Une interface qui n'est PAS dans le jeu de mise au point : un exemple
 * copié d'un cas mesuré gonflerait la mesure. L'image est DÉCRITE (une image en exemple coûterait
 * ≈ 1 000 jetons et du temps de lecture à chaque appel).
 */
export const EXEMPLE_VISION: { readonly image: string; readonly resume: string; readonly document: DocumentImbrique } = {
  image:
    "une carte blanche sans titre, pleine largeur. En haut, un gros titre « Restez informé », puis un paragraphe gris « Recevez nos nouveautés par e-mail. ». Puis deux champs sur toute la largeur : « Prénom » (texte gris « Votre prénom » dans le cadre) et « E-mail * » (texte gris « nom@exemple.com »). Puis « Fréquence » avec deux ronds côte à côte, « Chaque semaine » et « Chaque mois » (choisi). En bas à droite, un bouton blanc à bordure « Plus tard » et un bouton bleu « S'inscrire ».",
  resume: 'Une carte d’inscription : un titre, un texte, deux champs, un choix de fréquence et deux boutons alignés à droite.',
  document: {
    format: 'pivot-imbrique',
    versionMetamodele: 3,
    racine: n('Application', { nom: 'Lettre' }, [
      n('Page', { titre: 'Lettre', chemin: '/' }, [
        n('Conteneur', { direction: 'colonne', x: 0, y: 0 }, [
          n('Carte', { titre: '' }, [
            n('Titre', { contenu: 'Restez informé', niveau: '2' }),
            n('Texte', { contenu: 'Recevez nos nouveautés par e-mail.', couleur: 'gris' }),
            n('ChampTexte', { libelle: 'Prénom', indication: 'Votre prénom', pleineLargeur: true }),
            n('ChampTexte', { libelle: 'E-mail', indication: 'nom@exemple.com', genre: 'email', requis: true, pleineLargeur: true }),
            n('GroupeRadio', { libelle: 'Fréquence', options: 'Chaque semaine\nChaque mois', selection: 'Chaque mois', direction: 'ligne' }),
            n('Conteneur', { direction: 'ligne', justification: 'fin', espacement: 8 }, [n('Bouton', { libelle: 'Plus tard', variante: 'secondaire' }), n('Bouton', { libelle: "S'inscrire" })]),
          ]),
        ]),
      ]),
    ]),
  },
};

export const formaterExempleVision = (e: typeof EXEMPLE_VISION): string =>
  [`=== EXEMPLE ===`, `L'image montre ${e.image}`, `Réponse : ${JSON.stringify({ resume: e.resume, document: e.document })}`].join('\n');

/**
 * Le manuel vision : catalogue complet, règles de la vision, sans la partie logique (règle 10),
 * puis l'exemple décrit. C'est la variante v3 de l'étape 2 (mesurée : voir eval/vision/variantes.ts).
 */
export const genererManuelVision = (options: OptionsManuelVision = {}): string =>
  [genererManuel({ intro: INTRO_VISION, regles: REGLES_VISION, logique: false, exemples: options.exemples ?? [] }), formaterExempleVision(EXEMPLE_VISION)].join('\n');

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

/**
 * Le schéma JSON de la FORME d'un document (étape 2, blocage 5), passé à Ollama dans `format` :
 * la génération ne peut plus écrire que cette forme. Un nœud a exactement « composant »,
 * « proprietes » et « enfants » (une liste de NŒUDS), chacun une fois, et rien d'autre. Il
 * empêche les trois défauts vus : des « enfants » en double, « propriete » au singulier, des
 * textes au lieu de nœuds dans « enfants » (puis la boucle). Les composants et leurs propriétés
 * ne sont PAS dans le schéma (373 Ko pour le schéma complet, phase 22) : le noyau juge après.
 */
export const SCHEMA_VISION: Readonly<Record<string, unknown>> = {
  type: 'object',
  properties: {
    resume: { type: 'string' },
    document: {
      type: 'object',
      properties: { format: { type: 'string', enum: ['pivot-imbrique'] }, versionMetamodele: { type: 'integer', enum: [3] }, racine: { $ref: '#/$defs/noeud' } },
      required: ['format', 'versionMetamodele', 'racine'],
      additionalProperties: false,
    },
  },
  required: ['resume', 'document'],
  additionalProperties: false,
  $defs: {
    noeud: {
      type: 'object',
      properties: { composant: { type: 'string' }, proprietes: { type: 'object' }, enfants: { type: 'array', items: { $ref: '#/$defs/noeud' } } },
      required: ['composant', 'proprietes'],
      additionalProperties: false,
    },
  },
};

export type DependancesVision = Pick<Dependances, 'modele' | 'catalogue' | 'reparations'> & {
  /** Le manuel envoyé au modèle. Défaut : MANUEL_VISION (l'évaluation en compare d'autres). */
  readonly manuel?: string;
  /** La contrainte de sortie passée à Ollama. Défaut : SCHEMA_VISION (v5, retenue) ; 'json' pour v1 à v4. */
  readonly format?: 'json' | Record<string, unknown>;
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
  // Aucune logique dans une reproduction (règle 10) : elle est retirée avant le jugement du noyau.
  const fin = await produireDocument(messages, { ...deps, format: deps.format ?? SCHEMA_VISION, sansLogique: true }, etapes);
  const decrite = { type: image.type, largeur: image.largeur, hauteur: image.hauteur };
  const dureeMs = Math.round(performance.now() - debut);
  if (!fin.succes) return { ...fin, image: decrite, etapes, dureeMs };
  const { document, remplacees } = completerImages(fin.document);
  return { ...fin, document, imagesRemplacees: remplacees, image: decrite, etapes, dureeMs };
}
