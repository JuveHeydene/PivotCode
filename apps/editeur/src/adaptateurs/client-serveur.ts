// Phase 24 bis : le client du serveur de PivotCode (comptes, applications).
//
// L'éditeur appelle `/api/…` sur SA PROPRE origine ; Vite (dev et preview) transmet au serveur
// (vite.config.ts). Ainsi le cookie de session est un cookie « du site » : pas de cookie tiers
// (que Chrome bloque), pas de CORS. En production, un proxy inverse fait la même chose.
// Le réseau est injecté (`Recuperer`) : les tests passent une doublure.

export type Recuperer = (adresse: string, options?: RequestInit) => Promise<Response>;

export type Role = 'administrateur' | 'utilisateur';
export type Utilisateur = { id: string; courriel: string; nom: string; role: Role; actif: boolean; creeLe: string };
export type ResumeApplication = { id: string; nom: string; version: number; creeLe: string; modifieLe: string };
export type Application = ResumeApplication & { document: unknown };

/** Une réponse du serveur : le résultat, ou ses messages d'erreur (en français, à afficher tels quels). */
export type Reponse<T> = { ok: true; valeur: T } | { ok: false; statut: number; erreurs: string[] };

export type ResultatEnregistrement =
  | { ok: true; version: number; nom: string }
  | { ok: false; conflit: true; versionActuelle: number }
  | { ok: false; conflit: false; statut: number; erreurs: string[] };

export type ClientServeur = {
  moi(): Promise<Utilisateur | null>;
  connecter(courriel: string, motDePasse: string): Promise<Reponse<Utilisateur>>;
  inscrire(courriel: string, nom: string, motDePasse: string): Promise<Reponse<Utilisateur>>;
  deconnecter(): Promise<void>;
  lister(): Promise<Reponse<ResumeApplication[]>>;
  creer(document: unknown, nom?: string): Promise<Reponse<Application>>;
  ouvrir(id: string): Promise<Reponse<Application>>;
  enregistrer(id: string, document: unknown, version: number): Promise<ResultatEnregistrement>;
  supprimer(id: string): Promise<Reponse<null>>;
  utilisateurs(): Promise<Reponse<Utilisateur[]>>;
  modifierUtilisateur(id: string, changement: { role?: Role; actif?: boolean }): Promise<Reponse<Utilisateur>>;
};

export const ADRESSE_SERVEUR = '/api';

export function creerClient(adresse: string = ADRESSE_SERVEUR, recuperer: Recuperer = (a, o) => fetch(a, o)): ClientServeur {
  type Corps = { succes?: boolean; erreurs?: string[]; [cle: string]: unknown };
  async function appeler(methode: string, chemin: string, corps?: unknown): Promise<{ statut: number; corps: Corps }> {
    let r: Response;
    try {
      r = await recuperer(`${adresse}${chemin}`, {
        method: methode,
        credentials: 'same-origin',
        headers: corps === undefined ? {} : { 'Content-Type': 'application/json' },
        ...(corps === undefined ? {} : { body: JSON.stringify(corps) }),
      });
    } catch {
      return { statut: 0, corps: { erreurs: ['Le serveur ne répond pas. Est-il lancé (pnpm serveur) ?'] } };
    }
    let lu: Corps;
    try {
      lu = (await r.json()) as Corps;
    } catch {
      lu = { erreurs: [r.status === 502 || r.status === 504 ? 'Le serveur ne répond pas. Est-il lancé (pnpm serveur) ?' : `Réponse inattendue du serveur (HTTP ${r.status}).`] };
    }
    return { statut: r.status, corps: lu };
  }
  async function demander<T>(methode: string, chemin: string, corps: unknown, extraire: (c: Corps) => T): Promise<Reponse<T>> {
    const r = await appeler(methode, chemin, corps);
    if (r.statut >= 200 && r.statut < 300) return { ok: true, valeur: extraire(r.corps) };
    return { ok: false, statut: r.statut, erreurs: r.corps.erreurs ?? [`Erreur du serveur (HTTP ${r.statut}).`] };
  }
  const id = (x: string) => encodeURIComponent(x);

  return {
    async moi() {
      const r = await appeler('GET', '/comptes/moi');
      return r.statut === 200 ? (r.corps['utilisateur'] as Utilisateur) : null;
    },
    connecter: (courriel, motDePasse) => demander('POST', '/comptes/connexion', { courriel, motDePasse }, (c) => c['utilisateur'] as Utilisateur),
    inscrire: (courriel, nom, motDePasse) => demander('POST', '/comptes/inscription', { courriel, nom, motDePasse }, (c) => c['utilisateur'] as Utilisateur),
    async deconnecter() {
      await appeler('POST', '/comptes/deconnexion', {});
    },
    lister: () => demander('GET', '/applications', undefined, (c) => c['applications'] as ResumeApplication[]),
    creer: (document, nom) => demander('POST', '/applications', { document, ...(nom === undefined ? {} : { nom }) }, (c) => c['application'] as Application),
    ouvrir: (x) => demander('GET', `/applications/${id(x)}`, undefined, (c) => c['application'] as Application),
    async enregistrer(x, document, version) {
      const r = await appeler('PUT', `/applications/${id(x)}`, { document, version });
      if (r.statut === 200) {
        const a = r.corps['application'] as ResumeApplication;
        return { ok: true, version: a.version, nom: a.nom };
      }
      if (r.statut === 409) return { ok: false, conflit: true, versionActuelle: r.corps['versionActuelle'] as number };
      return { ok: false, conflit: false, statut: r.statut, erreurs: r.corps.erreurs ?? [`Erreur du serveur (HTTP ${r.statut}).`] };
    },
    supprimer: (x) => demander('DELETE', `/applications/${id(x)}`, undefined, () => null),
    utilisateurs: () => demander('GET', '/admin/utilisateurs', undefined, (c) => c['utilisateurs'] as Utilisateur[]),
    modifierUtilisateur: (x, changement) => demander('PATCH', `/admin/utilisateurs/${id(x)}`, changement, (c) => c['utilisateur'] as Utilisateur),
  };
}
