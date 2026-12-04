// Les moteurs sur lesquels passent les tests : toujours PGlite (en mémoire) ; aussi le vrai
// PostgreSQL si PIVOT_PG_TEST_URL est donnée (une base jetable par appel, supprimée à fermer()).
import { randomBytes } from 'node:crypto';
import pg from 'pg';
import { basePostgres } from '../src/base';
import type { Base } from '../src/base';
import { baseMemoire } from '../src/memoire';

const URL_PG = process.env['PIVOT_PG_TEST_URL'];

async function baseJetablePostgres(): Promise<Base> {
  const nom = `pivot_essai_${randomBytes(6).toString('hex')}`;
  const admin = async (sql: string) => {
    const c = new pg.Client({ connectionString: URL_PG });
    await c.connect();
    await c.query(sql); // nom tiré au hasard ici, jamais d'une saisie
    await c.end();
  };
  await admin(`CREATE DATABASE ${nom}`);
  const u = new URL(URL_PG as string);
  u.pathname = `/${nom}`;
  const base = basePostgres(u.href, { max: 4 });
  return {
    ...base,
    async fermer() {
      await base.fermer();
      await admin(`DROP DATABASE ${nom}`);
    },
  };
}

export const MOTEURS: [string, () => Promise<Base>][] = [['PGlite (en mémoire)', baseMemoire]];
if (URL_PG !== undefined) MOTEURS.push(['PostgreSQL (serveur)', baseJetablePostgres]);
