// Les comptes et les sessions, sur une vraie base PostgreSQL (PGlite ; aussi le serveur si
// PIVOT_PG_TEST_URL est donnée). Une base par moteur, vidée avant chaque test.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Base } from '../src/base';
import { VERROU_COMPTES, creerComptes } from '../src/comptes';
import { migrer } from '../src/migrations';
import { COUT_ESSAI, hacherMotDePasse, verifierMotDePasse } from '../src/mots-de-passe';
import { MOTEURS } from './moteurs';

describe('mots de passe', () => {
  it('l’empreinte ne contient pas le mot de passe ; deux empreintes du même mot diffèrent (sel)', async () => {
    const a = await hacherMotDePasse('Wax-Awa-2026', COUT_ESSAI);
    const b = await hacherMotDePasse('Wax-Awa-2026', COUT_ESSAI);
    expect(a).not.toContain('Wax-Awa-2026');
    expect(a).not.toBe(b);
    expect(a).toMatch(/^scrypt\$16\$8\$1\$[\w-]+\$[\w-]+$/);
  });
  it('vérifie le bon mot de passe, refuse les autres', async () => {
    const e = await hacherMotDePasse('Wax-Awa-2026', COUT_ESSAI);
    expect(await verifierMotDePasse('Wax-Awa-2026', e)).toBe(true);
    expect(await verifierMotDePasse('wax-awa-2026', e)).toBe(false);
    expect(await verifierMotDePasse('', e)).toBe(false);
  });
  it('les paramètres voyagent avec l’empreinte (un réglage plus fort reste vérifiable)', async () => {
    const e = await hacherMotDePasse('secret', { N: 2 ** 5, r: 8, p: 2 });
    expect(e.startsWith('scrypt$32$8$2$')).toBe(true);
    expect(await verifierMotDePasse('secret', e)).toBe(true);
  });
  it('une empreinte mal formée est refusée, sans lever d’erreur', async () => {
    for (const e of ['', 'scrypt', 'bcrypt$1$2$3$a$b', 'scrypt$x$8$1$a$b', 'scrypt$16$8$1$$']) expect(await verifierMotDePasse('a', e)).toBe(false);
  });
  it('les accents sont normalisés (é composé = é décomposé)', async () => {
    const e = await hacherMotDePasse('café', COUT_ESSAI);
    expect(await verifierMotDePasse('café', e)).toBe(true);
  });
});

