// Les réglages du service, lus une seule fois au démarrage.
// Rien de secret : le modèle est local (Ollama), il n'y a pas de clé d'API.
import { adresseBase } from '@plateforme/base-de-donnees';

export type Config = {
  /** Port HTTP du service. */
  readonly port: number;
  /** Adresse d'écoute : 127.0.0.1 = seulement cet ordinateur. */
  readonly hote: string;
  /** Origines autorisées à appeler le service depuis un navigateur (CORS) : l'éditeur en `vite dev` (5173) et en `vite preview` (4173). */
  readonly origines: readonly string[];
  /** Adresse du serveur Ollama. */
  readonly ollama: string;
  /** Modèle utilisé par défaut (variante « instruct » : sans réflexion cachée, voir l'étape 2). */
  readonly modele: string;
  /** Taille du contexte, en jetons. 32 768 tient sur 16 Go de VRAM avec un modèle de 8B. */
  readonly numCtx: number;
  /** Dossier du journal (une ligne JSON par demande à /agent), ou null pour ne rien journaliser. */
  readonly journal: string | null;
  /** Phase 24 bis : l'adresse de PostgreSQL (comptes, fils de conversation). */
  readonly base: string;
  /** Phase 24 bis : SANS_COMPTE=oui — conversation ouverte, fils en mémoire vive (comme à la phase 24). */
  readonly sansCompte: boolean;
};

export function lireConfig(env: Readonly<Record<string, string | undefined>> = process.env): Config {
  return {
    port: Number(env['PORT'] ?? 4300),
    hote: env['HOTE'] ?? '127.0.0.1',
    origines: (env['ORIGINES'] ?? 'http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,http://127.0.0.1:4173').split(',').map((o) => o.trim()),
    ollama: env['OLLAMA_URL'] ?? 'http://127.0.0.1:11434',
    modele: env['MODELE'] ?? 'qwen3-vl:8b-instruct',
    numCtx: Number(env['NUM_CTX'] ?? 32768),
    journal: env['JOURNAL'] === 'non' ? null : (env['JOURNAL'] ?? 'journal'),
    base: adresseBase(env),
    sansCompte: env['SANS_COMPTE'] === 'oui',
  };
}
