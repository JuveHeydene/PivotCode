// Les routes /applications, de bout en bout (HTTP → Hono → noyau → PostgreSQL en mémoire).
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { COUT_ESSAI, creerApplications, creerComptes, migrer } from '@plateforme/base-de-donnees';
import type { Base } from '@plateforme/base-de-donnees';
import { baseMemoire } from '@plateforme/base-de-donnees/memoire';
import { COOKIE_SESSION, creerApp } from '../src/app';
import { lireConfig } from '../src/config';

const EDITEUR = 'http://localhost:5173';
let base: Base;
let app: ReturnType<typeof creerApp>;
let awa: string;
let moussa: string;

/** Un document que le noyau accepte : une Application, une Page, un Titre. */
const document = (nom = 'Wax Awa', titre = 'Bienvenue') => ({
  format: 'pivot-imbrique',
  versionMetamodele: 3,
  racine: {
    composant: 'Application',
    proprietes: { nom },
    enfants: [{ composant: 'Page', proprietes: { titre: 'Accueil', chemin: '/' }, enfants: [{ composant: 'Titre', proprietes: { contenu: titre } }] }],
  },
});

async function appeler(methode: string, chemin: string, cookie: string | null, corps?: unknown, brut?: string) {
  const entetes: Record<string, string> = { Origin: EDITEUR };
  if (corps !== undefined || brut !== undefined) entetes['Content-Type'] = 'application/json';
  if (cookie !== null) entetes['Cookie'] = `${COOKIE_SESSION}=${cookie}`;
  const r = await app.request(chemin, { method: methode, headers: entetes, ...(brut !== undefined ? { body: brut } : corps === undefined ? {} : { body: JSON.stringify(corps) }) });
  return { statut: r.status, corps: (await r.json()) as Record<string, any> };
}
async function compte(courriel: string): Promise<string> {
  const r = await app.request('/comptes/inscription', {
    method: 'POST',
    headers: { Origin: EDITEUR, 'Content-Type': 'application/json' },
    body: JSON.stringify({ courriel, nom: courriel, motDePasse: 'mot-de-passe-1' }),
  });
  return new RegExp(`${COOKIE_SESSION}=([^;]*)`).exec(r.headers.get('set-cookie') ?? '')![1]!;
}

beforeAll(async () => {
  base = await baseMemoire();
  await migrer(base);
});
afterAll(() => base.fermer());
beforeEach(async () => {
  await base.executer('TRUNCATE utilisateurs CASCADE');
  app = creerApp({ ...lireConfig({}), tailleMaxApplicationMo: 1 }, base, creerComptes(base, { cout: COUT_ESSAI }), creerApplications(base));
  awa = await compte('awa@exemple.sn');
  moussa = await compte('moussa@exemple.sn');
});

