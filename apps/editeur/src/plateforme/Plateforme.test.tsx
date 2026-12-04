// Phase 24 bis : la plateforme (connexion, mes applications, éditeur branché sur le serveur,
// administration), avec une DOUBLURE du serveur en mémoire. Le noyau, lui, est le vrai.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { depuisImbrique, versImbrique } from '@plateforme/format-imbrique';
import { Catalogue, composantsDeBase } from '@plateforme/noyau';
import type { Application, ClientServeur, ResultatEnregistrement, Role, Utilisateur } from '../adaptateurs/client-serveur';
import { documentExemple } from '../outils-editeur';
import { Plateforme } from './Plateforme';

const catalogue = new Catalogue(composantsDeBase);

/** Le serveur, en mémoire : comptes, session courante, applications par compte. */
class ServeurMemoire implements ClientServeur {
  comptes: (Utilisateur & { motDePasse: string })[] = [];
  apps: (Application & { proprietaire: string })[] = [];
  session: string | null = null;
  enregistrements: { id: string; version: number }[] = [];
  /** Pour simuler un autre onglet : la prochaine réponse d'enregistrement. */
  forcer: ResultatEnregistrement | null = null;
  #n = 0;
  #moi = () => this.comptes.find((c) => c.id === this.session) ?? null;
  #public = ({ motDePasse: _m, ...u }: Utilisateur & { motDePasse: string }): Utilisateur => u;

