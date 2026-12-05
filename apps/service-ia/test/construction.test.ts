// Phase 24, étape 4 : planifier puis construire une application de plusieurs pages. Sans GPU : la
// boucle de /agent est une doublure qui « remplit » la page demandée ; le NOYAU, lui, est le vrai.
import { describe, expect, it, vi } from 'vitest';
import { AIMessage } from '@langchain/core/messages';
import { depuisImbrique } from '@plateforme/format-imbrique';
import type { DocumentImbrique, NoeudImbrique } from '@plateforme/format-imbrique';
import { Catalogue, IMAGE_PAR_DEFAUT, composantsDeBase } from '@plateforme/noyau';
import type { Demande, ResultatAgent } from '../src/agent';
import { creerApp } from '../src/app';
import { lireConfig } from '../src/config';
import {
  NOM_CONSTRUIRE,
  NOM_PROPOSER_PLAN,
  documentPourUnePage,
  fusionnerPage,
  identifiantsDesPages,
  outilConstruireApplication,
  outilProposerPlan,
  preparerPages,
  rangerCartes,
  remplacerImagesInventees,
  retirerDestinationsVides,
  verifierPlan,
} from '../src/construction';
import type { PagePlan, Progression } from '../src/construction';
import { converser, creerConversation } from '../src/conversation';
import type { AppelerModele } from '../src/conversation';
import { Modele } from '../src/modele';
import { NOM_ANNULER, outilAnnuler } from '../src/outils-graphe';
import type { ContexteOutil } from '../src/outils-graphe';
import { fauxOllama } from './outils';

const catalogue = new Catalogue(composantsDeBase);
const n = (composant: string, proprietes: NoeudImbrique['proprietes'], enfants?: NoeudImbrique[], id?: string): NoeudImbrique => ({ ...(id === undefined ? {} : { id }), composant, proprietes, ...(enfants === undefined ? {} : { enfants }) });
/** L'application de départ : une page d'accueil vide (avec son id, comme l'envoie l'éditeur). */
const depart = (enfants: NoeudImbrique[] = []): DocumentImbrique => ({ format: 'pivot-imbrique', versionMetamodele: 3, racine: n('Application', { nom: 'Wax Awa' }, [n('Page', { titre: 'Accueil', chemin: '/' }, enfants, 'n2')]) });
const PLAN: PagePlan[] = [
  { titre: 'Accueil', chemin: '/', contenu: 'Le titre « Wax Awa » et un bouton « Voir le catalogue » qui mène au catalogue.' },
  { titre: 'Catalogue', chemin: '/catalogue', contenu: 'Une grille de pagnes.' },
  { titre: 'Contact', chemin: '/contact', contenu: 'Un formulaire : nom, courriel, message.' },
];
const pages = (d: DocumentImbrique) => (d.racine.enfants ?? []).filter((x) => x.composant === 'Page');
const textes = (x: NoeudImbrique): string[] => [...(typeof x.proprietes['contenu'] === 'string' ? [x.proprietes['contenu']] : []), ...(typeof x.proprietes['libelle'] === 'string' ? [x.proprietes['libelle']] : []), ...(x.enfants ?? []).flatMap(textes)];
const contexte = (document: DocumentImbrique, plan: PagePlan[] | null = PLAN, extra: Partial<ContexteOutil> = {}): ContexteOutil => ({ document, fil: 'f', historique: [], plan, ...extra });

/**
 * Une doublure de la boucle de /agent : elle lit dans l'instruction QUELLE page remplir (son id),
 * et y met un titre ; sur l'accueil, un bouton qui mène au catalogue, et une variable « panier ».
 */
