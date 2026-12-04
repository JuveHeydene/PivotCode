// Les FILS de conversation de chaque utilisateur (phase 24 bis, étape 4).
//
// Ce module ne garde que l'APPARTENANCE (et de quoi les lister) ; le contenu du fil est gardé par
// LangGraph (PostgresSaver), sous le même identifiant. Même règle que pour les applications :
// chaque requête porte « utilisateur_id = $… », et le fil d'un autre compte est « introuvable ».
import type { Base } from './base';

export type Fil = {
  readonly id: string;
  readonly applicationId: string | null;
  readonly titre: string;
  readonly creeLe: string;
  readonly modifieLe: string;
};

type Ligne = { id: string; application_id: string | null; titre: string; cree_le: Date | string; modifie_le: Date | string };
const COLONNES = 'id, application_id, titre, cree_le, modifie_le';
const versFil = (l: Ligne): Fil => ({
  id: l.id,
  applicationId: l.application_id,
  titre: l.titre,
  creeLe: new Date(l.cree_le).toISOString(),
  modifieLe: new Date(l.modifie_le).toISOString(),
});
export const FORME_FIL = /^[A-Za-z0-9_-]{1,100}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type Fils = ReturnType<typeof creerFils>;

export function creerFils(base: Base, options: { maintenant?: () => Date } = {}) {
  const maintenant = options.maintenant ?? (() => new Date());
  return {
    /**
     * Le fil `id` pour cet utilisateur : il est CRÉÉ s'il n'existe pas encore (rattaché à
     * l'application, si elle est à lui) ; s'il appartient à un autre compte, « introuvable ».
     * Chaque usage met à jour sa date (les fils récents d'abord).
     */
    async utiliser(utilisateurId: string, id: string, entree: { applicationId?: string | null; titre?: string } = {}): Promise<{ ok: true; fil: Fil; nouveau: boolean } | { ok: false; raison: 'introuvable' }> {
      if (!FORME_FIL.test(id)) return { ok: false, raison: 'introuvable' };
      const t = maintenant();
      // L'application n'est rattachée que si elle appartient à CET utilisateur.
      const app = entree.applicationId && UUID.test(entree.applicationId) ? entree.applicationId : null;
      const [cree] = await base.requete<Ligne>(
        `INSERT INTO fils (id, utilisateur_id, application_id, titre, cree_le, modifie_le)
         SELECT $1, $2, (SELECT id FROM applications WHERE id = $3 AND utilisateur_id = $2), $4, $5, $5
         ON CONFLICT (id) DO NOTHING RETURNING ${COLONNES}`,
        [id, utilisateurId, app, (entree.titre ?? '').slice(0, 200), t],
      );
      if (cree !== undefined) return { ok: true, fil: versFil(cree), nouveau: true };
      const [ligne] = await base.requete<Ligne>(`UPDATE fils SET modifie_le = $3 WHERE id = $1 AND utilisateur_id = $2 RETURNING ${COLONNES}`, [id, utilisateurId, t]);
      return ligne === undefined ? { ok: false, raison: 'introuvable' } : { ok: true, fil: versFil(ligne), nouveau: false };
    },

    /** Les fils de cet utilisateur (d'une application, si elle est donnée), les plus récents d'abord. */
    async lister(utilisateurId: string, applicationId?: string): Promise<Fil[]> {
      if (applicationId !== undefined) {
        if (!UUID.test(applicationId)) return [];
        return (await base.requete<Ligne>(`SELECT ${COLONNES} FROM fils WHERE utilisateur_id = $1 AND application_id = $2 ORDER BY modifie_le DESC`, [utilisateurId, applicationId])).map(versFil);
      }
      return (await base.requete<Ligne>(`SELECT ${COLONNES} FROM fils WHERE utilisateur_id = $1 ORDER BY modifie_le DESC`, [utilisateurId])).map(versFil);
    },

    /** MON fil (pour en relire le contenu) ; celui d'un autre compte : null, comme s'il n'existait pas. */
    async lire(utilisateurId: string, id: string): Promise<Fil | null> {
      if (!FORME_FIL.test(id)) return null;
      const [ligne] = await base.requete<Ligne>(`SELECT ${COLONNES} FROM fils WHERE id = $1 AND utilisateur_id = $2`, [id, utilisateurId]);
      return ligne === undefined ? null : versFil(ligne);
    },

    /** Vrai si le fil existait et appartenait à cet utilisateur (l'appelant efface alors son contenu). */
    async supprimer(utilisateurId: string, id: string): Promise<boolean> {
      if (!FORME_FIL.test(id)) return false;
      return (await base.requete('DELETE FROM fils WHERE id = $1 AND utilisateur_id = $2 RETURNING 1', [id, utilisateurId])).length === 1;
    },
  };
}