describe('/applications', () => {
  it('non connecté : 401 partout', async () => {
    expect((await appeler('GET', '/applications', null)).statut).toBe(401);
    expect((await appeler('POST', '/applications', null, { document: document() })).statut).toBe(401);
    expect((await appeler('GET', '/applications/00000000-0000-0000-0000-000000000000', null)).statut).toBe(401);
    expect((await appeler('DELETE', '/applications/00000000-0000-0000-0000-000000000000', null)).statut).toBe(401);
  });

  it('créer : 201 ; le nom vient de l’Application ; le document est relu par le noyau (avec des identifiants)', async () => {
    const r = await appeler('POST', '/applications', awa, { document: document('Wax Awa') });
    expect(r.statut).toBe(201);
    expect(r.corps['application']).toMatchObject({ nom: 'Wax Awa', version: 1 });
    const d = r.corps['application'].document;
    expect(d.format).toBe('pivot-imbrique');
    expect(d.racine.composant).toBe('Application');
    expect(typeof d.racine.id).toBe('string'); // forme canonique : chaque nœud a son identifiant
    expect(d.racine.enfants[0].enfants[0]).toMatchObject({ composant: 'Titre', proprietes: { contenu: 'Bienvenue' } });
  });

  it('un document que le noyau refuse n’est PAS écrit (400, avec les erreurs du noyau)', async () => {
    const mauvais = { ...document(), racine: { composant: 'Application', proprietes: { nom: 'x' }, enfants: [{ composant: 'ComposantInconnu', proprietes: {} }] } };
    const r = await appeler('POST', '/applications', awa, { document: mauvais });
    expect(r.statut).toBe(400);
    expect(r.corps['erreurs'][0]).toBe('Document invalide :');
    expect(r.corps['erreurs'].length).toBeGreaterThan(1);
    expect((await appeler('POST', '/applications', awa, {})).corps['erreurs']).toEqual(['Document invalide :', 'document : obligatoire']);
    expect((await appeler('POST', '/applications', awa, { document: 'texte' })).statut).toBe(400);
    expect((await appeler('GET', '/applications', awa)).corps['applications']).toEqual([]);
  });

  it('lister, ouvrir : seulement les siennes', async () => {
    const a = (await appeler('POST', '/applications', awa, { document: document('Wax Awa') })).corps['application'];
    await appeler('POST', '/applications', moussa, { document: document('Garage Moussa') });
    const liste = (await appeler('GET', '/applications', awa)).corps['applications'];
    expect(liste.map((x: { nom: string }) => x.nom)).toEqual(['Wax Awa']);
    expect(liste[0].document).toBeUndefined();
    const ouverte = await appeler('GET', `/applications/${a.id}`, awa);
    expect(ouverte.statut).toBe(200);
    expect(ouverte.corps['application'].document).toEqual(a.document);
  });

  it('ISOLATION : Moussa ne peut ni ouvrir, ni enregistrer, ni supprimer l’application d’Awa (404, comme si elle n’existait pas)', async () => {
    const a = (await appeler('POST', '/applications', awa, { document: document('Wax Awa') })).corps['application'];
    const absente = await appeler('GET', '/applications/00000000-0000-0000-0000-000000000000', moussa);
    const ouvrir = await appeler('GET', `/applications/${a.id}`, moussa);
    expect(ouvrir).toEqual(absente);
    expect(ouvrir.statut).toBe(404);
    expect((await appeler('PUT', `/applications/${a.id}`, moussa, { document: document('Volée'), version: 1 })).statut).toBe(404);
    expect((await appeler('DELETE', `/applications/${a.id}`, moussa)).statut).toBe(404);
    const intacte = (await appeler('GET', `/applications/${a.id}`, awa)).corps['application'];
    expect(intacte).toMatchObject({ nom: 'Wax Awa', version: 1 });
    expect(intacte.document).toEqual(a.document);
  });

  it('enregistrer : version + 1 ; le nom suit l’Application ; une version périmée → 409 avec la version actuelle', async () => {
    const a = (await appeler('POST', '/applications', awa, { document: document('Wax Awa') })).corps['application'];
    const r = await appeler('PUT', `/applications/${a.id}`, awa, { document: document('Wax Awa Boutique', 'Akwaaba'), version: 1 });
    expect(r.statut).toBe(200);
    expect(r.corps['application']).toMatchObject({ nom: 'Wax Awa Boutique', version: 2 });
    const perime = await appeler('PUT', `/applications/${a.id}`, awa, { document: document('Autre onglet'), version: 1 });
    expect(perime.statut).toBe(409);
    expect(perime.corps['versionActuelle']).toBe(2);
    const lue = (await appeler('GET', `/applications/${a.id}`, awa)).corps['application'];
    expect(lue.nom).toBe('Wax Awa Boutique');
    expect(lue.document.racine.enfants[0].enfants[0].proprietes.contenu).toBe('Akwaaba');
  });

  it('un document sans Application nommée (racine Conteneur) : le nom donné à la création, puis GARDÉ', async () => {
    const conteneur = { format: 'pivot-imbrique', versionMetamodele: 3, racine: { composant: 'Conteneur', proprietes: {}, enfants: [{ composant: 'Texte', proprietes: { contenu: 'Bienvenue' } }] } };
    expect((await appeler('POST', '/applications', awa, { document: conteneur })).corps['application'].nom).toBe('Sans nom');
    const a = (await appeler('POST', '/applications', awa, { document: document('Wax Awa'), nom: 'ignoré' })).corps['application'];
    expect(a.nom).toBe('Wax Awa'); // le document l'emporte
    const r = await appeler('PUT', `/applications/${a.id}`, awa, { document: conteneur, version: 1 });
    expect(r.corps['application']).toMatchObject({ nom: 'Wax Awa', version: 2 });
    const b = (await appeler('POST', '/applications', awa, { document: conteneur, nom: 'Mon essai' })).corps['application'];
    expect(b.nom).toBe('Mon essai');
  });

  it('enregistrer un document invalide : 400, l’ancien reste', async () => {
    const a = (await appeler('POST', '/applications', awa, { document: document() })).corps['application'];
    expect((await appeler('PUT', `/applications/${a.id}`, awa, { document: { format: 'autre' }, version: 1 })).statut).toBe(400);
    expect((await appeler('PUT', `/applications/${a.id}`, awa, { document: document(), version: 0 })).statut).toBe(400);
    expect((await appeler('GET', `/applications/${a.id}`, awa)).corps['application'].version).toBe(1);
  });

  it('supprimer : 200 puis 404 ; DELETE n’a pas besoin de corps', async () => {
    const a = (await appeler('POST', '/applications', awa, { document: document() })).corps['application'];
    expect((await appeler('DELETE', `/applications/${a.id}`, awa)).statut).toBe(200);
    expect((await appeler('DELETE', `/applications/${a.id}`, awa)).statut).toBe(404);
    expect((await appeler('GET', '/applications', awa)).corps['applications']).toEqual([]);
  });

  it('une application trop lourde (au-delà de la limite, ici 1 Mo) : 413, rien n’est écrit', async () => {
    const lourde = document('Lourde', 'x'.repeat(1024 * 1024));
    const r = await appeler('POST', '/applications', awa, { document: lourde });
    expect(r.statut).toBe(413);
    expect(r.corps['erreurs']).toEqual(['Application trop lourde (1 Mo au plus).']);
    expect((await appeler('GET', '/applications', awa)).corps['applications']).toEqual([]);
  });

  it('une image téléversée (adresse data:) est gardée telle quelle', async () => {
    const image = `data:image/png;base64,${Buffer.from('une image').toString('base64')}`;
    const d = document();
    (d.racine.enfants[0]!.enfants as unknown[]).push({ composant: 'Image', proprietes: { source: image, description: 'Un pagne wax' } });
    const a = (await appeler('POST', '/applications', awa, { document: d })).corps['application'];
    const relue = (await appeler('GET', `/applications/${a.id}`, awa)).corps['application'];
    expect(relue.document.racine.enfants[0].enfants[1].proprietes.source).toBe(image);
  });

  it('se déconnecter puis se reconnecter : tout revient', async () => {
    const a = (await appeler('POST', '/applications', awa, { document: document('Wax Awa', 'Akwaaba') })).corps['application'];
    await appeler('POST', '/comptes/deconnexion', awa, {});
    expect((await appeler('GET', '/applications', awa)).statut).toBe(401);
    const r = await app.request('/comptes/connexion', {
      method: 'POST',
      headers: { Origin: EDITEUR, 'Content-Type': 'application/json' },
      body: JSON.stringify({ courriel: 'awa@exemple.sn', motDePasse: 'mot-de-passe-1' }),
    });
    const nouveau = new RegExp(`${COOKIE_SESSION}=([^;]*)`).exec(r.headers.get('set-cookie') ?? '')![1]!;
    expect((await appeler('GET', '/applications', nouveau)).corps['applications'].map((x: { id: string }) => x.id)).toEqual([a.id]);
    expect((await appeler('GET', `/applications/${a.id}`, nouveau)).corps['application'].document).toEqual(a.document);
  });

  it('un corps qui n’est pas du JSON : 400', async () => {
    expect((await appeler('POST', '/applications', awa, undefined, '{oups')).statut).toBe(400);
  });
});