function agentDouble(options: { rate?: string; lienCasse?: boolean } = {}) {
  return vi.fn(async (demande: Demande): Promise<ResultatAgent> => {
    const id = /\(id "([^"]+)"/.exec(demande.instruction)?.[1] as string;
    const titre = /Remplis la page « ([^»]+) »/.exec(demande.instruction)?.[1]?.trim() as string;
    if (titre === options.rate) return { succes: false, erreurs: ['le modèle a rendu un document invalide 3 fois'], tours: 3, etapes: [], dureeMs: 1 };
    const doc = demande.document as DocumentImbrique;
    const idCatalogue = /« Catalogue » → "([^"]+)"/.exec(demande.instruction)?.[1];
    const enfants = (doc.racine.enfants ?? []).map((x) =>
      x.id !== id
        ? x
        : {
            ...x,
            enfants: [
              n('Titre', { contenu: `Page ${titre}`, niveau: '1', x: 0, y: 0 }),
              ...(titre === 'Catalogue'
                ? [
                    n('Image', { source: 'https://example.com/pagne.jpg', description: 'Pagne', x: 0, y: 60 }),
                    // Comme l'essai réel : une fiche dans la Grille, la suivante à côté ; un « Commander » qui ne mène nulle part.
                    n('Grille', { colonnes: 3, x: 0, y: 120 }, [n('Carte', { titre: 'P1' }, [n('Bouton', { libelle: 'Commander', versPage: '' })])]),
                    n('Carte', { titre: 'P2', x: 0, y: 300 }, [n('Texte', { contenu: 'P2' })]),
                    n('Bouton', { libelle: 'Nous contacter', versPage: '', x: 0, y: 500 }),
                  ]
                : []),
              ...(titre === 'Accueil' ? [n('Bouton', { libelle: 'Voir le catalogue', versPage: options.lienCasse === true ? 'page-qui-n-existe-pas' : (idCatalogue as string), x: 0, y: 60 })] : []),
            ],
          },
    );
    const variables = titre === 'Accueil' ? [n('Variable', { nom: 'panier', type: 'nombre', valeur: '0' })] : [];
    return { succes: true, document: { ...doc, racine: { ...doc.racine, enfants: [...variables, ...enfants] } }, resume: `Page ${titre} remplie.`, reparations: [], avertissements: [], api: null, tours: 1, etapes: [], dureeMs: 1 };
  });
}

describe('verifierPlan : le CODE vérifie le plan du modèle', () => {
  it('un bon plan : aucune erreur', () => expect(verifierPlan(PLAN)).toEqual([]));
  it('chemins mal formés ou en double, titres en double, pas d’accueil', () => {
    expect(verifierPlan([{ titre: 'Accueil', chemin: 'accueil', contenu: 'x' }, { titre: 'accueil', chemin: '/Contact Nous', contenu: 'x' }, { titre: 'B', chemin: '/b', contenu: 'x' }, { titre: 'C', chemin: '/b', contenu: 'x' }])).toEqual([
      'le chemin « accueil » de la page « Accueil » doit commencer par « / », en minuscules sans accents ni espaces (« /catalogue »)',
      'le chemin « /Contact Nous » de la page « accueil » doit commencer par « / », en minuscules sans accents ni espaces (« /catalogue »)',
      'deux pages ont le chemin « /b »',
      'deux pages ont le titre « accueil »',
      'aucune page n’a le chemin « / » (la page d’accueil)',
    ]);
  });
});

