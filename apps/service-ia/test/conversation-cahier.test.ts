// Phase 24, étape 3 : le cahier des charges dans la conversation, et la route POST /cahier.
// Sans GPU : le « modèle » rend des réponses écrites d'avance ; le modèle de vision est une doublure.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { AIMessage, SystemMessage, ToolMessage } from '@langchain/core/messages';
import type { BaseMessage } from '@langchain/core/messages';
import type { DocumentImbrique, NoeudImbrique } from '@plateforme/format-imbrique';
import { z } from 'zod';
import { creerApp } from '../src/app';
import type { LireImageTexte } from '../src/cahier';
import { lireConfig } from '../src/config';
import { CAHIER_DIRECT_JETONS, PARTIE_JETONS, cahierPourLeFil, converser, creerConversation, lireFil, sectionCahier } from '../src/conversation';
import type { AppelerModele } from '../src/conversation';
import { Modele } from '../src/modele';
import { NOM_CHERCHER_CAHIER, NOM_LIRE_CAHIER, NOM_MODIFIER, RESULTATS_MAX, outilChercherCahier, outilLireCahier } from '../src/outils-graphe';
import type { OutilPivot } from '../src/outils-graphe';
import { fauxOllama } from './outils';

const doc = (enfants: NoeudImbrique[] = []): DocumentImbrique => ({
  format: 'pivot-imbrique',
  versionMetamodele: 3,
  racine: { composant: 'Application', proprietes: { nom: 'Wax Awa' }, enfants: [{ composant: 'Page', proprietes: { titre: 'Accueil', chemin: '/' }, enfants }] },
});
const CAHIER_COURT = readFileSync(resolve(import.meta.dirname, 'cahiers', 'wax-awa.md'), 'utf8');
/** Un cahier LONG : le court, puis des annexes (tarifs) ; le prix cherché est loin dans le texte. */
const annexe = (lettre: string, famille: string) =>
  `## Annexe ${lettre} ${famille}\n\n${Array.from({ length: 150 }, (_, i) => `| ${famille} n° ${i + 1} | coton | ${(5000 + i * 250).toLocaleString('fr-FR')} FCFA |`).join('\n')}`;
const CAHIER_LONG = [CAHIER_COURT, annexe('A', 'Pagne Kente'), annexe('B', 'Bazin riche'), annexe('C', 'Wax hollandais'), annexe('D', 'Lin brodé'), '## Annexe E Prix spécial\n\nLe « Kente Royal » coûte 18 750 FCFA.'].join('\n\n');

const appel = (nom: string, args: Record<string, unknown>, id: string) => ({ name: nom, args, id, type: 'tool_call' as const });

/** Un « modèle » écrit d'avance qui garde, pour chaque appel, les messages et les NOMS des outils reçus. */
function modeleEcrit(reponses: AIMessage[]) {
  const recus: { messages: BaseMessage[]; outils: string[] }[] = [];
  const appeler: AppelerModele = async (messages, outils) => {
    recus.push({ messages: [...messages], outils: outils.map((o) => o.nom) });
    const r = reponses[Math.min(recus.length - 1, reponses.length - 1)] as AIMessage;
    return new AIMessage({ content: r.content, tool_calls: r.tool_calls ?? [] });
  };
  return { appeler, recus };
}
const systeme = (m: BaseMessage[] | undefined) => String((m?.[0] as SystemMessage | undefined)?.content ?? '');

/** Un outil « modifier » qui ne fait que réussir (le test regarde seulement s'il a été APPELÉ). */
const outilModifier: OutilPivot = {
  nom: NOM_MODIFIER,
  description: 'test',
  schema: z.object({ instruction: z.string().min(1) }),
  async executer(p, ctx) {
    const { instruction } = p as { instruction: string };
    return { texte: `FAIT : ${instruction}`, document: ctx.document, action: { outil: NOM_MODIFIER, instruction, succes: true, resume: instruction, erreurs: [], tours: 1, dureeMs: 1, api: null, changements: [] } };
  },
};

describe('cahierPourLeFil : en entier, ou découpé', () => {
  it(`un cahier court (≤ ${CAHIER_DIRECT_JETONS} jetons) reste EN ENTIER ; un long est découpé en parties de ${PARTIE_JETONS} jetons au plus`, () => {
    expect(cahierPourLeFil('court.md', CAHIER_COURT).parties).toHaveLength(1);
    const long = cahierPourLeFil('long.md', CAHIER_LONG);
    expect(long.jetons).toBeGreaterThan(CAHIER_DIRECT_JETONS);
    expect(long.parties.length).toBeGreaterThan(2);
    // Sans numéro de section : « 3. Les pages demandées » faisait lire la PARTIE 3 (essai réel, étape 4).
    expect(sectionCahier(long)).toContain('- PARTIE 1 contient : « Cahier des charges — Boutique en ligne « Wax Awa » », « Contexte », « Objectifs », « Les pages demandées », « Exigences »');
    expect(sectionCahier(long)).not.toMatch(/« \d+\. /);
    expect(sectionCahier(long)).toMatch(/- PARTIE \d+ contient : « Annexe E Prix spécial »/);
    expect(sectionCahier(long)).not.toContain('18 750');
  });
});

