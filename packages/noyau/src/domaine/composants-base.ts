import { NOMS_COULEURS } from './composant';
import type { DefinitionComposant, DefinitionPropriete } from './composant';

// Ajouter un composant = ajouter une entrée ici. La palette, le panneau de
// propriétés, la validation et les deux JSON Schema s'adaptent sans modification.
// Pour qu'il s'affiche, il faut aussi une règle de rendu dans @plateforme/rendu-web.
//
// Phase 2 : propriétés de mise en page et de style, toutes FACULTATIVES pour
// que les documents de la phase 1 restent valides (versionMetamodele = 1 à l'époque).
// Phase 5 : 20 composants de plus, rangés par rubrique ; les propriétés
// obligatoires des nouveaux composants ont toutes une valeur par défaut, et les
// anciens composants n'ont rien perdu : les documents existants restent valides.

// Phase 10 : la version 2 du métamodèle. Chaque composant (sauf l'Application) a
// trois propriétés COMMUNES : largeur, hauteur et couleur de fond (voir `communes`).
// Une couleur est un nom de la palette OU une couleur libre (type 'couleur').

/** Noms des couleurs de la palette. Le modèle contient ces NOMS, ou une couleur libre #rrggbb. */
export const COULEURS = NOMS_COULEURS;

/**
 * Phase 9 : les valeurs PAR DÉFAUT de la palette. Elles étaient dans rendu-web
 * (D36) ; elles deviennent les valeurs par défaut du THÈME d'une application,
 * donc une donnée du catalogue. rendu-web les reprend telles quelles (D118).
 */
export const PALETTE_PAR_DEFAUT: Readonly<Record<(typeof COULEURS)[number], string>> = {
  primaire: '#2f6fde',
  secondaire: '#7c3aed',
  succes: '#1f9d55',
  danger: '#c4352b',
  neutre: '#1d2129',
  gris: '#6b7280',
  clair: '#f4f5f7',
  blanc: '#ffffff',
};

/** Nom de la propriété de thème d'une couleur : primaire → couleurPrimaire. */
export const proprieteDeTheme = (nom: string): string => `couleur${nom.charAt(0).toUpperCase()}${nom.slice(1)}`;

const LIBELLES_COULEURS: Readonly<Record<(typeof COULEURS)[number], string>> = {
  primaire: 'Couleur primaire',
  secondaire: 'Couleur secondaire',
  succes: 'Couleur « succès »',
  danger: 'Couleur « danger »',
  neutre: 'Couleur neutre (texte)',
  gris: 'Gris',
  clair: 'Couleur claire (fonds)',
  blanc: 'Blanc',
};

/** Phase 9 : le THÈME d'une application, une propriété par couleur (forme #rrggbb). */
const theme: readonly DefinitionPropriete[] = COULEURS.map((nom) => ({
  nom: proprieteDeTheme(nom),
  libelle: LIBELLES_COULEURS[nom],
  type: 'texte' as const,
  defaut: PALETTE_PAR_DEFAUT[nom],
  motif: '^#[0-9a-fA-F]{6}$',
  presentation: 'couleur' as const,
  obligatoire: false,
}));


/** Les noms d'icônes disponibles (les dessins sont dans @plateforme/rendu-web). */
export const ICONES = [
  'etoile',
  'coeur',
  'maison',
  'utilisateur',
  'recherche',
  'panier',
  'courriel',
  'cloche',
  'calendrier',
  'info',
  'coche',
  'croix',
  'plus',
  'fleche',
] as const;

// --- Propriétés réutilisées par plusieurs composants -------------------------

const marge: DefinitionPropriete = {
  nom: 'marge',
  libelle: 'Marge externe (px)',
  type: 'nombre',
  defaut: 0,
  min: 0,
  obligatoire: false,
};


const bordure: DefinitionPropriete = { nom: 'bordure', libelle: 'Bordure', type: 'booleen', defaut: false, obligatoire: false };
const arrondi: DefinitionPropriete = { nom: 'arrondi', libelle: 'Arrondi (px)', type: 'nombre', defaut: 0, min: 0, obligatoire: false };
const desactive: DefinitionPropriete = { nom: 'desactive', libelle: 'Désactivé', type: 'booleen', defaut: false, obligatoire: false };

/**
 * Phase 19 : un champ RELIÉ à une variable : il montre sa valeur, et la saisie la change.
 * Vide : le champ n'est relié à rien (sa « valeur de départ » s'applique).
 */
const lieA: DefinitionPropriete = { nom: 'lieA', libelle: 'Relié à la variable', type: 'texte', presentation: 'variable', defaut: '', obligatoire: false };

const espacement = (defaut: number): DefinitionPropriete => ({
  nom: 'espacement',
  libelle: 'Espacement (px)',
  type: 'nombre',
  defaut,
  min: 0,
  obligatoire: false,
});

