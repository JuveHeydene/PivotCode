// Phase 23, étape 2 : le jeu de MISE AU POINT des consignes vision.
//
// Six interfaces courantes, écrites à la main au format imbriqué, puis RENDUES en image
// (rendu.ts). Le document est donc la réponse attendue, connue exactement : on mesure la
// fidélité au lieu de la juger à l'œil (guide, B1).
//
// Ce jeu sert à RÉGLER les consignes. Le jeu de TEST de l'étape 4 sera différent : régler et
// évaluer sur les mêmes images surestimerait le résultat.
import type { DocumentImbrique, NoeudImbrique } from '@plateforme/format-imbrique';
import type { ValeurPropriete } from '@plateforme/noyau';

export const n = (composant: string, proprietes: Record<string, ValeurPropriete>, enfants?: NoeudImbrique[]): NoeudImbrique => ({
  composant,
  proprietes,
  ...(enfants === undefined ? {} : { enfants }),
});

/** Une application d'une page, dont tout le contenu est dans un Conteneur en colonne (règle 3). */
export const page = (nom: string, largeur: number, enfants: NoeudImbrique[], fond?: string): DocumentImbrique => ({
  format: 'pivot-imbrique',
  versionMetamodele: 3,
  racine: n('Application', { nom }, [
    n('Page', { titre: nom, chemin: '/', ...(fond === undefined ? {} : { fond }) }, [
      n('Conteneur', { direction: 'colonne', x: 0, y: 0, largeur, espacement: 16, margeInterne: 24 }, enfants),
    ]),
  ]),
});

export type CasMiseAuPoint = { readonly id: string; readonly description: string; readonly largeur: number; readonly document: DocumentImbrique };

export const MISE_AU_POINT: readonly CasMiseAuPoint[] = [
  {
    id: 'connexion',
    description: 'formulaire de connexion',
    largeur: 480,
    document: page('Connexion', 480, [
      n('Titre', { contenu: 'Connexion', niveau: '2' }),
      n('ChampTexte', { libelle: 'Adresse e-mail', indication: 'vous@exemple.com', genre: 'email', pleineLargeur: true }),
      n('ChampTexte', { libelle: 'Mot de passe', genre: 'motDePasse', pleineLargeur: true }),
      n('CaseACocher', { libelle: 'Se souvenir de moi' }),
      n('Bouton', { libelle: 'Se connecter', pleineLargeur: true }),
      n('Lien', { texte: 'Mot de passe oublié ?', adresse: '#' }),
    ]),
  },
  {
    id: 'profil',
    description: 'carte de profil',
    largeur: 420,
    document: page('Profil', 420, [
      n('Carte', { titre: '', ombre: true, espacement: 12 }, [
        n('Conteneur', { direction: 'ligne', espacement: 12, alignement: 'centre' }, [
          n('Avatar', { initiales: 'MN', couleur: 'secondaire' }),
          n('Titre', { contenu: 'Marie Ngo', niveau: '3' }),
          n('Badge', { texte: 'Disponible', couleur: 'succes' }),
        ]),
        n('Texte', { contenu: 'Développeuse web à Yaoundé. Passionnée par les interfaces simples.' }),
        n('Bouton', { libelle: 'Contacter' }),
      ]),
    ]),
  },
  {
    id: 'accueil',
    description: 'en-tête et bannière d’accueil',
    largeur: 800,
    document: page('Accueil', 800, [
      n('Conteneur', { direction: 'ligne', justification: 'espace', alignement: 'centre' }, [
        n('Titre', { contenu: 'Saveurs du Sahel', niveau: '3', couleur: 'primaire' }),
        n('Conteneur', { direction: 'ligne', espacement: 24 }, [n('Lien', { texte: 'Menu', adresse: '#' }), n('Lien', { texte: 'Réserver', adresse: '#' }), n('Lien', { texte: 'Contact', adresse: '#' })]),
      ]),
      n('Separateur', {}),
      n('Titre', { contenu: 'Une cuisine de chez nous', niveau: '1' }),
      n('Texte', { contenu: 'Des plats préparés chaque jour avec des produits du marché.', taille: 'grand' }),
      n('Conteneur', { direction: 'ligne', espacement: 12 }, [n('Bouton', { libelle: 'Voir le menu' }), n('Bouton', { libelle: 'Réserver une table', variante: 'secondaire' })]),
    ]),
  },
  {
    id: 'tableau',
    description: 'tableau de notes',
    largeur: 640,
    document: page('Notes', 640, [
      n('Titre', { contenu: 'Notes du semestre', niveau: '2' }),
      n('Tableau', { entetes: 'Matière;Note;Coefficient', lignes: 'Mathématiques;15;4\nPhysique;12;3\nAnglais;17;2\nHistoire;11;2', rayures: true, pleineLargeur: true }),
      n('Texte', { contenu: 'Moyenne générale : 14,1', gras: true }),
    ]),
  },
  {
    id: 'offres',
    description: 'grille de trois offres',
    largeur: 900,
    document: page('Offres', 900, [
      n('Titre', { contenu: 'Nos formules', niveau: '2', alignementTexte: 'centre' }),
      n('Grille', { colonnes: 3, espacement: 16 }, [
        n('Carte', { titre: 'Découverte' }, [n('Texte', { contenu: 'Gratuit' }), n('Bouton', { libelle: 'Essayer', variante: 'secondaire' })]),
        n('Carte', { titre: 'Standard' }, [n('Texte', { contenu: '5 000 FCFA par mois' }), n('Bouton', { libelle: 'Choisir' })]),
        n('Carte', { titre: 'Pro' }, [n('Texte', { contenu: '12 000 FCFA par mois' }), n('Bouton', { libelle: 'Choisir' })]),
      ]),
    ]),
  },
  {
    id: 'taches',
    description: 'liste de tâches et progression',
    largeur: 520,
    document: page('Tâches', 520, [
      n('Titre', { contenu: 'Projet de fin d’études', niveau: '2' }),
      n('BarreProgression', { valeur: 60, description: '3 tâches sur 5' }),
      n('Liste', { numerotee: true }, [
        n('Texte', { contenu: 'Choisir le sujet' }),
        n('Texte', { contenu: 'Écrire l’état de l’art' }),
        n('Texte', { contenu: 'Développer le prototype' }),
        n('Texte', { contenu: 'Évaluer' }),
        n('Texte', { contenu: 'Rédiger le mémoire' }),
      ]),
      n('Separateur', {}),
      n('ListeDeroulante', { libelle: 'Statut', options: 'En cours\nTerminé\nEn retard', selection: 'En cours' }),
    ]),
  },
];
