// Le serveur, de bout en bout, sur une vraie base PostgreSQL en mémoire (PGlite) : les requêtes
// HTTP passent par Hono comme en vrai (cookies compris), sans ouvrir de port.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { COUT_ESSAI, creerApplications, creerComptes, migrer } from '@plateforme/base-de-donnees';
import type { Base } from '@plateforme/base-de-donnees';
import { baseMemoire } from '@plateforme/base-de-donnees/memoire';
import { COOKIE_SESSION, creerApp } from '../src/app';
import { lireConfig } from '../src/config';
import { creerLimiteur } from '../src/limiteur';

const EDITEUR = 'http://localhost:5173';
let base: Base;
let app: ReturnType<typeof creerApp>;
let minute = 0;

beforeAll(async () => {
  base = await baseMemoire();
  await migrer(base);
});
afterAll(() => base.fermer());
beforeEach(async () => {
  await base.executer('TRUNCATE utilisateurs CASCADE');
  minute = 0;
  const limiteur = creerLimiteur({ maintenant: () => minute * 60_000 });
  app = creerApp(lireConfig({}), base, creerComptes(base, { cout: COUT_ESSAI }), creerApplications(base), { limiteur });
});

type Reponse = { statut: number; corps: Record<string, unknown>; cookie: string | null; entetes: Headers };
/** Une requête comme l'éditeur l'envoie : JSON, depuis l'origine de l'éditeur, avec le cookie s'il y en a un. */
async function appeler(methode: string, chemin: string, options: { corps?: unknown; cookie?: string | null; entetes?: Record<string, string> } = {}): Promise<Reponse> {
  const entetes: Record<string, string> = { Origin: EDITEUR, ...(options.corps === undefined ? {} : { 'Content-Type': 'application/json' }), ...options.entetes };
  if (options.cookie) entetes['Cookie'] = `${COOKIE_SESSION}=${options.cookie}`;
  const r = await app.request(chemin, { method: methode, headers: entetes, ...(options.corps === undefined ? {} : { body: JSON.stringify(options.corps) }) });
  const sc = r.headers.get('set-cookie');
  const cookie = sc === null ? null : (new RegExp(`${COOKIE_SESSION}=([^;]*)`).exec(sc)?.[1] ?? null);
  const texte = await r.text();
  let corps: Record<string, unknown> = {};
  try {
    corps = JSON.parse(texte) as Record<string, unknown>;
  } catch {
    corps = { texte };
  }
  return { statut: r.status, corps, cookie, entetes: r.headers };
}
const inscrire = (courriel: string, motDePasse = 'mot-de-passe-1', nom = 'Awa') => appeler('POST', '/comptes/inscription', { corps: { courriel, nom, motDePasse } });
const connecter = (courriel: string, motDePasse = 'mot-de-passe-1') => appeler('POST', '/comptes/connexion', { corps: { courriel, motDePasse } });

