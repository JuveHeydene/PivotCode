// Phase 24, étape 1 : la CONVERSATION. Un fil = un historique de messages + le document courant.
//
//   START → modele ──(appels d'outils ?)──► outils ──► modele … ──► END
//
// - Le modèle voit l'historique du fil (les derniers messages) et le PLAN de l'application
//   (pages, composants, textes), jamais le document JSON : il ne l'écrit ni ne le recopie (D24-0d).
// - Pour modifier l'application, il appelle `modifier_document` avec une instruction AUTONOME :
//   c'est là que la conversation sert (« comme avant » devient une instruction complète).
// - Le nœud « outils » exécute les appels UN PAR UN, chacun sur le document laissé par le
//   précédent. Le ToolNode de LangGraph les lance en parallèle (Promise.all), sur le même état :
//   deux modifications demandées ensemble se seraient écrasées (voir le document de l'étape 1).
// - La mémoire (le « checkpointer ») est injectée : en mémoire vive ici, une base de données
//   plus tard (comptes utilisateurs), sans rien changer au graphe.
import { AIMessage, HumanMessage, SystemMessage, ToolMessage } from '@langchain/core/messages';
import type { BaseMessage } from '@langchain/core/messages';
import { Annotation, END, GraphRecursionError, MemorySaver, MessagesAnnotation, START, StateGraph } from '@langchain/langgraph';
import type { BaseCheckpointSaver, LangGraphRunnableConfig } from '@langchain/langgraph';
import { ChatOllama } from '@langchain/ollama';
import type { DocumentImbrique, NoeudImbrique } from '@plateforme/format-imbrique';
import type { Config } from './config';
import { resumeNoeud } from './outils-graphe';
import type { Action, Modification, OutilPivot } from './outils-graphe';

/** Tours d'outils au plus pour UN message de l'auteur (chaque modification coûte 1 à 2 min). */
export const TOURS_OUTILS_MAX = 4;
/** Modifications gardées par fil pour les annuler (les plus récentes). */
export const HISTORIQUE_MAX = 20;
/** Messages de l'historique envoyés au modèle (les plus récents), pour tenir dans le contexte. */
export const MESSAGES_MAX = 24;

export const PROMPT_CONVERSATION = `Tu es l'assistant de PivotCode, un éditeur d'applications sans code. Tu parles en français avec l'auteur d'une application, et tu la construis avec lui, message après message.
Le système garde l'application : tu ne l'écris JAMAIS toi-même, et tu n'écris jamais de JSON dans tes réponses.
- Pour toute modification de l'application, appelle l'outil modifier_document. Son instruction doit être COMPLÈTE et AUTONOME : remplace « ça », « le bouton », « comme avant », « remets-le » par ce dont il s'agit, d'après la conversation et le plan de l'application (textes exacts, couleurs, pages).
- Dans l'instruction, GARDE les mots de l'auteur pour ce qu'il veut : « une case pour accepter les conditions » reste « une case à cocher pour accepter les conditions ». Ajoute seulement OÙ et SUR QUOI agir. N'invente JAMAIS de contenu que l'auteur n'a pas donné (numéros, adresses, noms, textes).
- Une couleur demandée pour UN élément se change sur CET élément, jamais dans le thème de l'application, sauf si l'auteur parle du thème ou de toute l'application.
- Pour annuler (« annule », « reviens en arrière », « défais ça »), appelle annuler_derniere_modification : n'essaie JAMAIS de refaire l'ancien état toi-même.
- Une modification par appel. Si l'auteur en demande plusieurs, fais plusieurs appels.
- Si l'auteur pose une question sur l'application, réponds d'après le plan ci-dessous, sans outil.
- Après un outil, réponds en une ou deux phrases. Si l'outil dit ÉCHEC, dis-le simplement, avec la raison.
- Si la demande n'est pas claire, pose UNE question courte au lieu de deviner.`;

export const EtatConversation = Annotation.Root({
  ...MessagesAnnotation.spec,
  /** Le document courant : donné par l'éditeur à chaque message, modifié par les outils. */
  document: Annotation<DocumentImbrique>(),
  /** Tout ce que les outils ont fait dans ce fil (pour la réponse HTTP). */
  actions: Annotation<Action[]>({ reducer: (a, b) => [...a, ...b], default: () => [] }),
  /** Les modifications du fil (avant / après), pour les annuler. Remplacé en entier à chaque fois. */
  historique: Annotation<Modification[]>({ reducer: (_a, b) => b, default: () => [] }),
});
type Etat = typeof EtatConversation.State;

