// Phase 24 bis, étape 4 : la conversation AVEC COMPTES — session obligatoire, fils par
// utilisateur ; et (sur le vrai PostgreSQL, si PIVOT_PG_TEST_URL est donnée) un fil qui survit au
// redémarrage du service, annulation comprise.
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AIMessage } from '@langchain/core/messages';
import type { BaseMessage } from '@langchain/core/messages';
import { MemorySaver } from '@langchain/langgraph';
import pg from 'pg';
import { COUT_ESSAI, basePostgres, creerComptes, creerFils, migrer } from '@plateforme/base-de-donnees';
import type { Base } from '@plateforme/base-de-donnees';
import { baseMemoire } from '@plateforme/base-de-donnees/memoire';
import type { DocumentImbrique, NoeudImbrique } from '@plateforme/format-imbrique';
import { COOKIE_SESSION, creerApp } from '../src/app';
import type { OptionsApp } from '../src/app';
import { lireConfig } from '../src/config';
import type { AppelerModele } from '../src/conversation';
import { SCHEMA_LANGGRAPH, memoirePostgres } from '../src/memoire-postgres';
import { Modele } from '../src/modele';
import { NOM_ANNULER, NOM_MODIFIER } from '../src/outils-graphe';
import { fauxOllama } from './outils';

const doc = (enfants: NoeudImbrique[]): DocumentImbrique => ({
  format: 'pivot-imbrique',
  versionMetamodele: 3,
  racine: { composant: 'Application', proprietes: { nom: 'Wax Awa' }, enfants: [{ composant: 'Page', proprietes: { titre: 'Accueil', chemin: '/' }, enfants }] },
});
const vide = doc([]);
const avecTexte = doc([{ composant: 'Texte', proprietes: { contenu: 'Bienvenue chez Wax Awa' } }]);

/** Un « modèle » de conversation qui rend des réponses écrites d'avance, et garde ce qu'il a reçu. */
function modeleEcrit(reponses: AIMessage[]) {
  const recus: BaseMessage[][] = [];
  const appeler: AppelerModele = async (messages) => {
    recus.push([...messages]);
    const r = reponses[Math.min(recus.length - 1, reponses.length - 1)] as AIMessage;
    return new AIMessage({ content: r.content, tool_calls: r.tool_calls ?? [] });
  };
  return { appeler, recus };
}
const modifier = (instruction: string) => new AIMessage({ content: '', tool_calls: [{ name: NOM_MODIFIER, args: { instruction }, id: 'm1', type: 'tool_call' }] });
const annuler = () => new AIMessage({ content: '', tool_calls: [{ name: NOM_ANNULER, args: {}, id: 'a1', type: 'tool_call' }] });

function appAvec(options: OptionsApp & { reponses: AIMessage[] }) {
  const { appeler, recus } = modeleEcrit(options.reponses);
  // La boucle de /agent (outil « modifier ») répond avec fauxOllama : le document avecTexte.
  const modele = new Modele(fauxOllama({ contenu: JSON.stringify({ resume: 'Texte ajouté.', document: avecTexte }) }).client, 'm', 32768);
  const app = creerApp(lireConfig({}), modele, { ...options, appelerModele: appeler, recuperer: async () => { throw new Error('pas de réseau en test'); } });
  return { app, recus };
}
const poster = (app: ReturnType<typeof creerApp>, corps: unknown, jeton?: string) =>
  app.request('/conversation', { method: 'POST', headers: { 'Content-Type': 'application/json', ...(jeton ? { Cookie: `${COOKIE_SESSION}=${jeton}` } : {}) }, body: JSON.stringify(corps) });
const appeler = (app: ReturnType<typeof creerApp>, methode: string, chemin: string, jeton?: string) =>
  app.request(chemin, { method: methode, headers: jeton ? { Cookie: `${COOKIE_SESSION}=${jeton}` } : {} });

