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
  /** Temps passé à ÉCRIRE la réponse. */
  readonly ecritureMs: number;
  /**
   * Temps compté par Ollama mais expliqué par AUCUNE des trois étapes
   * (dureeMs − chargementMs − lectureMs − ecritureMs). Normalement ≈ 0 : une
   * grosse valeur signale une anomalie (voir l'appel de 41 s de l'étape 2).
   */
  readonly autreMs: number;
  /**
   * Durée mesurée par le SERVICE lui-même, de l'envoi à la réception. Elle
   * inclut ce qu'Ollama ne compte pas (attente dans sa file, réseau) :
   * horlogeMs ≫ dureeMs signale une attente AVANT qu'Ollama commence.
   */
  readonly horlogeMs: number;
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
    const debut = performance.now();
    const r = await this.#client.chat({
      model: this.#nom,
      messages: [...appel.messages],
      ...(appel.format === undefined ? {} : { format: appel.format }),
      stream: false,
      think: false,
      keep_alive: '10m', // le modèle reste sur le GPU 10 minutes après le dernier appel
      options: { num_ctx: this.#numCtx, temperature: appel.temperature ?? 0.2 },
    });
    const horlogeMs = Math.round(performance.now() - debut);
    const secondesEcriture = r.eval_duration / 1e9;
    const ms = (ns: number): number => Math.round(ns / NS_PAR_MS);
    return {
      texte: r.message.content,
      mesures: {
        modele: this.#nom,
        jetonsEntree: r.prompt_eval_count,
        jetonsSortie: r.eval_count,
        dureeMs: ms(r.total_duration),
        chargementMs: ms(r.load_duration),
        lectureMs: ms(r.prompt_eval_duration),
        ecritureMs: ms(r.eval_duration),
        autreMs: ms(r.total_duration - r.load_duration - r.prompt_eval_duration - r.eval_duration),
        horlogeMs,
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
