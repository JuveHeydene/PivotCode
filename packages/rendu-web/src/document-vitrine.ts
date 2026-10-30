// Document VITRINE (phase 5) : les 23 composants du catalogue sur une seule page,
// dont une Zone libre avec des éléments posés à des positions précises.
// Utilisé par le bouton « Charger la vitrine » de l'éditeur, par les tests des
// générateurs et par la recette de parité (canevas = React = Vue).
import { IMAGE_PAR_DEFAUT } from '@plateforme/noyau';
import type { DocumentPivot, Noeud, NoeudId, ValeurPropriete } from '@plateforme/noyau';

type Description = readonly [id: NoeudId, composant: string, proprietes: Record<string, ValeurPropriete>, enfants?: readonly Description[]];

/** Construit le document à partir d'un arbre de descriptions (parentId et enfants sont calculés). */
function construire(racine: Description): DocumentPivot {
  const noeuds: Record<NoeudId, Noeud> = {};
  const pile: [Description, NoeudId | null][] = [[racine, null]];
  while (pile.length > 0) {
    const [[id, composant, proprietes, enfants = []], parentId] = pile.pop()!;
    noeuds[id] = { id, composant, proprietes, parentId, enfants: enfants.map((e) => e[0]) };
    for (const e of enfants) pile.push([e, id]);
  }
  return { versionMetamodele: 3, racineId: racine[0], noeuds };
}

