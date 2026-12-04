// Les COMPTES et les SESSIONS (phase 24 bis, étape 1).
//
// Ce module ne connaît ni HTTP ni cookies : il est utilisé par le serveur (apps/serveur) et, à
// l'étape 4, par le service IA pour savoir à qui appartient une conversation.
//
// Sécurité :
//   - le mot de passe n'est jamais gardé (empreinte scrypt, voir mots-de-passe.ts) ;
//   - le JETON de session (32 octets aléatoires) est donné au navigateur ; la base n'en garde que
//     l'empreinte SHA-256 : lire la table ne donne aucune session valide ;
//   - « courriel inconnu » et « mauvais mot de passe » prennent le même temps et donnent la même
//     réponse : on ne révèle pas quels courriels ont un compte.
import { createHash, randomBytes } from 'node:crypto';
import type { Base } from './base';
import { COUT_RECOMMANDE, hacherMotDePasse, verifierMotDePasse } from './mots-de-passe';
import type { CoutScrypt } from './mots-de-passe';

export const ROLES = ['administrateur', 'utilisateur'] as const;
export type Role = (typeof ROLES)[number];

export type Utilisateur = {
  readonly id: string;
  readonly courriel: string;
  readonly nom: string;
  readonly role: Role;
  readonly actif: boolean;
  readonly creeLe: string;
};

export type Session = { readonly jeton: string; readonly expireLe: Date };

export type OptionsComptes = {
  /** Coût du hachage (COUT_ESSAI dans les tests). */
  readonly cout?: CoutScrypt;
  /** Durée d'une session : 7 jours par défaut. */
  readonly dureeSessionMs?: number;
  /** L'heure (remplaçable dans les tests). */
  readonly maintenant?: () => Date;
};

/** Le verrou consultatif des inscriptions et des changements de rôle (voir les migrations). */
export const VERROU_COMPTES = 2_424_002;
/** Un identifiant mal formé est « introuvable », pas une erreur de la base. */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SEPT_JOURS = 7 * 24 * 3600 * 1000;

type Ligne = { id: string; courriel: string; nom: string; role: Role; actif: boolean; cree_le: Date | string; mot_de_passe?: string };
const COLONNES = 'id, courriel, nom, role, actif, cree_le';
const versUtilisateur = (l: Ligne): Utilisateur => ({
  id: l.id,
  courriel: l.courriel,
  nom: l.nom,
  role: l.role,
  actif: l.actif,
  creeLe: new Date(l.cree_le).toISOString(),
});
const empreinteJeton = (jeton: string) => createHash('sha256').update(jeton).digest('hex');

export type Comptes = ReturnType<typeof creerComptes>;

