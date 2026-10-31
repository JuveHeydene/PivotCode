import type { NoeudId } from './noeud';

export type CodeErreur =
  // Validation d'un document (règles R1 à R8)
  | 'FORME_INVALIDE'
  | 'NOEUD_MAL_FORME'
  | 'RACINE_INVALIDE'
  | 'COMPOSANT_INCONNU'
  | 'PROPRIETE_MANQUANTE'
  | 'PROPRIETE_INCONNUE'
  | 'PROPRIETE_ATTACHEE_HORS_CONTEXTE'
  | 'PROPRIETE_TYPE_INVALIDE'
  | 'PROPRIETE_CHOIX_INVALIDE'
  | 'ENFANTS_INTERDITS'
  | 'LIEN_INCOHERENT'
  | 'NOEUD_ORPHELIN'
  | 'CYCLE_OU_PARTAGE'
  // Phase 8 : imbrication, références, unicité
  | 'ENFANT_NON_PERMIS'
  | 'RACINE_NON_PERMISE'
  | 'REFERENCE_INVALIDE'
  | 'VALEUR_EN_DOUBLE'
  // Phase 18 : la logique (R11)
  | 'EXPRESSION_INVALIDE'
  | 'VARIABLE_INCONNUE'
  | 'VARIABLE_UTILISEE'
  // Phase 21 : les requêtes
  | 'REQUETE_INCONNUE'
  // Commandes
  | 'NOEUD_INTROUVABLE'
  | 'SUPPRESSION_RACINE'
  | 'RACINE_IMMOBILE'
  | 'DEPLACEMENT_CYCLIQUE'
  | 'IDENTIFIANT_DEJA_UTILISE'
  | 'HISTORIQUE_VIDE';

export type ErreurModele = {
  readonly code: CodeErreur;
  /** Message lisible, en français, affichable tel quel. */
  readonly message: string;
  readonly noeudId?: NoeudId;
};

export function erreur(code: CodeErreur, message: string, noeudId?: NoeudId): ErreurModele {
  return noeudId === undefined ? { code, message } : { code, message, noeudId };
}
