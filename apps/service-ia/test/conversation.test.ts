// Phase 24, étape 1 : la conversation, sans GPU. Le « modèle » rend des messages écrits d'avance ;
// pour la route, la boucle de /agent tourne avec fauxOllama (comme dans agent.test.ts).
import { describe, expect, it } from 'vitest';
import { AIMessage, HumanMessage, SystemMessage, ToolMessage } from '@langchain/core/messages';
import type { BaseMessage } from '@langchain/core/messages';
import { depuisImbrique } from '@plateforme/format-imbrique';
import type { DocumentImbrique, NoeudImbrique } from '@plateforme/format-imbrique';
import { Catalogue, composantsDeBase } from '@plateforme/noyau';
import { z } from 'zod';
import type { ResultatAgent } from '../src/agent';
import { creerApp } from '../src/app';
import { lireConfig } from '../src/config';
import { MESSAGES_MAX, TOURS_OUTILS_MAX, converser, couperTracage, creerConversation, fenetre, nombresInventes, planDocument } from '../src/conversation';
import type { AppelerModele } from '../src/conversation';
import type { EntreeJournal } from '../src/journal';
import { Modele } from '../src/modele';
import { NOM_ANNULER, NOM_MODIFIER, changements, outilAnnuler, outilModifierDocument } from '../src/outils-graphe';
import type { OutilPivot } from '../src/outils-graphe';
import { fauxOllama } from './outils';

const catalogue = new Catalogue(composantsDeBase);
const doc = (enfants: NoeudImbrique[], nom = 'Wax Awa'): DocumentImbrique => ({
  format: 'pivot-imbrique',
  versionMetamodele: 3,
  racine: { composant: 'Application', proprietes: { nom }, enfants: [{ composant: 'Page', proprietes: { titre: 'Accueil', chemin: '/' }, enfants }] },
});
const texte = (contenu: string): NoeudImbrique => ({ composant: 'Texte', proprietes: { contenu } });
const textes = (d: DocumentImbrique) => (d.racine.enfants?.[0]?.enfants ?? []).map((n) => n.proprietes['contenu']);
const appelOutil = (instruction: string, id: string, nom = NOM_MODIFIER) => ({ name: nom, args: { instruction }, id, type: 'tool_call' as const });

/** Un outil qui AJOUTE un Texte (l'instruction) au document qu'il reçoit : on voit l'ordre des modifications. */
const outilAjout: OutilPivot = {
  nom: NOM_MODIFIER,
  description: 'test',
  schema: z.object({ instruction: z.string().min(1) }),
  async executer(p, ctx) {
    const { instruction } = p as { instruction: string };
    const page = ctx.document.racine.enfants?.[0] as NoeudImbrique;
    const document: DocumentImbrique = { ...ctx.document, racine: { ...ctx.document.racine, enfants: [{ ...page, enfants: [...(page.enfants ?? []), texte(instruction)] }] } };
    return { texte: `FAIT : ${instruction}`, document, action: { outil: NOM_MODIFIER, instruction, succes: true, resume: instruction, erreurs: [], tours: 1, dureeMs: 1, api: null, changements: [] } };
  },
};

/** Un « modèle » qui rend des réponses écrites d'avance, et garde ce qu'il a reçu. */
function modeleEcrit(reponses: AIMessage[]) {
  const recus: BaseMessage[][] = [];
  const appeler: AppelerModele = async (messages) => {
    recus.push([...messages]);
    // Une COPIE neuve à chaque appel : le réducteur des messages de LangGraph donne un id au
    // message rendu ; rendre deux fois le même objet le ferait REMPLACER au lieu d'être ajouté.
    const r = reponses[Math.min(recus.length - 1, reponses.length - 1)] as AIMessage;
    return new AIMessage({ content: r.content, tool_calls: r.tool_calls ?? [] });
  };
  return { appeler, recus };
}