describe('les pages : identifiants, petit document, fusion', () => {
  it('l’accueil EXISTANT garde son id ; les nouvelles pages ont un id libre', () => {
    const doc = depart([n('Texte', { contenu: 'x', x: 0, y: 0 }, undefined, 'page-catalogue')]);
    expect(identifiantsDesPages(doc, PLAN)).toEqual(['n2', 'page-catalogue-2', 'page-contact']);
  });

  it('le petit document : la page à construire VIDE en premier, les autres vides ; variables gardées ; valide pour le noyau', () => {
    const doc: DocumentImbrique = { ...depart([n('Texte', { contenu: 'ancien', x: 0, y: 0 })]), racine: { ...depart().racine, enfants: [n('Variable', { nom: 'total', type: 'nombre', valeur: '0' }), ...(depart([n('Texte', { contenu: 'ancien', x: 0, y: 0 })]).racine.enfants ?? [])] } };
    const ids = identifiantsDesPages(doc, PLAN);
    const petit = documentPourUnePage(preparerPages(doc, PLAN, ids), PLAN, ids, 1);
    expect((petit.racine.enfants ?? []).map((x) => `${x.composant}:${x.id ?? x.proprietes['nom']}:${(x.enfants ?? []).length}`)).toEqual(['Variable:total:0', 'Page:page-catalogue:0', 'Page:n2:0', 'Page:page-contact:0']);
    expect(depuisImbrique(petit, catalogue).succes).toBe(true);
  });

  it('fusion : SEULE la page construite change ; une variable nouvelle est ajoutée, une connue non ; page introuvable → null', () => {
    const doc = preparerPages(depart([n('Texte', { contenu: 'à garder ?', x: 0, y: 0 })]), PLAN, ['n2', 'page-catalogue', 'page-contact']);
    const construit: DocumentImbrique = {
      ...doc,
      racine: { ...doc.racine, enfants: [n('Variable', { nom: 'q', type: 'nombre', valeur: '0' }), n('Page', { titre: 'Catalogue', chemin: '/catalogue' }, [n('Titre', { contenu: 'Nos pagnes', x: 0, y: 0 })], 'page-catalogue'), n('Page', { titre: 'Accueil', chemin: '/' }, [n('Texte', { contenu: 'MODIFIÉ PAR ERREUR', x: 0, y: 0 })], 'n2')] },
    };
    const f = fusionnerPage(doc, construit, 'page-catalogue', '/catalogue');
    expect(f && pages(f).map((p) => `${p.id}:${textes(p).join('|')}`)).toEqual(['n2:à garder ?', 'page-catalogue:Nos pagnes', 'page-contact:']);
    expect(f?.racine.enfants?.[0]).toMatchObject({ composant: 'Variable', proprietes: { nom: 'q' } });
    expect(fusionnerPage(f as DocumentImbrique, construit, 'page-catalogue', '/catalogue')?.racine.enfants?.filter((x) => x.composant === 'Variable')).toHaveLength(1);
    expect(fusionnerPage(doc, { ...doc, racine: { ...doc.racine, enfants: [] } }, 'page-catalogue', '/catalogue')).toBeNull();
  });
});

describe('remplacerImagesInventees (essai réel : « https://via.placeholder.com/150 »)', () => {
  it('une source que personne n’a donnée → l’image d’exemple ; une source DONNÉE, ou intégrée (data:), est gardée', () => {
    const image = (source: string) => n('Image', { source, description: 'x' });
    const page = n('Page', { titre: 'A', chemin: '/' }, [image('https://via.placeholder.com/150'), n('Carte', { titre: '' }, [image('IMAGE')]), image('https://wax-awa.sn/logo.png'), image('data:image/png;base64,AAAA')]);
    const r = remplacerImagesInventees(page, ['Le logo : https://wax-awa.sn/logo.png']);
    expect(r.remplacees).toBe(2);
    const sources = (x: NoeudImbrique): unknown[] => [...(x.composant === 'Image' ? [x.proprietes['source']] : []), ...(x.enfants ?? []).flatMap(sources)];
    expect(sources(r.page)).toEqual([IMAGE_PAR_DEFAUT, IMAGE_PAR_DEFAUT, 'https://wax-awa.sn/logo.png', 'data:image/png;base64,AAAA']);
  });
});