describe('le cahier dans la conversation', () => {
  it('cahier COURT : son texte entier dans les consignes, à ce message ET aux suivants ; pas d’outil lire_cahier ; le fil garde son nom', async () => {
    const { appeler, recus } = modeleEcrit([new AIMessage('Quatre pages.')]);
    const conv = creerConversation({ appelerModele: appeler, outils: [outilModifier] });
    await converser(conv, { fil: 'f', message: 'Que demande ce cahier ?', document: doc(), cahier: { nom: 'wax-awa.md', texte: CAHIER_COURT } });
    await converser(conv, { fil: 'f', message: 'Et le contact ?', document: doc() });
    for (const r of recus) {
      expect(systeme(r.messages)).toContain('Marché HLM, Dakar');
      expect(systeme(r.messages)).toContain('« wax-awa.md »');
      expect(r.outils).toEqual([NOM_MODIFIER]);
    }
    expect(await lireFil(conv, 'f')).toEqual([
      { role: 'auteur', texte: 'Que demande ce cahier ?', cahier: 'wax-awa.md' },
      { role: 'assistant', texte: 'Quatre pages.', outils: [] },
      { role: 'auteur', texte: 'Et le contact ?' },
      { role: 'assistant', texte: 'Quatre pages.', outils: [] },
    ]);
  });

  it('cahier LONG : le sommaire seulement ; le modèle LIT une partie avec lire_cahier, puis répond', async () => {
    const decoupe = cahierPourLeFil('long.md', CAHIER_LONG);
    const derniere = decoupe.parties.length;
    const { appeler, recus } = modeleEcrit([new AIMessage({ content: '', tool_calls: [appel(NOM_LIRE_CAHIER, { partie: derniere }, 'l1')] }), new AIMessage('Il coûte 18 750 FCFA.')]);
    const conv = creerConversation({ appelerModele: appeler, outils: [outilModifier] });
    const r = await converser(conv, { fil: 'f', message: 'Combien coûte le Kente Royal ?', document: doc(), cahier: { nom: 'long.md', texte: CAHIER_LONG } });
    expect(systeme(recus[0]?.messages)).toMatch(/il est en \d+ parties/);
    expect(systeme(recus[0]?.messages)).not.toContain('Marché HLM');
    expect(recus[0]?.outils).toEqual([NOM_MODIFIER, NOM_CHERCHER_CAHIER, NOM_LIRE_CAHIER]);
    const lu = recus[1]?.messages.find((m) => m instanceof ToolMessage);
    expect(String(lu?.content)).toMatch(new RegExp(`^FAIT : partie ${derniere}/${derniere} lue \\(« Annexe E Prix spécial »\\)\\.`));
    expect(String(lu?.content)).toContain('Le « Kente Royal » coûte 18 750 FCFA.');
    // Lire n'est pas modifier : l'application n'a pas changé.
    expect(r).toMatchObject({ reponse: 'Il coûte 18 750 FCFA.', modifie: false, actions: [{ outil: NOM_LIRE_CAHIER, succes: true }] });
    expect(await lireFil(conv, 'f')).toMatchObject([{ role: 'auteur' }, { role: 'assistant', outils: [{ outil: NOM_LIRE_CAHIER, succes: true, resume: `partie ${derniere}/${derniere} lue (« Annexe E Prix spécial »).` }] }]);
  });

  it('une partie lue à un message PRÉCÉDENT ne garde que sa première ligne (le contexte ne se remplit pas)', async () => {
    const { appeler, recus } = modeleEcrit([new AIMessage({ content: '', tool_calls: [appel(NOM_LIRE_CAHIER, { partie: 1 }, 'l1')] }), new AIMessage('Lu.'), new AIMessage('Autre chose.')]);
    const conv = creerConversation({ appelerModele: appeler, outils: [outilModifier] });
    await converser(conv, { fil: 'f', message: 'Lis le début.', document: doc(), cahier: { nom: 'long.md', texte: CAHIER_LONG } });
    await converser(conv, { fil: 'f', message: 'Merci.', document: doc() });
    const pendant = recus[1]?.messages.find((m) => m instanceof ToolMessage);
    const apres = recus[2]?.messages.find((m) => m instanceof ToolMessage);
    expect(String(pendant?.content)).toContain('Marché HLM');
    expect(String(apres?.content)).toMatch(/^FAIT : partie 1\/\d+ lue .*\(texte retiré de l’historique : relis ou cherche de nouveau si besoin\)$/);
    expect(String(apres?.content)).not.toContain('Marché HLM');
  });

  it('un nombre tiré du CAHIER (horaires, prix) n’est pas « inventé » : l’instruction passe', async () => {
    const { appeler } = modeleEcrit([new AIMessage({ content: '', tool_calls: [appel(NOM_MODIFIER, { instruction: 'Ajoute le prix « 18 750 FCFA » sous le Kente Royal.' }, 'm1')] }), new AIMessage('Fait.')]);
    const conv = creerConversation({ appelerModele: appeler, outils: [outilModifier] });
    const r = await converser(conv, { fil: 'f', message: 'Mets le prix du Kente Royal.', document: doc(), cahier: { nom: 'long.md', texte: CAHIER_LONG } });
    expect(r.actions).toMatchObject([{ outil: NOM_MODIFIER, succes: true }]);
  });

  it('chercher_dans_cahier : la ligne qui contient le PLUS de mots cherchés d’abord, avec sa partie et sa section (accents et casse ignorés)', async () => {
    const cahier = cahierPourLeFil('long.md', CAHIER_LONG);
    const r = await outilChercherCahier().executer({ texte: 'prix du KENTE royal' }, { document: doc(), fil: 'f', historique: [], cahier });
    const lignes = r.texte.split('\n');
    expect(lignes[0]).toMatch(/^FAIT : \d+ ligne\(s\) trouvée\(s\) pour « prix du KENTE royal »\.$/);
    expect(lignes[1]).toBe(`- partie ${cahier.parties.length}, « Annexe E Prix spécial » : Le « Kente Royal » coûte 18 750 FCFA.`);
    expect(lignes.filter((l) => l.startsWith('- partie'))).toHaveLength(RESULTATS_MAX);
    expect(r.texte).toMatch(/autres lignes ; lis la partie avec lire_cahier pour tout voir/);
    const accents = await outilChercherCahier().executer({ texte: 'marche hlm' }, { document: doc(), fil: 'f', historique: [], cahier });
    expect(accents.texte).toContain('- partie 1, « 3. Les pages demandées » : 4. **Contact** : l\'adresse (Marché HLM, Dakar)');
  });

  it('chercher_dans_cahier : rien trouvé → le dire (le cahier ne le dit pas) ; aucun mot utile → erreur', async () => {
    const cahier = cahierPourLeFil('long.md', CAHIER_LONG);
    const contexte = { document: doc(), fil: 'f', historique: [], cahier };
    expect((await outilChercherCahier().executer({ texte: 'numéro de téléphone fixe' }, contexte)).texte).not.toMatch(/^ERREUR/);
    expect((await outilChercherCahier().executer({ texte: 'zzz inexistant' }, contexte)).texte).toMatch(/^FAIT : rien trouvé pour « zzz inexistant »\.\nAucune ligne du cahier ne contient ces mots/);
    expect((await outilChercherCahier().executer({ texte: 'le de la' }, contexte)).texte).toMatch(/^ERREUR : aucun mot à chercher/);
  });

  it('le modèle CHERCHE puis répond : l’application ne change pas', async () => {
    const { appeler, recus } = modeleEcrit([new AIMessage({ content: '', tool_calls: [appel(NOM_CHERCHER_CAHIER, { texte: 'Kente Royal' }, 'c1')] }), new AIMessage('18 750 FCFA.')]);
    const conv = creerConversation({ appelerModele: appeler, outils: [outilModifier] });
    const r = await converser(conv, { fil: 'f', message: 'Prix du Kente Royal ?', document: doc(), cahier: { nom: 'long.md', texte: CAHIER_LONG } });
    expect(String(recus[1]?.messages.find((m) => m instanceof ToolMessage)?.content)).toContain('Le « Kente Royal » coûte 18 750 FCFA.');
    expect(r).toMatchObject({ modifie: false, actions: [{ outil: NOM_CHERCHER_CAHIER, succes: true }] });
  });

  it('lire_cahier sans cahier, ou une partie qui n’existe pas : une erreur lisible', async () => {
    const outil = outilLireCahier();
    const contexte = { document: doc(), fil: 'f', historique: [] };
    expect((await outil.executer({ partie: 1 }, contexte)).texte).toMatch(/^ERREUR : aucun cahier des charges/);
    const cahier = cahierPourLeFil('long.md', CAHIER_LONG);
    expect((await outil.executer({ partie: 99 }, { ...contexte, cahier })).texte).toBe(`ERREUR : la partie 99 n’existe pas (parties 1 à ${cahier.parties.length}).`);
  });
});

