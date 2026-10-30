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
  choix: ['gauche', 'centre', 'droite'],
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
      { nom: 'contenu', libelle: 'Contenu', type: 'texte', defaut: 'Nouveau texte', obligatoire: true },
      {
        nom: 'taille',
        libelle: 'Taille',
        type: 'choix',
        choix: ['petit', 'moyen', 'grand'],
        defaut: 'moyen',
        obligatoire: false,
      },
      couleur('neutre'),
      { nom: 'gras', libelle: 'Gras', type: 'booleen', defaut: false, obligatoire: false },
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
      { nom: 'contenu', libelle: 'Contenu', type: 'texte', defaut: 'Nouveau titre', obligatoire: true },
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
      { nom: 'texte', libelle: 'Texte du lien', type: 'texte', defaut: 'Nouveau lien', obligatoire: true },
      { nom: 'adresse', libelle: 'Adresse (URL)', type: 'texte', defaut: 'https://example.com', obligatoire: true },
      { nom: 'nouvelOnglet', libelle: 'Ouvrir dans un nouvel onglet', type: 'booleen', defaut: false, obligatoire: false },
      couleur('primaire'),
      { nom: 'souligne', libelle: 'Souligné', type: 'booleen', defaut: true, obligatoire: false },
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
      desactive,
      marge,
    ],
  },
  {
    nom: 'ListeDeroulante',
    libelle: 'Liste déroulante',
    categorie: 'formulaires',
    accepteEnfants: false,
    proprietes: [libelleChamp('Votre choix'), options, selection, desactive, pleineLargeur(true), marge],
  },

  // ======================= Actions =======================
  {
    nom: 'Bouton',
    libelle: 'Bouton',
    categorie: 'actions',
    accepteEnfants: false,
    proprietes: [
      { nom: 'libelle', libelle: 'Libellé', type: 'texte', defaut: 'Bouton', obligatoire: true },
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
      { nom: 'texte', libelle: 'Texte', type: 'texte', defaut: 'Nouveau', obligatoire: true },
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
    enfantsPermis: ['Page'], // une application ne contient QUE des pages
    parentsPermis: [], // racine seulement
  },
  {
    nom: 'Page',
    libelle: 'Page',
    categorie: 'application',
    accepteEnfants: true,
    proprietes: [
      { nom: 'titre', libelle: 'Titre de la page', type: 'texte', defaut: 'Accueil', obligatoire: true },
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
function communes(defauts: { largeur?: number; hauteur?: number; fond?: string } = {}): DefinitionPropriete[] {
  const groupe = 'Taille et fond';
  return [
    { nom: 'largeur', libelle: 'Largeur (px)', type: 'nombre', defaut: defauts.largeur ?? 0, min: 0, obligatoire: false, groupe },
    { nom: 'hauteur', libelle: 'Hauteur (px)', type: 'nombre', defaut: defauts.hauteur ?? 0, min: 0, obligatoire: false, groupe },
    { nom: 'fond', libelle: 'Couleur de fond', type: 'couleur', aucunPermis: true, defaut: defauts.fond ?? 'aucun', obligatoire: false, groupe },
  ];
}

/** Valeurs par défaut des propriétés communes qui diffèrent selon le composant. */
const DEFAUTS_COMMUNS: Readonly<Record<string, { largeur?: number; hauteur?: number; fond?: string }>> = {
  ZoneLibre: { hauteur: 480 },
  Page: { hauteur: 480 },
  Image: { largeur: 240, hauteur: 160 }, // Image : largeur 0 = toute la place (règle de rendu)
  Carte: { fond: 'blanc' },
  BarreProgression: { hauteur: 8 }, // l'épaisseur de la barre
};

/** Le catalogue de base : chaque composant visible reçoit les propriétés communes. */
export const composantsDeBase: readonly DefinitionComposant[] = definitionsPropres.map((d) =>
  d.nom === 'Application' ? d : { ...d, proprietes: [...d.proprietes, ...communes(DEFAUTS_COMMUNS[d.nom])] },
);