describe('les autres retouches (essai réel)', () => {
  const carte = (t: string) => n('Carte', { titre: t }, [n('Texte', { contenu: t })]);
  it('rangerCartes : les Cartes posées JUSTE après une Grille de Cartes y entrent ; les autres restent', () => {
    const page = n('Page', { titre: 'C', chemin: '/c' }, [n('Grille', { colonnes: 3 }, [carte('P1')]), carte('P2'), carte('P3'), n('Texte', { contenu: 'fin' }), carte('Seule')]);
    const r = rangerCartes(page, catalogue);
    expect(r.rangees).toBe(2);
    expect(r.page.enfants?.map((e) => e.composant)).toEqual(['Grille', 'Texte', 'Carte']);
    expect(r.page.enfants?.[0]?.enfants?.map((e) => e.proprietes['titre'])).toEqual(['P1', 'P2', 'P3']);
    // Une Grille SANS Carte (des champs, par exemple) ne prend pas la Carte qui suit.
    expect(rangerCartes(n('Page', {}, [n('Grille', { colonnes: 2 }, [n('Texte', { contenu: 'a' })]), carte('X')]), catalogue).rangees).toBe(0);
  });
  it('retirerDestinationsVides : "versPage": "" est retiré, et le bouton est nommé', () => {
    const page = n('Page', {}, [n('Bouton', { libelle: 'Commander', versPage: '' }), n('Bouton', { libelle: 'Voir', versPage: 'page-x' })]);
    const r = retirerDestinationsVides(page);
    expect(r.sansDestination).toEqual(['Commander']);
    expect('versPage' in (r.page.enfants?.[0]?.proprietes ?? {})).toBe(false);
    expect(r.page.enfants?.[1]?.proprietes['versPage']).toBe('page-x');
  });
  it('un versPage VIDE est relié à la page dont le titre répond au libellé, si elle est SEULE ; sinon il est retiré', () => {
    const autres = [
      { id: 'n2', titre: 'Accueil' },
      { id: 'page-commande', titre: 'Commande' },
      { id: 'page-contact', titre: 'Contact' },
    ];
    const page = n('Page', {}, [
      n('Bouton', { libelle: 'Commander', versPage: '' }),
      n('Bouton', { libelle: 'Retour à l’accueil', versPage: '' }),
      n('Bouton', { libelle: 'Payer', versPage: '' }),
      n('Bouton', { libelle: 'Envoyer' }),
    ]);
    const r = retirerDestinationsVides(page, autres);
    expect(r.page.enfants?.map((e) => e.proprietes['versPage'])).toEqual(['page-commande', 'n2', undefined, undefined]);
    expect(r.deduites).toEqual(['« Commander » → Commande', '« Retour à l’accueil » → Accueil']);
    expect(r.sansDestination).toEqual(['Payer']);
    // Deux pages répondent (« Commande » et « Commandes passées ») : le code ne choisit pas.
    const deux = retirerDestinationsVides(n('Page', {}, [n('Bouton', { libelle: 'Commander', versPage: '' })]), [...autres, { id: 'p-h', titre: 'Commandes passées' }]);
    expect(deux.sansDestination).toEqual(['Commander']);
    expect(deux.deduites).toEqual([]);
  });
});