/** Appeler le modèle avec les outils : ChatOllama en vrai, des réponses écrites d'avance en test. */
export type AppelerModele = (messages: readonly BaseMessage[], outils: readonly OutilPivot[], signal?: AbortSignal) => Promise<AIMessage>;

export type DependancesConversation = {
  readonly appelerModele: AppelerModele;
  readonly outils: readonly OutilPivot[];
  /** La mémoire des fils. Défaut : en mémoire vive (perdue au redémarrage du service). */
  readonly memoire?: BaseCheckpointSaver;
};

// --- Ce que le modèle voit de l'application : un plan, pas le JSON -----------------------------

/** La mise en page ne compte pas comme un « élément » visible. */
const MISE_EN_PAGE = new Set(['Conteneur', 'Section', 'Grille', 'ZoneLibre', 'Espace']);
/**
 * Les éléments visibles d'une page, comptés par le CODE : le modèle comptait mal ce qu'il avait
 * sous les yeux (essai réel de l'étape 1 : « 3 éléments » pour 4, deux fois sur quatre).
 */
const elements = (n: NoeudImbrique): number => (n.enfants ?? []).reduce((total, e) => total + (MISE_EN_PAGE.has(e.composant) ? 0 : 1) + elements(e), 0);

/** Le plan de l'application : nom, puis chaque page et ses éléments, en retrait. Borné en taille. */
export function planDocument(document: DocumentImbrique, limite = 3000): string {
  const lignes: string[] = [];
  const parcourir = (n: NoeudImbrique, profondeur: number) => {
    lignes.push(`${'  '.repeat(profondeur)}- ${n.composant === 'Page' ? `Page « ${String(n.proprietes?.['titre'] ?? '')} » (${String(n.proprietes?.['chemin'] ?? '')}) — ${elements(n)} élément(s)` : resumeNoeud(n)}`);
    for (const e of n.enfants ?? []) parcourir(e, profondeur + 1);
  };
  const racine = document.racine;
  lignes.push(`Application « ${String(racine.proprietes?.['nom'] ?? '')} »`);
  for (const e of racine.enfants ?? []) parcourir(e, 0);
  const texte = lignes.join('\n');
  return texte.length <= limite ? texte : `${texte.slice(0, limite)}\n… (plan coupé)`;
}

/**
 * Les derniers messages du fil, au plus `max`, en commençant TOUJOURS par un message de l'auteur :
 * couper entre un appel d'outil et sa réponse laisserait au modèle un appel sans réponse.
 */
export function fenetre(messages: readonly BaseMessage[], max = MESSAGES_MAX): BaseMessage[] {
  if (messages.length <= max) return [...messages];
  let debut = messages.length - max;
  while (debut < messages.length && !(messages[debut] instanceof HumanMessage)) debut++;
  return messages.slice(debut === messages.length ? messages.length - 1 : debut);
}

/**
 * Les NOMBRES d'une instruction (4 chiffres ou plus, espaces, points et tirets permis) qui ne
 * viennent ni de l'auteur ni de l'application : un téléphone, un prix, une date inventés.
 * Une consigne ne suffisait pas (essai réel de l'étape 1 : « Ex. : 06 12 34 56 78 » 2 fois sur 3) ;
 * c'est donc le code qui refuse. Les couleurs #rrggbb ne sont pas des nombres. Les textes, eux,
 * restent libres : un titre demandé par l'auteur doit bien être inventé.
 */
