// Document SITE (phase 8) : une application de trois pages reliées par des boutons
// et des liens. Utilisé par le bouton « Charger le site » de l'éditeur, par les tests
// des générateurs et par la recette de parité (page d'accueil, puis navigation).
import type { DocumentPivot } from '@plateforme/noyau';

/** Un bandeau de navigation (titre de l'application + trois liens), posé en haut de chaque page. */
function bandeau(page: string, courant: string) {
  const id = (s: string) => `${page}-${s}`;
  return {
    [id('nav')]: {
      id: id('nav'),
      composant: 'Conteneur',
      proprietes: { direction: 'ligne', espacement: 16, alignement: 'centre', margeInterne: 12, fond: 'primaire', x: 0, y: 0, largeurCadre: 720 },
      parentId: page,
      enfants: [id('logo'), id('l-accueil'), id('l-services'), id('l-contact')],
    },
    [id('logo')]: { id: id('logo'), composant: 'Texte', proprietes: { contenu: 'Atelier Awa', gras: true, couleur: 'blanc' }, parentId: id('nav'), enfants: [] },
    ...Object.fromEntries(
      (
        [
          ['l-accueil', 'Accueil', 'p-accueil'],
          ['l-services', 'Services', 'p-services'],
          ['l-contact', 'Contact', 'p-contact'],
        ] as const
      ).map(([s, texte, vers]) => [
        id(s),
        {
          id: id(s),
          composant: 'Lien',
          proprietes: { texte, adresse: '#', versPage: vers, couleur: 'blanc', souligne: vers === courant },
          parentId: id('nav'),
          enfants: [],
        },
      ]),
    ),
  };
}

export const documentSite: DocumentPivot = {
  versionMetamodele: 1,
  racineId: 'site',
  noeuds: {
    // Phase 9 : un THÈME propre à l'application (prune et rose pâle au lieu du bleu et du gris).
    site: {
      id: 'site',
      composant: 'Application',
      proprietes: { nom: 'Atelier Awa', couleurPrimaire: '#9d174d', couleurClair: '#fdf2f8' },
      parentId: null,
      enfants: ['p-accueil', 'p-services', 'p-contact'],
    },

    // ---- Accueil -------------------------------------------------------------
    'p-accueil': {
      id: 'p-accueil',
      composant: 'Page',
      proprietes: { titre: 'Accueil', chemin: '/', hauteur: 360, fond: 'clair' },
      parentId: 'site',
      enfants: ['p-accueil-nav', 'a-titre', 'a-texte', 'a-bouton'],
    },
    ...bandeau('p-accueil', 'p-accueil'),
    'a-titre': { id: 'a-titre', composant: 'Titre', proprietes: { contenu: 'Bienvenue à l’atelier', niveau: '1', x: 24, y: 88 }, parentId: 'p-accueil', enfants: [] },
    'a-texte': {
      id: 'a-texte',
      composant: 'Texte',
      proprietes: { contenu: 'Couture, retouches et créations sur mesure.', couleur: 'gris', x: 24, y: 152 },
      parentId: 'p-accueil',
      enfants: [],
    },
    'a-bouton': {
      id: 'a-bouton',
      composant: 'Bouton',
      proprietes: { libelle: 'Découvrir nos services', versPage: 'p-services', x: 24, y: 200 },
      parentId: 'p-accueil',
      enfants: [],
    },

    // ---- Services ------------------------------------------------------------
    'p-services': {
      id: 'p-services',
      composant: 'Page',
      proprietes: { titre: 'Services', chemin: '/services', hauteur: 360, fond: 'clair' },
      parentId: 'site',
      enfants: ['p-services-nav', 's-titre', 's-liste', 's-bouton'],
    },
    ...bandeau('p-services', 'p-services'),
    's-titre': { id: 's-titre', composant: 'Titre', proprietes: { contenu: 'Nos services', niveau: '2', x: 24, y: 88 }, parentId: 'p-services', enfants: [] },
    's-liste': { id: 's-liste', composant: 'Liste', proprietes: { x: 24, y: 140 }, parentId: 'p-services', enfants: ['s-1', 's-2'] },
    's-1': { id: 's-1', composant: 'Texte', proprietes: { contenu: 'Retouches en 48 h' }, parentId: 's-liste', enfants: [] },
    's-2': { id: 's-2', composant: 'Texte', proprietes: { contenu: 'Robes de cérémonie' }, parentId: 's-liste', enfants: [] },
    's-bouton': {
      id: 's-bouton',
      composant: 'Bouton',
      proprietes: { libelle: 'Prendre rendez-vous', versPage: 'p-contact', couleur: 'succes', x: 24, y: 230 },
      parentId: 'p-services',
      enfants: [],
    },

    // ---- Contact -------------------------------------------------------------
    'p-contact': {
      id: 'p-contact',
      composant: 'Page',
      proprietes: { titre: 'Contact', chemin: '/contact', hauteur: 360, fond: 'clair' },
      parentId: 'site',
      enfants: ['p-contact-nav', 'c-titre', 'c-champ', 'c-retour'],
    },
    ...bandeau('p-contact', 'p-contact'),
    'c-titre': { id: 'c-titre', composant: 'Titre', proprietes: { contenu: 'Nous écrire', niveau: '2', x: 24, y: 88 }, parentId: 'p-contact', enfants: [] },
    'c-champ': {
      id: 'c-champ',
      composant: 'ChampTexte',
      proprietes: { libelle: 'Votre courriel', genre: 'email', indication: 'vous@exemple.com', x: 24, y: 140, largeurCadre: 320 },
      parentId: 'p-contact',
      enfants: [],
    },
    'c-retour': {
      id: 'c-retour',
      composant: 'Bouton',
      proprietes: { libelle: 'Retour à l’accueil', variante: 'secondaire', versPage: 'p-accueil', x: 24, y: 230 },
      parentId: 'p-contact',
      enfants: [],
    },
  },
};