export function creerComptes(base: Base, options: OptionsComptes = {}) {
  const cout = options.cout ?? COUT_RECOMMANDE;
  const duree = options.dureeSessionMs ?? SEPT_JOURS;
  const maintenant = options.maintenant ?? (() => new Date());
  // Une empreinte factice, vérifiée quand le courriel est inconnu, pour que la réponse prenne le
  // même temps qu'avec un vrai compte. Calculée DÈS LE DÉMARRAGE : calculée à la première demande,
  // elle coûtait un hachage de plus à cette demande-là (0,60 s au lieu de 0,30 s, mesuré à l'essai
  // réel de l'étape 1), et cet écart suffisait à dire qu'un courriel n'avait pas de compte.
  const factice = hacherMotDePasse(randomBytes(16).toString('hex'), cout);
  const empreinteFactice = () => factice;

  return {
    /** Le premier compte créé est ADMINISTRATEUR ; les suivants sont utilisateurs. */
    async inscrire(entree: { courriel: string; nom: string; motDePasse: string }): Promise<{ ok: true; utilisateur: Utilisateur } | { ok: false; raison: 'courriel-pris' }> {
      // Le hachage (≈ 300 ms) est fait AVANT la transaction : le verrou n'est tenu que le temps des écritures.
      const empreinte = await hacherMotDePasse(entree.motDePasse, cout);
      return base.transaction(async (b) => {
        await b.requete('SELECT pg_advisory_xact_lock($1)', [VERROU_COMPTES]);
        const pris = await b.requete('SELECT 1 FROM utilisateurs WHERE lower(courriel) = lower($1)', [entree.courriel]);
        if (pris.length > 0) return { ok: false as const, raison: 'courriel-pris' as const };
        const [{ n }] = (await b.requete<{ n: number }>('SELECT count(*)::int AS n FROM utilisateurs')) as [{ n: number }];
        const role: Role = n === 0 ? 'administrateur' : 'utilisateur';
        const [ligne] = await b.requete<Ligne>(`INSERT INTO utilisateurs (courriel, nom, mot_de_passe, role) VALUES ($1, $2, $3, $4) RETURNING ${COLONNES}`, [entree.courriel, entree.nom, empreinte, role]);
        return { ok: true as const, utilisateur: versUtilisateur(ligne as Ligne) };
      });
    },

    /** Vérifie courriel et mot de passe. « identifiants » ne dit pas lequel des deux est faux. */
    async verifier(entree: { courriel: string; motDePasse: string }): Promise<{ ok: true; utilisateur: Utilisateur } | { ok: false; raison: 'identifiants' | 'inactif' }> {
      const [ligne] = await base.requete<Ligne>(`SELECT ${COLONNES}, mot_de_passe FROM utilisateurs WHERE lower(courriel) = lower($1)`, [entree.courriel]);
      if (ligne === undefined) {
        await verifierMotDePasse(entree.motDePasse, await empreinteFactice());
        return { ok: false, raison: 'identifiants' };
      }
      if (!(await verifierMotDePasse(entree.motDePasse, ligne.mot_de_passe as string))) return { ok: false, raison: 'identifiants' };
      // Désactivé : dit SEULEMENT après le bon mot de passe (ne révèle rien à qui ne le connaît pas).
      if (!ligne.actif) return { ok: false, raison: 'inactif' };
      return { ok: true, utilisateur: versUtilisateur(ligne) };
    },

    async ouvrirSession(utilisateurId: string): Promise<Session> {
      const jeton = randomBytes(32).toString('base64url');
      const expireLe = new Date(maintenant().getTime() + duree);
      await base.requete('INSERT INTO sessions (id, utilisateur_id, expire_le) VALUES ($1, $2, $3)', [empreinteJeton(jeton), utilisateurId, expireLe]);
      return { jeton, expireLe };
    },

    /** L'utilisateur d'une session valide (non expirée, compte actif), sinon null. */
    async lireSession(jeton: string): Promise<Utilisateur | null> {
      if (jeton.length === 0 || jeton.length > 100) return null;
      const [ligne] = await base.requete<Ligne & { expire_le: Date | string }>(
        `SELECT ${COLONNES.split(', ').map((c) => `u.${c}`).join(', ')}, s.expire_le FROM sessions s JOIN utilisateurs u ON u.id = s.utilisateur_id WHERE s.id = $1`,
        [empreinteJeton(jeton)],
      );
      if (ligne === undefined) return null;
      if (new Date(ligne.expire_le).getTime() <= maintenant().getTime()) {
        await base.requete('DELETE FROM sessions WHERE id = $1', [empreinteJeton(jeton)]);
        return null;
      }
      return ligne.actif ? versUtilisateur(ligne) : null;
    },

    async fermerSession(jeton: string): Promise<void> {
      await base.requete('DELETE FROM sessions WHERE id = $1', [empreinteJeton(jeton)]);
    },

    /** Les sessions expirées, supprimées (à lancer de temps en temps). Rend leur nombre. */
    async purgerSessions(): Promise<number> {
      return (await base.requete('DELETE FROM sessions WHERE expire_le <= $1 RETURNING 1', [maintenant()])).length;
    },

    async lister(): Promise<Utilisateur[]> {
      return (await base.requete<Ligne>(`SELECT ${COLONNES} FROM utilisateurs ORDER BY cree_le, courriel`)).map(versUtilisateur);
    },

    /**
     * Changer le rôle ou l'état d'un compte (administration). Refuse de retirer le DERNIER
     * administrateur actif : la plateforme ne doit jamais rester sans administrateur.
     * Désactiver un compte ferme toutes ses sessions.
     */
    async modifier(id: string, changement: { role?: Role; actif?: boolean }): Promise<{ ok: true; utilisateur: Utilisateur } | { ok: false; raison: 'introuvable' | 'dernier-administrateur' }> {
      return base.transaction(async (b) => {
        if (!UUID.test(id)) return { ok: false as const, raison: 'introuvable' as const };
        await b.requete('SELECT pg_advisory_xact_lock($1)', [VERROU_COMPTES]);
        const [avant] = await b.requete<Ligne>(`SELECT ${COLONNES} FROM utilisateurs WHERE id = $1`, [id]);
        if (avant === undefined) return { ok: false as const, raison: 'introuvable' as const };
        const role = changement.role ?? avant.role;
        const actif = changement.actif ?? avant.actif;
        const perdAdmin = avant.role === 'administrateur' && avant.actif && (role !== 'administrateur' || !actif);
        if (perdAdmin) {
          const [{ n }] = (await b.requete<{ n: number }>("SELECT count(*)::int AS n FROM utilisateurs WHERE role = 'administrateur' AND actif AND id <> $1", [id])) as [{ n: number }];
          if (n === 0) return { ok: false as const, raison: 'dernier-administrateur' as const };
        }
        const [ligne] = await b.requete<Ligne>(`UPDATE utilisateurs SET role = $2, actif = $3 WHERE id = $1 RETURNING ${COLONNES}`, [id, role, actif]);
        if (!actif) await b.requete('DELETE FROM sessions WHERE utilisateur_id = $1', [id]);
        return { ok: true as const, utilisateur: versUtilisateur(ligne as Ligne) };
      });
    },
  };
}
