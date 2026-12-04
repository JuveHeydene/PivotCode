// Les migrations et le schéma, sur une base neuve à chaque test.
//
// Toujours sur PGlite (en mémoire). Si PIVOT_PG_TEST_URL est donnée (ex. la base du compose.yaml),
// les MÊMES tests passent aussi sur le vrai PostgreSQL : chaque test y crée une base jetable,
// supprimée ensuite.
//   PIVOT_PG_TEST_URL=postgres://pivotcode:pivotcode@127.0.0.1:5432/pivotcode pnpm test
import { afterEach, describe, expect, it } from 'vitest';
import { adresseBase } from '../src/base';
import type { Base } from '../src/base';
import { MIGRATIONS, migrer } from '../src/migrations';
import { MOTEURS } from './moteurs';

describe.each(MOTEURS)('%s', (_nom, ouvrir) => {
  let base: Base | undefined;
  afterEach(async () => {
    await base?.fermer();
    base = undefined;
  });
  const neuve = async () => (base = await ouvrir());
  const tables = async (b: Base) =>
    (await b.requete<{ table_name: string }>("SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name")).map((t) => t.table_name);
  const unUtilisateur = async (b: Base, courriel = 'awa@exemple.sn') =>
    (await b.requete<{ id: string }>('INSERT INTO utilisateurs (courriel, nom, mot_de_passe) VALUES ($1, $2, $3) RETURNING id', [courriel, 'Awa', 'empreinte']))[0]!.id;

  it('une base vide reçoit toutes les migrations ; le schéma est là', async () => {
    const b = await neuve();
    expect(await migrer(b)).toEqual({ appliquees: [1, 2], dejaLa: [] });
    expect(await tables(b)).toEqual(['applications', 'fils', 'migrations', 'sessions', 'utilisateurs']);
  });

  it('une seconde fois, rien n’est rejoué', async () => {
    const b = await neuve();
    await migrer(b);
    expect(await migrer(b)).toEqual({ appliquees: [], dejaLa: [1, 2] });
    expect(await b.requete('SELECT numero, nom FROM migrations ORDER BY numero')).toEqual([
      { numero: 1, nom: 'comptes et applications' },
      { numero: 2, nom: 'fils de conversation' },
    ]);
  });

  it('deux démarrages en même temps : une seule application (le verrou)', async () => {
    const b = await neuve();
    const bilans = await Promise.all([migrer(b), migrer(b)]);
    expect(bilans.map((x) => x.appliquees).sort()).toEqual([[], [1, 2]]);
    expect(await b.requete('SELECT count(*)::int AS n FROM migrations')).toEqual([{ n: 2 }]);
  });

  it('une nouvelle migration s’applique seule, après les anciennes', async () => {
    const b = await neuve();
    await migrer(b);
    const plus = [...MIGRATIONS, { numero: 99, nom: 'essai', sql: 'CREATE TABLE essai (a integer)' }];
    expect(await migrer(b, plus)).toEqual({ appliquees: [99], dejaLa: [1, 2] });
    expect(await tables(b)).toContain('essai');
  });

  it('une migration MODIFIÉE après coup est refusée', async () => {
    const b = await neuve();
    await migrer(b);
    const modifiee = [{ ...MIGRATIONS[0]!, sql: `${MIGRATIONS[0]!.sql}\nCREATE TABLE en_douce (a integer);` }];
    await expect(migrer(b, modifiee)).rejects.toThrow(/modifiée après avoir été appliquée/);
  });

  it('une base plus récente que le code est refusée', async () => {
    const b = await neuve();
    await migrer(b, [...MIGRATIONS, { numero: 99, nom: 'future', sql: 'SELECT 1' }]);
    await expect(migrer(b)).rejects.toThrow(/inconnue de ce code/);
  });

  it('une migration qui échoue ne laisse RIEN (pas même celles d’avant, dans le même passage)', async () => {
    const b = await neuve();
    const cassee = [...MIGRATIONS, { numero: 99, nom: 'cassée', sql: 'CREATE TABLE x (a integer); SELECT * FROM table_absente;' }];
    await expect(migrer(b, cassee)).rejects.toThrow();
    expect(await tables(b)).toEqual([]);
  });

  it('des numéros qui ne croissent pas sont refusés avant de toucher la base', async () => {
    const b = await neuve();
    await expect(migrer(b, [{ numero: 2, nom: 'a', sql: 'SELECT 1' }, { numero: 1, nom: 'b', sql: 'SELECT 1' }])).rejects.toThrow(/croître/);
    expect(await tables(b)).toEqual([]);
  });

  it('le courriel est unique, sans tenir compte des majuscules', async () => {
    const b = await neuve();
    await migrer(b);
    await unUtilisateur(b, 'Awa@Exemple.sn');
    await expect(unUtilisateur(b, 'awa@exemple.SN')).rejects.toThrow(/utilisateurs_courriel/);
  });

  it('un rôle inconnu est refusé par la base ; le rôle par défaut est « utilisateur »', async () => {
    const b = await neuve();
    await migrer(b);
    const id = await unUtilisateur(b);
    expect(await b.requete('SELECT role, actif FROM utilisateurs WHERE id = $1', [id])).toEqual([{ role: 'utilisateur', actif: true }]);
    await expect(b.requete("UPDATE utilisateurs SET role = 'superadmin' WHERE id = $1", [id])).rejects.toThrow(/check/i);
  });

  it('supprimer un compte supprime ses sessions et ses applications', async () => {
    const b = await neuve();
    await migrer(b);
    const id = await unUtilisateur(b);
    await b.requete("INSERT INTO sessions (id, utilisateur_id, expire_le) VALUES ('h', $1, now() + interval '1 day')", [id]);
    await b.requete('INSERT INTO applications (utilisateur_id, nom, document) VALUES ($1, $2, $3)', [id, 'Wax Awa', { format: 'pivot-imbrique' }]);
    await b.requete('DELETE FROM utilisateurs WHERE id = $1', [id]);
    expect(await b.requete('SELECT count(*)::int AS n FROM sessions')).toEqual([{ n: 0 }]);
    expect(await b.requete('SELECT count(*)::int AS n FROM applications')).toEqual([{ n: 0 }]);
  });

  it('le document d’une application revient tel qu’il a été écrit (jsonb)', async () => {
    const b = await neuve();
    await migrer(b);
    const id = await unUtilisateur(b);
    const document = { format: 'pivot-imbrique', versionMetamodele: 3, racine: { composant: 'Application', proprietes: { nom: 'Wax « Awa » é' }, enfants: [] } };
    await b.requete('INSERT INTO applications (utilisateur_id, nom, document) VALUES ($1, $2, $3)', [id, 'Wax Awa', document]);
    expect(await b.requete('SELECT document, version FROM applications')).toEqual([{ document, version: 1 }]);
  });

  it('une transaction qui échoue n’écrit rien', async () => {
    const b = await neuve();
    await migrer(b);
    await expect(
      b.transaction(async (t) => {
        await unUtilisateur(t);
        throw new Error('panne');
      }),
    ).rejects.toThrow('panne');
    expect(await b.requete('SELECT count(*)::int AS n FROM utilisateurs')).toEqual([{ n: 0 }]);
  });

  it('une valeur est un PARAMÈTRE, jamais du SQL (pas d’injection)', async () => {
    const b = await neuve();
    await migrer(b);
    const piege = "x'); DROP TABLE utilisateurs; --";
    await b.requete('INSERT INTO utilisateurs (courriel, nom, mot_de_passe) VALUES ($1, $2, $3)', ['a@b.c', piege, 'e']);
    expect(await b.requete('SELECT nom FROM utilisateurs')).toEqual([{ nom: piege }]);
    expect(await tables(b)).toContain('utilisateurs');
  });
});

describe('adresseBase', () => {
  it('par défaut, la base du compose.yaml, sur cet ordinateur', () => {
    expect(adresseBase({})).toBe('postgres://pivotcode:pivotcode@127.0.0.1:5432/pivotcode');
    expect(adresseBase({ PIVOT_PG_PORT: '5433', PIVOT_PG_MOT_DE_PASSE: 's' })).toBe('postgres://pivotcode:s@127.0.0.1:5433/pivotcode');
  });
  it('PIVOT_PG_URL l’emporte', () => {
    expect(adresseBase({ PIVOT_PG_URL: 'postgres://u:p@h:1/d' })).toBe('postgres://u:p@h:1/d');
  });
});
