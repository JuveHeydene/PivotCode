// Les APPLICATIONS de chaque utilisateur (phase 24 bis, étape 2).
//
// Règle d'isolation : CHAQUE requête porte « utilisateur_id = $… ». Une application d'un autre
// compte est donc « introuvable », exactement comme une application qui n'existe pas : on ne
// révèle même pas qu'elle existe.
//
// Ce module ne valide pas le document (il ne dépend pas du noyau) : c'est le serveur qui le fait
// passer par le noyau AVANT de l'écrire. Ici, il n'est que du JSON.
//
// Enregistrement concurrent (deux onglets) : chaque enregistrement donne la version qu'il a lue ;
// si la base en a une autre, il est refusé (« conflit ») au lieu d'écraser l'autre travail.
import type { Base } from './base';

export type ResumeApplication = {
  readonly id: string;
  readonly nom: string;
  readonly version: number;
  readonly creeLe: string;
  readonly modifieLe: string;
};
export type Application = ResumeApplication & { readonly document: unknown };

type Ligne = { id: string; nom: string; version: number; cree_le: Date | string; modifie_le: Date | string; document?: unknown };
const RESUME = 'id, nom, version, cree_le, modifie_le';
const versResume = (l: Ligne): ResumeApplication => ({
  id: l.id,
  nom: l.nom,
  version: l.version,
  creeLe: new Date(l.cree_le).toISOString(),
  modifieLe: new Date(l.modifie_le).toISOString(),
});
const versApplication = (l: Ligne): Application => ({ ...versResume(l), document: l.document });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type ResultatEnregistrement =
  | { readonly ok: true; readonly application: ResumeApplication }
  | { readonly ok: false; readonly raison: 'introuvable' }
  | { readonly ok: false; readonly raison: 'conflit'; readonly versionActuelle: number };

export type Applications = ReturnType<typeof creerApplications>;

export function creerApplications(base: Base, options: { maintenant?: () => Date } = {}) {
  const maintenant = options.maintenant ?? (() => new Date());
  return {
    /** Les applications de cet utilisateur, la plus récemment modifiée d'abord (sans les documents). */
    async lister(utilisateurId: string): Promise<ResumeApplication[]> {
      return (await base.requete<Ligne>(`SELECT ${RESUME} FROM applications WHERE utilisateur_id = $1 ORDER BY modifie_le DESC, nom`, [utilisateurId])).map(versResume);
    },

    async creer(utilisateurId: string, entree: { nom: string; document: unknown }): Promise<Application> {
      const t = maintenant();
      const [l] = await base.requete<Ligne>(
        `INSERT INTO applications (utilisateur_id, nom, document, cree_le, modifie_le) VALUES ($1, $2, $3, $4, $4) RETURNING ${RESUME}, document`,
        [utilisateurId, entree.nom, entree.document, t],
      );
      return versApplication(l as Ligne);
    },

    async lire(utilisateurId: string, id: string): Promise<Application | null> {
      if (!UUID.test(id)) return null;
      const [l] = await base.requete<Ligne>(`SELECT ${RESUME}, document FROM applications WHERE id = $1 AND utilisateur_id = $2`, [id, utilisateurId]);
      return l === undefined ? null : versApplication(l);
    },

    /**
     * Remplace le document, si `version` est bien la version actuelle ; la version augmente de 1.
     * `nom` null : le nom ne change pas (le document n'en porte pas).
     */
    async enregistrer(utilisateurId: string, id: string, entree: { nom: string | null; document: unknown; version: number }): Promise<ResultatEnregistrement> {
      if (!UUID.test(id)) return { ok: false, raison: 'introuvable' };
      // Une seule instruction : vérifier la version et écrire sont indissociables (pas de course).
      const [l] = await base.requete<Ligne>(
        `UPDATE applications SET nom = COALESCE($3, nom), document = $4, version = version + 1, modifie_le = $6
         WHERE id = $1 AND utilisateur_id = $2 AND version = $5 RETURNING ${RESUME}`,
        [id, utilisateurId, entree.nom, entree.document, entree.version, maintenant()],
      );
      if (l !== undefined) return { ok: true, application: versResume(l) };
      const [actuelle] = await base.requete<{ version: number }>('SELECT version FROM applications WHERE id = $1 AND utilisateur_id = $2', [id, utilisateurId]);
      return actuelle === undefined ? { ok: false, raison: 'introuvable' } : { ok: false, raison: 'conflit', versionActuelle: actuelle.version };
    },

    /** Vrai si l'application existait (et appartenait à cet utilisateur). */
    async supprimer(utilisateurId: string, id: string): Promise<boolean> {
      if (!UUID.test(id)) return false;
      return (await base.requete('DELETE FROM applications WHERE id = $1 AND utilisateur_id = $2 RETURNING 1', [id, utilisateurId])).length === 1;
    },
  };
}
