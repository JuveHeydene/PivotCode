// L'accès au modèle (Ollama), en un seul endroit du service.
//
// Tous les réglages qui comptent sont fixés ICI, une fois pour toutes :
// - num_ctx : sans lui, Ollama utilise un contexte court et COUPE EN SILENCE le
//   manuel et le document (le piège n° 1 du guide) ;
// - think: false : pas de réflexion cachée avant la réponse (voir l'étape 2) ;
// - stream: false : on attend la réponse complète, elle sera validée en entier.
import type { ChatRequest, ChatResponse, ListResponse, Message } from 'ollama';

/**
 * Ce dont le service a besoin d'Ollama. Le vrai client (`new Ollama(...)`) convient,
 * et les tests passent un faux client : aucun test ne dépend d'un GPU.
 */
export type ClientOllama = {
  chat(requete: ChatRequest & { stream?: false }): Promise<ChatResponse>;
  list(): Promise<ListResponse>;
  version(): Promise<{ version: string }>;
};

export type Appel = {
  readonly messages: readonly Message[];
  /** 'json' : du JSON quelconque ; un objet : un schéma JSON que la sortie respectera. */
  readonly format?: 'json' | Record<string, unknown>;
  /** 0 = toujours la même réponse ; plus haut = plus varié. Défaut : 0.2. */
  readonly temperature?: number;
};

/** Ce qu'on mesure à chaque appel : ce sont les colonnes du tableau du mémoire. */
export type Mesures = {
  readonly modele: string;
  readonly jetonsEntree: number;
  readonly jetonsSortie: number;
  /** Durée totale de l'appel, chargement du modèle compris. */
  readonly dureeMs: number;
  /** Temps passé à charger le modèle sur le GPU (≈ 0 s'il était déjà chargé). */
  readonly chargementMs: number;
  /** Temps passé à LIRE l'entrée (manuel + document) : il grandit avec la taille de l'entrée. */
  readonly lectureMs: number;
  /** Vitesse d'écriture, en jetons par seconde. */
  readonly jetonsParSeconde: number;
  /** Vrai si la réponse a été coupée faute de place (contexte plein) : c'est un échec. */
  readonly coupee: boolean;
  /** Longueur de la réflexion cachée, s'il y en a eu malgré think: false. */
  readonly reflexionCaracteres: number;
};

export type Reponse = { readonly texte: string; readonly mesures: Mesures };

export type EtatModele =
  | { readonly joignable: true; readonly version: string; readonly modele: string; readonly disponible: boolean }
  | { readonly joignable: false; readonly modele: string; readonly erreur: string };

const NS_PAR_MS = 1e6;

export class Modele {
  readonly #client: ClientOllama;
  readonly #nom: string;
  readonly #numCtx: number;

  constructor(client: ClientOllama, nom: string, numCtx: number) {
    this.#client = client;
    this.#nom = nom;
    this.#numCtx = numCtx;
  }

  get nom(): string {
    return this.#nom;
  }

  async discuter(appel: Appel): Promise<Reponse> {
    const r = await this.#client.chat({
      model: this.#nom,
      messages: [...appel.messages],
      ...(appel.format === undefined ? {} : { format: appel.format }),
      stream: false,
      think: false,
      keep_alive: '10m', // le modèle reste sur le GPU 10 minutes après le dernier appel
      options: { num_ctx: this.#numCtx, temperature: appel.temperature ?? 0.2 },
    });
    const secondesEcriture = r.eval_duration / 1e9;
    return {
      texte: r.message.content,
      mesures: {
        modele: this.#nom,
        jetonsEntree: r.prompt_eval_count,
        jetonsSortie: r.eval_count,
        dureeMs: Math.round(r.total_duration / NS_PAR_MS),
        chargementMs: Math.round(r.load_duration / NS_PAR_MS),
        lectureMs: Math.round(r.prompt_eval_duration / NS_PAR_MS),
        jetonsParSeconde: secondesEcriture > 0 ? Math.round(r.eval_count / secondesEcriture) : 0,
        coupee: r.done_reason === 'length',
        reflexionCaracteres: r.message.thinking?.length ?? 0,
      },
    };
  }

  /** Ollama répond-il, et le modèle est-il téléchargé ? Ne lève jamais d'exception. */
  async etat(): Promise<EtatModele> {
    try {
      const [v, l] = await Promise.all([this.#client.version(), this.#client.list()]);
      const disponible = l.models.some((m) => m.name === this.#nom || m.model === this.#nom);
      return { joignable: true, version: v.version, modele: this.#nom, disponible };
    } catch (e) {
      return { joignable: false, modele: this.#nom, erreur: e instanceof Error ? e.message : String(e) };
    }
  }
}
