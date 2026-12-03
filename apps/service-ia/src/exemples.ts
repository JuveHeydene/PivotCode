// Les EXEMPLES complets du manuel (few-shot) : une instruction, le document AVANT,
// le document APRÈS, et le résumé attendu. Un petit modèle imite bien un exemple,
// alors qu'il lit mal une longue liste de règles.
//
// Ils sont écrits au format imbriqué SANS identifiants (le plus simple à lire), et un
// test les fait passer par `depuisImbrique` : un exemple faux n'arrivera jamais au modèle.
import type { DocumentImbrique, NoeudImbrique } from '@plateforme/format-imbrique';

export type Exemple = {
  readonly titre: string;
  readonly instruction: string;
  /** Le chemin du composant sélectionné dans « avant » (racine.enfants[0]…), ou null. */
  readonly selection: string | null;
  readonly avant: DocumentImbrique;
  readonly apres: DocumentImbrique;
  readonly resume: string;
};

const doc = (racine: NoeudImbrique): DocumentImbrique => ({ format: 'pivot-imbrique', versionMetamodele: 3, racine });
const app = (enfants: NoeudImbrique[]): NoeudImbrique => ({ composant: 'Application', proprietes: { nom: 'Mon application' }, enfants });
const page = (enfants: NoeudImbrique[], extra: Record<string, string> = {}): NoeudImbrique => ({
  composant: 'Page',
  proprietes: { titre: 'Accueil', chemin: '/', ...extra },
  enfants,
});
const variable = (nom: string, type: string, valeur: string): NoeudImbrique => ({ composant: 'Variable', proprietes: { nom, type, valeur } });

/** 1. Une API : la tâche principale de l'agent (une requête, sa variable, une liaison). */
const meteo: Exemple = {
  titre: 'Afficher une donnée venant d’une API',
  instruction: 'Affiche la température actuelle de Douala dans ce texte.',
  selection: 'racine.enfants[0].enfants[0]',
  avant: doc(app([page([{ composant: 'Texte', proprietes: { contenu: 'Météo', x: 24, y: 24 } }])])),
  apres: doc(
    app([
      page([{ composant: 'Texte', proprietes: { contenu: 'Douala : {{ chargementMeteo ? "…" : temperatureDouala + " °C" }}', x: 24, y: 24 } }], {
        auChargement: 'appeler chargerMeteo',
      }),
      variable('temperatureDouala', 'nombre', '0'),
      variable('chargementMeteo', 'booléen', 'faux'),
      {
        composant: 'Requete',
        proprietes: {
          nom: 'chargerMeteo',
          methode: 'GET',
          adresse: 'https://api.open-meteo.com/v1/forecast?latitude=4.05&longitude=9.7&current=temperature_2m',
          extraire: 'reponse.current.temperature_2m',
          resultat: 'temperatureDouala',
          chargement: 'chargementMeteo',
        },
      },
    ]),
  ),
  resume: 'Le texte affiche maintenant la température actuelle de Douala, lue sur le service Open-Meteo à l’ouverture de la page.',
};

/**
 * 2. Un formulaire : un Conteneur en COLONNE place ses enfants lui-même (pas de x / y
 * à calculer, aucun chevauchement) ; chaque champ est relié à sa variable ; le bouton agit.
 */
const formulaire: Exemple = {
  titre: 'Un formulaire relié à des variables',
  instruction: 'Ajoute un formulaire de contact (nom et courriel) avec un bouton Envoyer noir.',
  selection: null,
  avant: doc(app([page([{ composant: 'Titre', proprietes: { contenu: 'Contact', niveau: '1', x: 24, y: 24 } }])])),
  apres: doc(
    app([
      page([
        { composant: 'Titre', proprietes: { contenu: 'Contact', niveau: '1', x: 24, y: 24 } },
        {
          composant: 'Conteneur',
          proprietes: { direction: 'colonne', espacement: 12, largeur: 360, x: 24, y: 96 },
          enfants: [
            { composant: 'ChampTexte', proprietes: { libelle: 'Nom', lieA: 'nom', requis: true } },
            { composant: 'ChampTexte', proprietes: { libelle: 'Courriel', genre: 'email', lieA: 'courriel', requis: true } },
            { composant: 'Bouton', proprietes: { libelle: 'Envoyer', couleur: '#000000', actions: 'notifier "Merci " + nom + " !"' } },
          ],
        },
      ]),
      variable('nom', 'texte', ''),
      variable('courriel', 'texte', ''),
    ]),
  ),
  resume: 'Un formulaire avec le nom et le courriel est ajouté sous le titre ; le bouton noir « Envoyer » affiche un message de remerciement.',
};

/** 3. Une liste répétée : un conteneur répété pour chaque élément d'une liste d'objets. */
const liste: Exemple = {
  titre: 'Répéter un modèle pour chaque élément d’une liste',
  instruction: 'Affiche la liste des produits avec leur prix.',
  selection: null,
  avant: doc(app([page([]), variable('produits', 'liste', '[{"nom":"Pain","prix":1},{"nom":"Lait","prix":2}]')])),
  apres: doc(
    app([
      page([
        {
          composant: 'Conteneur',
          proprietes: { direction: 'colonne', espacement: 8, repeterPour: 'produits', x: 24, y: 24 },
          enfants: [{ composant: 'Texte', proprietes: { contenu: '{{ index + 1 }}. {{ element.nom }} : {{ element.prix }} €' } }],
        },
      ]),
      variable('produits', 'liste', '[{"nom":"Pain","prix":1},{"nom":"Lait","prix":2}]'),
    ]),
  ),
  resume: 'La page affiche chaque produit sur une ligne, avec son numéro et son prix.',
};

export const EXEMPLES: readonly Exemple[] = [meteo, formulaire, liste];
