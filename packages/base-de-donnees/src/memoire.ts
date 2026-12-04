// Une base PostgreSQL EN MÉMOIRE (PGlite), pour les tests : vrai SQL PostgreSQL, sans Docker.
// Chaque appel donne une base neuve et vide ; elle disparaît à `fermer()`.
import { PGlite } from '@electric-sql/pglite';
import type { Transaction } from '@electric-sql/pglite';
import type { Base } from './base';

type Executant = PGlite | Transaction;

function sur(db: Executant): Omit<Base, 'transaction' | 'fermer'> {
  return {
    async requete<T>(sql: string, parametres: readonly unknown[] = []) {
      return (await db.query<T>(sql, [...parametres])).rows;
    },
    async executer(sql: string) {
      await db.exec(sql);
    },
  };
}

export async function baseMemoire(): Promise<Base> {
  const db = await PGlite.create();
  return {
    ...sur(db),
    transaction: (travail) =>
      db.transaction(async (tx) => {
        const interieur: Base = { ...sur(tx), transaction: (t) => t(interieur), fermer: async () => {} };
        return travail(interieur);
      }),
    fermer: () => db.close(),
  };
}