const margeInterne = (defaut: number): DefinitionPropriete => ({
  nom: 'margeInterne',
  libelle: 'Marge interne (px)',
  type: 'nombre',
  defaut,
  min: 0,
  obligatoire: false,
});

const couleur = (defaut: string): DefinitionPropriete => ({
  nom: 'couleur',
  libelle: 'Couleur',
  type: 'couleur',
  defaut,
  obligatoire: false,
});

const alignementTexte: DefinitionPropriete = {
  nom: 'alignementTexte',
  libelle: 'Alignement du texte',
  type: 'choix',
  choix: ['gauche', 'centre', 'droite', 'justifie'], // phase 15 : justifié
  defaut: 'gauche',
  obligatoire: false,
};

const libelleChamp = (defaut: string): DefinitionPropriete => ({
  nom: 'libelle',
  libelle: 'Libellé',
  type: 'texte',
  defaut,
  obligatoire: true,
});

const pleineLargeur = (defaut: boolean): DefinitionPropriete => ({
  nom: 'pleineLargeur',
  libelle: 'Pleine largeur',
  type: 'booleen',
  defaut,
  obligatoire: false,
});

/**
 * Phase 13 : le CADRAGE d'une image, sans la modifier. Le point (cadrageX, cadrageY),
 * en % de l'image, reste visible quand le cadre la coupe ; le zoom agrandit autour
 * de ce point. Facultatives : un ancien document prend les valeurs par défaut.
 */
const cadrage: readonly DefinitionPropriete[] = [
  { nom: 'cadrageX', libelle: 'Point visible, horizontal (%)', type: 'nombre', defaut: 50, min: 0, max: 100, groupe: 'Cadrage', obligatoire: false },
  { nom: 'cadrageY', libelle: 'Point visible, vertical (%)', type: 'nombre', defaut: 50, min: 0, max: 100, groupe: 'Cadrage', obligatoire: false },
  { nom: 'zoom', libelle: 'Zoom (%)', type: 'nombre', defaut: 100, min: 100, max: 400, groupe: 'Cadrage', obligatoire: false },
];

/**
 * Phase 16 : les FORMES proposées. Le métamodèle ne connaît que leur NOM ; leur dessin
 * (un contour en pourcentages) est une règle de rendu, dans `rendu-web` (comme les icônes).
 */
export const NOMS_FORMES = [
  'rectangle',
  'rectangle arrondi',
  'cercle',
  'demi-cercle',
  'triangle',
  'triangle rectangle',
  'losange',
  'trapèze',
  'parallélogramme',
  'pentagone',
  'hexagone',
  'octogone',
  'étoile',
  'étoile à 6 branches',
  'croix',
  'flèche droite',
  'flèche gauche',
  'flèche haut',
  'flèche bas',
  'chevron',
  'bulle',
  'cœur',
  'cône',
  'lune',
  'goutte',
  'éclair',
] as const;

/**
 * Phase 20 : RÉPÉTER un conteneur : ses enfants sont un MODÈLE, affiché une fois par élément
 * de la liste ; dans ce modèle, `element` est l'élément courant et `index` son rang (0, 1…).
 */
const repeterPour: DefinitionPropriete = {
  nom: 'repeterPour',
  libelle: 'Répéter pour chaque élément de (une liste)',
  type: 'texte',
  presentation: 'expression',
  defaut: '',
  obligatoire: false,
  groupe: 'Logique',
};

const options: DefinitionPropriete = {
  nom: 'options',
  libelle: 'Options',
  type: 'texte',
  multiligne: true,
  presentation: 'liste', // phase 12 : un éditeur de liste
  defaut: 'Option 1\nOption 2\nOption 3',
  obligatoire: true,
};

const selection: DefinitionPropriete = {
  nom: 'selection',
  libelle: 'Option choisie au départ',
  type: 'texte',
  presentation: 'option', // phase 12 : à choisir parmi les options
  source: 'options',
  defaut: 'Option 1',
  obligatoire: false,
};

/**
 * Position d'un enfant dans une Zone libre (ou une Page) : propriétés ATTACHÉES
 * (voir composant.ts). Phase 7 : la taille du cadre y était aussi attachée ; en
 * phase 10, la taille devient COMMUNE à tous les éléments (migration v1 → v2).
 */
const positions: readonly DefinitionPropriete[] = [
  { nom: 'x', libelle: 'Position X (px)', type: 'nombre', defaut: 0, min: 0, obligatoire: false },
  { nom: 'y', libelle: 'Position Y (px)', type: 'nombre', defaut: 0, min: 0, obligatoire: false },
];

/** Phase 8 : une RÉFÉRENCE vers une page de l'application ('' = aucune). */
const versPage = (libelle: string): DefinitionPropriete => ({
  nom: 'versPage',
  libelle,
  type: 'reference',
  cible: 'Page',
  defaut: '',
  obligatoire: false,
});

