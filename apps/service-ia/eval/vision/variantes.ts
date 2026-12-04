// Phase 23, étape 2 : les VARIANTES du manuel vision comparées sur le jeu de mise au point.
// Chaque variante garde son texte ici, FIGÉ : un résultat se rejoue même après un changement du
// manuel par défaut (src/vision.ts). Retenue : v5 = le manuel v3 (MANUEL_VISION) + SCHEMA_VISION.
import { genererManuel } from '../../src/manuel';
import { EXEMPLE_VISION, INTRO_VISION, SCHEMA_VISION, formaterExempleVision } from '../../src/vision';

export { EXEMPLE_VISION };

/** v1 : les règles de l'étape 1 (copie figée de l'ancien REGLES_VISION, au 04/12/2026). */
export const REGLES_V1 = `1. Réponds UNIQUEMENT par un objet JSON : {"resume": "…", "document": {…}}.
2. "document" = {"format": "pivot-imbrique", "versionMetamodele": 3, "racine": {…}}. Un nœud = {"composant", "proprietes", "enfants"}. Aucun "id".
3. La racine est une Application ({"nom": un nom court tiré de l'image}) avec UNE Page ({"titre", "chemin": "/"}). La Page a UN SEUL enfant : un Conteneur "direction": "colonne", avec "x": 0 et "y": 0, qui contient toute l'interface, de haut en bas.
4. Découpe l'image en bandes, de haut en bas (en-tête, contenu, pied de page). Plusieurs éléments côte à côte → un Conteneur "direction": "ligne". Des cartes ou des cases répétées sur plusieurs colonnes → une Grille ("colonnes": leur nombre). Un cadre avec un titre → une Carte (ou une Section).
5. Choisis le composant le plus proche : gros texte → Titre ("niveau" "1" à "3" selon la taille) ; paragraphe → Texte ; rectangle cliquable avec un mot → Bouton ; mot souligné cliquable → Lien ; cadre de saisie avec son libellé → ChampTexte (grand cadre sur plusieurs lignes → ZoneTexte) ; menu à flèche → ListeDeroulante ; ronds à choisir → GroupeRadio ; case carrée → CaseACocher ; petite pastille colorée avec un mot → Badge ; rond avec des initiales → Avatar ; barre à moitié remplie → BarreProgression ; grille de lignes et de colonnes de texte → Tableau ; liste à puces ou numérotée → Liste de Texte ; trait horizontal → Separateur ; photo ou illustration → Image ; onglets → Onglets.
6. Recopie les textes EXACTEMENT, accents, majuscules et ponctuation compris. Un texte illisible devient "…". N'invente AUCUN texte.
7. Une Image a "source": "IMAGE" et une "description" de ce qu'elle montre.
8. Couleurs : le nom de la palette le plus proche ; "#rrggbb" seulement pour un fond ou un bouton dont la couleur domine.
9. "x" et "y" seulement sur l'enfant de la Page. Exception : des éléments qui se chevauchent ou sont posés librement (affiche, bannière) vont dans une ZoneLibre, et ses enfants ont "x" et "y".
10. Aucune logique : pas de Variable, de Requete, d'"actions", de "lieA" ni de {{ }}. On reproduit l'APPARENCE.
11. N'utilise que les composants, propriétés et choix du catalogue, écrits exactement (accents compris). Les nombres sont des nombres JSON (24), les booléens true ou false, les choix des textes ("2").
12. "resume" : 1 à 3 phrases en français : ce que tu as reconnu, et ce que tu n'as pas pu reproduire.`;

/**
 * v2 : v1 + des règles contre les défauts VUS à l'étape 1 (le formulaire de la vitrine) :
 * champs étroits, tailles en px inventées, « Nom * * », « Votre nom » en valeur, propriétés
 * par défaut recopiées (police, interligne, visibleSi "true"…), boutons empilés.
 */
export const REGLES_V2 = `${REGLES_V1}
13. N'écris QUE les propriétés que l'image montre. Omets celles qui gardent leur valeur par défaut : pas de police, d'interligne, de marge, d'espacementLettres, de casse ni de visibleSi.
14. Jamais de "largeur" ni de "hauteur" (en px), sauf pour une Image ou une Forme : la mise en page en flux donne les tailles. Un champ, une liste déroulante, un tableau ou un bouton qui occupe TOUTE la largeur → "pleineLargeur": true.
15. Un champ de saisie : le texte gris DANS le cadre → "indication" ; un texte noir déjà saisi → "valeur". Un libellé qui finit par « * » : écris-le SANS l'astérisque, et ajoute "requis": true.
16. Une Carte ou une Section sans titre visible : "titre": "".
17. Des boutons côte à côte → un Conteneur "direction": "ligne" ; s'ils sont à droite, "justification": "fin". Un bouton plein et coloré est "principal" (le défaut), un bouton blanc à bordure est "variante": "secondaire".`;

/**
 * v4 : v2 + une règle contre le défaut vu par la mesure sur v1 et v3 (cas « taches ») : le modèle
 * recopie « 1. Choisir le sujet » dans une Liste numérotée, qui affiche déjà « 1. ».
 */
export const REGLES_V4 = `${REGLES_V2}
18. Une Liste numérotée ("numerotee": true) ou à puces écrit ELLE-MÊME les numéros et les puces : dans ses Texte, recopie le texte SANS « 1. », « 2. » ni « • ».`;

const manuel = (regles: string, exemple = false) => [genererManuel({ intro: INTRO_VISION, regles, logique: false, exemples: [] }), ...(exemple ? [formaterExempleVision(EXEMPLE_VISION)] : [])].join('\n');

export const VARIANTES: Readonly<Record<string, string>> = {
  v1: manuel(REGLES_V1),
  v2: manuel(REGLES_V2),
  v3: manuel(REGLES_V2, true),
  v4: manuel(REGLES_V4, true),
  /** v5 : le manuel de v3, et la FORME imposée à la génération (SCHEMA_VISION, blocage 5). */
  v5: manuel(REGLES_V2, true),
};

/** La contrainte de sortie de chaque variante : v1 à v4 ont été mesurées avec 'json'. */
export const FORMATS: Readonly<Record<string, 'json' | Record<string, unknown>>> = { v1: 'json', v2: 'json', v3: 'json', v4: 'json', v5: SCHEMA_VISION };