  async moi() {
    const u = this.#moi();
    return u === null ? null : this.#public(u);
  }
  async connecter(courriel: string, motDePasse: string) {
    const u = this.comptes.find((c) => c.courriel === courriel && c.motDePasse === motDePasse);
    if (u === undefined) return { ok: false as const, statut: 401, erreurs: ['Courriel ou mot de passe incorrect.'] };
    this.session = u.id;
    return { ok: true as const, valeur: this.#public(u) };
  }
  async inscrire(courriel: string, nom: string, motDePasse: string) {
    if (this.comptes.some((c) => c.courriel === courriel)) return { ok: false as const, statut: 409, erreurs: ['Un compte existe déjà avec ce courriel.'] };
    const u = { id: `u${++this.#n}`, courriel, nom, role: (this.comptes.length === 0 ? 'administrateur' : 'utilisateur') as Role, actif: true, creeLe: '2026-12-04T12:00:00Z', motDePasse };
    this.comptes.push(u);
    this.session = u.id;
    return { ok: true as const, valeur: this.#public(u) };
  }
  async deconnecter() {
    this.session = null;
  }
  async lister() {
    const u = this.#moi();
    if (u === null) return { ok: false as const, statut: 401, erreurs: ['Non connecté.'] };
    return { ok: true as const, valeur: this.apps.filter((a) => a.proprietaire === u.id).map(({ document: _d, proprietaire: _p, ...r }) => r) };
  }
  async creer(document: unknown, nom?: string) {
    const lu = depuisImbrique(document, catalogue);
    if (!lu.succes) return { ok: false as const, statut: 400, erreurs: ['Document invalide :'] };
    const racine = (document as { racine: { proprietes: { nom?: string } } }).racine;
    const a = { id: `00000000-0000-0000-0000-00000000000${++this.#n}`, nom: racine.proprietes.nom ?? nom ?? 'Sans nom', version: 1, creeLe: '2026-12-04T12:00:00Z', modifieLe: '2026-12-04T12:00:00Z', document, proprietaire: this.session as string };
    this.apps.push(a);
    return { ok: true as const, valeur: a };
  }
  async ouvrir(id: string) {
    const a = this.apps.find((x) => x.id === id && x.proprietaire === this.session);
    return a === undefined ? { ok: false as const, statut: 404, erreurs: ['Application introuvable.'] } : { ok: true as const, valeur: a };
  }
  async enregistrer(id: string, document: unknown, version: number): Promise<ResultatEnregistrement> {
    this.enregistrements.push({ id, version });
    if (this.forcer !== null) {
      const f = this.forcer;
      this.forcer = null;
      return f;
    }
    const a = this.apps.find((x) => x.id === id && x.proprietaire === this.session);
    if (a === undefined) return { ok: false, conflit: false, statut: 404, erreurs: ['Application introuvable.'] };
    if (a.version !== version) return { ok: false, conflit: true, versionActuelle: a.version };
    a.document = document;
    a.version++;
    return { ok: true, version: a.version, nom: a.nom };
  }
  async supprimer(id: string) {
    const avant = this.apps.length;
    this.apps = this.apps.filter((x) => !(x.id === id && x.proprietaire === this.session));
    return this.apps.length < avant ? { ok: true as const, valeur: null } : { ok: false as const, statut: 404, erreurs: ['Application introuvable.'] };
  }
  async utilisateurs() {
    if (this.#moi()?.role !== 'administrateur') return { ok: false as const, statut: 403, erreurs: ['Réservé aux administrateurs.'] };
    return { ok: true as const, valeur: this.comptes.map(this.#public) };
  }
  async modifierUtilisateur(id: string, changement: { role?: Role; actif?: boolean }) {
    const u = this.comptes.find((c) => c.id === id)!;
    if (u.id === this.session && changement.role === 'utilisateur' && this.comptes.filter((c) => c.role === 'administrateur').length === 1) {
      return { ok: false as const, statut: 409, erreurs: ['Impossible : ce serait retirer le dernier administrateur actif.'] };
    }
    Object.assign(u, changement);
    return { ok: true as const, valeur: this.#public(u) };
  }
}

let serveur: ServeurMemoire;
let n = 0;
const monter = (lireDocumentLocal: () => unknown = () => null) =>
  render(<Plateforme client={serveur} catalogue={catalogue} lireDocumentLocal={lireDocumentLocal} nouvelId={() => `id${++n}`} delaiMs={20} />);

beforeEach(() => {
  serveur = new ServeurMemoire();
  window.location.hash = '';
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

async function inscrire(u: ReturnType<typeof userEvent.setup>, courriel: string, nom: string) {
  await u.click(await screen.findByRole('button', { name: 'Pas encore de compte ? En créer un' }));
  await u.type(screen.getByLabelText('Courriel'), courriel);
  await u.type(screen.getByLabelText('Nom'), nom);
  await u.type(screen.getByLabelText('Mot de passe'), 'mot-de-passe-1');
  await u.click(screen.getByRole('button', { name: 'Créer mon compte' }));
  await screen.findByRole('heading', { name: 'Mes applications' });
}

describe('connexion', () => {
  it('non connecté : le formulaire ; un mauvais mot de passe affiche le message du serveur', async () => {
    serveur.comptes.push({ id: 'u0', courriel: 'awa@exemple.sn', nom: 'Awa', role: 'utilisateur', actif: true, creeLe: '', motDePasse: 'bon-mot-de-passe' });
    const u = userEvent.setup();
    monter();
    await u.type(await screen.findByLabelText('Courriel'), 'awa@exemple.sn');
    await u.type(screen.getByLabelText('Mot de passe'), 'faux');
    await u.click(screen.getByRole('button', { name: 'Se connecter' }));
    expect((await screen.findByRole('alert')).textContent).toContain('Courriel ou mot de passe incorrect.');
    await u.clear(screen.getByLabelText('Mot de passe'));
    await u.type(screen.getByLabelText('Mot de passe'), 'bon-mot-de-passe');
    await u.click(screen.getByRole('button', { name: 'Se connecter' }));
    expect(await screen.findByRole('heading', { name: 'Mes applications' })).toBeTruthy();
    expect(screen.getByText('Awa · utilisateur')).toBeTruthy();
  });

  it('créer un compte, puis se déconnecter : retour au formulaire', async () => {
    const u = userEvent.setup();
    monter();
    await inscrire(u, 'awa@exemple.sn', 'Awa');
    expect(screen.getByText('Awa · administrateur')).toBeTruthy();
    await u.click(screen.getByRole('button', { name: 'Se déconnecter' }));
    expect(await screen.findByRole('heading', { name: 'Se connecter' })).toBeTruthy();
    expect(serveur.session).toBeNull();
  });

  it('déjà connecté (session de la veille) : on arrive directement sur ses applications', async () => {
    serveur.comptes.push({ id: 'u0', courriel: 'awa@exemple.sn', nom: 'Awa', role: 'utilisateur', actif: true, creeLe: '', motDePasse: 'x' });
    serveur.session = 'u0';
    monter();
    expect(await screen.findByRole('heading', { name: 'Mes applications' })).toBeTruthy();
  });
});

describe('mes applications et l’éditeur', () => {
  it('créer une application : elle s’ouvre dans l’éditeur, avec son nom ; un changement est enregistré sur le serveur', async () => {
    const u = userEvent.setup();
    monter();
    await inscrire(u, 'awa@exemple.sn', 'Awa');
    await u.type(screen.getByLabelText('Nouvelle application'), 'Boutique Wax Awa');
    await u.click(screen.getByRole('button', { name: 'Créer' }));
    expect(await screen.findByRole('heading', { name: 'Boutique Wax Awa' })).toBeTruthy();
    expect(window.location.hash).toBe(`#/app/${serveur.apps[0]!.id}`);
    // Le document créé : une Application nommée, une page (validé par le noyau du serveur doublé).
    expect(serveur.apps[0]!.document).toMatchObject({ racine: { composant: 'Application', proprietes: { nom: 'Boutique Wax Awa' } } });
    await u.click(screen.getByRole('button', { name: 'Charger l’exemple' }));
    // L'état de départ est déjà « Enregistré » : on attend d'abord que l'envoi ait eu lieu.
    await waitFor(() => expect(serveur.apps[0]!.version).toBe(2));
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain('Enregistré'));
    expect(serveur.enregistrements).toEqual([{ id: serveur.apps[0]!.id, version: 1 }]);
    expect(serveur.apps[0]!.version).toBe(2);
    expect(serveur.apps[0]!.document).toEqual(versImbrique(documentExemple));
  });

  it('revenir à la liste, puis rouvrir (ou recharger la page) : le document revient du serveur', async () => {
    const u = userEvent.setup();
    const { unmount } = monter();
    await inscrire(u, 'awa@exemple.sn', 'Awa');
    await u.type(screen.getByLabelText('Nouvelle application'), 'Wax Awa');
    await u.click(screen.getByRole('button', { name: 'Créer' }));
    await screen.findByRole('heading', { name: 'Wax Awa' });
    await u.click(screen.getByRole('button', { name: 'Charger l’exemple' }));
    await u.click(screen.getByRole('button', { name: '← Mes applications' }));
    // « Retour » attend que tout soit enregistré :
    expect(serveur.apps[0]!.document).toEqual(versImbrique(documentExemple));
    const liste = await screen.findByRole('list', { name: 'Mes applications' });
    expect(within(liste).getByText('Wax Awa')).toBeTruthy();
    // Recharger la page sur l'application : tout revient.
    window.location.hash = `#/app/${serveur.apps[0]!.id}`;
    unmount();
    monter();
    await screen.findByRole('heading', { name: 'Wax Awa' });
    expect(screen.getAllByText('Bienvenue').length).toBeGreaterThan(0);
  });

  it('supprimer : demande confirmation, puis la liste se vide', async () => {
    const u = userEvent.setup();
    monter();
    await inscrire(u, 'awa@exemple.sn', 'Awa');
    await u.type(screen.getByLabelText('Nouvelle application'), 'Wax Awa');
    await u.click(screen.getByRole('button', { name: 'Créer' }));
    await u.click(await screen.findByRole('button', { name: '← Mes applications' }));
    await u.click(await screen.findByRole('button', { name: 'Supprimer « Wax Awa »' }));
    expect(serveur.apps).toHaveLength(1);
    await u.click(screen.getByRole('button', { name: 'Oui, supprimer' }));
    expect(await screen.findByText('Aucune application pour l’instant : créez la première ci-dessus.')).toBeTruthy();
    expect(serveur.apps).toHaveLength(0);
  });

  it('l’application de ce navigateur (avant les comptes) est proposée à l’import', async () => {
    const u = userEvent.setup();
    monter(() => JSON.parse(JSON.stringify(documentExemple)));
    await inscrire(u, 'awa@exemple.sn', 'Awa');
    await u.click(screen.getByRole('button', { name: 'L’importer dans mon compte' }));
    expect(await screen.findByText('Importée de ce navigateur')).toBeTruthy();
    expect(serveur.apps[0]!.document).toEqual(versImbrique(documentExemple));
    expect(screen.queryByRole('button', { name: 'L’importer dans mon compte' })).toBeNull();
  });

  it('un contenu local invalide n’est pas proposé', async () => {
    const u = userEvent.setup();
    monter(() => ({ pas: 'un document' }));
    await inscrire(u, 'awa@exemple.sn', 'Awa');
    expect(screen.queryByRole('button', { name: 'L’importer dans mon compte' })).toBeNull();
  });

  it('conflit (un autre onglet a enregistré) : le bandeau ; « Garder les miennes » renvoie avec la version du serveur', async () => {
    const u = userEvent.setup();
    monter();
    await inscrire(u, 'awa@exemple.sn', 'Awa');
    await u.type(screen.getByLabelText('Nouvelle application'), 'Wax Awa');
    await u.click(screen.getByRole('button', { name: 'Créer' }));
    await screen.findByRole('heading', { name: 'Wax Awa' });
    serveur.apps[0]!.version = 5; // enregistrée ailleurs entre-temps
    await u.click(screen.getByRole('button', { name: 'Charger l’exemple' }));
    expect(await screen.findByText(/Cette application a été enregistrée depuis un autre onglet/)).toBeTruthy();
    expect(screen.getByRole('status').textContent).toContain('Modifiée ailleurs');
    await u.click(screen.getByRole('button', { name: 'Garder les miennes (écraser)' }));
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain('Enregistré'));
    expect(serveur.enregistrements.map((e) => e.version)).toEqual([1, 5]);
    expect(serveur.apps[0]!.version).toBe(6);
  });

  it('une application d’un autre compte (adresse tapée à la main) : « introuvable », et le retour', async () => {
    serveur.comptes.push({ id: 'u0', courriel: 'awa@exemple.sn', nom: 'Awa', role: 'utilisateur', actif: true, creeLe: '', motDePasse: 'x' });
    serveur.apps.push({ id: '00000000-0000-0000-0000-000000000099', nom: 'Secret', version: 1, creeLe: '', modifieLe: '', document: versImbrique(documentExemple), proprietaire: 'autre' });
    serveur.session = 'u0';
    window.location.hash = '#/app/00000000-0000-0000-0000-000000000099';
    monter();
    expect((await screen.findByRole('alert')).textContent).toContain('Application introuvable.');
    expect(screen.queryByText('Secret')).toBeNull();
  });
});

describe('administration', () => {
  it('l’administrateur voit les comptes et change un rôle ; un simple utilisateur n’a pas le lien', async () => {
    const u = userEvent.setup();
    monter();
    await inscrire(u, 'admin@exemple.sn', 'Admin');
    serveur.comptes.push({ id: 'u9', courriel: 'awa@exemple.sn', nom: 'Awa', role: 'utilisateur', actif: true, creeLe: '2026-12-04T12:00:00Z', motDePasse: 'x' });
    await u.click(screen.getByRole('link', { name: 'Administration' }));
    expect(await screen.findByRole('heading', { name: 'Administration — les comptes' })).toBeTruthy();
    await u.selectOptions(await screen.findByLabelText('Rôle de Awa'), 'administrateur');
    await waitFor(() => expect(serveur.comptes[1]!.role).toBe('administrateur'));
    await u.click(within(screen.getByText('awa@exemple.sn').closest('tr')!).getByRole('button', { name: 'Désactiver' }));
    await waitFor(() => expect(serveur.comptes[1]!.actif).toBe(false));
    expect(await screen.findByRole('button', { name: 'Réactiver' })).toBeTruthy();
  });

  it('le refus du serveur (dernier administrateur) est affiché', async () => {
    const u = userEvent.setup();
    monter();
    await inscrire(u, 'admin@exemple.sn', 'Admin');
    await u.click(screen.getByRole('link', { name: 'Administration' }));
    await u.selectOptions(await screen.findByLabelText('Rôle de Admin'), 'utilisateur');
    expect((await screen.findByRole('alert')).textContent).toContain('Impossible : ce serait retirer le dernier administrateur actif.');
  });

  it('un simple utilisateur : pas de lien, et #/admin le ramène à ses applications', async () => {
    serveur.comptes.push({ id: 'u0', courriel: 'awa@exemple.sn', nom: 'Awa', role: 'utilisateur', actif: true, creeLe: '', motDePasse: 'x' });
    serveur.session = 'u0';
    window.location.hash = '#/admin';
    monter();
    expect(await screen.findByRole('heading', { name: 'Mes applications' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Administration' })).toBeNull();
  });
});
