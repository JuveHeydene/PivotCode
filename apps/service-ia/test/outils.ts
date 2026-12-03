import type { ChatRequest, ChatResponse } from 'ollama';
import type { ClientOllama } from '../src/modele';

/** Un faux Ollama : il enregistre les requêtes reçues et rend une réponse choisie. */
export function fauxOllama(options: { contenu?: string; modeles?: string[]; enPanne?: boolean; doneReason?: string } = {}) {
  const requetes: ChatRequest[] = [];
  const client: ClientOllama = {
    async chat(requete) {
      requetes.push(requete);
      return {
        model: requete.model,
        created_at: new Date(0),
        message: { role: 'assistant', content: options.contenu ?? 'Bonjour !' },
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