describe('inscription', () => {
  it('crée le compte, ouvre la session (cookie httpOnly, SameSite=Lax) ; le premier est administrateur', async () => {
    const r = await inscrire('awa@exemple.sn');
    expect(r.statut).toBe(201);
    expect(r.corps['utilisateur']).toMatchObject({ courriel: 'awa@exemple.sn', nom: 'Awa', role: 'administrateur', actif: true });
    const sc = r.entetes.get('set-cookie') ?? '';
    expect(sc).toMatch(/HttpOnly/);
    expect(sc).toMatch(/SameSite=Lax/);
    expect(sc).toMatch(/Path=\//);
    expect(sc).not.toMatch(/Secure/); // développement en HTTP ; COOKIE_SECURISE=oui en production
    expect((await appeler('GET', '/comptes/moi', { cookie: r.cookie })).corps['utilisateur']).toMatchObject({ courriel: 'awa@exemple.sn' });
  });

  it('les suivants sont de simples utilisateurs', async () => {
    await inscrire('admin@exemple.sn');
    expect((await inscrire('moussa@exemple.sn')).corps['utilisateur']).toMatchObject({ role: 'utilisateur' });
  });

  it('refuse un courriel déjà pris (409), un courriel invalide, un mot de passe trop court (400)', async () => {
    await inscrire('awa@exemple.sn');
    expect((await inscrire('AWA@exemple.sn')).statut).toBe(409);
    const invalide = await inscrire('pas-un-courriel');
    expect(invalide.statut).toBe(400);
    expect(invalide.corps['erreurs']).toEqual(['courriel : courriel invalide']);
    expect((await inscrire('fatou@exemple.sn', 'court')).corps['erreurs']).toEqual(['motDePasse : mot de passe trop court (8 caractères au moins)']);
  });

  it('le courriel est nettoyé des espaces ; le mot de passe, lui, est gardé tel quel', async () => {
    await inscrire('  awa@exemple.sn  ', ' espace-1 ');
    expect((await connecter('awa@exemple.sn', ' espace-1 ')).statut).toBe(200);
    expect((await connecter('awa@exemple.sn', 'espace-1')).statut).toBe(401);
  });

  it('la réponse ne contient jamais le mot de passe ni son empreinte', async () => {
    const r = await inscrire('awa@exemple.sn', 'Secret-Wax-2026');
    expect(JSON.stringify(r.corps)).not.toMatch(/Secret-Wax-2026|scrypt|mot_de_passe/);
  });
});

describe('connexion et session', () => {
  it('connexion : 200 et un NOUVEAU cookie ; /comptes/moi rend l’utilisateur', async () => {
    const i = await inscrire('awa@exemple.sn');
    const c = await connecter('awa@exemple.sn');
    expect(c.statut).toBe(200);
    expect(c.cookie).not.toBeNull();
    expect(c.cookie).not.toBe(i.cookie);
    expect((await appeler('GET', '/comptes/moi', { cookie: c.cookie })).statut).toBe(200);
  });

  it('mauvais mot de passe et courriel inconnu : la même réponse 401, sans cookie', async () => {
    await inscrire('awa@exemple.sn');
    const a = await connecter('awa@exemple.sn', 'faux-mot-de-passe');
    const b = await connecter('personne@exemple.sn');
    expect([a.statut, b.statut]).toEqual([401, 401]);
    expect(a.corps).toEqual(b.corps);
    expect(a.corps).toEqual({ succes: false, erreurs: ['Courriel ou mot de passe incorrect.'] });
    expect([a.cookie, b.cookie]).toEqual([null, null]);
  });

  it('sans cookie, ou avec un cookie inventé : non connecté (401)', async () => {
    expect((await appeler('GET', '/comptes/moi')).statut).toBe(401);
    expect((await appeler('GET', '/comptes/moi', { cookie: 'invente' })).statut).toBe(401);
  });

  it('déconnexion : la session est fermée côté serveur et le cookie effacé', async () => {
    const { cookie } = await inscrire('awa@exemple.sn');
    const d = await appeler('POST', '/comptes/deconnexion', { corps: {}, cookie });
    expect(d.statut).toBe(200);
    expect(d.entetes.get('set-cookie')).toMatch(new RegExp(`${COOKIE_SESSION}=;.*Max-Age=0`));
    // Même si le navigateur gardait l'ancien cookie, il ne vaut plus rien.
    expect((await appeler('GET', '/comptes/moi', { cookie })).statut).toBe(401);
  });

  it('après 5 échecs en 15 minutes : 429 (même avec le bon mot de passe) ; après la fenêtre, de nouveau possible', async () => {
    await inscrire('awa@exemple.sn');
    for (let i = 0; i < 5; i++) expect((await connecter('awa@exemple.sn', `faux-${i}`)).statut).toBe(401);
    const bloque = await connecter('AWA@exemple.sn');
    expect(bloque.statut).toBe(429);
    expect(bloque.entetes.get('retry-after')).toBe('900');
    minute = 15;
    expect((await connecter('awa@exemple.sn')).statut).toBe(200);
  });

  it('une connexion réussie remet le compteur d’échecs à zéro', async () => {
    await inscrire('awa@exemple.sn');
    for (let i = 0; i < 4; i++) await connecter('awa@exemple.sn', 'faux');
    expect((await connecter('awa@exemple.sn')).statut).toBe(200);
    for (let i = 0; i < 4; i++) await connecter('awa@exemple.sn', 'faux');
    expect((await connecter('awa@exemple.sn')).statut).toBe(200);
  });
});

describe('protections des requêtes', () => {
  it('une requête qui modifie doit être du JSON (415) — un formulaire d’un autre site ne passe pas', async () => {
    const r = await app.request('/comptes/inscription', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Origin: 'https://site-malveillant.example' },
      body: 'courriel=a@b.sn&nom=x&motDePasse=12345678',
    });
    expect(r.status).toBe(403); // le middleware csrf de Hono arrête d'abord la mauvaise origine
    const r2 = await app.request('/comptes/inscription', { method: 'POST', headers: { 'Content-Type': 'text/plain', Origin: EDITEUR }, body: '{}' });
    expect(r2.status).toBe(415);
  });

  it('CORS : l’éditeur est autorisé, avec les cookies ; une autre origine ne l’est pas', async () => {
    const ok = await app.request('/comptes/moi', { method: 'OPTIONS', headers: { Origin: EDITEUR, 'Access-Control-Request-Method': 'GET' } });
    expect(ok.headers.get('access-control-allow-origin')).toBe(EDITEUR);
    expect(ok.headers.get('access-control-allow-credentials')).toBe('true');
    const non = await app.request('/comptes/moi', { method: 'OPTIONS', headers: { Origin: 'https://site-malveillant.example', 'Access-Control-Request-Method': 'GET' } });
    expect(non.headers.get('access-control-allow-origin')).toBeNull();
  });

  it('un corps qui n’est pas du JSON : 400', async () => {
    const r = await app.request('/comptes/connexion', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: EDITEUR }, body: '{pas du json' });
    expect(r.status).toBe(400);
  });

  it('/sante dit si la base répond', async () => {
    expect((await appeler('GET', '/sante')).corps).toEqual({ ok: true, service: 'serveur', base: true });
  });
});

