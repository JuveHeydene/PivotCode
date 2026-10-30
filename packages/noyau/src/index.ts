// API publique du noyau : le SEUL point d'entrée (champ "exports" du package.json).
// `appliquerCommande` n'est volontairement pas exportée : l'extérieur passe par
// le port entrant ServiceEditeur.

export type { NoeudId, ValeurPropriete, Noeud, DocumentPivot } from './domaine/noeud';
export { estDansSousArbre, trouverNoeud } from './domaine/noeud';
export type { TypePropriete, DefinitionPropriete, DefinitionComposant, Categorie, Variante, ProprieteTrouvee } from './domaine/composant';
export { Catalogue, enfantPermis, racinePermise, MOTIF_COULEUR, NOMS_COULEURS } from './domaine/composant';
export { composantsDeBase, COULEURS, ICONES, IMAGE_PAR_DEFAUT, NOMS_FORMES, PALETTE_PAR_DEFAUT, POLICES, proprieteDeTheme } from './domaine/composants-base';
export type { CodeErreur, ErreurModele } from './domaine/erreur';
export { validerDocument } from './domaine/validation';
export { COMPOSANT_RACINE, COMPOSANT_PAGE } from './domaine/document-initial';
export { pagesDuDocument, pageDuNoeud } from './domaine/pages';
export { migrerDocument, migrerProprietesV1, VERSION_METAMODELE } from './domaine/migration';
export type { Commande, Evenement } from './domaine/commandes';

export type { ServiceEditeur, ResultatExecution, Ecouteur } from './application/ports/service-editeur';
export type { GenerateurIdentifiants } from './application/ports/generateur-identifiants';
export type { DepotDocument } from './application/ports/depot-document';
export { EditeurApplicatif } from './application/editeur-applicatif';