export function nombresInventes(instruction: string, sources: readonly string[]): string[] {
  const nombres = (t: string) => (t.match(/(?<![#\w])\d(?:[\d .-]*\d)?/g) ?? []).map((n) => ({ ecrit: n.trim(), chiffres: n.replace(/\D/g, '') }));
  const connus = sources.flatMap(nombres).map((n) => n.chiffres);
  return nombres(instruction)
    .filter((n) => n.chiffres.length >= 4 && !connus.some((c) => c.includes(n.chiffres)))
    .map((n) => n.ecrit);
}

/** Les tours d'outils déjà faits depuis le dernier message de l'auteur. */
const toursDepuisAuteur = (messages: readonly BaseMessage[]): number => {
  let n = 0;
  for (let i = messages.length - 1; i >= 0 && !(messages[i] instanceof HumanMessage); i--) {
    const m = messages[i];
    if (m instanceof AIMessage && (m.tool_calls?.length ?? 0) > 0) n++;
  }
  return n;
};

export function creerConversation(deps: DependancesConversation) {
  const parNom = new Map(deps.outils.map((o) => [o.nom, o]));

  const modele = async (etat: Etat, config: LangGraphRunnableConfig) => {
    const systeme = new SystemMessage(`${PROMPT_CONVERSATION}\n\nL'application en ce moment :\n${planDocument(etat.document)}`);
    return { messages: [await deps.appelerModele([systeme, ...fenetre(etat.messages)], deps.outils, config.signal)] };
  };

  const outils = async (etat: Etat, config: LangGraphRunnableConfig) => {
    const derniere = etat.messages.at(-1);
    const appels = derniere instanceof AIMessage ? (derniere.tool_calls ?? []) : [];
    const fil = String(config.configurable?.['thread_id'] ?? '');
    const trop = toursDepuisAuteur(etat.messages) > TOURS_OUTILS_MAX;
    let document = etat.document;
    let historique = etat.historique;
    const messages: ToolMessage[] = [];
    const actions: Action[] = [];
    // UN PAR UN : chaque outil part du document laissé par le précédent.
    for (const appel of appels) {
      const repondre = (content: string) => messages.push(new ToolMessage({ content, tool_call_id: appel.id ?? '', name: appel.name }));
      const outil = parNom.get(appel.name);
      if (trop) {
        repondre(`REFUSÉ : plus de ${TOURS_OUTILS_MAX} tours d’outils pour un seul message. Dis à l’auteur ce qui a été fait, et propose de continuer.`);
        continue;
      }
      if (outil === undefined) {
        repondre(`ERREUR : l’outil « ${appel.name} » n’existe pas. Outils : ${[...parNom.keys()].join(', ')}.`);
        continue;
      }
      const lu = outil.schema.safeParse(appel.args);
      if (!lu.success) {
        repondre(`ERREUR : paramètres invalides (${lu.error.issues.map((i) => `${i.path.join('.') || 'paramètres'} : ${i.message}`).join(' ; ')}).`);
        continue;
      }
      const instruction = (lu.data as { instruction?: unknown }).instruction;
      if (typeof instruction === 'string') {
        const sources = [...etat.messages.filter((m) => m instanceof HumanMessage).map((m) => texteDe(m)), planDocument(document)];
        const inventes = nombresInventes(instruction, sources);
        if (inventes.length > 0) {
          repondre(`REFUSÉ : l’instruction contient ${inventes.map((n) => `« ${n} »`).join(', ')}, que l’auteur n’a pas donné. Refais l’appel sans l’inventer.`);
          continue;
        }
      }
      const r = await outil.executer(lu.data, { document, fil, historique });
      if (r.annule === true) historique = historique.slice(0, -1);
      else if (r.document !== undefined) historique = [...historique, { avant: document, apres: r.document, instruction: r.action.instruction }].slice(-HISTORIQUE_MAX);
      if (r.document !== undefined) document = r.document;
      repondre(r.texte);
      actions.push(r.action);
    }
    return { messages, document, actions, historique };
  };

  return new StateGraph(EtatConversation)
    .addNode('modele', modele)
    .addNode('outils', outils)
    .addEdge(START, 'modele')
    .addConditionalEdges('modele', (etat: Etat) => {
      const m = etat.messages.at(-1);
      return m instanceof AIMessage && (m.tool_calls?.length ?? 0) > 0 ? 'outils' : END;
    }, ['outils', END])
    .addEdge('outils', 'modele')
    .compile({ checkpointer: deps.memoire ?? new MemorySaver() });
}

export type Conversation = ReturnType<typeof creerConversation>;

export type ResultatConversation = {
  readonly succes: true;
  readonly fil: string;
  /** La réponse du modèle à l'auteur. */
  readonly reponse: string;
  /** Le document après ce message (le même qu'en entrée si rien n'a changé). */
  readonly document: DocumentImbrique;
  readonly modifie: boolean;
  /** Ce que les outils ont fait pendant CE message. */
  readonly actions: readonly Action[];
  readonly dureeMs: number;
};

const texteDe = (m: BaseMessage | undefined): string =>
  m === undefined ? '' : typeof m.content === 'string' ? m.content : m.content.map((b) => ('text' in b && typeof b.text === 'string' ? b.text : '')).join('');

/** Un message de l'auteur dans un fil : la réponse, le document, et ce qui a été fait. */
export async function converser(
  conversation: Conversation,
  entree: { readonly fil: string; readonly message: string; readonly document: DocumentImbrique },
  /** Phase 24, étape 2 : l'auteur a cliqué « Arrêter » (connexion fermée) → plus aucune étape. */
  signal?: AbortSignal,
): Promise<ResultatConversation> {
  const debut = performance.now();
  // Garde-fou : TOURS_OUTILS_MAX tours (2 nœuds chacun), plus un tour qui refuse, plus la conclusion.
  const config = { configurable: { thread_id: entree.fil }, recursionLimit: 2 * TOURS_OUTILS_MAX + 6, ...(signal === undefined ? {} : { signal }) };
  const avant = ((await conversation.getState(config)).values as Partial<Etat>).actions?.length ?? 0;
  let etat: Etat;
  try {
    etat = (await conversation.invoke({ messages: [new HumanMessage(entree.message)], document: entree.document }, config)) as Etat;
  } catch (e) {
    if (!(e instanceof GraphRecursionError)) throw e;
    etat = (await conversation.getState(config)).values as Etat;
    const actions = etat.actions.slice(avant);
    return {
      succes: true,
      fil: entree.fil,
      reponse: 'Je me suis arrêté : trop d’étapes pour un seul message. Ce qui a été fait est gardé.',
      document: etat.document,
      modifie: actions.some((a) => a.succes),
      actions,
      dureeMs: Math.round(performance.now() - debut),
    };
  }
  const actions = etat.actions.slice(avant);
  return {
    succes: true,
    fil: entree.fil,
    reponse: texteDe(etat.messages.at(-1)).trim(),
    document: etat.document,
    modifie: actions.some((a) => a.succes),
    actions,
    dureeMs: Math.round(performance.now() - debut),
  };
}

/** Un tour du fil, tel que l'éditeur l'affiche (phase 24, étape 2). */
export type MessageFil =
  | { readonly role: 'auteur'; readonly texte: string }
  | { readonly role: 'assistant'; readonly texte: string; readonly outils: readonly { readonly outil: string; readonly succes: boolean; readonly resume: string }[] };

/**
 * L'historique LISIBLE d'un fil : les messages de l'auteur, les réponses du modèle, et pour chaque
 * réponse les outils appelés (réussis si leur retour commence par « FAIT »). Les consignes système
 * et les appels bruts ne sont pas montrés. Un fil inconnu donne une liste vide.
 */
export async function lireFil(conversation: Conversation, fil: string): Promise<MessageFil[]> {
  const messages = ((await conversation.getState({ configurable: { thread_id: fil } })).values as Partial<Etat>).messages ?? [];
  const tours: MessageFil[] = [];
  let outils: { outil: string; succes: boolean; resume: string }[] = [];
  for (const m of messages) {
    if (m instanceof HumanMessage) tours.push({ role: 'auteur', texte: texteDe(m) });
    else if (m instanceof ToolMessage) {
      const texte = texteDe(m);
      outils.push({ outil: m.name ?? '', succes: texte.startsWith('FAIT'), resume: (texte.split('\n')[0] ?? '').replace(/^FAIT : /, '') });
    } else if (m instanceof AIMessage && (m.tool_calls?.length ?? 0) === 0) {
      tours.push({ role: 'assistant', texte: texteDe(m).trim(), outils });
      outils = [];
    }
  }
  return tours;
}

/** Le vrai modèle : ChatOllama sur NOTRE Ollama, avec les réglages du service. */
export function appelerOllama(config: Pick<Config, 'modele' | 'ollama' | 'numCtx'>): AppelerModele {
  const chat = new ChatOllama({ model: config.modele, baseUrl: config.ollama, numCtx: config.numCtx, temperature: 0.2, think: false });
  const lies = new Map<readonly OutilPivot[], ReturnType<ChatOllama['bindTools']>>();
  return async (messages, outils, signal) => {
    let lie = lies.get(outils);
    if (lie === undefined) {
      lie = chat.bindTools(outils.map((o) => ({ name: o.nom, description: o.description, schema: o.schema })));
      lies.set(outils, lie);
    }
    return (await lie.invoke([...messages], signal === undefined ? {} : { signal })) as AIMessage;
  };
}

/**
 * Le traçage LangSmith envoie chaque appel (messages, documents) chez LangChain. Il est COUPÉ
 * de force au démarrage du service, même si la machine a ces variables : un cahier des charges
 * ou une application peuvent être confidentiels (critère O5).
 */
export function couperTracage(env: Record<string, string | undefined> = process.env): void {
  for (const nom of ['LANGSMITH_TRACING', 'LANGSMITH_TRACING_V2', 'LANGCHAIN_TRACING', 'LANGCHAIN_TRACING_V2']) env[nom] = 'false';
}