describe('administration et rôles', () => {
  const deuxComptes = async () => {
    const admin = await inscrire('admin@exemple.sn', 'mot-de-passe-1', 'Admin');
    const awa = await inscrire('awa@exemple.sn', 'mot-de-passe-2', 'Awa');
    return { admin: admin.cookie, awa: awa.cookie, idAwa: (awa.corps['utilisateur'] as { id: string }).id, idAdmin: (admin.corps['utilisateur'] as { id: string }).id };
  };

  it('non connecté : 401 ; simple utilisateur : 403 ; administrateur : la liste', async () => {
    const { admin, awa } = await deuxComptes();
    expect((await appeler('GET', '/admin/utilisateurs')).statut).toBe(401);
    expect((await appeler('GET', '/admin/utilisateurs', { cookie: awa })).statut).toBe(403);
    const l = await appeler('GET', '/admin/utilisateurs', { cookie: admin });
    expect(l.statut).toBe(200);
    expect((l.corps['utilisateurs'] as { nom: string }[]).map((u) => u.nom)).toEqual(['Admin', 'Awa']);
  });

  it('un simple utilisateur ne peut pas se promouvoir lui-même', async () => {
    const { awa, idAwa } = await deuxComptes();
    expect((await appeler('PATCH', `/admin/utilisateurs/${idAwa}`, { corps: { role: 'administrateur' }, cookie: awa })).statut).toBe(403);
    expect((await appeler('GET', '/comptes/moi', { cookie: awa })).corps['utilisateur']).toMatchObject({ role: 'utilisateur' });
  });

  it('l’administrateur désactive un compte : sa session tombe et il ne peut plus se connecter (403)', async () => {
    const { admin, awa, idAwa } = await deuxComptes();
    expect((await appeler('PATCH', `/admin/utilisateurs/${idAwa}`, { corps: { actif: false }, cookie: admin })).corps['utilisateur']).toMatchObject({ actif: false });
    expect((await appeler('GET', '/comptes/moi', { cookie: awa })).statut).toBe(401);
    const c = await connecter('awa@exemple.sn', 'mot-de-passe-2');
    expect(c.statut).toBe(403);
    expect(c.corps['erreurs']).toEqual(['Ce compte est désactivé. Contactez un administrateur.']);
  });

  it('l’administrateur promeut un compte ; le nouveau rôle vaut tout de suite', async () => {
    const { admin, awa, idAwa } = await deuxComptes();
    await appeler('PATCH', `/admin/utilisateurs/${idAwa}`, { corps: { role: 'administrateur' }, cookie: admin });
    expect((await appeler('GET', '/admin/utilisateurs', { cookie: awa })).statut).toBe(200);
  });

  it('le dernier administrateur ne peut pas se retirer lui-même (409)', async () => {
    const { admin, idAdmin } = await deuxComptes();
    const r = await appeler('PATCH', `/admin/utilisateurs/${idAdmin}`, { corps: { role: 'utilisateur' }, cookie: admin });
    expect(r.statut).toBe(409);
    expect(r.corps['erreurs']).toEqual(['Impossible : ce serait retirer le dernier administrateur actif.']);
  });

  it('modification invalide : rôle inconnu, champ en trop, rien à modifier (400) ; compte inconnu (404)', async () => {
    const { admin, idAwa } = await deuxComptes();
    expect((await appeler('PATCH', `/admin/utilisateurs/${idAwa}`, { corps: { role: 'superadmin' }, cookie: admin })).statut).toBe(400);
    expect((await appeler('PATCH', `/admin/utilisateurs/${idAwa}`, { corps: { actif: false, motDePasse: 'x' }, cookie: admin })).statut).toBe(400);
    expect((await appeler('PATCH', `/admin/utilisateurs/${idAwa}`, { corps: {}, cookie: admin })).statut).toBe(400);
    expect((await appeler('PATCH', '/admin/utilisateurs/00000000-0000-0000-0000-000000000000', { corps: { actif: false }, cookie: admin })).statut).toBe(404);
    expect((await appeler('PATCH', '/admin/utilisateurs/pas-un-id', { corps: { actif: false }, cookie: admin })).statut).toBe(404);
  });
});

describe('le limiteur seul', () => {
  it('compte par clé, oublie après la fenêtre', () => {
    let t = 0;
    const l = creerLimiteur({ max: 2, fenetreMs: 1000, maintenant: () => t });
    l.echec('a');
    expect(l.attente('a')).toBe(0);
    l.echec('a');
    expect(l.attente('a')).toBe(1000);
    expect(l.attente('b')).toBe(0);
    t = 600;
    expect(l.attente('a')).toBe(400);
    t = 1000;
    expect(l.attente('a')).toBe(0);
  });
});