describe('POST /cahier', () => {
  const config = lireConfig({});
  const base64 = (nom: string) => readFileSync(resolve(import.meta.dirname, 'cahiers', nom)).toString('base64');
  const app = (lire: LireImageTexte = async () => 'Texte du scan.', options: Parameters<typeof creerApp>[2] = {}) =>
    creerApp(config, new Modele(fauxOllama().client, 'm', 32768), { appelerModele: async () => new AIMessage(''), lireImageTexte: lire, ...options });
  const poster = (a: ReturnType<typeof app>, corps: unknown) => a.request('/cahier', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: typeof corps === 'string' ? corps : JSON.stringify(corps) });

  it('200 : un Word (.docx) → son texte, ses pages, ses jetons, son nombre de parties', async () => {
    const r = await poster(app(), { nom: 'wax-awa.docx', contenu: base64('wax-awa.docx') });
    expect(r.status).toBe(200);
    const corps = (await r.json()) as { cahier: { texte: string } };
    expect(corps).toMatchObject({ succes: true, cahier: { nom: 'wax-awa.docx', sorte: 'word', pages: [{ numero: 1, lecture: 'texte' }], parties: 1, avertissements: [] } });
    expect(corps.cahier.texte).toContain('## 3. Les pages demandées');
  });

  it('200 : un scan (PDF sans texte, avec « data:…;base64, ») → lu par le modèle de vision', async () => {
    const lire = vi.fn<LireImageTexte>(async () => 'Cahier des charges recopié.');
    const r = await poster(app(lire), { nom: 'scan.pdf', contenu: `data:application/pdf;base64,${base64('wax-awa-scan.pdf')}` });
    expect(await r.json()).toMatchObject({ succes: true, cahier: { sorte: 'pdf', texte: 'Cahier des charges recopié.', pages: [{ lecture: 'modele' }] } });
    expect(lire).toHaveBeenCalledTimes(1);
  });

  it('400 : pas du JSON, nom absent, pas du base64, fichier refusé (avec la raison)', async () => {
    const a = app();
    expect((await poster(a, '{pas du json')).status).toBe(400);
    expect(await (await poster(a, { contenu: base64('wax-awa.md') })).json()).toMatchObject({ erreurs: [expect.stringMatching(/^nom :/)] });
    expect(await (await poster(a, { nom: 'x', contenu: 'pas du base64 !' })).json()).toMatchObject({ erreurs: ['Le fichier doit être envoyé en base64.'] });
    const odt = await poster(a, { nom: 'wax-awa.odt', contenu: base64('wax-awa.odt') });
    expect(odt.status).toBe(400);
    expect(await odt.json()).toMatchObject({ erreurs: [expect.stringMatching(/OpenDocument/)] });
  });

  it('413 : un fichier de plus de 15 Mo est refusé AVANT d’être lu', async () => {
    const lire = vi.fn<LireImageTexte>();
    const r = await poster(app(lire), { nom: 'gros.pdf', contenu: 'A'.repeat(21 * 1024 * 1024) });
    expect(r.status).toBe(413);
    expect(await r.json()).toEqual({ succes: false, erreurs: ['Fichier trop lourd (15 Mo au plus).'] });
  });

  it('503 : le modèle de vision ne répond pas pendant un scan', async () => {
    const r = await poster(app(async () => { throw new Error('fetch failed'); }), { nom: 'scan.jpg', contenu: base64('wax-awa-scan.jpg') });
    expect(r.status).toBe(503);
    expect(await r.json()).toMatchObject({ erreurs: [expect.stringContaining('fetch failed')] });
  });

  it('avec les comptes : 401 sans session (on ne lit pas de fichier pour un inconnu)', async () => {
    const lire = vi.fn<LireImageTexte>();
    const acces = { comptes: { lireSession: async () => null }, fils: {} as never };
    const r = await poster(app(lire, { acces }), { nom: 'scan.jpg', contenu: base64('wax-awa-scan.jpg') });
    expect(r.status).toBe(401);
    expect(lire).not.toHaveBeenCalled();
  });

  it('POST /conversation accepte le cahier rendu, et refuse un cahier vide', async () => {
    const { appeler, recus } = modeleEcrit([new AIMessage('Quatre pages.')]);
    const a = creerApp(config, new Modele(fauxOllama().client, 'm', 32768), { appelerModele: appeler });
    const envoyer = (corps: unknown) => a.request('/conversation', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps) });
    expect((await envoyer({ message: 'Lis-le.', document: doc(), cahier: { nom: 'wax-awa.md', texte: CAHIER_COURT } })).status).toBe(200);
    expect(systeme(recus[0]?.messages)).toContain('Marché HLM, Dakar');
    expect(await (await envoyer({ message: 'Lis-le.', document: doc(), cahier: { nom: 'x', texte: '  ' } })).json()).toMatchObject({ erreurs: ['cahier.texte : cahier vide'] });
  });
});
