// Phase 24, étape 0 : LangGraph.js parle-t-il à NOTRE Ollama, et que sait faire le modèle ?
//   pnpm essai:graphe
// A. La mémoire par fil (MemorySaver) : un fil se souvient, un autre fil ne sait rien.
// B. L'appel d'outil : un outil « valider_document » (le noyau), décrit par un schéma zod,
//    essayé ESSAIS fois. On compte : outil appelé ? arguments lisibles ? réponse finale juste ?
// C. La confidentialité : chaque adresse appelée par fetch pendant l'essai est relevée.
import { AIMessage, HumanMessage, SystemMessage } from '@langchain/core/messages';
import type { BaseMessage } from '@langchain/core/messages';
import { END, MemorySaver, MessagesAnnotation, START, StateGraph } from '@langchain/langgraph';
import { ToolNode, toolsCondition } from '@langchain/langgraph/prebuilt';
import { ChatOllama } from '@langchain/ollama';
import { Catalogue, composantsDeBase } from '@plateforme/noyau';
import { lireConfig } from './config';
import { outilValiderDocument } from './outils-graphe';

// --- C : relever toutes les adresses appelées -------------------------------------------
const adresses = new Map<string, number>();
const fetchOrigine = globalThis.fetch;
globalThis.fetch = (entree: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) => {
  const url = new URL(typeof entree === 'string' ? entree : entree instanceof URL ? entree.href : entree.url);
  const cle = `${url.origin}${url.pathname}`;
  adresses.set(cle, (adresses.get(cle) ?? 0) + 1);
  return fetchOrigine(entree, init);
};

const config = lireConfig();
const catalogue = new Catalogue(composantsDeBase);
const ESSAIS = Number(process.env['ESSAIS'] ?? 5);
const modele = new ChatOllama({ model: config.modele, baseUrl: config.ollama, numCtx: config.numCtx, temperature: 0.2, think: false });
const secondes = (debut: number) => `${((performance.now() - debut) / 1000).toFixed(1)} s`;
const texte = (m: BaseMessage | undefined) => (typeof m?.content === 'string' ? m.content : JSON.stringify(m?.content));

// --- A : la mémoire par fil --------------------------------------------------------------
{
  const graphe = new StateGraph(MessagesAnnotation)
    .addNode('modele', async (etat) => ({ messages: [await modele.invoke(etat.messages)] }))
    .addEdge(START, 'modele')
    .addEdge('modele', END)
    .compile({ checkpointer: new MemorySaver() });
  const dire = async (fil: string, message: string) => {
    const debut = performance.now();
    const r = await graphe.invoke({ messages: [new HumanMessage(message)] }, { configurable: { thread_id: fil } });
    console.log(`   [${fil}] « ${message} »\n          → ${texte(r.messages.at(-1)).trim()}  (${secondes(debut)}, ${r.messages.length} messages dans le fil)`);
    return texte(r.messages.at(-1));
  };
  console.log('A. La mémoire par fil');
  await dire('fil-1', 'Je m’appelle Awa et je construis une boutique de pagnes à Douala. Réponds en une phrase.');
  const souvenir = await dire('fil-1', 'Rappelle-moi mon prénom et ce que je construis, en une phrase.');
  const etranger = await dire('fil-2', 'Rappelle-moi mon prénom et ce que je construis, en une phrase.');
  console.log(`${/Awa/.test(souvenir) && /pagne/i.test(souvenir) ? '✅' : '❌'} le fil 1 se souvient (Awa, pagnes)`);
  console.log(`${!/Awa/.test(etranger) ? '✅' : '❌'} le fil 2 ne sait rien\n`);
}

// --- B : l'appel d'outil ------------------------------------------------------------------
const validerDocument = outilValiderDocument(catalogue);
const DOC_INVALIDE = JSON.stringify({
  format: 'pivot-imbrique',
  versionMetamodele: 3,
  racine: { composant: 'Application', proprietes: { nom: 'Boutique' }, enfants: [{ composant: 'Page', proprietes: { titre: 'Accueil', chemin: '/' }, enfants: [{ composant: 'Titre', proprietes: { contenu: 'Pagnes de Douala', niveau: '9' } }] }] },
});
{
  const avecOutils = modele.bindTools([validerDocument]);
  const graphe = new StateGraph(MessagesAnnotation)
    .addNode('modele', async (etat) => ({ messages: [await avecOutils.invoke(etat.messages)] }))
    .addNode('tools', new ToolNode([validerDocument]))
    .addEdge(START, 'modele')
    .addConditionalEdges('modele', toolsCondition, ['tools', END])
    .addEdge('tools', 'modele')
    .compile();
  console.log(`B. L’appel d’outil (${ESSAIS} essais)`);
  let outilAppele = 0;
  let argumentsExacts = 0;
  let reponseJuste = 0;
  for (let i = 1; i <= ESSAIS; i++) {
    const debut = performance.now();
    const r = await graphe.invoke(
      {
        messages: [
          new SystemMessage('Tu aides à construire des interfaces avec PivotCode. Pour savoir si un document est valide, utilise TOUJOURS l’outil valider_document : ne juge jamais toi-même.'),
          new HumanMessage(`Ce document est-il valide ? S’il ne l’est pas, dis en une phrase ce qui ne va pas.\n${DOC_INVALIDE}`),
        ],
      },
      { recursionLimit: 8 },
    );
    const appel = r.messages.find((m): m is AIMessage => m instanceof AIMessage && (m.tool_calls?.length ?? 0) > 0);
    const fin = texte(r.messages.at(-1)).trim();
    const arg = appel?.tool_calls?.[0]?.args['document'];
    let exact = false;
    try {
      exact = typeof arg === 'string' && JSON.stringify(JSON.parse(arg)) === DOC_INVALIDE;
    } catch {
      exact = false;
    }
    if (!exact) console.log(`          document envoyé à l’outil : ${String(arg)}\n          réponse de l’outil : ${texte(r.messages.find((m) => m.getType() === 'tool')).replace(/\n/g, ' ')}`);
    if (appel !== undefined) outilAppele++;
    if (exact) argumentsExacts++;
    if (/niveau/i.test(fin)) reponseJuste++;
    console.log(`   essai ${i} : outil ${appel !== undefined ? 'appelé' : 'NON appelé'}, ${appel?.tool_calls?.length ?? 0} appel(s), document ${exact ? 'recopié exactement' : 'modifié ou illisible'}, ${secondes(debut)}, ${r.messages.length} messages\n          → ${fin.replace(/\s+/g, ' ').slice(0, 220)}`);
  }
  console.log(`${outilAppele === ESSAIS ? '✅' : '❌'} outil appelé : ${outilAppele}/${ESSAIS}`);
  console.log(`${argumentsExacts === ESSAIS ? '✅' : '❌'} document recopié exactement dans l’appel : ${argumentsExacts}/${ESSAIS}`);
  console.log(`${reponseJuste === ESSAIS ? '✅' : '❌'} réponse finale qui nomme le « niveau » : ${reponseJuste}/${ESSAIS}\n`);
}

// --- C ---------------------------------------------------------------------------------------
console.log('C. Les adresses appelées pendant l’essai');
for (const [a, n] of adresses) console.log(`   ${a} × ${n}`);
const externes = [...adresses.keys()].filter((a) => !a.startsWith(new URL(config.ollama).origin));
console.log(`${externes.length === 0 ? '✅' : '❌'} aucune adresse hors d’Ollama (${new URL(config.ollama).origin})${externes.length > 0 ? ` : ${externes.join(', ')}` : ''}`);
