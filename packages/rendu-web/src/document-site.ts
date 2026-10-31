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
      proprietes: { direction: 'ligne', espacement: 16, alignement: 'centre', margeInterne: 12, fond: 'primaire', x: 0, y: 0, largeur: 720 },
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
  versionMetamodele: 3,
  racineId: 'site',
  noeuds: {
    // Phase 9 : un THÈME propre à l'application (prune et rose pâle au lieu du bleu et du gris).
    site: {
      id: 'site',
      composant: 'Application',
      proprietes: { nom: 'Atelier Awa', couleurPrimaire: '#9d174d', couleurClair: '#fdf2f8' },
      parentId: null,
      enfants: ['p-accueil', 'p-services', 'p-contact', 'v-prenom', 'v-visites', 'v-rdv', 'v-rappel', 'v-onglet', 'v-prestations', 'v-nouvelle'],
    },
    // Phase 18 : la LOGIQUE : deux variables, un texte qui les montre, un bouton qui compte.
    'v-prenom': { id: 'v-prenom', composant: 'Variable', proprietes: { nom: 'prenom', type: 'texte', valeur: 'Awa' }, parentId: 'site', enfants: [] },
    'v-visites': { id: 'v-visites', composant: 'Variable', proprietes: { nom: 'visites', type: 'nombre', valeur: '0' }, parentId: 'site', enfants: [] },
    // Phase 19 : une modale (ouverte par rdv), un formulaire RELIÉ, des onglets, un texte conditionnel.
    'v-rdv': { id: 'v-rdv', composant: 'Variable', proprietes: { nom: 'rdv', type: 'booléen', valeur: 'faux' }, parentId: 'site', enfants: [] },
    'v-rappel': { id: 'v-rappel', composant: 'Variable', proprietes: { nom: 'rappel', type: 'booléen', valeur: 'faux' }, parentId: 'site', enfants: [] },
    'v-onglet': { id: 'v-onglet', composant: 'Variable', proprietes: { nom: 'onglet', type: 'texte', valeur: 'Couture' }, parentId: 'site', enfants: [] },
    // Phase 20 : des DONNÉES (une liste d'objets), affichées par un tableau et par une liste répétée.
    'v-prestations': {
      id: 'v-prestations',
      composant: 'Variable',
      proprietes: { nom: 'prestations', type: 'liste', valeur: '[{"nom": "Ourlet", "prix": 15}, {"nom": "Robe sur mesure", "prix": 120}]' },
      parentId: 'site',
      enfants: [],
    },
    'v-nouvelle': { id: 'v-nouvelle', composant: 'Variable', proprietes: { nom: 'nouvelle', type: 'texte', valeur: '' }, parentId: 'site', enfants: [] },

    // ---- Accueil -------------------------------------------------------------
    'p-accueil': {
      id: 'p-accueil',
      composant: 'Page',
      proprietes: { titre: 'Accueil', chemin: '/', hauteur: 880, fond: 'clair' },
      parentId: 'site',
      enfants: ['p-accueil-nav', 'a-titre', 'a-texte', 'a-bouton', 'a-compter', 'a-compteur', 'a-fidele', 'a-rdv', 'a-onglets', 'a-modale', 'a-tarifs-titre', 'a-tarifs', 'a-nouvelle', 'a-ajouter', 'a-puces'],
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
    'a-compter': {
      id: 'a-compter',
      composant: 'Bouton',
      proprietes: { libelle: 'Compter ({{ visites }})', variante: 'secondaire', actions: 'définir visites = visites + 1\nnotifier "Merci " + prenom + " !"', x: 260, y: 200 },
      parentId: 'p-accueil',
      enfants: [],
    },
    'a-compteur': {
      id: 'a-compteur',
      composant: 'Texte',
      proprietes: { contenu: 'Bonjour **{{ prenom }}**, vous avez compté {{ visites }} fois.', x: 24, y: 264 },
      parentId: 'p-accueil',
      enfants: [],
    },
    // Phase 19 : visible seulement à partir de 3 visites.
    'a-fidele': { id: 'a-fidele', composant: 'Badge', proprietes: { texte: 'Cliente fidèle', couleur: 'succes', visibleSi: 'visites >= 3', x: 420, y: 206 }, parentId: 'p-accueil', enfants: [] },
    'a-rdv': {
      id: 'a-rdv',
      composant: 'Bouton',
      proprietes: { libelle: 'Prendre rendez-vous', actions: 'définir rdv = vrai', x: 24, y: 304 },
      parentId: 'p-accueil',
      enfants: [],
    },
    'a-onglets': {
      id: 'a-onglets',
      composant: 'Onglets',
      proprietes: { onglets: 'Couture\nRetouches', variable: 'onglet', largeur: 420, x: 24, y: 360 },
      parentId: 'p-accueil',
      enfants: ['a-o1', 'a-o2'],
    },
    'a-o1': { id: 'a-o1', composant: 'Texte', proprietes: { contenu: 'Robes et costumes sur mesure, en deux semaines.' }, parentId: 'a-onglets', enfants: [] },
    'a-o2': { id: 'a-o2', composant: 'Texte', proprietes: { contenu: 'Ourlets et ajustements en 48 h.' }, parentId: 'a-onglets', enfants: [] },
    // Phase 20 : le tableau lit la liste ; « Ajouter » y ajoute un objet ; chaque puce peut se retirer.
    'a-tarifs-titre': { id: 'a-tarifs-titre', composant: 'Titre', proprietes: { contenu: 'Nos tarifs ({{ longueur(prestations) }})', niveau: '3', x: 24, y: 480 }, parentId: 'p-accueil', enfants: [] },
    'a-tarifs': {
      id: 'a-tarifs',
      composant: 'Tableau',
      proprietes: { entetes: 'nom;prix', lignes: '', donnees: 'prestations', pleineLargeur: false, largeur: 420, x: 24, y: 524 },
      parentId: 'p-accueil',
      enfants: [],
    },
    'a-nouvelle': { id: 'a-nouvelle', composant: 'ChampTexte', proprietes: { libelle: 'Nouvelle prestation', lieA: 'nouvelle', pleineLargeur: false, x: 470, y: 524 }, parentId: 'p-accueil', enfants: [] },
    'a-ajouter': {
      id: 'a-ajouter',
      composant: 'Bouton',
      proprietes: { libelle: 'Ajouter', actions: 'définir prestations = ajouter(prestations, {nom: nouvelle, prix: 0})\ndéfinir nouvelle = ""', x: 470, y: 600 },
      parentId: 'p-accueil',
      enfants: [],
    },
    'a-puces': { id: 'a-puces', composant: 'Liste', proprietes: { repeterPour: 'prestations', x: 24, y: 700 }, parentId: 'p-accueil', enfants: ['a-puce'] },
    'a-puce': { id: 'a-puce', composant: 'Conteneur', proprietes: { direction: 'ligne', alignement: 'centre', espacement: 12, margeInterne: 0 }, parentId: 'a-puces', enfants: ['a-puce-texte', 'a-puce-retirer'] },
    'a-puce-texte': { id: 'a-puce-texte', composant: 'Texte', proprietes: { contenu: '{{ index + 1 }}. **{{ element.nom }}** : {{ element.prix }} €' }, parentId: 'a-puce', enfants: [] },
    'a-puce-retirer': {
      id: 'a-puce-retirer',
      composant: 'Bouton',
      proprietes: { libelle: 'Retirer', variante: 'secondaire', actions: 'définir prestations = sans(prestations, index)' },
      parentId: 'a-puce',
      enfants: [],
    },
    'a-modale': {
      id: 'a-modale',
      composant: 'Modale',
      proprietes: { titre: 'Rendez-vous de {{ prenom }}', ouverture: 'rdv' },
      parentId: 'p-accueil',
      enfants: ['a-m-prenom', 'a-m-rappel', 'a-m-resume', 'a-m-valider'],
    },
    'a-m-prenom': { id: 'a-m-prenom', composant: 'ChampTexte', proprietes: { libelle: 'Votre prénom', lieA: 'prenom' }, parentId: 'a-modale', enfants: [] },
    'a-m-rappel': { id: 'a-m-rappel', composant: 'CaseACocher', proprietes: { libelle: 'Me rappeler la veille', lieA: 'rappel' }, parentId: 'a-modale', enfants: [] },
    'a-m-resume': { id: 'a-m-resume', composant: 'Texte', proprietes: { contenu: 'Rappel : {{ rappel ? "oui" : "non" }}', couleur: 'gris' }, parentId: 'a-modale', enfants: [] },
    'a-m-valider': {
      id: 'a-m-valider',
      composant: 'Bouton',
      proprietes: { libelle: 'Valider', actions: 'définir rdv = faux\nnotifier "Rendez-vous noté pour " + prenom', pleineLargeur: true },
      parentId: 'a-modale',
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
      proprietes: { libelle: 'Votre courriel', genre: 'email', indication: 'vous@exemple.com', x: 24, y: 140, largeur: 320 },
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
