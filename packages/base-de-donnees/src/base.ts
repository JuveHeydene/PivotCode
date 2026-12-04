// Phase 24 bis : ce que le reste de PivotCode sait d'une base de données.
//
// Une interface minuscule, avec deux adaptateurs :
//   - `basePostgres` : le vrai serveur PostgreSQL (Docker), par le pilote `pg` ;
//   - `baseMemoire` (./memoire) : PGlite, un PostgreSQL compilé en WebAssembly qui tourne DANS le
//     processus. Les tests l'utilisent : vrai SQL PostgreSQL, sans Docker, une base neuve par test.
// Les requêtes sont toujours PARAMÉTRÉES ($1, $2…) : une valeur venue d'un utilisateur n'est
// jamais collée dans le texte SQL (pas d'injection SQL).
import pg from 'pg';

export interface Base {
  /** Une requête paramétrée ; rend ses lignes. */
  requete<T = Record<string, unknown>>(sql: string, parametres?: readonly unknown[]): Promise<T[]>;
  /** Plusieurs instructions sans paramètre (les migrations). */
  executer(sql: string): Promise<void>;
  /** Tout ou rien : si `travail` échoue, rien de ce qu'il a écrit ne reste. */
  transaction<T>(travail: (base: Base) => Promise<T>): Promise<T>;
  fermer(): Promise<void>;
}

/** L'adresse de la base : PIVOT_PG_URL, sinon la base du `compose.yaml` (développement). */
export function adresseBase(env: Readonly<Record<string, string | undefined>> = process.env): string {
  return env['PIVOT_PG_URL'] ?? `postgres://pivotcode:${env['PIVOT_PG_MOT_DE_PASSE'] ?? 'pivotcode'}@127.0.0.1:${env['PIVOT_PG_PORT'] ?? '5432'}/pivotcode`;
}

type Client = { query(sql: string, parametres?: unknown[]): Promise<{ rows: unknown[] }> };

const surClient = (client: Client): Omit<Base, 'transaction' | 'fermer'> => ({
  async requete<T>(sql: string, parametres: readonly unknown[] = []) {
    return (await client.query(sql, [...parametres])).rows as T[];
  },
  async executer(sql: string) {
    // Sans paramètre, `pg` envoie le texte tel quel (protocole simple) : plusieurs instructions passent.
    await client.query(sql);
  },
});

/** Le vrai PostgreSQL. Un pool de connexions : chaque transaction garde la sienne du début à la fin. */
export function basePostgres(adresse: string = adresseBase(), options: { max?: number } = {}): Base & { readonly pool: pg.Pool } {
  const pool = new pg.Pool({ connectionString: adresse, max: options.max ?? 10 });
  return {
    pool,
    ...surClient(pool),
    async transaction<T>(travail: (base: Base) => Promise<T>): Promise<T> {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const interieur: Base = {
          ...surClient(client),
          transaction: (t) => t(interieur), // déjà dans une transaction : on y reste
          fermer: async () => {},
        };
        const resultat = await travail(interieur);
        await client.query('COMMIT');
        return resultat;
      } catch (e) {
        await client.query('ROLLBACK');
        throw e;
      } finally {
        client.release();
      }
    },
    fermer: () => pool.end(),
  };
}