describe('conversation avec comptes (PGlite, mémoire vive)', () => {
  let base: Base;
  let awa: { id: string; jeton: string };
  let moussa: { id: string; jeton: string };
  let acces: NonNullable<OptionsApp['acces']>;
  beforeAll(async () => {
    base = await baseMemoire();
    await migrer(base);
  });
  afterAll(() => base.fermer());
  beforeEach(async () => {
    await base.executer('TRUNCATE utilisateurs CASCADE');
    const comptes = creerComptes(base, { cout: COUT_ESSAI });
    const compte = async (courriel: string) => {
      const r = await comptes.inscrire({ courriel, nom: courriel, motDePasse: 'mot-de-passe-1' });
      if (!r.ok) throw new Error(r.raison);
      return { id: r.utilisateur.id, jeton: (await comptes.ouvrirSession(r.utilisateur.id)).jeton };
    };
    awa = await compte('awa@x.sn');
    moussa = await compte('moussa@x.sn');
    acces = { comptes, fils: creerFils(base) };
  });

  it('sans session : 401, et rien n’est demandé au modèle', async () => {
    const { app, recus } = appAvec({ acces, reponses: [new AIMessage('Bonjour.')] });
    const r = await poster(app, { message: 'Bonjour', document: vide });
    expect(r.status).toBe(401);
    expect(await r.json()).toEqual({ succes: false, erreurs: ['Non connecté.'] });
    expect((await poster(app, { message: 'Bonjour', document: vide }, 'jeton-invente')).status).toBe(401);
    expect(recus).toHaveLength(0);
  });

  it('connectée : un fil est ouvert À SON NOM, avec pour titre le début du message', async () => {
    const { app } = appAvec({ acces, reponses: [new AIMessage('Bonjour !')] });
    const r = (await (await poster(app, { message: 'Crée la page d’accueil de Wax Awa', document: vide }, awa.jeton)).json()) as { fil: string };
    const fils = (await (await appeler(app, 'GET', '/conversations', awa.jeton)).json()) as { fils: { id: string; titre: string }[] };
    expect(fils.fils).toEqual([expect.objectContaining({ id: r.fil, titre: 'Crée la page d’accueil de Wax Awa' })]);
    expect(await (await appeler(app, 'GET', '/conversations', moussa.jeton)).json()).toEqual({ succes: true, fils: [] });
  });

  it('ISOLATION : Moussa ne peut pas écrire dans le fil d’Awa (404) — et le modèle n’a rien reçu de lui', async () => {
    const { app, recus } = appAvec({ acces, reponses: [new AIMessage('Bonjour Awa.')] });
    await poster(app, { fil: 'fil-awa', message: 'Mon secret : 1234', document: vide }, awa.jeton);
    const r = await poster(app, { fil: 'fil-awa', message: 'Que dit le fil ?', document: vide }, moussa.jeton);
    expect(r.status).toBe(404);
    expect(await r.json()).toEqual({ succes: false, erreurs: ['Fil de conversation introuvable.'] });
    expect(recus).toHaveLength(1);
    expect((await appeler(app, 'DELETE', '/conversations/fil-awa', moussa.jeton)).status).toBe(404);
  });

  it('le même fil, deux messages : le modèle voit le premier en répondant au second', async () => {
    const { app, recus } = appAvec({ acces, reponses: [new AIMessage('Noté.')] });
    await poster(app, { fil: 'f1', message: 'Je vends des pagnes.', document: vide }, awa.jeton);
    await poster(app, { fil: 'f1', message: 'Que vends-je ?', document: vide }, awa.jeton);
    expect(recus[1]!.map((m) => m.content)).toEqual(expect.arrayContaining(['Je vends des pagnes.', 'Noté.', 'Que vends-je ?']));
  });

  it('supprimer un fil efface aussi son CONTENU : le même identifiant repart de zéro', async () => {
    const memoire = new MemorySaver();
    const { app, recus } = appAvec({ acces, memoire, reponses: [new AIMessage('Noté.')] });
    await poster(app, { fil: 'f1', message: 'Je vends des pagnes.', document: vide }, awa.jeton);
    expect((await appeler(app, 'DELETE', '/conversations/f1', awa.jeton)).status).toBe(200);
    expect(await memoire.getTuple({ configurable: { thread_id: 'f1' } })).toBeUndefined();
    await poster(app, { fil: 'f1', message: 'Que vends-je ?', document: vide }, awa.jeton);
    expect(recus[1]!.map((m) => m.content)).not.toContain('Je vends des pagnes.');
  });

  it('un fil rattaché à MON application ; la liste filtrée par application', async () => {
    const [app1] = await base.requete<{ id: string }>("INSERT INTO applications (utilisateur_id, nom, document) VALUES ($1, 'Wax', '{}') RETURNING id", [awa.id]);
    const { app } = appAvec({ acces, reponses: [new AIMessage('Oui.')] });
    await poster(app, { fil: 'f-app', application: app1!.id, message: 'Bonjour', document: vide }, awa.jeton);
    await poster(app, { fil: 'f-libre', message: 'Bonjour', document: vide }, awa.jeton);
    const r = (await (await appeler(app, 'GET', `/conversations?application=${app1!.id}`, awa.jeton)).json()) as { fils: { id: string }[] };
    expect(r.fils.map((f) => f.id)).toEqual(['f-app']);
  });

  it('RELIRE mon fil (phase 24, étape 2) : mes messages, les réponses, les outils appelés ; celui d’Awa est introuvable pour Moussa', async () => {
    const { app } = appAvec({ acces, reponses: [modifier('Ajoute « Bienvenue chez Wax Awa ».'), new AIMessage('C’est ajouté.')] });
    await poster(app, { fil: 'fil-awa', message: 'Ajoute un texte de bienvenue.', document: vide }, awa.jeton);
    const r = await appeler(app, 'GET', '/conversations/fil-awa', awa.jeton);
    expect(r.status).toBe(200);
    const corps = (await r.json()) as { fil: { id: string; titre: string }; messages: unknown[] };
    expect(corps.fil).toMatchObject({ id: 'fil-awa', titre: 'Ajoute un texte de bienvenue.' });
    expect(corps.messages).toEqual([
      { role: 'auteur', texte: 'Ajoute un texte de bienvenue.' },
      { role: 'assistant', texte: 'C’est ajouté.', outils: [{ outil: NOM_MODIFIER, succes: true, resume: 'Texte ajouté.' }] },
    ]);
    for (const [jeton, statut] of [[moussa.jeton, 404], [undefined, 401]] as const) expect((await appeler(app, 'GET', '/conversations/fil-awa', jeton)).status).toBe(statut);
    expect((await appeler(app, 'GET', '/conversations/inconnu', awa.jeton)).status).toBe(404);
  });

  it('sans comptes (SANS_COMPTE=oui, tests, essais) : la conversation reste ouverte ; pas de liste des fils', async () => {
    const { app } = appAvec({ reponses: [new AIMessage('Bonjour.')] });
    expect((await poster(app, { message: 'Bonjour', document: vide })).status).toBe(200);
    expect((await appeler(app, 'GET', '/conversations')).status).toBe(404);
    // Relire un fil reste possible (il faut en connaître l'identifiant, comme pour y écrire).
    const fil = ((await (await poster(app, { fil: 'f-ouvert', message: 'Salut', document: vide })).json()) as { fil: string }).fil;
    expect(await (await appeler(app, 'GET', `/conversations/${fil}`)).json()).toMatchObject({ succes: true, messages: [{ role: 'auteur', texte: 'Salut' }, { role: 'assistant', texte: 'Bonjour.', outils: [] }] });
  });
});

