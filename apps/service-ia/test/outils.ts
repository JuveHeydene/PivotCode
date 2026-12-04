import type { ChatRequest, ChatResponse } from 'ollama';
import type { ClientOllama } from '../src/modele';

/** Un faux Ollama : il enregistre les requêtes reçues et rend une réponse choisie. */
export function fauxOllama(
  options: {
    contenu?: string;
    /** Une réponse par appel, dans l'ordre (la dernière est répétée). Remplace `contenu`.
     *  « !boucle » : cet appel échoue comme Ollama quand le modèle répète sans fin ;
     *  « !5min » : comme fetch (undici) après 300 s sans en-têtes (forme mesurée à l'étape 2 de la phase 23). */
    suite?: readonly string[];
    modeles?: string[];
    enPanne?: boolean;
    /** chat() lève une erreur (Ollama arrêté pendant une demande). */
    chatEnPanne?: boolean;
    doneReason?: string;
  } = {},
) {
  const requetes: ChatRequest[] = [];
  const client: ClientOllama = {
    async chat(requete) {
      if (options.chatEnPanne) throw new Error('fetch failed');
      requetes.push(requete);
      const suite = options.suite;
      const contenu = suite === undefined ? (options.contenu ?? 'Bonjour !') : (suite[Math.min(requetes.length - 1, suite.length - 1)] ?? '');
      if (contenu === '!boucle') throw new Error('prediction aborted, token repeat limit reached');
      if (contenu === '!5min') {
        const cause = Object.assign(new Error('Headers Timeout Error'), { name: 'HeadersTimeoutError', code: 'UND_ERR_HEADERS_TIMEOUT' });
        throw new TypeError('fetch failed', { cause });
      }
      return {
        model: requete.model,
        created_at: new Date(0),
        message: { role: 'assistant', content: contenu },
        done: true,
        done_reason: options.doneReason ?? 'stop',
        total_duration: 2_000_000_000,
        load_duration: 500_000_000,
        prompt_eval_count: 17,
        prompt_eval_duration: 100_000_000,
        eval_count: 50,
        eval_duration: 1_000_000_000,
      } satisfies ChatResponse;
    },
    async list() {
      if (options.enPanne) throw new Error('fetch failed');
      return { models: (options.modeles ?? []).map((name) => ({ name, model: name }) as never) };
    },
    async version() {
      if (options.enPanne) throw new Error('fetch failed');
      return { version: '0.40.19' };
    },
  };
  return { client, requetes };
}
