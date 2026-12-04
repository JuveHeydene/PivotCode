// Phase 23, étape 4 : le jeu de TEST de la vision.
//
// Douze interfaces, écrites à la main APRÈS le réglage de l'étape 2 et jamais montrées pendant
// ce réglage : la mesure de l'étape 5 dit ce que vaut le pipeline sur des images NEUVES. Même
// méthode que le jeu de mise au point (guide, B1) : le document est la réponse attendue, il est
// RENDU en image (rendu.ts), et l'image part au modèle. Rien n'est annoté à la main.
//
// Pour couvrir le catalogue, ce jeu utilise aussi des composants ABSENTS du réglage : ZoneTexte,
// Icone, Image, Onglets, Section, Badge en contour, Tableau sans rayures, des Grilles de 2 et
// 4 colonnes, des lignes imbriquées dans des cartes. Un test vérifie qu'aucun texte visible d'un
// cas ne vient du jeu de mise au point ni de l'exemple du manuel.
import { IMAGE_PAR_DEFAUT } from '@plateforme/noyau';
import type { CasMiseAuPoint } from './mise-au-point';
import { n, page } from './mise-au-point';

export type CasTest = CasMiseAuPoint & {
  /** Ce que le cas met à l'épreuve (pour lire les résultats). */
  readonly difficulte: 'simple' | 'moyen' | 'difficile';
};

const ligne = (enfants: Parameters<typeof n>[2], proprietes: Parameters<typeof n>[1] = {}) => n('Conteneur', { direction: 'ligne', espacement: 12, ...proprietes }, enfants);
const colonne = (enfants: Parameters<typeof n>[2], proprietes: Parameters<typeof n>[1] = {}) => n('Conteneur', { direction: 'colonne', espacement: 4, ...proprietes }, enfants);

