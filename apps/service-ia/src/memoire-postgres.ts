// Phase 24 bis : la mémoire des fils de conversation DANS PostgreSQL — le PostgresSaver officiel
// de LangGraph (@langchain/langgraph-checkpoint-postgres), sur le pool de notre base.
//
// Ses tables vont dans un schéma à part (« langgraph ») : elles ne se mêlent pas aux nôtres.
// Son `setup()` crée ses tables SANS verrou (lu dans son code : dist/index.js, `async setup()`) :
// deux services qui démarrent ensemble pourraient les créer deux fois. On le lance donc sous un
// verrou consultatif de PostgreSQL, tenu par une connexion à part pendant toute la mise en place.
import { PostgresSaver } from '@langchain/langgraph-checkpoint-postgres';
import type { basePostgres } from '@plateforme/base-de-donnees';

/** Le pool `pg` de notre base (le même type que celui qu'attend PostgresSaver). */
type Pool = ReturnType<typeof basePostgres>['pool'];

export const SCHEMA_LANGGRAPH = 'langgraph';
const VERROU_LANGGRAPH = 2_424_003;

export async function memoirePostgres(pool: Pool): Promise<PostgresSaver> {
  const memoire = new PostgresSaver(pool, undefined, { schema: SCHEMA_LANGGRAPH });
  const verrou = await pool.connect();
  try {
    await verrou.query('SELECT pg_advisory_lock($1)', [VERROU_LANGGRAPH]);
    await memoire.setup();
  } finally {
    await verrou.query('SELECT pg_advisory_unlock($1)', [VERROU_LANGGRAPH]).catch(() => {});
    verrou.release();
  }
  return memoire;
}