/** Image par défaut : un dessin SVG intégré (aucune dépendance au réseau). */
export const IMAGE_PAR_DEFAUT =
  'data:image/svg+xml,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 160"><rect width="240" height="160" fill="#e5e7eb"/>' +
      '<circle cx="80" cy="56" r="18" fill="#c4c9d2"/><path d="M20 140 90 80l40 36 30-24 60 48z" fill="#c4c9d2"/></svg>',
  );

const definitionsPropres: readonly DefinitionComposant[] = [
  // ======================= Conteneurs =======================
  {
    nom: 'Conteneur',
    libelle: 'Conteneur',
    categorie: 'conteneurs',
    accepteEnfants: true,
    proprietes: [
      {
        nom: 'direction',
        libelle: 'Direction',
        type: 'choix',
        choix: ['colonne', 'ligne'],
        defaut: 'colonne',
        obligatoire: false,
      },
      espacement(8),
      {
        nom: 'alignement',
        libelle: 'Alignement des enfants',
        type: 'choix',
        choix: ['debut', 'centre', 'fin', 'etirer'],
        defaut: 'debut',
        obligatoire: false,
      },
      {
        nom: 'justification',
        libelle: 'Répartition des enfants',
        type: 'choix',
        choix: ['debut', 'centre', 'fin', 'espace'],
        defaut: 'debut',
        obligatoire: false,
      },
      margeInterne(8),
      bordure,
      arrondi,
      marge,
      repeterPour,
    ],
    // « Ligne » et « Colonne » ne sont pas des composants de plus : ce sont des
    // Conteneurs avec une direction déjà choisie (une seule notion dans le modèle).
    variantes: [
      { libelle: 'Ligne', proprietes: { direction: 'ligne' } },
      { libelle: 'Colonne', proprietes: { direction: 'colonne' } },
    ],
  },
  {
    nom: 'ZoneLibre',
    libelle: 'Zone libre',
    categorie: 'conteneurs',
    accepteEnfants: true,
    proprietes: [
      bordure,
      arrondi,
      marge,
    ],
    proprietesEnfants: positions,
  },
  {
    nom: 'Grille',
    libelle: 'Grille',
    categorie: 'conteneurs',
    accepteEnfants: true,
    proprietes: [
      { nom: 'colonnes', libelle: 'Nombre de colonnes', type: 'nombre', defaut: 3, min: 1, max: 12, obligatoire: false },
      espacement(12),
      margeInterne(0),
      marge,
      repeterPour,
    ],
  },
  {
    nom: 'Section',
    libelle: 'Section',
    categorie: 'conteneurs',
    accepteEnfants: true,
    proprietes: [
      { nom: 'titre', libelle: 'Titre (facultatif)', type: 'texte', defaut: 'Nouvelle section', obligatoire: false },
      espacement(12),
      margeInterne(24),
      bordure,
      arrondi,
      marge,
    ],
  },
  {
    nom: 'Espace',
    libelle: 'Espace',
    categorie: 'conteneurs',
    accepteEnfants: false,
    proprietes: [{ nom: 'taille', libelle: 'Taille (px)', type: 'nombre', defaut: 24, min: 0, obligatoire: false }],
  },

  // ======================= Typographie =======================
  {
    nom: 'Texte',
    libelle: 'Texte',
    categorie: 'typographie',
    accepteEnfants: false,
    proprietes: [
      // Phase 15 : des passages mis en forme dans le texte (**gras**, *italique*…).
      { nom: 'contenu', libelle: 'Contenu', type: 'texte', multiligne: true, presentation: 'texte-riche', defaut: 'Nouveau texte', obligatoire: true, liaison: true },
      {
        nom: 'taille',
        libelle: 'Taille',
        type: 'choix',
        choix: ['petit', 'moyen', 'grand'],
        defaut: 'moyen',
        obligatoire: false,
      },
      couleur('neutre'),
      alignementTexte,
      marge,
    ],
  },
  {
    nom: 'Titre',
    libelle: 'Titre',
    categorie: 'typographie',
    accepteEnfants: false,
    proprietes: [
      { nom: 'contenu', libelle: 'Contenu', type: 'texte', defaut: 'Nouveau titre', obligatoire: true, liaison: true },
      {
        nom: 'niveau',
        libelle: 'Niveau (1 = le plus important)',
        type: 'choix',
        choix: ['1', '2', '3', '4', '5', '6'],
        defaut: '2',
        obligatoire: false,
      },
      couleur('neutre'),
      alignementTexte,
      marge,
    ],
  },
  {
    nom: 'Lien',
    libelle: 'Lien',
    categorie: 'typographie',
    accepteEnfants: false,
    proprietes: [
      { nom: 'texte', libelle: 'Texte du lien', type: 'texte', defaut: 'Nouveau lien', obligatoire: true, liaison: true },
      { nom: 'adresse', libelle: 'Adresse (URL)', type: 'texte', defaut: 'https://example.com', obligatoire: true },
      { nom: 'nouvelOnglet', libelle: 'Ouvrir dans un nouvel onglet', type: 'booleen', defaut: false, obligatoire: false },
      couleur('primaire'),
      versPage('Aller à la page (remplace l’adresse)'),
      marge,
    ],
  },

  // ======================= Formulaires =======================
  {
    nom: 'ChampTexte',
    libelle: 'Champ texte',
    categorie: 'formulaires',
    accepteEnfants: false,
    proprietes: [
      libelleChamp('Libellé'),
      { nom: 'indication', libelle: 'Texte indicatif', type: 'texte', defaut: '', obligatoire: false },
      {
        nom: 'genre',
        libelle: 'Genre de saisie',
        type: 'choix',
        choix: ['texte', 'email', 'motDePasse', 'nombre', 'date', 'telephone'],
        defaut: 'texte',
        obligatoire: false,
      },
      { nom: 'valeur', libelle: 'Valeur de départ', type: 'texte', defaut: '', obligatoire: false },
      { nom: 'requis', libelle: 'Saisie obligatoire', type: 'booleen', defaut: false, obligatoire: false },
      lieA,
      desactive,
      pleineLargeur(true),
      marge,
    ],
  },
  {
    nom: 'ZoneTexte',
    libelle: 'Zone de texte',
    categorie: 'formulaires',
    accepteEnfants: false,
    proprietes: [
      libelleChamp('Message'),
      { nom: 'indication', libelle: 'Texte indicatif', type: 'texte', defaut: '', obligatoire: false },
      { nom: 'valeur', libelle: 'Valeur de départ', type: 'texte', multiligne: true, defaut: '', obligatoire: false },
      { nom: 'lignes', libelle: 'Nombre de lignes', type: 'nombre', defaut: 4, min: 1, max: 30, obligatoire: false },
      lieA,
      desactive,
      pleineLargeur(true),
      marge,
    ],
  },
  {
    nom: 'CaseACocher',
    libelle: 'Case à cocher',
    categorie: 'formulaires',
    accepteEnfants: false,
    proprietes: [
      libelleChamp('J’accepte les conditions'),
      { nom: 'coche', libelle: 'Cochée au départ', type: 'booleen', defaut: false, obligatoire: false },
      lieA,
      desactive,
      marge,
    ],
  },
  {
    nom: 'GroupeRadio',
    libelle: 'Boutons radio',
    categorie: 'formulaires',
    accepteEnfants: false,
    proprietes: [
      libelleChamp('Votre choix'),
      options,
      selection,
      {
        nom: 'direction',
        libelle: 'Direction',
        type: 'choix',
        choix: ['colonne', 'ligne'],
        defaut: 'colonne',
        obligatoire: false,
      },
      lieA,
      desactive,
      marge,
    ],
  },
  {
    nom: 'ListeDeroulante',
    libelle: 'Liste déroulante',
    categorie: 'formulaires',
    accepteEnfants: false,
    proprietes: [libelleChamp('Votre choix'), options, selection, lieA, desactive, pleineLargeur(true), marge],
  },

  // ======================= Actions =======================
  {
    nom: 'Bouton',
    libelle: 'Bouton',
    categorie: 'actions',
    accepteEnfants: false,
    proprietes: [
      { nom: 'libelle', libelle: 'Libellé', type: 'texte', defaut: 'Bouton', obligatoire: true, liaison: true },
      // Phase 18 : ce que fait le bouton AU CLIC, une action par ligne (avant d'aller à une page).
      { nom: 'actions', libelle: 'Au clic', type: 'texte', multiligne: true, presentation: 'actions', defaut: '', obligatoire: false },
      {
        nom: 'variante',
        libelle: 'Variante',
        type: 'choix',
        choix: ['principal', 'secondaire'],
        defaut: 'principal',
        obligatoire: false,
      },
      couleur('primaire'),
      pleineLargeur(false),
      desactive,
      versPage('Aller à la page (au clic)'),
      marge,
    ],
  },
  {
    nom: 'Icone',
    libelle: 'Icône',
    categorie: 'actions',
    accepteEnfants: false,
    proprietes: [
      { nom: 'icone', libelle: 'Icône', type: 'choix', choix: ICONES, defaut: 'etoile', obligatoire: true },
      { nom: 'taille', libelle: 'Taille (px)', type: 'nombre', defaut: 24, min: 8, max: 256, obligatoire: false },
      couleur('neutre'),
      { nom: 'description', libelle: 'Description (lecteurs d’écran)', type: 'texte', defaut: '', obligatoire: false },
      marge,
    ],
  },

  // ======================= Affichage de données =======================
  {
    nom: 'Image',
    libelle: 'Image',
    categorie: 'donnees',
    accepteEnfants: false,
    proprietes: [
      // Phase 13 : une adresse, ou une image téléversée (adresse `data:`, extraite en fichier à l'export).
      { nom: 'source', libelle: 'Image', type: 'texte', presentation: 'image', defaut: IMAGE_PAR_DEFAUT, obligatoire: true },
      { nom: 'description', libelle: 'Description (texte alternatif)', type: 'texte', defaut: 'Image', obligatoire: true },
      {
        nom: 'ajustement',
        libelle: 'Ajustement',
        type: 'choix',
        choix: ['couvrir', 'contenir'],
        defaut: 'couvrir',
        obligatoire: false,
      },
      ...cadrage,
      arrondi,
      marge,
    ],
  },
  {
    nom: 'Liste',
    libelle: 'Liste',
    categorie: 'donnees',
    accepteEnfants: true,
    proprietes: [
      { nom: 'numerotee', libelle: 'Numérotée', type: 'booleen', defaut: false, obligatoire: false },
      espacement(4),
      marge,
      repeterPour,
    ],
  },
  {
    nom: 'Tableau',
    libelle: 'Tableau',
    categorie: 'donnees',
    accepteEnfants: false,
    proprietes: [
      {
        nom: 'entetes',
        libelle: 'En-têtes (séparés par ;)',
        type: 'texte',
        defaut: 'Nom;Rôle;Ville',
        obligatoire: true,
      },
      {
        nom: 'lignes',
        libelle: 'Contenu du tableau',
        type: 'texte',
        multiligne: true,
        presentation: 'tableau', // phase 12 : une grille qui édite aussi les en-têtes
        source: 'entetes',
        defaut: 'Awa;Développeuse;Dakar\nKoffi;Designer;Abidjan',
        obligatoire: true,
      },
      { nom: 'rayures', libelle: 'Lignes rayées', type: 'booleen', defaut: true, obligatoire: false },
      // Phase 20 : les lignes viennent d'une LISTE d'objets ; chaque colonne lit le champ de son en-tête.
      { nom: 'donnees', libelle: 'Données (une liste ; vide = les lignes ci-dessus)', type: 'texte', presentation: 'expression', defaut: '', obligatoire: false, groupe: 'Logique' },
      pleineLargeur(true),
      marge,
    ],
  },
  {
    nom: 'Carte',
    libelle: 'Carte',
    categorie: 'donnees',
    accepteEnfants: true,
    proprietes: [
      { nom: 'titre', libelle: 'Titre (facultatif)', type: 'texte', defaut: 'Titre de la carte', obligatoire: false },
      espacement(8),
      margeInterne(16),
      { nom: 'ombre', libelle: 'Ombre', type: 'booleen', defaut: true, obligatoire: false },
      { ...arrondi, defaut: 10 },
      marge,
    ],
  },
  {
    nom: 'Badge',
    libelle: 'Badge',
    categorie: 'donnees',
    accepteEnfants: false,
    proprietes: [
      { nom: 'texte', libelle: 'Texte', type: 'texte', defaut: 'Nouveau', obligatoire: true, liaison: true },
      couleur('primaire'),
      {
        nom: 'variante',
        libelle: 'Variante',
        type: 'choix',
        choix: ['plein', 'contour'],
        defaut: 'plein',
        obligatoire: false,
      },
      marge,
    ],
  },
  {
    nom: 'Avatar',
    libelle: 'Avatar',
    categorie: 'donnees',
    accepteEnfants: false,
    proprietes: [
      { nom: 'initiales', libelle: 'Initiales', type: 'texte', defaut: 'AB', obligatoire: true },
      { nom: 'image', libelle: 'Photo (facultative)', type: 'texte', presentation: 'image', defaut: '', obligatoire: false },
      { nom: 'taille', libelle: 'Taille (px)', type: 'nombre', defaut: 48, min: 16, max: 256, obligatoire: false },
      couleur('primaire'),
      marge,
    ],
  },

  // ======================= Fenêtres et onglets (phase 19) =======================
  {
    // Une MODALE : une fenêtre par-dessus la page, ouverte quand sa variable (booléen) est vraie.
    nom: 'Modale',
    libelle: 'Modale',
    categorie: 'conteneurs',
    accepteEnfants: true,
    proprietes: [
      { nom: 'titre', libelle: 'Titre', type: 'texte', defaut: 'Fenêtre', obligatoire: true, liaison: true },
      { nom: 'ouverture', libelle: 'Ouverte quand la variable est vraie', type: 'texte', presentation: 'variable', defaut: '', obligatoire: false },
      espacement(12),
      margeInterne(20),
    ],
  },
  {
    // Des ONGLETS : une barre d'onglets reliée à une variable ; l'enfant n° i est le contenu de l'onglet n° i.
    nom: 'Onglets',
    libelle: 'Onglets',
    categorie: 'conteneurs',
    accepteEnfants: true,
    proprietes: [
      { nom: 'onglets', libelle: 'Onglets', type: 'texte', multiligne: true, presentation: 'liste', defaut: 'Profil\nRéglages', obligatoire: true },
      { nom: 'variable', libelle: 'Onglet choisi (variable)', type: 'texte', presentation: 'variable', defaut: '', obligatoire: false },
      couleur('primaire'),
      marge,
    ],
  },

  // ======================= Formes (phase 16) =======================
  {
    nom: 'Forme',
    libelle: 'Forme',
    categorie: 'formes',
    accepteEnfants: false,
    proprietes: [
      { nom: 'forme', libelle: 'Forme', type: 'choix', choix: NOMS_FORMES, presentation: 'formes', defaut: 'rectangle arrondi', obligatoire: false },
      { nom: 'texte', libelle: 'Texte dans la forme', type: 'texte', defaut: '', obligatoire: false, liaison: true },
      { ...couleur('primaire'), libelle: 'Couleur de remplissage' },
      {
        nom: 'remplissage',
        libelle: 'Remplissage',
        type: 'choix',
        choix: ['uni', 'dégradé linéaire', 'dégradé radial', 'dégradé conique'],
        defaut: 'uni',
        obligatoire: false,
      },
      { nom: 'couleur2', libelle: 'Seconde couleur (dégradé)', type: 'couleur', defaut: 'secondaire', obligatoire: false },
      { nom: 'angleDegrade', libelle: 'Angle du dégradé (°)', type: 'nombre', defaut: 135, min: 0, max: 360, obligatoire: false },
      { nom: 'contour', libelle: 'Contour (px)', type: 'nombre', defaut: 0, min: 0, max: 20, obligatoire: false },
      { nom: 'couleurContour', libelle: 'Couleur du contour', type: 'couleur', defaut: 'neutre', obligatoire: false },
      { nom: 'ombre', libelle: 'Ombre portée', type: 'booleen', defaut: false, obligatoire: false },
      { nom: 'opacite', libelle: 'Opacité (%)', type: 'nombre', defaut: 100, min: 0, max: 100, obligatoire: false },
      marge,
    ],
    // Des entrées de palette pour les formes les plus courantes : UN seul composant dans le modèle.
    variantes: [
      { libelle: 'Cercle', proprietes: { forme: 'cercle' } },
      { libelle: 'Triangle', proprietes: { forme: 'triangle' } },
      { libelle: 'Losange', proprietes: { forme: 'losange' } },
      { libelle: 'Trapèze', proprietes: { forme: 'trapèze' } },
      { libelle: 'Hexagone', proprietes: { forme: 'hexagone' } },
      { libelle: 'Étoile', proprietes: { forme: 'étoile', couleur: '#f5b301' } },
      { libelle: 'Cœur', proprietes: { forme: 'cœur', couleur: 'danger' } },
      { libelle: 'Flèche', proprietes: { forme: 'flèche droite' } },
      { libelle: 'Bulle', proprietes: { forme: 'bulle', texte: 'Bonjour !', couleur: 'clair', couleurContour: 'gris', contour: 2 } },
      { libelle: 'Cône', proprietes: { forme: 'cône', remplissage: 'dégradé linéaire', angleDegrade: 90 } },
      { libelle: 'Disque conique', proprietes: { forme: 'cercle', remplissage: 'dégradé conique', angleDegrade: 0 } },
    ],
  },

  // ======================= Structure =======================
  {
    nom: 'Separateur',
    libelle: 'Séparateur',
    categorie: 'structure',
    accepteEnfants: false,
    proprietes: [
      { nom: 'epaisseur', libelle: 'Épaisseur (px)', type: 'nombre', defaut: 1, min: 1, max: 16, obligatoire: false },
      couleur('gris'),
      { ...marge, defaut: 8 },
    ],
  },
  {
    nom: 'BarreProgression',
    libelle: 'Barre de progression',
    categorie: 'structure',
    accepteEnfants: false,
    proprietes: [
      { nom: 'valeur', libelle: 'Avancement (%)', type: 'nombre', defaut: 60, min: 0, max: 100, obligatoire: true },
      couleur('primaire'),
      { nom: 'description', libelle: 'Description (lecteurs d’écran)', type: 'texte', defaut: 'Progression', obligatoire: false },
      marge,
    ],
  },

  // ======================= Application (phase 8) =======================
  // Ni l'un ni l'autre n'est dans la palette : ils ont des parents imposés.
  {
    nom: 'Application',
    libelle: 'Application',
    categorie: 'application',
    accepteEnfants: true,
    proprietes: [{ nom: 'nom', libelle: 'Nom de l’application', type: 'texte', defaut: 'Mon application', obligatoire: true }, ...theme],
    // Phase 8 : des pages ; phase 18 : des variables (l'état de l'application, partagé par ses pages).
    // Phase 21 : et des requêtes (les API qu'elle appelle).
    enfantsPermis: ['Page', 'Variable', 'Requete'],
    parentsPermis: [], // racine seulement
  },
  {
    // Phase 18 : une VARIABLE de l'application (son état). Un nœud, comme une page :
    // pas de nouvelle forme de document, et l'unicité du nom est la règle R10.
    nom: 'Variable',
    libelle: 'Variable',
    categorie: 'application',
    accepteEnfants: false,
    nonVisuel: true,
    parentsPermis: ['Application'],
    proprietes: [
      { nom: 'nom', libelle: 'Nom', type: 'texte', motif: '^[A-Za-z_][A-Za-z0-9_]*$', unique: true, defaut: 'variable', obligatoire: true },
      { nom: 'type', libelle: 'Type', type: 'choix', choix: ['texte', 'nombre', 'booléen', 'liste'], defaut: 'texte', obligatoire: false },
      { nom: 'valeur', libelle: 'Valeur de départ', type: 'texte', multiligne: true, defaut: '', obligatoire: false },
    ],
  },
  {
    // Phase 21 : une REQUÊTE vers une API (HTTP). Un nœud non visuel de l'application, comme
    // une variable : « appeler nom » l'exécute ; sa réponse (JSON) va dans une variable.
    nom: 'Requete',
    libelle: 'Requête (API)',
    categorie: 'application',
    accepteEnfants: false,
    nonVisuel: true,
    parentsPermis: ['Application'],
    proprietes: [
      { nom: 'nom', libelle: 'Nom', type: 'texte', motif: '^[A-Za-z_][A-Za-z0-9_]*$', unique: true, defaut: 'requete', obligatoire: true },
      { nom: 'methode', libelle: 'Méthode', type: 'choix', choix: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'], defaut: 'GET', obligatoire: false },
      { nom: 'adresse', libelle: 'Adresse (URL)', type: 'texte', liaison: true, defaut: 'https://', obligatoire: true },
      { nom: 'corps', libelle: 'Corps envoyé (JSON ; vide = aucun)', type: 'texte', presentation: 'expression', defaut: '', obligatoire: false },
      { nom: 'resultat', libelle: 'Ranger la réponse dans', type: 'texte', presentation: 'variable', defaut: '', obligatoire: false },
      { nom: 'extraire', libelle: 'Extraire de la réponse (vide = tout)', type: 'texte', presentation: 'expression', locaux: ['reponse'], defaut: '', obligatoire: false },
      { nom: 'chargement', libelle: 'Variable « en cours » (booléen)', type: 'texte', presentation: 'variable', defaut: '', obligatoire: false },
      { nom: 'erreur', libelle: 'Variable « erreur » (texte)', type: 'texte', presentation: 'variable', defaut: '', obligatoire: false },
    ],
  },
  {
    nom: 'Page',
    libelle: 'Page',
    categorie: 'application',
    accepteEnfants: true,
    proprietes: [
      { nom: 'titre', libelle: 'Titre de la page', type: 'texte', defaut: 'Accueil', obligatoire: true },
      // Phase 21 : les actions exécutées quand la page s'AFFICHE (par exemple « appeler produits »).
      { nom: 'auChargement', libelle: 'Au chargement de la page', type: 'texte', multiligne: true, presentation: 'actions', defaut: '', obligatoire: false },
      {
        nom: 'chemin',
        libelle: 'Chemin (adresse)',
        type: 'texte',
        defaut: '/',
        obligatoire: true,
        motif: '^/[a-z0-9/-]*$',
        unique: true,
      },
    ],
    parentsPermis: ['Application'], // une page n'existe que dans une application
    // Une page place ses enfants librement, comme une Zone libre.
    proprietesEnfants: positions,
  },
];

/**
 * Phase 10 : les trois propriétés COMMUNES, avec leurs valeurs par défaut.
 * 0 = taille naturelle (largeur, hauteur) ; « aucun » = pas de fond.
 * Pour un composant qui contient d'autres éléments, la hauteur est une hauteur
 * MINIMALE (le contenu peut l'agrandir) ; pour les autres, une hauteur fixe.
 */
function communes(defauts: { largeur?: number; hauteur?: number; fond?: string; sansFond?: true; sansRotation?: true; sansCondition?: true } = {}): DefinitionPropriete[] {
  const groupe = 'Taille et fond';
  return [
    { nom: 'largeur', libelle: 'Largeur (px)', type: 'nombre', defaut: defauts.largeur ?? 0, min: 0, obligatoire: false, groupe },
    { nom: 'hauteur', libelle: 'Hauteur (px)', type: 'nombre', defaut: defauts.hauteur ?? 0, min: 0, obligatoire: false, groupe },
    ...(defauts.sansFond === true
      ? []
      : [{ nom: 'fond', libelle: 'Couleur de fond', type: 'couleur', aucunPermis: true, defaut: defauts.fond ?? 'aucun', obligatoire: false, groupe } as const]),
    // Phase 17 : tout élément peut être INCLINÉ (degrés, autour de son centre). Même nom que
    // la rotation des formes (phase 16) : les documents existants restent valides.
    ...(defauts.sansRotation === true
      ? []
      : [{ nom: 'rotation', libelle: 'Rotation (°)', type: 'nombre', defaut: 0, min: -180, max: 180, obligatoire: false, groupe } as const]),
    // Phase 19 : l'AFFICHAGE CONDITIONNEL de tout élément : une expression ; vide = toujours visible.
    ...(defauts.sansCondition === true
      ? []
      : [{ nom: 'visibleSi', libelle: 'Visible si (vide = toujours)', type: 'texte', presentation: 'expression', defaut: '', obligatoire: false, groupe: 'Logique' } as const]),
  ];
}

/**
 * Phase 15 : la MISE EN FORME DU TEXTE, pour les composants dont le contenu est un texte.
 * Une valeur « neutre » (police « défaut », taille 0, casse « normale »…) laisse le style
 * propre du composant. `gras` et `souligne` existaient déjà (Texte, Lien) : mêmes noms,
 * donc les documents existants restent valides.
 */
export const POLICES = ['défaut', 'Arial', 'Verdana', 'Trebuchet MS', 'Georgia', 'Times New Roman', 'Courier New', 'Monospace', 'Manuscrite'] as const;

function typographie(defauts: { gras?: boolean; souligne?: boolean }): DefinitionPropriete[] {
  const groupe = 'Mise en forme du texte';
  const bascule = (nom: string, libelle: string, bouton: string, defaut = false): DefinitionPropriete => ({ nom, libelle, type: 'booleen', bouton, defaut, obligatoire: false, groupe });
  return [
    bascule('gras', 'Gras', 'G', defauts.gras),
    bascule('italique', 'Italique', 'I'),
    bascule('souligne', 'Souligné', 'S', defauts.souligne),
    bascule('barre', 'Barré', 'ab'),
    { nom: 'police', libelle: 'Police', type: 'choix', choix: POLICES, defaut: 'défaut', obligatoire: false, groupe },
    { nom: 'tailleTexte', libelle: 'Taille du texte (px)', type: 'nombre', defaut: 0, min: 0, max: 200, obligatoire: false, groupe },
    { nom: 'couleurTexte', libelle: 'Couleur du texte', type: 'couleur', aucunPermis: true, defaut: 'aucun', obligatoire: false, groupe },
    { nom: 'interligne', libelle: 'Interligne (%)', type: 'nombre', defaut: 0, min: 0, max: 400, obligatoire: false, groupe },
    { nom: 'espacementLettres', libelle: 'Espacement des lettres (px)', type: 'nombre', defaut: 0, min: -5, max: 40, obligatoire: false, groupe },
    { nom: 'casse', libelle: 'Casse', type: 'choix', choix: ['normale', 'majuscules', 'minuscules', 'capitales initiales'], defaut: 'normale', obligatoire: false, groupe },
  ];
}

/** Phase 15 : les composants dont le texte se met en forme, et leurs valeurs par défaut propres. */
const TYPOGRAPHIE: Readonly<Record<string, { gras?: boolean; souligne?: boolean }>> = {
  Texte: {},
  Titre: { gras: true },
  Lien: { souligne: true },
  Bouton: {},
  Badge: { gras: true },
  Forme: {}, // phase 16 : le texte dans la forme
};

function typographieDe(composant: string): DefinitionPropriete[] {
  const defauts = TYPOGRAPHIE[composant];
  return defauts === undefined ? [] : typographie(defauts);
}

/** Valeurs par défaut des propriétés communes qui diffèrent selon le composant. */
const DEFAUTS_COMMUNS: Readonly<Record<string, { largeur?: number; hauteur?: number; fond?: string; sansFond?: true; sansRotation?: true; sansCondition?: true }>> = {
  Modale: { largeur: 420, fond: 'blanc', sansRotation: true }, // centrée par translate : pas de rotation
  // Phase 16 : une forme a son propre remplissage ; un « fond » rectangulaire derrière elle n'aurait pas de sens.
  Forme: { largeur: 120, hauteur: 120, sansFond: true },
  ZoneLibre: { hauteur: 480 },
  Page: { hauteur: 480, sansRotation: true, sansCondition: true }, // phase 17 : on ne penche pas une page entière ; phase 19 : une page est toujours visible
  Image: { largeur: 240, hauteur: 160 }, // Image : largeur 0 = toute la place (règle de rendu)
  Carte: { fond: 'blanc' },
  BarreProgression: { hauteur: 8 }, // l'épaisseur de la barre
};

/** Le catalogue de base : chaque composant visible reçoit les propriétés communes. */
export const composantsDeBase: readonly DefinitionComposant[] = definitionsPropres.map((d) =>
  d.nom === 'Application' || d.nonVisuel === true ? d : { ...d, proprietes: [...d.proprietes, ...typographieDe(d.nom), ...communes(DEFAUTS_COMMUNS[d.nom])] },
);