describe('proposer_plan', () => {
  it('un bon plan est GARDÉ (pour construire) et rien n’est construit ; le modèle doit attendre l’accord', async () => {
    const r = await outilProposerPlan().executer({ pages: PLAN }, contexte(depart(), null));
    expect(r.plan).toEqual(PLAN);
    expect(r.document).toBeUndefined();
    expect(r.texte).toMatch(/^FAIT : plan de 3 page\(s\) : Accueil, Catalogue, Contact\.\n1\. Accueil \(\/\) : Le titre/);
    expect(r.texte).toMatch(/N'appelle PAS construire_application avant son accord\.$/);
  });
  it('une page existante AVEC du contenu sera remplacée : c’est dit', async () => {
    const r = await outilProposerPlan().executer({ pages: PLAN }, contexte(depart([n('Texte', { contenu: 'mon travail', x: 0, y: 0 })]), null));
    expect(r.texte).toContain('Attention : la page « Accueil » existe déjà avec du contenu, qui sera REMPLACÉ.');
  });
  it('un plan faux est refusé, avec les raisons ; le plan d’avant reste', async () => {
    const r = await outilProposerPlan().executer({ pages: [{ titre: 'A', chemin: '/a', contenu: 'x' }, { titre: 'B', chemin: '/b', contenu: 'x' }] }, contexte(depart(), null));
    expect(r.plan).toBeUndefined();
    expect(r.texte).toMatch(/^ERREUR : plan refusé :\n- aucune page n’a le chemin « \/ »/);
  });
  it('un « plan » d’UNE page est refusé : le modèle est renvoyé à modifier_document (recette réelle)', async () => {
    const r = await outilProposerPlan().executer({ pages: [{ titre: 'Accueil', chemin: '/', contenu: 'Un titre et un bouton « Commander ».' }] }, contexte(depart(), null));
    expect(r.plan).toBeUndefined();
    expect(r.action.succes).toBe(false);
    expect(r.texte).toBe('ERREUR : plan refusé :\n- un plan sert à construire PLUSIEURS pages ; pour une seule page, appelle modifier_document (sans plan, sans attendre d’accord)');
  });
});

describe('construire_application : la boucle est dans le CODE', () => {
  it('une page après l’autre ; l’application entière est VALIDE ; les liens entre pages marchent ; une seule modification', async () => {
    const agent = agentDouble();
    const r = await outilConstruireApplication(catalogue, agent).executer({}, contexte(depart()));
    expect(agent).toHaveBeenCalledTimes(3);
    expect(r.texte).toMatch(/^FAIT : 3 page\(s\) construite\(s\) sur 3\.\nConstruites :\n- 1\. Accueil \(2 éléments\)\n- 2\. Catalogue \(7 éléments, 1 image\(s\) d’exemple à remplacer par l’auteur, lien\(s\) déduit\(s\) du libellé : « Nous contacter » → Contact, bouton\(s\) sans page de destination : « Commander »\)\n- 3\. Contact \(1 éléments\)$/);
    const doc = r.document as DocumentImbrique;
    expect(depuisImbrique(doc, catalogue).succes).toBe(true);
    expect(pages(doc).map((p) => `${p.id} ${String(p.proprietes['chemin'])} ${textes(p).join('|')}`)).toEqual(['n2 / Page Accueil|Voir le catalogue', 'page-catalogue /catalogue Page Catalogue|Commander|P2|Nous contacter', 'page-contact /contact Page Contact']);
    expect(pages(doc)[0]?.enfants?.[1]?.proprietes['versPage']).toBe('page-catalogue');
    // L'adresse d'image inventée par le modèle ne reste pas : l'image d'exemple de l'éditeur la remplace.
    expect(pages(doc)[1]?.enfants?.[1]?.proprietes['source']).toBe(IMAGE_PAR_DEFAUT);
    // La fiche égarée a rejoint la Grille.
    expect(pages(doc)[1]?.enfants?.map((e) => e.composant)).toEqual(['Titre', 'Image', 'Grille', 'Bouton']);
    expect(pages(doc)[1]?.enfants?.[3]?.proprietes['versPage']).toBe('page-contact');
    expect(pages(doc)[1]?.enfants?.[2]?.enfants?.map((e) => e.proprietes['titre'])).toEqual(['P1', 'P2']);
    // L'instruction de chaque page : ses textes, et les ids des AUTRES pages pour les liens.
    expect(agent.mock.calls[0]?.[0].instruction).toBe(
      'Remplis la page « Accueil » (id "n2", chemin "/") : Le titre « Wax Awa » et un bouton « Voir le catalogue » qui mène au catalogue.\nGarde les textes EXACTS. Ne mets rien dans les AUTRES pages : elles sont construites à part.\nSeulement si CETTE page montre des fiches répétées (des produits, des personnes…) : UNE Carte par fiche, avec ses éléments dedans ; TOUTES les Cartes dans la Grille.\nUne photo sans adresse donnée : "source": "IMAGE".\nUn bouton ou un lien vers une autre page écrit son id dans "versPage" : « Catalogue » → "page-catalogue", « Contact » → "page-contact".',
    );
    expect(r.action).toMatchObject({ outil: NOM_CONSTRUIRE, succes: true, instruction: 'construire l’application (3 pages)', tours: 3, erreurs: [] });
  });

  it('une page ratée n’empêche pas les autres ; elle est signalée, et se reconstruit SEULE ensuite', async () => {
    const r = await outilConstruireApplication(catalogue, agentDouble({ rate: 'Catalogue' })).executer({}, contexte(depart()));
    expect(r.texte).toContain('FAIT : 2 page(s) construite(s) sur 3, 1 ratée(s).');
    expect(r.texte).toContain('- 2. Catalogue : le modèle a rendu un document invalide 3 fois');
    expect(r.action.erreurs).toEqual(['2. Catalogue : le modèle a rendu un document invalide 3 fois']);
    const doc = r.document as DocumentImbrique;
    expect(pages(doc).map((p) => (p.enfants ?? []).length)).toEqual([2, 0, 1]); // la page ratée existe, vide
    const agent = agentDouble();
    const r2 = await outilConstruireApplication(catalogue, agent).executer({ pages: [2] }, contexte(doc));
    expect(agent).toHaveBeenCalledTimes(1);
    expect(pages(r2.document as DocumentImbrique).map((p) => textes(p).join('|'))).toEqual(['Page Accueil|Voir le catalogue', 'Page Catalogue|Commander|P2|Nous contacter', 'Page Contact']);
  });

  it('le NOYAU juge l’application entière : une page qui mène vers une page inexistante est refusée, le reste est gardé', async () => {
    const r = await outilConstruireApplication(catalogue, agentDouble({ lienCasse: true })).executer({}, contexte(depart()));
    expect(r.texte).toContain('2 page(s) construite(s) sur 3, 1 ratée(s).');
    expect(r.action.erreurs[0]).toMatch(/^1\. Accueil : refusée par le noyau \(/);
    expect(depuisImbrique(r.document, catalogue).succes).toBe(true);
  });

  it('sans plan, ou une page hors du plan : une erreur lisible, rien n’est fait', async () => {
    const agent = agentDouble();
    expect((await outilConstruireApplication(catalogue, agent).executer({}, contexte(depart(), null))).texte).toMatch(/^ERREUR : aucun plan : appelle d’abord proposer_plan/);
    expect((await outilConstruireApplication(catalogue, agent).executer({ pages: [4] }, contexte(depart()))).texte).toBe('ERREUR : page(s) 4 absente(s) du plan (pages 1 à 3).');
    expect(agent).not.toHaveBeenCalled();
  });

  it('la PROGRESSION est publiée pendant la construction, puis effacée ; « Arrêter » coupe entre deux pages', async () => {
    const progression = new Map<string, Progression>();
    const vues: (Progression | undefined)[] = [];
    const arret = new AbortController();
    const agent = agentDouble();
    const executer = async (d: Demande) => {
      vues.push(progression.get('f'));
      if (vues.length === 2) arret.abort(new Error('Demande arrêtée.'));
      return agent(d);
    };
    await expect(outilConstruireApplication(catalogue, executer, { progression }).executer({}, contexte(depart(), PLAN, { signal: arret.signal }))).rejects.toThrow('Demande arrêtée.');
    expect(vues).toEqual([
      { page: 1, total: 3, titre: 'Accueil', faites: 0 },
      { page: 2, total: 3, titre: 'Catalogue', faites: 1 },
    ]);
    expect(agent).toHaveBeenCalledTimes(2);
    expect(progression.size).toBe(0);
  });
});

describe('dans la conversation : proposer, accepter, construire, annuler', () => {
  const appel = (name: string, args: Record<string, unknown>, id: string) => ({ name, args, id, type: 'tool_call' as const });
  function modeleEcrit(reponses: AIMessage[]) {
    let i = 0;
    const appeler: AppelerModele = async () => {
      const r = reponses[Math.min(i++, reponses.length - 1)] as AIMessage;
      return new AIMessage({ content: r.content, tool_calls: r.tool_calls ?? [] });
    };
    return appeler;
  }

  it('le plan est gardé d’un message à l’autre ; « construis » le suit ; « annule » défait TOUTE la construction', async () => {
    const appeler = modeleEcrit([
      new AIMessage({ content: '', tool_calls: [appel(NOM_PROPOSER_PLAN, { pages: PLAN }, 'p1')] }),
      new AIMessage('Voici le plan : 3 pages. Je le construis ?'),
      new AIMessage({ content: '', tool_calls: [appel(NOM_CONSTRUIRE, {}, 'c1')] }),
      new AIMessage('C’est construit.'),
      new AIMessage({ content: '', tool_calls: [appel(NOM_ANNULER, {}, 'a1')] }),
      new AIMessage('Annulé.'),
    ]);
    const conv = creerConversation({ appelerModele: appeler, outils: [outilProposerPlan(), outilConstruireApplication(catalogue, agentDouble()), outilAnnuler(catalogue)] });
    const r1 = await converser(conv, { fil: 'f', message: 'Propose les pages.', document: depart() });
    expect(r1).toMatchObject({ modifie: false, actions: [{ outil: NOM_PROPOSER_PLAN, succes: true }] });
    const r2 = await converser(conv, { fil: 'f', message: 'Oui, construis.', document: r1.document });
    expect(r2.modifie).toBe(true);
    expect(pages(r2.document)).toHaveLength(3);
    const r3 = await converser(conv, { fil: 'f', message: 'Annule.', document: r2.document });
    expect(r3.document).toEqual(depart());
  });

  it('GET /conversations/:fil/progression : null quand rien n’est en cours', async () => {
    const app = creerApp(lireConfig({}), new Modele(fauxOllama().client, 'm', 32768), { appelerModele: async () => new AIMessage('') });
    expect(await (await app.request('/conversations/f/progression')).json()).toEqual({ succes: true, progression: null });
  });
});
