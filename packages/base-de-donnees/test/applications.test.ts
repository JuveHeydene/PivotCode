// Les applications de chaque utilisateur : isolation entre comptes, versions (deux onglets).
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Base } from '../src/base';
import { creerApplications } from '../src/applications';
import { migrer } from '../src/migrations';
import { MOTEURS } from './moteurs';

const doc = (nom: string, extra: Record<string, unknown> = {}) => ({ format: 'pivot-imbrique', versionMetamodele: 3, racine: { composant: 'Application', proprietes: { nom, ...extra }, enfants: [] } });

describe.each(MOTEURS)('applications — %s', (_nom, ouvrir) => {
  let base: Base;
  let heure = 0;
  const apps = () => creerApplications(base, { maintenant: () => new Date(Date.UTC(2026, 11, 4, 12, 0, heure)) });
  let awa: string;
  let moussa: string;
  beforeAll(async () => {
    base = await ouvrir();
    await migrer(base);
  });
  afterAll(() => base.fermer());
  beforeEach(async () => {
    await base.executer('TRUNCATE utilisateurs CASCADE');
    heure = 0;
    const u = async (c: string) => (await base.requete<{ id: string }>("INSERT INTO utilisateurs (courriel, nom, mot_de_passe) VALUES ($1, 'x', 'e') RETURNING id", [c]))[0]!.id;
    awa = await u('awa@x.sn');
    moussa = await u('moussa@x.sn');
  });

  it('créer puis relire : le document revient intact, version 1', async () => {
    const d = doc('Wax « Awa » — é', { image: `data:image/png;base64,${'A'.repeat(1000)}` });
    const a = await apps().creer(awa, { nom: 'Wax Awa', document: d });
    expect(a).toMatchObject({ nom: 'Wax Awa', version: 1, document: d });
    expect(await apps().lire(awa, a.id)).toEqual(a);
  });

  it('la liste : seulement MES applications, la plus récente d’abord, sans les documents', async () => {
    await apps().creer(awa, { nom: 'Première', document: doc('1') });
    heure = 1;
    const b = await apps().creer(awa, { nom: 'Seconde', document: doc('2') });
    await apps().creer(moussa, { nom: 'Celle de Moussa', document: doc('3') });
    const liste = await apps().lister(awa);
    expect(liste.map((a) => a.nom)).toEqual(['Seconde', 'Première']);
    expect(liste[0]).toEqual({ id: b.id, nom: 'Seconde', version: 1, creeLe: '2026-12-04T12:00:01.000Z', modifieLe: '2026-12-04T12:00:01.000Z' });
    expect(JSON.stringify(liste)).not.toContain('pivot-imbrique');
    heure = 2;
    await apps().enregistrer(awa, liste[1]!.id, { nom: 'Première', document: doc('1 bis'), version: 1 });
    expect((await apps().lister(awa)).map((a) => a.nom)).toEqual(['Première', 'Seconde']);
  });

  it('ISOLATION : un autre compte ne peut ni lire, ni enregistrer, ni supprimer — « introuvable »', async () => {
    const a = await apps().creer(awa, { nom: 'Wax Awa', document: doc('Wax Awa') });
    expect(await apps().lire(moussa, a.id)).toBeNull();
    expect(await apps().enregistrer(moussa, a.id, { nom: 'Volée', document: doc('volée'), version: 1 })).toEqual({ ok: false, raison: 'introuvable' });
    expect(await apps().supprimer(moussa, a.id)).toBe(false);
    expect(await apps().lister(moussa)).toEqual([]);
    expect(await apps().lire(awa, a.id)).toMatchObject({ nom: 'Wax Awa', version: 1, document: doc('Wax Awa') });
  });

  it('enregistrer : la version augmente ; une version périmée est refusée (conflit), rien n’est écrasé', async () => {
    const a = await apps().creer(awa, { nom: 'Wax Awa', document: doc('v1') });
    heure = 5;
    expect(await apps().enregistrer(awa, a.id, { nom: 'Wax Awa', document: doc('v2'), version: 1 })).toEqual({
      ok: true,
      application: { id: a.id, nom: 'Wax Awa', version: 2, creeLe: '2026-12-04T12:00:00.000Z', modifieLe: '2026-12-04T12:00:05.000Z' },
    });
    // Le second onglet avait lu la version 1 :
    expect(await apps().enregistrer(awa, a.id, { nom: 'Wax Awa', document: doc('autre onglet'), version: 1 })).toEqual({ ok: false, raison: 'conflit', versionActuelle: 2 });
    expect((await apps().lire(awa, a.id))?.document).toEqual(doc('v2'));
  });

  it('deux enregistrements SIMULTANÉS de la même version : un seul passe', async () => {
    const a = await apps().creer(awa, { nom: 'Wax Awa', document: doc('v1') });
    const r = await Promise.all([1, 2, 3].map((i) => apps().enregistrer(awa, a.id, { nom: 'Wax Awa', document: doc(`onglet ${i}`), version: 1 })));
    expect(r.filter((x) => x.ok)).toHaveLength(1);
    expect(r.filter((x) => !x.ok)).toHaveLength(2);
    expect((await apps().lire(awa, a.id))?.version).toBe(2);
  });

  it('enregistrer avec un nom null garde le nom', async () => {
    const a = await apps().creer(awa, { nom: 'Wax Awa', document: doc('x') });
    expect(await apps().enregistrer(awa, a.id, { nom: null, document: doc('y'), version: 1 })).toMatchObject({ ok: true, application: { nom: 'Wax Awa', version: 2 } });
  });

  it('supprimer : vrai une fois, puis introuvable', async () => {
    const a = await apps().creer(awa, { nom: 'Wax Awa', document: doc('x') });
    expect(await apps().supprimer(awa, a.id)).toBe(true);
    expect(await apps().supprimer(awa, a.id)).toBe(false);
    expect(await apps().lire(awa, a.id)).toBeNull();
  });

  it('un identifiant mal formé : introuvable, sans erreur de la base', async () => {
    for (const id of ['', 'pas-un-uuid', "1' OR '1'='1"]) {
      expect(await apps().lire(awa, id)).toBeNull();
      expect(await apps().supprimer(awa, id)).toBe(false);
      expect(await apps().enregistrer(awa, id, { nom: 'x', document: doc('x'), version: 1 })).toEqual({ ok: false, raison: 'introuvable' });
    }
  });

  it('jsonb ne garde pas l’ORDRE des clés : le contenu est le même, le texte JSON peut différer', async () => {
    const d = { racine: { enfants: [], proprietes: { nom: 'x' }, composant: 'Application' }, versionMetamodele: 3, format: 'pivot-imbrique' };
    const a = await apps().creer(awa, { nom: 'x', document: d });
    expect(a.document).toEqual(d);
    expect(Object.keys(a.document as object)).toEqual(['format', 'racine', 'versionMetamodele']);
  });
});