export const documentVitrine: DocumentPivot = construire([
  'vitrine',
  'Conteneur',
  { direction: 'colonne', espacement: 20, alignement: 'etirer', margeInterne: 24, fond: 'clair' },
  [
    ['v-titre', 'Titre', { contenu: 'Vitrine des composants', niveau: '1', couleur: 'primaire' }],
    // Phase 15 : des passages mis en forme, et un texte mis en forme en entier.
    ['v-intro', 'Texte', { contenu: 'Chaque élément de cette page vient du **catalogue**. Le *même* modèle donne __React__ et __Vue__, ~~sans~~ réécriture.', couleur: 'gris' }],
    ['v-citation', 'Texte', { contenu: 'Une citation en Georgia, italique,\nsur deux lignes.', police: 'Georgia', italique: true, tailleTexte: 18, interligne: 150, espacementLettres: 1, alignementTexte: 'centre' }],
    [
      'v-entete',
      'Conteneur',
      { direction: 'ligne', espacement: 12, alignement: 'centre' },
      [
        ['v-avatar', 'Avatar', { initiales: 'AS', couleur: 'secondaire' }],
        ['v-nom', 'Titre', { contenu: 'Adriel S.', niveau: '3', casse: 'majuscules', police: 'Trebuchet MS' }],
        ['v-badge', 'Badge', { texte: 'Nouveau', couleur: 'succes' }],
        ['v-badge2', 'Badge', { texte: 'Bêta', variante: 'contour', couleur: 'danger', rotation: -10 }], // phase 17 : penché
        ['v-espace', 'Espace', { taille: 32 }],
        ['v-icone', 'Icone', { icone: 'cloche', taille: 28, couleur: 'primaire', description: 'Notifications' }],
        ['v-lien', 'Lien', { texte: 'Documentation', adresse: 'https://example.com/docs', nouvelOnglet: true }],
      ],
    ],
    ['v-sep', 'Separateur', { epaisseur: 2, couleur: 'clair' }],
    [
      'v-grille',
      'Grille',
      { colonnes: 3, espacement: 16 },
      [
        [
          'v-carte1',
          'Carte',
          { titre: 'Projets' },
          [
            ['v-progres', 'BarreProgression', { valeur: 72, couleur: 'succes', description: 'Projets terminés' }],
            ['v-txt1', 'Texte', { contenu: '72 % terminés', taille: 'petit', couleur: 'gris' }],
          ],
        ],
        [
          'v-carte2',
          'Carte',
          { titre: 'Tâches' },
          [
            [
              'v-liste',
              'Liste',
              { numerotee: true },
              [
                ['v-li1', 'Texte', { contenu: 'Écrire le métamodèle' }],
                ['v-li2', 'Texte', { contenu: 'Générer React et Vue' }],
              ],
            ],
          ],
        ],
        ['v-carte3', 'Carte', { titre: 'Photo', ombre: false }, [['v-image', 'Image', { source: IMAGE_PAR_DEFAUT, description: 'Paysage', largeur: 0, hauteur: 96, arrondi: 6 }]]],
      ],
    ],
    [
      'v-formulaire',
      'Section',
      { titre: 'Formulaire', fond: 'blanc', bordure: true, arrondi: 10 },
      [
        ['v-nom-champ', 'ChampTexte', { libelle: 'Nom', indication: 'Votre nom', requis: true }],
        ['v-courriel', 'ChampTexte', { libelle: 'Courriel', genre: 'email', valeur: 'awa@example.com' }],
        ['v-message', 'ZoneTexte', { libelle: 'Message', valeur: 'Bonjour,\nje vous écris…', lignes: 3 }],
        ['v-pays', 'ListeDeroulante', { libelle: 'Pays', options: 'Sénégal\nCôte d’Ivoire\nCameroun', selection: 'Cameroun' }],
        ['v-formule', 'GroupeRadio', { libelle: 'Formule', options: 'Gratuite\nPro', selection: 'Pro', direction: 'ligne' }],
        ['v-cgu', 'CaseACocher', { libelle: 'J’accepte les conditions', coche: true }],
        [
          'v-actions',
          'Conteneur',
          { direction: 'ligne', espacement: 8, justification: 'fin', margeInterne: 0 },
          [
            ['v-annuler', 'Bouton', { libelle: 'Annuler', variante: 'secondaire', couleur: 'neutre' }],
            ['v-envoyer', 'Bouton', { libelle: 'Envoyer' }],
          ],
        ],
      ],
    ],
    ['v-tableau', 'Tableau', { entetes: 'Nom;Rôle;Ville', lignes: 'Awa;Développeuse;Dakar\nKoffi;Designer;Abidjan\nNadia;Cheffe de projet;Douala' }],
    // Phase 19 : des onglets SANS variable (le premier est actif, les contenus restent affichés).
    ['v-onglets', 'Onglets', { onglets: 'Profil\nRéglages' }, [['v-o1', 'Texte', { contenu: 'Contenu du profil' }], ['v-o2', 'Texte', { contenu: 'Contenu des réglages' }]]],
    // Phase 16 : des formes, avec les quatre remplissages, un contour, une ombre, une rotation.
    [
      'v-formes',
      'Grille',
      { colonnes: 4, espacement: 16 },
      [
        ['v-f-cercle', 'Forme', { forme: 'cercle', largeur: 80, hauteur: 80, texte: 'A' }],
        ['v-f-triangle', 'Forme', { forme: 'triangle', largeur: 90, hauteur: 80, couleur: 'succes', contour: 3, couleurContour: 'neutre' }],
        ['v-f-trapeze', 'Forme', { forme: 'trapèze', largeur: 110, hauteur: 70, remplissage: 'dégradé linéaire', angleDegrade: 90 }],
        ['v-f-etoile', 'Forme', { forme: 'étoile', largeur: 80, hauteur: 80, couleur: '#f5b301', ombre: true, rotation: 12 }],
        ['v-f-cone', 'Forme', { forme: 'cône', largeur: 70, hauteur: 90, remplissage: 'dégradé radial', couleur: 'clair', couleur2: 'primaire' }],
        ['v-f-conique', 'Forme', { forme: 'cercle', largeur: 80, hauteur: 80, remplissage: 'dégradé conique', angleDegrade: 0 }],
        ['v-f-coeur', 'Forme', { forme: 'cœur', largeur: 80, hauteur: 72, couleur: 'danger', opacite: 85 }],
        ['v-f-bulle', 'Forme', { forme: 'bulle', largeur: 130, hauteur: 70, texte: 'Bonjour !', couleur: 'clair', couleurTexte: 'neutre', contour: 2, couleurContour: 'gris' }],
      ],
    ],
    [
      'v-libre',
      'ZoneLibre',
      { hauteur: 180, bordure: true, arrondi: 8, fond: 'blanc' },
      [
        ['v-l-titre', 'Titre', { contenu: 'Zone libre', niveau: '4', x: 16, y: 12 }],
        ['v-l-icone', 'Icone', { icone: 'etoile', taille: 40, couleur: 'secondaire', x: 220, y: 60 }],
        ['v-l-bouton', 'Bouton', { libelle: 'Posé ici', x: 24, y: 112, largeur: 160, hauteur: 44, rotation: 6 }],
        ['v-l-badge', 'Badge', { texte: 'x = 320, y = 120', variante: 'contour', x: 320, y: 120 }],
      ],
    ],
  ],
]);
