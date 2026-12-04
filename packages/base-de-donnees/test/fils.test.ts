// Les fils de conversation : appartenance, rattachement à une application, liste, suppression.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Base } from '../src/base';
import { creerApplications } from '../src/applications';
import { creerFils } from '../src/fils';
import { migrer } from '../src/migrations';
import { MOTEURS } from './moteurs';

describe.each(MOTEURS)('fils — %s', (_nom, ouvrir) => {
  let base: Base;
  let seconde = 0;
  const fils = () => creerFils(base, { maintenant: () => new Date(Date.UTC(2026, 11, 4, 12, 0, seconde)) });
  let awa: string;
  let moussa: string;
  beforeAll(async () => {
    base = await ouvrir();
    await migrer(base);
  });
  afterAll(() => base.fermer());
  beforeEach(async () => {
    await base.executer('TRUNCATE utilisateurs CASCADE');
    seconde = 0;
    const u = async (c: string) => (await base.requete<{ id: string }>("INSERT INTO utilisateurs (courriel, nom, mot_de_passe) VALUES ($1, 'x', 'e') RETURNING id", [c]))[0]!.id;
    awa = await u('awa@x.sn');
    moussa = await u('moussa@x.sn');
  });

  it('un fil nouveau est créé pour moi ; le réutiliser le garde, et met sa date à jour', async () => {
    const r = await fils().utiliser(awa, 'fil-1', { titre: 'Page d’accueil' });
    expect(r).toEqual({ ok: true, nouveau: true, fil: { id: 'fil-1', applicationId: null, titre: 'Page d’accueil', creeLe: '2026-12-04T12:00:00.000Z', modifieLe: '2026-12-04T12:00:00.000Z' } });
    seconde = 9;
    expect(await fils().utiliser(awa, 'fil-1', { titre: 'ignoré' })).toMatchObject({ ok: true, nouveau: false, fil: { titre: 'Page d’accueil', modifieLe: '2026-12-04T12:00:09.000Z' } });
  });

  it('ISOLATION : le fil d’Awa est « introuvable » pour Moussa, et il ne peut pas le reprendre', async () => {
    await fils().utiliser(awa, 'fil-awa');
    expect(await fils().utiliser(moussa, 'fil-awa')).toEqual({ ok: false, raison: 'introuvable' });
    expect(await fils().lister(moussa)).toEqual([]);
    expect(await fils().supprimer(moussa, 'fil-awa')).toBe(false);
    expect(await fils().lire(moussa, 'fil-awa')).toBeNull();
    expect(await fils().lire(awa, 'fil-awa')).toMatchObject({ id: 'fil-awa' });
    expect(await fils().lire(awa, 'inconnu')).toBeNull();
    expect(await fils().lire(awa, "x' OR '1'='1")).toBeNull();
    expect((await fils().lister(awa)).map((f) => f.id)).toEqual(['fil-awa']);
  });

  it('deux premières utilisations SIMULTANÉES d’un même identifiant par deux comptes : un seul l’obtient', async () => {
    const [a, m] = await Promise.all([fils().utiliser(awa, 'fil-x'), fils().utiliser(moussa, 'fil-x')]);
    expect([a.ok, m.ok].filter(Boolean)).toHaveLength(1);
  });

  it('rattaché à MON application seulement ; la liste par application', async () => {
    const apps = creerApplications(base);
    const mienne = await apps.creer(awa, { nom: 'Wax', document: {} });
    const autre = await apps.creer(moussa, { nom: 'Garage', document: {} });
    expect((await fils().utiliser(awa, 'f1', { applicationId: mienne.id })).ok && (await fils().lister(awa, mienne.id)).map((f) => f.id)).toEqual(['f1']);
    const vole = await fils().utiliser(awa, 'f2', { applicationId: autre.id });
    expect(vole).toMatchObject({ ok: true, fil: { applicationId: null } });
    expect(await fils().lister(awa, autre.id)).toEqual([]);
  });

  it('les plus récents d’abord ; supprimer ; identifiants mal formés refusés', async () => {
    await fils().utiliser(awa, 'a');
    seconde = 1;
    await fils().utiliser(awa, 'b');
    expect((await fils().lister(awa)).map((f) => f.id)).toEqual(['b', 'a']);
    expect(await fils().supprimer(awa, 'a')).toBe(true);
    expect(await fils().supprimer(awa, 'a')).toBe(false);
    for (const id of ['', 'a b', "x'; DROP TABLE fils; --", 'x'.repeat(101)]) expect(await fils().utiliser(awa, id)).toEqual({ ok: false, raison: 'introuvable' });
  });

  it('supprimer l’application garde le fil (détaché) ; supprimer le compte supprime ses fils', async () => {
    const apps = creerApplications(base);
    const a = await apps.creer(awa, { nom: 'Wax', document: {} });
    await fils().utiliser(awa, 'f1', { applicationId: a.id });
    await apps.supprimer(awa, a.id);
    expect((await fils().lister(awa))[0]?.applicationId).toBeNull();
    await base.requete('DELETE FROM utilisateurs WHERE id = $1', [awa]);
    expect(await base.requete('SELECT count(*)::int AS n FROM fils')).toEqual([{ n: 0 }]);
  });
});