describe('planDocument : ce que le modèle voit de l’application', () => {
  it('le nom, les pages, les éléments et leurs textes, en retrait ; jamais de JSON', () => {
    const plan = planDocument(doc([{ composant: 'Conteneur', proprietes: { direction: 'ligne' }, enfants: [{ composant: 'Bouton', proprietes: { libelle: 'Commander', couleur: 'danger' } }] }]));
    expect(plan).toBe('Application « Wax Awa »\n- Page « Accueil » (/) — 1 élément(s)\n  - Conteneur\n    - Bouton « Commander » (couleur du thème « danger »)');
    // Le compte est fait par le code (la mise en page ne compte pas).
    expect(planDocument(doc([texte('a'), { composant: 'Conteneur', proprietes: {}, enfants: [texte('b'), texte('c')] }, texte('d')]))).toMatch(/Page « Accueil » \(\/\) — 4 élément\(s\)/);
    expect(planDocument(doc([{ composant: 'Bouton', proprietes: { libelle: 'OK', couleur: '#1f9d55' } }]))).toMatch(/Bouton « OK » \(couleur #1f9d55\)$/);
    expect(plan).not.toMatch(/[{}]/);
  });

  it('est borné en taille', () => {
    const plan = planDocument(doc(Array.from({ length: 400 }, (_, i) => texte(`ligne ${i}`))), 500);
    expect(plan.length).toBeLessThan(530);
    expect(plan).toMatch(/plan coupé/);
  });
});

describe('fenetre : les derniers messages, sans couper un appel d’outil de sa réponse', () => {
  it('commence toujours par un message de l’auteur', () => {
    const fil: BaseMessage[] = [];
    for (let i = 0; i < 10; i++) fil.push(new HumanMessage(`m${i}`), new AIMessage({ content: '', tool_calls: [appelOutil('x', `a${i}`)] }), new ToolMessage({ content: 'FAIT', tool_call_id: `a${i}` }), new AIMessage('ok'));
    const f = fenetre(fil, 6);
    expect(f[0]).toBeInstanceOf(HumanMessage);
    expect(f.length).toBeLessThanOrEqual(6);
    expect(f.map((m) => m.getType())).toEqual(['human', 'ai', 'tool', 'ai']);
    expect(fenetre(fil.slice(0, 4))).toHaveLength(4);
    expect(MESSAGES_MAX).toBeGreaterThan(4);
  });
});

describe('le graphe de conversation', () => {
  it('deux modifications demandées ENSEMBLE s’appliquent l’une APRÈS l’autre (pas d’écrasement)', async () => {
    const { appeler } = modeleEcrit([new AIMessage({ content: '', tool_calls: [appelOutil('un', 'a1'), appelOutil('deux', 'a2')] }), new AIMessage('Fait.')]);
    const conv = creerConversation({ appelerModele: appeler, outils: [outilAjout] });
    const r = await converser(conv, { fil: 'f', message: 'Ajoute un et deux.', document: doc([]) });
    expect(textes(r.document)).toEqual(['un', 'deux']);
    expect(r.actions.map((a) => a.instruction)).toEqual(['un', 'deux']);
    expect(r).toMatchObject({ succes: true, fil: 'f', reponse: 'Fait.', modifie: true });
  });

  it('un fil garde son historique et son document ; un autre fil part de zéro', async () => {
    const { appeler, recus } = modeleEcrit([
      new AIMessage({ content: '', tool_calls: [appelOutil('Titre', 'a1')] }),
      new AIMessage('Titre ajouté.'),
      new AIMessage('Il y a un texte.'),
      new AIMessage('Je ne connais pas votre application.'),
    ]);
    const conv = creerConversation({ appelerModele: appeler, outils: [outilAjout] });
    const r1 = await converser(conv, { fil: 'f1', message: 'Ajoute un titre.', document: doc([]) });
    const r2 = await converser(conv, { fil: 'f1', message: 'Qu’as-tu fait ?', document: r1.document });
    await converser(conv, { fil: 'f2', message: 'Qu’as-tu fait ?', document: doc([]) });
    // Au 3e appel (2e message du fil 1), le modèle voit : système, puis les 4 messages du 1er échange, puis la question.
    expect(recus[2]?.map((m) => m.getType())).toEqual(['system', 'human', 'ai', 'tool', 'ai', 'human']);
    expect(recus[3]?.map((m) => m.getType())).toEqual(['system', 'human']);
    expect(r2).toMatchObject({ reponse: 'Il y a un texte.', modifie: false, actions: [] });
  });

  it('le modèle voit le PLAN de l’application dans le message système, jamais le JSON', async () => {
    const { appeler, recus } = modeleEcrit([new AIMessage('Bonjour.')]);
    await converser(creerConversation({ appelerModele: appeler, outils: [outilAjout] }), { fil: 'f', message: 'Bonjour', document: doc([texte('Pagnes de Douala')]) });
    const systeme = recus[0]?.[0];
    expect(systeme).toBeInstanceOf(SystemMessage);
    expect(systeme?.content).toMatch(/Texte « Pagnes de Douala »/);
    expect(systeme?.content).not.toMatch(/pivot-imbrique/);
  });

  it('le document envoyé par l’éditeur remplace celui du fil (l’auteur a pu le changer à la souris)', async () => {
    const { appeler } = modeleEcrit([new AIMessage({ content: '', tool_calls: [appelOutil('ajout', 'a1')] }), new AIMessage('ok')]);
    const conv = creerConversation({ appelerModele: appeler, outils: [outilAjout] });
    await converser(conv, { fil: 'f', message: '1', document: doc([texte('ancien')]) });
    const r = await converser(conv, { fil: 'f', message: '2', document: doc([texte('changé à la souris')]) });
    expect(textes(r.document)).toEqual(['changé à la souris']);
  });

  it('outil inconnu ou paramètres invalides : une erreur lisible pour le modèle, rien n’est fait', async () => {
    const { appeler, recus } = modeleEcrit([
      new AIMessage({ content: '', tool_calls: [appelOutil('x', 'a1', 'effacer_tout'), { name: NOM_MODIFIER, args: { instruction: '' }, id: 'a2', type: 'tool_call' }] }),
      new AIMessage('Désolé.'),
    ]);
    const r = await converser(creerConversation({ appelerModele: appeler, outils: [outilAjout] }), { fil: 'f', message: 'x', document: doc([]) });
    const reponsesOutils = recus[1]?.filter((m) => m instanceof ToolMessage).map((m) => String(m.content));
    expect(reponsesOutils?.[0]).toMatch(/l’outil « effacer_tout » n’existe pas/);
    expect(reponsesOutils?.[1]).toMatch(/paramètres invalides/);
    expect(r).toMatchObject({ modifie: false, actions: [] });
  });

  it(`plus de ${TOURS_OUTILS_MAX} tours d’outils pour un message : refusé, puis le modèle conclut ; ce qui est fait est gardé`, async () => {
    const encore = (i: number) => new AIMessage({ content: '', tool_calls: [appelOutil(`t${i}`, `a${i}`)] });
    const { appeler } = modeleEcrit([...Array.from({ length: TOURS_OUTILS_MAX + 1 }, (_, i) => encore(i)), new AIMessage('Voici ce que j’ai fait.')]);
    const r = await converser(creerConversation({ appelerModele: appeler, outils: [outilAjout] }), { fil: 'f', message: 'Encore et encore.', document: doc([]) });
    expect(r.actions).toHaveLength(TOURS_OUTILS_MAX);
    expect(textes(r.document)).toHaveLength(TOURS_OUTILS_MAX);
    expect(r.reponse).toBe('Voici ce que j’ai fait.');
  });

  it('un modèle qui ne s’arrête jamais : le garde-fou répond, le travail fait est gardé', async () => {
    const { appeler } = modeleEcrit([new AIMessage({ content: '', tool_calls: [appelOutil('sans fin', 'a')] })]);
    const r = await converser(creerConversation({ appelerModele: appeler, outils: [outilAjout] }), { fil: 'f', message: 'x', document: doc([]) });
    expect(r.reponse).toMatch(/trop d’étapes/);
    expect(r.actions).toHaveLength(TOURS_OUTILS_MAX);
  });
});

describe('nombresInventes : le code refuse un nombre que personne n’a donné', () => {
  it('un téléphone inventé est trouvé ; un nombre de l’auteur ou de l’application est permis', () => {
    expect(nombresInventes('Ajoute un champ avec l’indication « Ex. : 06 12 34 56 78 ».', ['Ajoute un champ pour le téléphone.'])).toEqual(['06 12 34 56 78']);
    expect(nombresInventes('Affiche le numéro 6 99 00 00 00.', ['Mets mon numéro : 6 99 00 00 00'])).toEqual([]);
    expect(nombresInventes('Change le prix 15000 en 20000.', ['Le prix passe à 20000.', 'Texte « 15000 FCFA »'])).toEqual([]);
  });

  it('les couleurs #rrggbb, les petits nombres (niveau 2, 3 colonnes) ne comptent pas', () => {
    expect(nombresInventes('Mets le bouton en #008000, titre de niveau 2, grille de 3 colonnes.', [])).toEqual([]);
  });

  it('dans le graphe : l’appel est REFUSÉ avant l’outil, puis refait sans le nombre', async () => {
    const { appeler, recus } = modeleEcrit([
      new AIMessage({ content: '', tool_calls: [appelOutil('Ajoute un champ « Téléphone » avec l’indication 06 12 34 56 78.', 'a1')] }),
      new AIMessage({ content: '', tool_calls: [appelOutil('Ajoute un champ « Téléphone ».', 'a2')] }),
      new AIMessage('Ajouté.'),
    ]);
    const r = await converser(creerConversation({ appelerModele: appeler, outils: [outilAjout] }), { fil: 'f', message: 'Ajoute un champ pour le téléphone.', document: doc([]) });
    expect(String(recus[1]?.at(-1)?.content)).toMatch(/^REFUSÉ : l’instruction contient « 06 12 34 56 78 »/);
    expect(r.actions.map((a) => a.instruction)).toEqual(['Ajoute un champ « Téléphone ».']);
  });
});

describe('outilModifierDocument : la boucle de /agent comme outil', () => {
  const reussite: ResultatAgent = { succes: true, document: doc([texte('nouveau')]), resume: 'Texte ajouté.', reparations: [], avertissements: ['donnée absente'], api: null, tours: 1, etapes: [], dureeMs: 5 };
  const echec: ResultatAgent = { succes: false, erreurs: ['Titre.niveau : 9 n’est pas permis'], tours: 3, etapes: [], dureeMs: 9 };

  it('FAIT : le nouveau document, le résumé, les doutes ; « apres » reçoit la demande (le journal)', async () => {
    const vus: string[] = [];
    const outil = outilModifierDocument(catalogue, async () => reussite, async (d, _r, ctx) => void vus.push(`${ctx.fil}:${d.instruction}`));
    const r = await outil.executer({ instruction: 'Ajoute un texte.' }, { document: doc([]), fil: 'f', historique: [] });
    expect(r.texte).toBe('FAIT : Texte ajouté.\nChangements :\n- ajouté : Texte « nouveau »\nÀ signaler : donnée absente');
    expect(r.action.changements).toEqual(['ajouté : Texte « nouveau »']);
    expect(r.document).toBe(reussite.document);
    expect(r.action).toMatchObject({ outil: NOM_MODIFIER, succes: true, resume: 'Texte ajouté.', tours: 1 });
    expect(vus).toEqual(['f:Ajoute un texte.']);
  });

  it('ÉCHEC : pas de document, les erreurs du noyau pour le modèle', async () => {
    const r = await outilModifierDocument(catalogue, async () => echec).executer({ instruction: 'x' }, { document: doc([]), fil: 'f', historique: [] });
    expect(r.document).toBeUndefined();
    expect(r.texte).toBe('ÉCHEC (l’application n’a pas changé) :\n- Titre.niveau : 9 n’est pas permis');
    expect(r.action).toMatchObject({ succes: false, erreurs: echec.erreurs });
  });

  it('le document de l’état est passé à la boucle, jamais un document écrit par le modèle', async () => {
    let recu: unknown;
    const depart = doc([texte('état du graphe')]);
    await outilModifierDocument(catalogue, async (d) => ((recu = d.document), reussite)).executer({ instruction: 'x', document: '{}' }, { document: depart, fil: 'f', historique: [] });
    expect(recu).toBe(depart);
  });
});

describe('changements : ce qui a VRAIMENT changé (calculé, pas déclaré par le modèle)', () => {
  const bouton = (couleur?: string): NoeudImbrique => ({ composant: 'Bouton', proprietes: { libelle: 'Commander', ...(couleur === undefined ? {} : { couleur }) } });

  it('une propriété changée : avant → après (« par défaut » si absente)', () => {
    expect(changements(doc([bouton('succes')]), doc([bouton('danger')]))).toEqual(['Bouton « Commander » : couleur succes → danger']);
    expect(changements(doc([bouton()]), doc([bouton('#ff0000')]))).toEqual(['Bouton « Commander » : couleur (par défaut) → #ff0000']);
  });

  it('une insertion au milieu n’est PAS vue comme un remplacement des éléments suivants', () => {
    const avant = doc([texte('Bienvenue'), bouton()]);
    const apres = doc([texte('Bienvenue'), { composant: 'ChampTexte', proprietes: { libelle: 'Téléphone' } }, bouton()]);
    expect(changements(avant, apres)).toEqual(['ajouté : ChampTexte « Téléphone »']);
  });

  it('écrire la valeur PAR DÉFAUT n’est pas un changement (rien ne change à l’écran)', () => {
    const avecTheme = (couleurPrimaire?: string): DocumentImbrique => ({ ...doc([bouton('#ff0000')]), racine: { ...doc([bouton('#ff0000')]).racine, proprietes: { nom: 'Wax Awa', ...(couleurPrimaire === undefined ? {} : { couleurPrimaire }) } } });
    expect(changements(avecTheme(), avecTheme('#2f6fde'), catalogue)).toEqual([]);
    expect(changements(avecTheme(), avecTheme('#00ff00'), catalogue)).toEqual(['Application « Wax Awa » : couleurPrimaire (par défaut) → #00ff00']);
  });

  it('retiré, rien changé, et une liste bornée', () => {
    expect(changements(doc([texte('a'), texte('b')]), doc([texte('a')]))).toEqual(['retiré : Texte « b »']);
    expect(changements(doc([texte('a')]), doc([texte('a')]))).toEqual([]);
    const beaucoup = changements(doc([]), doc(Array.from({ length: 15 }, (_, i) => texte(`t${i}`))), catalogue, 10);
    expect(beaucoup).toHaveLength(11);
    expect(beaucoup.at(-1)).toBe('… et 5 autres changements');
  });
});

describe('ARRÊTER une demande (phase 24, étape 2 : le bouton « Arrêter » du panneau)', () => {
  it('le signal arrive jusqu’à l’appel du modèle', async () => {
    const signaux: (AbortSignal | undefined)[] = [];
    const conv = creerConversation({ appelerModele: async (_m, _o, signal) => (signaux.push(signal), new AIMessage('ok')), outils: [outilAjout] });
    await converser(conv, { fil: 'f', message: 'm', document: doc([]) }, new AbortController().signal);
    expect(signaux[0]).toBeInstanceOf(AbortSignal);
  });

  it('arrêtée PENDANT un outil : le modèle n’est plus rappelé, la demande échoue', async () => {
    let liberer = () => {};
    const attente = new Promise<void>((r) => (liberer = r));
    let commence = () => {};
    const outilCommence = new Promise<void>((r) => (commence = r));
    const lent: OutilPivot = { ...outilAjout, async executer(p, ctx) { commence(); await attente; return outilAjout.executer(p, ctx); } };
    const { appeler, recus } = modeleEcrit([new AIMessage({ content: '', tool_calls: [appelOutil('vert', 'a1')] }), new AIMessage('ok')]);
    const conv = creerConversation({ appelerModele: appeler, outils: [lent] });
    const controleur = new AbortController();
    const demande = converser(conv, { fil: 'f', message: 'Mets du vert.', document: doc([]) }, controleur.signal);
    await outilCommence;
    controleur.abort();
    liberer();
    await expect(demande).rejects.toThrow();
    expect(recus).toHaveLength(1);
  });
});

describe('annuler_derniere_modification : déterministe, sans modèle', () => {
  const annuler = (id: string) => ({ name: NOM_ANNULER, args: {}, id, type: 'tool_call' as const });

  it('remet EXACTEMENT le document d’avant la dernière modification, puis celle d’avant encore', async () => {
    const { appeler } = modeleEcrit([
      new AIMessage({ content: '', tool_calls: [appelOutil('vert', 'a1')] }),
      new AIMessage('ok'),
      new AIMessage({ content: '', tool_calls: [appelOutil('rouge', 'a2')] }),
      new AIMessage('ok'),
      new AIMessage({ content: '', tool_calls: [annuler('a3')] }),
      new AIMessage('Annulé.'),
      new AIMessage({ content: '', tool_calls: [annuler('a4')] }),
      new AIMessage('Annulé.'),
    ]);
    const conv = creerConversation({ appelerModele: appeler, outils: [outilAjout, outilAnnuler(catalogue)] });
    let d = doc([]);
    for (const m of ['vert', 'rouge']) d = (await converser(conv, { fil: 'f', message: m, document: d })).document;
    expect(textes(d)).toEqual(['vert', 'rouge']);
    const r1 = await converser(conv, { fil: 'f', message: 'Annule ce dernier changement.', document: d });
    expect(textes(r1.document)).toEqual(['vert']);
    expect(r1.actions).toMatchObject([{ outil: NOM_ANNULER, succes: true, resume: 'Annulé : « rouge ».', changements: ['retiré : Texte « rouge »'] }]);
    const r2 = await converser(conv, { fil: 'f', message: 'Encore.', document: r1.document });
    expect(textes(r2.document)).toEqual([]);
  });

  it('rien à annuler ; REFUSÉ si l’application a changé dans l’éditeur depuis', async () => {
    const outil = outilAnnuler(catalogue);
    expect((await outil.executer({}, { document: doc([]), fil: 'f', historique: [] })).texte).toMatch(/^RIEN À ANNULER/);
    const historique = [{ avant: doc([]), apres: doc([texte('ajouté')]), instruction: 'ajoute' }];
    const change = await outil.executer({}, { document: doc([texte('ajouté'), texte('à la souris')]), fil: 'f', historique });
    expect(change.texte).toMatch(/^REFUSÉ : l’application a été modifiée depuis/);
    expect(change.document).toBeUndefined();
  });

  it('le MÊME document, clés dans un autre ordre (relu de PostgreSQL / jsonb, ou de l’éditeur) : annulé quand même', async () => {
    const outil = outilAnnuler(catalogue);
    const apres = doc([texte('ajouté')]);
    // Toutes les clés de tous les objets à l'envers : même contenu, autre texte JSON.
    const renverser = (v: unknown): unknown =>
      Array.isArray(v) ? v.map(renverser) : v !== null && typeof v === 'object' ? Object.fromEntries(Object.entries(v).reverse().map(([k, x]) => [k, renverser(x)])) : v;
    const relu = renverser(apres) as typeof apres;
    expect(JSON.stringify(relu)).not.toBe(JSON.stringify(apres));
    const r = await outil.executer({}, { document: relu, fil: 'f', historique: [{ avant: doc([]), apres, instruction: 'ajoute' }] });
    expect(r.texte).toMatch(/^FAIT/);
    expect(r.document).toEqual(doc([]));
    // L'ordre des ENFANTS, lui, compte : ce n'est plus le même document.
    const refuse = await outil.executer({}, { document: doc([texte('b'), texte('a')]), fil: 'f', historique: [{ avant: doc([]), apres: doc([texte('a'), texte('b')]), instruction: 'ajoute' }] });
    expect(refuse.texte).toMatch(/^REFUSÉ/);
  });

  it('un id AJOUTÉ par l’import de l’éditeur (absent de la réponse du modèle) : annulé quand même ; deux id différents : refusé', async () => {
    const outil = outilAnnuler(catalogue);
    const apres = doc([texte('ajouté')]);
    const avecId = (d: DocumentImbrique, id: string): DocumentImbrique => ({ ...d, racine: { ...d.racine, enfants: [{ ...d.racine.enfants![0]!, id }] } });
    const historique = [{ avant: doc([]), apres, instruction: 'ajoute' }];
    expect((await outil.executer({}, { document: avecId(apres, 'n2'), fil: 'f', historique })).texte).toMatch(/^FAIT/);
    const autre = [{ avant: doc([]), apres: avecId(apres, 'page-1'), instruction: 'ajoute' }];
    expect((await outil.executer({}, { document: avecId(apres, 'page-2'), fil: 'f', historique: autre })).texte).toMatch(/^REFUSÉ/);
  });
});

describe('POST /conversation', () => {
  const config = lireConfig({});
  const nouveau = doc([texte('Bienvenue chez Wax Awa')]);
  const app = (journal: EntreeJournal[] = []) => {
    const { appeler } = modeleEcrit([new AIMessage({ content: '', tool_calls: [appelOutil('Ajoute le texte « Bienvenue chez Wax Awa ».', 'a1')] }), new AIMessage('C’est ajouté.')]);
    // La boucle de /agent répond avec fauxOllama : le même document valide à chaque appel.
    const modele = new Modele(fauxOllama({ contenu: JSON.stringify({ resume: 'Texte ajouté.', document: nouveau }) }).client, 'm', 32768);
    return creerApp(config, modele, { appelerModele: appeler, journal: { ecrire: async (e) => void journal.push(e) }, recuperer: async () => { throw new Error('pas de réseau en test'); } });
  };
  const poster = (a: ReturnType<typeof app>, corps: unknown) =>
    a.request('/conversation', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: typeof corps === 'string' ? corps : JSON.stringify(corps) });

  it('200 : la réponse, le document modifié (VALIDE), ce qui a été fait ; un fil est ouvert si absent', async () => {
    const journal: EntreeJournal[] = [];
    const r = await poster(app(journal), { message: 'Mets un mot de bienvenue.', document: doc([]) });
    expect(r.status).toBe(200);
    const corps = (await r.json()) as { fil: string; document: unknown };
    expect(corps).toMatchObject({ succes: true, reponse: 'C’est ajouté.', modifie: true, actions: [{ outil: NOM_MODIFIER, succes: true, resume: 'Texte ajouté.' }] });
    expect(corps.fil).toMatch(/^[0-9a-f-]{36}$/);
    expect(depuisImbrique(corps.document, catalogue).succes).toBe(true);
    // Le journal : l'instruction écrite par le modèle, le fil, la route ; jamais le document.
    expect(journal).toHaveLength(1);
    expect(journal[0]).toMatchObject({ route: 'conversation', fil: corps.fil, instruction: 'Ajoute le texte « Bienvenue chez Wax Awa ».', succes: true });
    expect(JSON.stringify(journal[0])).not.toMatch(/Bienvenue chez Wax Awa"/);
  });

  it('le fil donné est gardé', async () => {
    const r = await poster(app(), { fil: 'mon-fil_1', message: 'Bonjour', document: doc([]) });
    expect(await r.json()).toMatchObject({ fil: 'mon-fil_1' });
  });

  it('400 : pas du JSON, message vide, document absent ou invalide, fil mal formé', async () => {
    const a = app();
    expect((await poster(a, '{pas du json')).status).toBe(400);
    expect(await (await poster(a, { message: '  ', document: doc([]) })).json()).toMatchObject({ erreurs: ['message : message vide'] });
    expect((await poster(a, { message: 'x' })).status).toBe(400);
    const invalide = await poster(a, { message: 'x', document: { format: 'pivot-imbrique' } });
    expect(invalide.status).toBe(400);
    expect(await invalide.json()).toMatchObject({ erreurs: [expect.stringMatching(/^Document reçu invalide/)] });
    expect((await poster(a, { fil: '../etc', message: 'x', document: doc([]) })).status).toBe(400);
  });

  it('503 si le modèle de la conversation ne répond pas', async () => {
    const a = creerApp(config, new Modele(fauxOllama().client, 'm', 32768), { appelerModele: async () => { throw new Error('fetch failed'); } });
    const r = await poster(a, { fil: 'f', message: 'x', document: doc([]) });
    expect(r.status).toBe(503);
    expect(await r.json()).toMatchObject({ succes: false, fil: 'f', erreurs: [expect.stringContaining('fetch failed')] });
  });
});

describe('couperTracage (critère O5 : rien ne quitte la machine)', () => {
  it('force à « false » les 4 variables que lisent langsmith et @langchain/core, même si elles valaient « true »', () => {
    const env: Record<string, string | undefined> = { LANGSMITH_TRACING: 'true', LANGCHAIN_TRACING_V2: 'true' };
    couperTracage(env);
    expect(env).toEqual({ LANGSMITH_TRACING: 'false', LANGSMITH_TRACING_V2: 'false', LANGCHAIN_TRACING: 'false', LANGCHAIN_TRACING_V2: 'false' });
  });

  it('creerApp coupe le traçage du processus', () => {
    process.env['LANGSMITH_TRACING'] = 'true';
    creerApp(lireConfig({}), new Modele(fauxOllama().client, 'm', 32768), { appelerModele: async () => new AIMessage('') });
    expect(process.env['LANGSMITH_TRACING']).toBe('false');
  });
});
