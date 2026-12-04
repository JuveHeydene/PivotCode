// Phase 24, étape 0 : un graphe LangGraph se teste SANS GPU (faux modèles de @langchain/core),
// comme le reste du service se teste avec fauxOllama.
import { describe, expect, it } from 'vitest';
import { AIMessage, HumanMessage, ToolMessage } from '@langchain/core/messages';
import type { BaseMessage } from '@langchain/core/messages';
import { END, MemorySaver, MessagesAnnotation, START, StateGraph } from '@langchain/langgraph';
import { ToolNode, toolsCondition } from '@langchain/langgraph/prebuilt';
import { Catalogue, composantsDeBase } from '@plateforme/noyau';
import { NOM_VALIDER, outilValiderDocument } from '../src/outils-graphe';

const catalogue = new Catalogue(composantsDeBase);
const doc = (niveau: string) =>
  JSON.stringify({
    format: 'pivot-imbrique',
    versionMetamodele: 3,
    racine: { composant: 'Application', proprietes: { nom: 'Boutique' }, enfants: [{ composant: 'Page', proprietes: { titre: 'Accueil', chemin: '/' }, enfants: [{ composant: 'Titre', proprietes: { contenu: 'Pagnes', niveau } }] }] },
  });

describe('outilValiderDocument (le noyau comme outil)', () => {
  const outil = outilValiderDocument(catalogue);

  it('a la forme d’un outil MCP : un nom, une description, un schéma', () => {
    expect(outil.name).toBe(NOM_VALIDER);
    expect(outil.description).toMatch(/noyau/);
    expect(outil.schema.safeParse({ document: '{}' }).success).toBe(true);
    expect(outil.schema.safeParse({}).success).toBe(false);
  });

  it('rend « VALIDE. », les erreurs du NOYAU, ou une erreur lisible si ce n’est pas du JSON', async () => {
    expect(await outil.invoke({ document: doc('1') })).toBe('VALIDE.');
    expect(await outil.invoke({ document: doc('9') })).toMatch(/^INVALIDE :\n- .*niveau/);
    expect(await outil.invoke({ document: 'pas du JSON' })).toMatch(/n’est pas du JSON/);
  });
});

describe('un graphe à mémoire (MemorySaver)', () => {
  it('un fil garde son historique ; un autre fil part de zéro', async () => {
    const vus: number[] = [];
    const graphe = new StateGraph(MessagesAnnotation)
      .addNode('modele', (etat) => {
        vus.push(etat.messages.length);
        return { messages: [new AIMessage(`réponse ${vus.length}`)] };
      })
      .addEdge(START, 'modele')
      .addEdge('modele', END)
      .compile({ checkpointer: new MemorySaver() });
    const dire = (fil: string, m: string) => graphe.invoke({ messages: [new HumanMessage(m)] }, { configurable: { thread_id: fil } });
    await dire('1', 'Je m’appelle Awa.');
    const r = await dire('1', 'Comment je m’appelle ?');
    await dire('2', 'Comment je m’appelle ?');
    expect(vus).toEqual([1, 3, 1]); // au 2e message du fil 1, le modèle voit les 3 messages
    expect(r.messages.map((m: BaseMessage) => m.getType())).toEqual(['human', 'ai', 'human', 'ai']);
  });
});

describe('un graphe à outils (ToolNode)', () => {
  it('le modèle appelle l’outil, le NOYAU répond, le modèle conclut', async () => {
    const outil = outilValiderDocument(catalogue);
    // Le « modèle » rend des messages écrits d'avance (le faux modèle de @langchain/core perd les
    // tool_calls de ses réponses : vérifié, voir le document de l'étape 0).
    const reponses = [
      new AIMessage({ content: '', tool_calls: [{ name: NOM_VALIDER, args: { document: doc('9') }, id: 'appel-1', type: 'tool_call' }] }),
      new AIMessage('Le niveau 9 n’existe pas.'),
    ];
    const vus: string[][] = [];
    const graphe = new StateGraph(MessagesAnnotation)
      .addNode('modele', (etat) => {
        vus.push(etat.messages.map((m: BaseMessage) => m.getType()));
        return { messages: [reponses[vus.length - 1] as AIMessage] };
      })
      .addNode('tools', new ToolNode([outil]))
      .addEdge(START, 'modele')
      .addConditionalEdges('modele', toolsCondition, ['tools', END])
      .addEdge('tools', 'modele')
      .compile();
    const r = await graphe.invoke({ messages: [new HumanMessage('Ce document est-il valide ?')] });
    const reponseOutil = r.messages.find((m: BaseMessage): m is ToolMessage => m instanceof ToolMessage);
    expect(reponseOutil?.content).toMatch(/^INVALIDE :/);
    expect(r.messages.at(-1)?.content).toBe('Le niveau 9 n’existe pas.');
    // Au 2e appel, le modèle voit la réponse de l'outil (le message « tool ») avant de conclure.
    expect(vus).toEqual([['human'], ['human', 'ai', 'tool']]);
  });
});