describe.each(MOTEURS)('comptes — %s', (_nom, ouvrir) => {
  let base: Base;
  let heure = new Date('2026-12-04T12:00:00Z');
  const comptes = () => creerComptes(base, { cout: COUT_ESSAI, maintenant: () => heure });
  beforeAll(async () => {
    base = await ouvrir();
    await migrer(base);
  });
  afterAll(() => base.fermer());
  beforeEach(async () => {
    await base.executer('TRUNCATE utilisateurs CASCADE');
    heure = new Date('2026-12-04T12:00:00Z');
  });
  const inscrire = async (courriel: string, nom = 'Awa') => {
    const r = await comptes().inscrire({ courriel, nom, motDePasse: 'mot-de-passe-1' });
    if (!r.ok) throw new Error(r.raison);
    return r.utilisateur;
  };

  it('le premier compte est administrateur, les suivants utilisateurs', async () => {
    expect((await inscrire('awa@exemple.sn')).role).toBe('administrateur');
    expect((await inscrire('moussa@exemple.sn')).role).toBe('utilisateur');
    expect((await inscrire('fatou@exemple.sn')).role).toBe('utilisateur');
  });

  it('deux premières inscriptions en même temps : un seul administrateur (l’inscription ATTEND le verrou)', async () => {
    // Une autre inscription est en cours : elle tient le verrou et a déjà écrit son compte, pas encore validé.
    let liberer!: () => void;
    const tenu = new Promise<void>((ok) => (liberer = ok));
    let pret!: () => void;
    const verrouPris = new Promise<void>((ok) => (pret = ok));
    const autre = base.transaction(async (t) => {
      await t.requete('SELECT pg_advisory_xact_lock($1)', [VERROU_COMPTES]);
      await t.requete("INSERT INTO utilisateurs (courriel, nom, mot_de_passe, role) VALUES ('premier@x.sn', 'Premier', 'e', 'administrateur')");
      pret();
      await tenu;
    });
    await verrouPris;
    let fini = false;
    const seconde = inscrire('second@x.sn').then((u) => ((fini = true), u));
    try {
      await new Promise((ok) => setTimeout(ok, 300));
      expect(fini).toBe(false); // elle attend…
    } finally {
      liberer(); // même si le test échoue : sinon la transaction reste ouverte et la base jetable ne peut être supprimée
      await autre;
    }
    expect((await seconde).role).toBe('utilisateur'); // …puis voit le premier compte
    expect((await comptes().lister()).filter((u) => u.role === 'administrateur')).toHaveLength(1);
  });

  it('un courriel déjà pris est refusé, quelles que soient les majuscules', async () => {
    await inscrire('Awa@Exemple.sn');
    expect(await comptes().inscrire({ courriel: 'awa@exemple.SN', nom: 'Autre', motDePasse: 'mot-de-passe-2' })).toEqual({ ok: false, raison: 'courriel-pris' });
  });

  it('le mot de passe n’est pas gardé en base, seulement son empreinte', async () => {
    await inscrire('awa@exemple.sn');
    const [l] = await base.requete<{ mot_de_passe: string }>('SELECT mot_de_passe FROM utilisateurs');
    expect(l?.mot_de_passe).not.toContain('mot-de-passe-1');
    expect(l?.mot_de_passe.startsWith('scrypt$')).toBe(true);
  });

  it('connexion : bon mot de passe, courriel en majuscules accepté', async () => {
    const u = await inscrire('awa@exemple.sn');
    expect(await comptes().verifier({ courriel: 'AWA@exemple.sn', motDePasse: 'mot-de-passe-1' })).toEqual({ ok: true, utilisateur: u });
  });

  it('connexion : mauvais mot de passe et courriel inconnu donnent la MÊME réponse', async () => {
    await inscrire('awa@exemple.sn');
    const mauvais = await comptes().verifier({ courriel: 'awa@exemple.sn', motDePasse: 'faux' });
    const inconnu = await comptes().verifier({ courriel: 'personne@exemple.sn', motDePasse: 'mot-de-passe-1' });
    expect(mauvais).toEqual({ ok: false, raison: 'identifiants' });
    expect(inconnu).toEqual(mauvais);
  });

  it('une session ouverte donne l’utilisateur ; la base ne garde que l’empreinte du jeton', async () => {
    const u = await inscrire('awa@exemple.sn');
    const s = await comptes().ouvrirSession(u.id);
    expect(s.jeton).toMatch(/^[\w-]{43}$/);
    expect(await comptes().lireSession(s.jeton)).toEqual(u);
    const ids = (await base.requete<{ id: string }>('SELECT id FROM sessions')).map((l) => l.id);
    expect(ids).toHaveLength(1);
    expect(ids[0]).not.toBe(s.jeton);
    expect(ids[0]).toMatch(/^[0-9a-f]{64}$/);
  });

  it('un jeton inconnu, vide ou énorme ne donne personne', async () => {
    await inscrire('awa@exemple.sn');
    for (const j of ['inconnu', '', 'x'.repeat(5000)]) expect(await comptes().lireSession(j)).toBeNull();
  });

  it('une session expire (7 jours) et est alors supprimée', async () => {
    const u = await inscrire('awa@exemple.sn');
    const s = await comptes().ouvrirSession(u.id);
    heure = new Date(heure.getTime() + 7 * 24 * 3600 * 1000 - 1000);
    expect(await comptes().lireSession(s.jeton)).not.toBeNull();
    heure = new Date(heure.getTime() + 1000);
    expect(await comptes().lireSession(s.jeton)).toBeNull();
    expect(await base.requete('SELECT * FROM sessions')).toEqual([]);
  });

  it('se déconnecter ferme CETTE session seulement', async () => {
    const u = await inscrire('awa@exemple.sn');
    const s1 = await comptes().ouvrirSession(u.id);
    const s2 = await comptes().ouvrirSession(u.id);
    await comptes().fermerSession(s1.jeton);
    expect(await comptes().lireSession(s1.jeton)).toBeNull();
    expect(await comptes().lireSession(s2.jeton)).toEqual(u);
  });

  it('purger supprime les sessions expirées, pas les autres', async () => {
    const u = await inscrire('awa@exemple.sn');
    await comptes().ouvrirSession(u.id);
    heure = new Date(heure.getTime() + 3 * 24 * 3600 * 1000);
    await comptes().ouvrirSession(u.id);
    heure = new Date(heure.getTime() + 5 * 24 * 3600 * 1000);
    expect(await comptes().purgerSessions()).toBe(1);
    expect(await base.requete('SELECT count(*)::int AS n FROM sessions')).toEqual([{ n: 1 }]);
  });

  it('désactiver un compte : ses sessions sont fermées, la connexion est refusée (après le bon mot de passe)', async () => {
    await inscrire('admin@exemple.sn');
    const u = await inscrire('awa@exemple.sn');
    const s = await comptes().ouvrirSession(u.id);
    expect((await comptes().modifier(u.id, { actif: false })).ok).toBe(true);
    expect(await comptes().lireSession(s.jeton)).toBeNull();
    expect(await comptes().verifier({ courriel: 'awa@exemple.sn', motDePasse: 'mot-de-passe-1' })).toEqual({ ok: false, raison: 'inactif' });
    expect(await comptes().verifier({ courriel: 'awa@exemple.sn', motDePasse: 'faux' })).toEqual({ ok: false, raison: 'identifiants' });
  });

  it('réactiver un compte rend la connexion possible', async () => {
    await inscrire('admin@exemple.sn');
    const u = await inscrire('awa@exemple.sn');
    await comptes().modifier(u.id, { actif: false });
    await comptes().modifier(u.id, { actif: true });
    expect((await comptes().verifier({ courriel: 'awa@exemple.sn', motDePasse: 'mot-de-passe-1' })).ok).toBe(true);
  });

  it('promouvoir un utilisateur administrateur, puis le rétrograder', async () => {
    await inscrire('admin@exemple.sn');
    const u = await inscrire('awa@exemple.sn');
    expect(await comptes().modifier(u.id, { role: 'administrateur' })).toMatchObject({ ok: true, utilisateur: { role: 'administrateur' } });
    expect(await comptes().modifier(u.id, { role: 'utilisateur' })).toMatchObject({ ok: true, utilisateur: { role: 'utilisateur' } });
  });

  it('le DERNIER administrateur actif ne peut être ni rétrogradé ni désactivé', async () => {
    const admin = await inscrire('admin@exemple.sn');
    await inscrire('awa@exemple.sn');
    expect(await comptes().modifier(admin.id, { role: 'utilisateur' })).toEqual({ ok: false, raison: 'dernier-administrateur' });
    expect(await comptes().modifier(admin.id, { actif: false })).toEqual({ ok: false, raison: 'dernier-administrateur' });
    expect((await comptes().lister())[0]).toMatchObject({ role: 'administrateur', actif: true });
  });

  it('avec deux administrateurs, l’un peut être rétrogradé', async () => {
    const admin = await inscrire('admin@exemple.sn');
    const u = await inscrire('awa@exemple.sn');
    await comptes().modifier(u.id, { role: 'administrateur' });
    expect((await comptes().modifier(admin.id, { role: 'utilisateur' })).ok).toBe(true);
  });

  it('un identifiant inconnu ou mal formé : introuvable', async () => {
    await inscrire('admin@exemple.sn');
    expect(await comptes().modifier('00000000-0000-0000-0000-000000000000', { actif: false })).toEqual({ ok: false, raison: 'introuvable' });
    expect(await comptes().modifier("1' OR '1'='1", { actif: false })).toEqual({ ok: false, raison: 'introuvable' });
  });

  it('lister rend les comptes par date de création, sans empreinte de mot de passe', async () => {
    await inscrire('admin@exemple.sn', 'Admin');
    await inscrire('awa@exemple.sn', 'Awa');
    const liste = await comptes().lister();
    expect(liste.map((u) => u.nom)).toEqual(['Admin', 'Awa']);
    expect(JSON.stringify(liste)).not.toContain('scrypt');
  });
});