export const JEU_DE_TEST: readonly CasTest[] = [
  {
    id: 'inscription',
    description: 'formulaire d’inscription à un atelier',
    difficulte: 'moyen',
    largeur: 520,
    document: page('Inscription', 520, [
      n('Titre', { contenu: 'Atelier de poterie', niveau: '2' }),
      n('Texte', { contenu: 'Samedi 12 décembre, de 9 h à 12 h. Places limitées.', couleur: 'gris' }),
      n('ChampTexte', { libelle: 'Nom complet', requis: true, pleineLargeur: true }),
      n('ChampTexte', { libelle: 'Téléphone', indication: '6 99 00 00 00', genre: 'telephone', pleineLargeur: true }),
      n('ListeDeroulante', { libelle: 'Niveau', options: 'Débutant\nIntermédiaire\nConfirmé', selection: 'Débutant', pleineLargeur: true }),
      n('ZoneTexte', { libelle: 'Une question ?', indication: 'Écrivez-nous ici', pleineLargeur: true }),
      n('CaseACocher', { libelle: 'J’accepte le règlement', coche: true }),
      ligne([n('Bouton', { libelle: 'Annuler', variante: 'secondaire' }), n('Bouton', { libelle: 'Réserver ma place' })], { justification: 'fin', espacement: 8 }),
    ]),
  },
  {
    id: 'statistiques',
    description: 'quatre indicateurs d’un tableau de bord',
    difficulte: 'moyen',
    largeur: 880,
    document: page('Tableau de bord', 880, [
      n('Titre', { contenu: 'Ventes de novembre', niveau: '2' }),
      n('Grille', { colonnes: 4, espacement: 12 }, [
        n('Carte', { titre: '' }, [n('Texte', { contenu: 'Commandes', couleur: 'gris', taille: 'petit' }), n('Titre', { contenu: '1 284', niveau: '3' })]),
        n('Carte', { titre: '' }, [n('Texte', { contenu: 'Chiffre d’affaires', couleur: 'gris', taille: 'petit' }), n('Titre', { contenu: '3,2 M FCFA', niveau: '3' })]),
        n('Carte', { titre: '' }, [n('Texte', { contenu: 'Nouveaux clients', couleur: 'gris', taille: 'petit' }), n('Titre', { contenu: '87', niveau: '3' })]),
        n('Carte', { titre: '' }, [n('Texte', { contenu: 'Retours', couleur: 'gris', taille: 'petit' }), n('Titre', { contenu: '2 %', niveau: '3' })]),
      ]),
    ]),
  },
  {
    id: 'article',
    description: 'un article de blog avec une photo',
    difficulte: 'moyen',
    largeur: 640,
    document: page('Article', 640, [
      ligne([n('Badge', { texte: 'Agriculture', couleur: 'succes' }), n('Badge', { texte: 'Reportage', couleur: 'primaire', variante: 'contour' })], { espacement: 8 }),
      n('Titre', { contenu: 'Le cacao de la Lékié', niveau: '1' }),
      n('Texte', { contenu: 'Par Esther Mbarga · 3 décembre 2026', taille: 'petit', couleur: 'gris' }),
      n('Image', { source: IMAGE_PAR_DEFAUT, description: 'une photo', largeur: 592, hauteur: 220 }),
      n('Texte', { contenu: 'Dans les villages autour d’Obala, la récolte a commencé plus tôt cette année.' }),
      n('Lien', { texte: 'Lire la suite', adresse: '#' }),
    ]),
  },
  {
    id: 'parametres',
    description: 'des réglages en deux sections',
    difficulte: 'moyen',
    largeur: 560,
    document: page('Paramètres', 560, [
      n('Titre', { contenu: 'Paramètres', niveau: '2' }),
      n('Section', { titre: 'Notifications', bordure: true, margeInterne: 16, espacement: 8 }, [
        n('CaseACocher', { libelle: 'Par e-mail', coche: true }),
        n('CaseACocher', { libelle: 'Par SMS' }),
        n('CaseACocher', { libelle: 'Résumé de la semaine', coche: true }),
      ]),
      n('Section', { titre: 'Affichage', bordure: true, margeInterne: 16, espacement: 8 }, [
        n('ListeDeroulante', { libelle: 'Langue', options: 'Français\nEnglish', selection: 'Français' }),
        n('GroupeRadio', { libelle: 'Thème', options: 'Clair\nSombre', selection: 'Clair', direction: 'ligne' }),
      ]),
      n('Bouton', { libelle: 'Enregistrer' }),
    ]),
  },
  {
    id: 'panier',
    description: 'un récapitulatif de commande',
    difficulte: 'simple',
    largeur: 600,
    document: page('Panier', 600, [
      n('Titre', { contenu: 'Votre panier', niveau: '2' }),
      n('Tableau', { entetes: 'Article;Quantité;Prix', lignes: 'Pagne wax;2;12 000\nSac en raphia;1;8 500\nSandales;1;6 000', pleineLargeur: true }),
      n('Texte', { contenu: 'Total : 38 500 FCFA', gras: true, alignementTexte: 'droite' }),
      n('Bouton', { libelle: 'Passer la commande', pleineLargeur: true }),
    ]),
  },
  {
    id: 'equipe',
    description: 'une équipe en grille de deux cartes',
    difficulte: 'difficile',
    largeur: 720,
    document: page('Équipe', 720, [
      n('Titre', { contenu: 'Notre équipe', niveau: '2' }),
      n('Grille', { colonnes: 2, espacement: 16 }, [
        n('Carte', { titre: '' }, [
          ligne([n('Avatar', { initiales: 'JE', couleur: 'primaire' }), colonne([n('Titre', { contenu: 'Jean Etoundi', niveau: '4' }), n('Texte', { contenu: 'Directeur', couleur: 'gris', taille: 'petit' })])], { alignement: 'centre' }),
          n('Badge', { texte: 'Yaoundé', couleur: 'gris', variante: 'contour' }),
        ]),
        n('Carte', { titre: '' }, [
          ligne([n('Avatar', { initiales: 'AF', couleur: 'succes' }), colonne([n('Titre', { contenu: 'Aïcha Fadimatou', niveau: '4' }), n('Texte', { contenu: 'Designer', couleur: 'gris', taille: 'petit' })])], { alignement: 'centre' }),
          n('Badge', { texte: 'Garoua', couleur: 'gris', variante: 'contour' }),
        ]),
      ]),
    ]),
  },
  {
    id: 'aide',
    description: 'une page d’aide à onglets',
    difficulte: 'difficile',
    largeur: 600,
    document: page('Aide', 600, [
      n('Titre', { contenu: 'Centre d’aide', niveau: '2' }),
      n('Onglets', { onglets: 'Compte\nPaiement\nLivraison' }, [
        colonne(
          [
            n('Titre', { contenu: 'Comment changer mon mot de passe ?', niveau: '4' }),
            n('Texte', { contenu: 'Ouvrez Paramètres, puis Sécurité.' }),
            n('Separateur', {}),
            n('Titre', { contenu: 'Puis-je supprimer mon compte ?', niveau: '4' }),
            n('Texte', { contenu: 'Oui, depuis la même page, tout en bas.' }),
          ],
          { espacement: 8 },
        ),
      ]),
    ]),
  },
  {
    id: 'contact',
    description: 'coordonnées à gauche, formulaire à droite',
    difficulte: 'difficile',
    largeur: 820,
    document: page('Contact', 820, [
      n('Titre', { contenu: 'Écrivez-nous', niveau: '2' }),
      ligne(
        [
          colonne(
            [
              ligne([n('Icone', { icone: 'maison', taille: 20, couleur: 'primaire' }), n('Texte', { contenu: 'Rue de la Joie, Douala' })], { alignement: 'centre', espacement: 8 }),
              ligne([n('Icone', { icone: 'courriel', taille: 20, couleur: 'primaire' }), n('Texte', { contenu: 'bonjour@kmer-design.cm' })], { alignement: 'centre', espacement: 8 }),
              ligne([n('Icone', { icone: 'calendrier', taille: 20, couleur: 'primaire' }), n('Texte', { contenu: 'Du lundi au vendredi' })], { alignement: 'centre', espacement: 8 }),
            ],
            { espacement: 12, largeur: 300 },
          ),
          colonne(
            [
              n('ChampTexte', { libelle: 'Votre e-mail', genre: 'email', pleineLargeur: true }),
              n('ZoneTexte', { libelle: 'Message', pleineLargeur: true }),
              n('Bouton', { libelle: 'Envoyer' }),
            ],
            { espacement: 12, largeur: 440 },
          ),
        ],
        { espacement: 32 },
      ),
    ]),
  },
  {
    id: 'pied',
    description: 'un pied de page',
    difficulte: 'simple',
    largeur: 900,
    document: page('Pied de page', 900, [
      n('Separateur', {}),
      ligne(
        [
          n('Texte', { contenu: '© 2026 Kmer Design', couleur: 'gris', taille: 'petit' }),
          ligne([n('Lien', { texte: 'Mentions légales', adresse: '#' }), n('Lien', { texte: 'Confidentialité', adresse: '#' }), n('Lien', { texte: 'Plan du site', adresse: '#' })], { espacement: 20 }),
        ],
        { justification: 'espace', alignement: 'centre' },
      ),
    ]),
  },
  {
    id: 'evenement',
    description: 'la carte d’un concert',
    difficulte: 'moyen',
    largeur: 440,
    document: page('Concert', 440, [
      n('Carte', { titre: '', ombre: true }, [
        n('Image', { source: IMAGE_PAR_DEFAUT, description: 'une scène', largeur: 360, hauteur: 160 }),
        ligne([n('Titre', { contenu: 'Makossa Live', niveau: '3' }), n('Badge', { texte: 'Presque complet', couleur: 'danger' })], { justification: 'espace', alignement: 'centre' }),
        n('Texte', { contenu: 'Vendredi 18 décembre, 20 h · Palais des sports', couleur: 'gris' }),
        n('BarreProgression', { valeur: 85, couleur: 'danger', description: 'places vendues' }),
        n('Bouton', { libelle: 'Acheter un billet', pleineLargeur: true }),
      ]),
    ]),
  },
  {
    id: 'recherche',
    description: 'une barre de recherche et des résultats',
    difficulte: 'simple',
    largeur: 640,
    document: page('Recherche', 640, [
      ligne([n('ChampTexte', { libelle: '', indication: 'Rechercher un livre…', largeur: 420 }), n('Bouton', { libelle: 'Rechercher' })], { alignement: 'fin', espacement: 8 }),
      n('Texte', { contenu: '3 résultats pour « Mongo Beti »', couleur: 'gris', taille: 'petit' }),
      n('Liste', { numerotee: false }, [n('Texte', { contenu: 'Ville cruelle' }), n('Texte', { contenu: 'Le Pauvre Christ de Bomba' }), n('Texte', { contenu: 'Mission terminée' })]),
    ]),
  },
  {
    id: 'messages',
    description: 'une liste de conversations',
    difficulte: 'difficile',
    largeur: 480,
    document: page('Messages', 480, [
      n('Titre', { contenu: 'Messages', niveau: '2' }),
      ligne([n('Avatar', { initiales: 'PN', couleur: 'secondaire' }), colonne([n('Texte', { contenu: 'Paul Nkoulou', gras: true }), n('Texte', { contenu: 'On se voit demain ?', couleur: 'gris', taille: 'petit' })]), n('Badge', { texte: '2', couleur: 'primaire' })], {
        alignement: 'centre',
      }),
      n('Separateur', {}),
      ligne([n('Avatar', { initiales: 'SB', couleur: 'succes' }), colonne([n('Texte', { contenu: 'Sandrine Bella', gras: true }), n('Texte', { contenu: 'Merci pour les photos !', couleur: 'gris', taille: 'petit' })])], { alignement: 'centre' }),
      n('Separateur', {}),
      ligne([n('Avatar', { initiales: 'RT', couleur: 'danger' }), colonne([n('Texte', { contenu: 'Roger Tchami', gras: true }), n('Texte', { contenu: 'Le devis est prêt.', couleur: 'gris', taille: 'petit' })])], { alignement: 'centre' }),
    ]),
  },
];