// --- Sur le VRAI PostgreSQL : le fil survit au redémarrage du service ------------------------------

const URL_PG = process.env['PIVOT_PG_TEST_URL'];

describe.skipIf(URL_PG === undefined)('PostgresSaver : un fil survit au redémarrage (vrai PostgreSQL)', () => {
  const nom = `pivot_essai_${randomBytes(6).toString('hex')}`;
  const admin = async (sql: string) => {
    const c = new pg.Client({ connectionString: URL_PG });
    await c.connect();
    await c.query(sql);
    await c.end();
  };
  let adresse: string;
  beforeAll(async () => {
    await admin(`CREATE DATABASE ${nom}`);
    const u = new URL(URL_PG as string);
    u.pathname = `/${nom}`;
    adresse = u.href;
  });
  afterAll(() => admin(`DROP DATABASE ${nom}`));

  it('message 1 (modifier) ; service ARRÊTÉ puis relancé ; message 2 (annuler) : l’annulation retrouve le document d’avant', async () => {
    // --- Premier « démarrage » du service
    const base1 = basePostgres(adresse, { max: 2 });
    await migrer(base1);
    const comptes1 = creerComptes(base1, { cout: COUT_ESSAI });
    const r = await comptes1.inscrire({ courriel: 'awa@x.sn', nom: 'Awa', motDePasse: 'mot-de-passe-1' });
    if (!r.ok) throw new Error(r.raison);
    const { jeton } = await comptes1.ouvrirSession(r.utilisateur.id);
    const s1 = appAvec({ acces: { comptes: comptes1, fils: creerFils(base1) }, memoire: await memoirePostgres(base1.pool), reponses: [modifier('Ajoute « Bienvenue chez Wax Awa ».'), new AIMessage('C’est ajouté.')] });
    const r1 = (await (await poster(s1.app, { fil: 'fil-persistant', message: 'Mets un mot de bienvenue.', document: vide }, jeton)).json()) as { modifie: boolean; document: DocumentImbrique };
    expect(r1.modifie).toBe(true);
    await base1.fermer(); // le service s'arrête : plus rien en mémoire vive

    // --- Second « démarrage » : nouveau pool, nouveau PostgresSaver, nouvelle application Hono
    const base2 = basePostgres(adresse, { max: 2 });
    try {
      const s2 = appAvec({ acces: { comptes: creerComptes(base2, { cout: COUT_ESSAI }), fils: creerFils(base2) }, memoire: await memoirePostgres(base2.pool), reponses: [annuler(), new AIMessage('C’est annulé.')] });
      const reponse = await poster(s2.app, { fil: 'fil-persistant', message: 'Annule ça.', document: r1.document }, jeton);
      const r2 = (await reponse.json()) as { modifie: boolean; document: DocumentImbrique; actions: { outil: string; succes: boolean; erreurs: string[] }[] };
      // Le modèle a reçu l'historique d'AVANT le redémarrage…
      expect(s2.recus[0]!.map((m) => m.content)).toEqual(expect.arrayContaining(['Mets un mot de bienvenue.', 'C’est ajouté.', 'Annule ça.']));
      // …et l'annulation (déterministe) a retrouvé le document d'avant, gardé dans PostgreSQL.
      expect(r2.actions).toEqual([expect.objectContaining({ outil: NOM_ANNULER, succes: true, erreurs: [] })]);
      expect(r2.document).toEqual(vide);
      // Les tables de LangGraph sont dans leur schéma à part.
      const tables = await base2.requete<{ table_name: string }>('SELECT table_name FROM information_schema.tables WHERE table_schema = $1 ORDER BY table_name', [SCHEMA_LANGGRAPH]);
      expect(tables.map((t) => t.table_name)).toEqual(['checkpoint_blobs', 'checkpoint_migrations', 'checkpoint_writes', 'checkpoints']);
    } finally {
      await base2.fermer();
    }
  });

  it('phase 24, étape 3 : le CAHIER des charges déposé survit au redémarrage (texte dans les consignes, nom sur le message)', async () => {
    const base1 = basePostgres(adresse, { max: 2 });
    await migrer(base1);
    const comptes1 = creerComptes(base1, { cout: COUT_ESSAI });
    const r = await comptes1.inscrire({ courriel: 'cahier@x.sn', nom: 'Awa', motDePasse: 'mot-de-passe-1' });
    if (!r.ok) throw new Error(r.raison);
    const { jeton } = await comptes1.ouvrirSession(r.utilisateur.id);
    const s1 = appAvec({ acces: { comptes: comptes1, fils: creerFils(base1) }, memoire: await memoirePostgres(base1.pool), reponses: [new AIMessage('Quatre pages.')] });
    const cahier = { nom: 'wax-awa.pdf', texte: 'Cahier des charges. La boutique est au Marché HLM, Dakar.' };
    expect((await poster(s1.app, { fil: 'fil-cahier', message: 'Lis mon cahier.', document: vide, cahier }, jeton)).status).toBe(200);
    await base1.fermer();

    const base2 = basePostgres(adresse, { max: 2 });
    try {
      const s2 = appAvec({ acces: { comptes: creerComptes(base2, { cout: COUT_ESSAI }), fils: creerFils(base2) }, memoire: await memoirePostgres(base2.pool), reponses: [new AIMessage('Au Marché HLM.')] });
      await poster(s2.app, { fil: 'fil-cahier', message: 'Où est la boutique ?', document: vide }, jeton);
      expect(String(s2.recus[0]![0]!.content)).toContain('Marché HLM, Dakar');
      const relu = (await (await appeler(s2.app, 'GET', '/conversations/fil-cahier', jeton)).json()) as { messages: unknown[] };
      expect(relu.messages[0]).toEqual({ role: 'auteur', texte: 'Lis mon cahier.', cahier: 'wax-awa.pdf' });
    } finally {
      await base2.fermer();
    }
  });

  it('deux services qui démarrent ENSEMBLE : la mise en place de LangGraph ne se marche pas dessus', async () => {
    const [a, b] = [basePostgres(adresse, { max: 2 }), basePostgres(adresse, { max: 2 })];
    try {
      // Dans la base JETABLE (adresse), jamais dans celle de développement.
      const c = new pg.Client({ connectionString: adresse });
      await c.connect();
      await c.query(`DROP SCHEMA IF EXISTS ${SCHEMA_LANGGRAPH} CASCADE`);
      await c.end();
      await Promise.all([memoirePostgres(a.pool), memoirePostgres(b.pool)]);
      const [{ n }] = (await a.requete<{ n: number }>(`SELECT count(*)::int AS n FROM ${SCHEMA_LANGGRAPH}.checkpoint_migrations`)) as [{ n: number }];
      expect(n).toBe(6);
    } finally {
      await a.fermer();
      await b.fermer();
    }
  });
});
