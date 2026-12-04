import { describe, expect, it } from 'vitest';
import { Catalogue, composantsDeBase } from '@plateforme/noyau';
import type { DocumentImbrique, NoeudImbrique } from '@plateforme/format-imbrique';
import { decrireApi, decrireSelection, estTropLongue, executerAgent, messageCorrection, verifierAvecDonnees } from '../src/agent';
import { CATALOGUE_API } from '../src/api';
import type { Recuperer } from '../src/api';
import { creerApp } from '../src/app';
import { lireConfig } from '../src/config';
import { Modele } from '../src/modele';
import { fauxOllama } from './outils';

const catalogue = new Catalogue(composantsDeBase);

const doc = (enfantsPage: NoeudImbrique[], autres: NoeudImbrique[] = []): DocumentImbrique => ({
  format: 'pivot-imbrique',
  versionMetamodele: 3,
  racine: {
    composant: 'Application',
    proprietes: { nom: 'A' },
    enfants: [{ composant: 'Page', proprietes: { titre: 'Accueil', chemin: '/' }, enfants: enfantsPage }, ...autres],
  },
});
const depart = doc([{ composant: 'Texte', proprietes: { contenu: 'Population', x: 24, y: 24 } }]);
const reponse = (document: unknown, resume = 'Fait.') => JSON.stringify({ resume, document });

/** Un faux réseau : la première règle dont le morceau d'adresse correspond répond. */
function fauxReseau(regles: [string, unknown][]) {
  const appels: string[] = [];
  const recuperer: Recuperer = async (adresse) => {
    appels.push(adresse);
    const regle = regles.find(([morceau]) => adresse.includes(morceau));
    if (regle === undefined) return new Response('{}', { status: 404 });
    return new Response(JSON.stringify(regle[1]), { headers: { 'access-control-allow-origin': '*' } });
  };
  return { recuperer, appels };
}

const agent = (suite: string[], demande: { instruction: string; document?: unknown; selection?: string | null }, recuperer?: Recuperer) => {
  const { client, requetes } = fauxOllama({ suite });
  const modele = new Modele(client, 'm', 32768);
  const resultat = executerAgent({ document: depart, ...demande }, { modele, catalogue, ...(recuperer === undefined ? {} : { recuperer }) });
  return { resultat, requetes };
};

describe('executerAgent : sans API', () => {
  it('une demande de mise en page : UN seul appel au modèle, pas de choix d’API, document valide', async () => {
    const apres = doc([{ composant: 'Texte', proprietes: { contenu: 'Population', x: 24, y: 24, gras: true } }]);
    const { resultat, requetes } = agent([reponse(apres, 'Le texte est en gras.')], { instruction: 'Mets ce texte en gras.', selection: 'racine.enfants[0].enfants[0]' });
    const r = await resultat;
    expect(r).toMatchObject({ succes: true, resume: 'Le texte est en gras.', tours: 1, api: null, reparations: [] });
    expect(requetes).toHaveLength(1);
    expect(requetes[0]?.messages?.[1]?.content).toContain('Composant sélectionné : racine.enfants[0].enfants[0]');
    expect(r.etapes.map((e) => e.etape)).toEqual(['document']);
  });

  it('les réparations s’appliquent AVANT le noyau : « noir » passe au 1er tour, et c’est signalé', async () => {
    const apres = doc([{ composant: 'Texte', proprietes: { contenu: 'Population', x: 24, y: 24, couleur: 'noir' } }]);
    const r = await agent([reponse(apres)], { instruction: 'Mets ce texte en noir.' }).resultat;
    expect(r).toMatchObject({ succes: true, tours: 1, reparations: [{ sorte: 'couleur', avant: 'noir', apres: '#000000' }] });
  });

  it('invalide puis valide : 2 tours ; la correction repart du document RÉPARÉ et dit QUOI FAIRE', async () => {
    const faux = doc([{ composant: 'Texte', proprietes: { contenu: 'Bonjour {{ prenom }}', x: 24, y: 24, couleur: 'noir' } }]);
    const juste = doc([{ composant: 'Texte', proprietes: { contenu: 'Bonjour {{ prenom }}', x: 24, y: 24 } }], [
      { composant: 'Variable', proprietes: { nom: 'prenom', type: 'texte', valeur: '' } },
    ]);
    const { resultat, requetes } = agent([reponse(faux), reponse(juste)], { instruction: 'Dis bonjour avec le prénom.' });
    const r = await resultat;
    expect(r).toMatchObject({ succes: true, tours: 2 });
    const correction = requetes[1]?.messages ?? [];
    expect(correction.at(-2)?.role).toBe('assistant');
    expect(correction.at(-2)?.content).toContain('#000000'); // la version RÉPARÉE
    expect(correction.at(-1)?.content).toContain("la variable « prenom » n'existe pas");
    expect(correction.at(-1)?.content).toContain('→ Ajoute une Variable « prenom »');
    expect(correction.at(-1)?.content).toContain('ne retire aucune Variable');
  });

  it('toujours invalide : échec après 3 tours, avec les dernières erreurs', async () => {
    const faux = doc([{ composant: 'Texte', proprietes: { contenu: '{{ inconnue }}', x: 24, y: 24 } }]);
    const { resultat, requetes } = agent([reponse(faux)], { instruction: 'Affiche inconnue.' });
    const r = await resultat;
    expect(r).toMatchObject({ succes: false, tours: 3 });
    expect(r.succes ? [] : r.erreurs).toEqual([expect.stringContaining('« inconnue »')]);
    expect(requetes).toHaveLength(3);
  });

  it('une réponse qui n’est pas du JSON est une erreur à corriger, pas une panne', async () => {
    const juste = doc([{ composant: 'Texte', proprietes: { contenu: 'Population', x: 24, y: 24 } }]);
    const { resultat, requetes } = agent(['je ne sais pas', reponse(juste)], { instruction: 'Ne change rien.' });
    expect(await resultat).toMatchObject({ succes: true, tours: 2 });
    expect(requetes[1]?.messages?.at(-1)?.content).toContain('{"resume": "…", "document": {…}}');
  });

  it('génération coupée par Ollama (« token repeat limit ») : un tour perdu, puis le tour suivant réussit', async () => {
    const apres = doc([{ composant: 'Texte', proprietes: { contenu: 'Population', x: 24, y: 24, gras: true } }]);
    const { resultat, requetes } = agent(['!boucle', reponse(apres)], { instruction: 'Mets ce texte en gras.' });
    const r = await resultat;
    expect(r).toMatchObject({ succes: true, tours: 2 });
    expect(r.etapes.map((e) => e.etape)).toEqual(['boucle', 'document']);
    expect(requetes[1]?.messages?.at(-1)?.content).toMatch(/répétais le même texte/);
  });

  it('génération de plus de 5 minutes (fetch : UND_ERR_HEADERS_TIMEOUT) : un tour perdu, pas une panne', async () => {
    const apres = doc([{ composant: 'Texte', proprietes: { contenu: 'Population', x: 24, y: 24, gras: true } }]);
    const r = await agent(['!5min', reponse(apres)], { instruction: 'Mets ce texte en gras.' }).resultat;
    expect(r).toMatchObject({ succes: true, tours: 2 });
    expect(r.etapes[0]).toMatchObject({ etape: 'boucle', erreur: expect.stringContaining('UND_ERR_HEADERS_TIMEOUT') });
    const echec = await agent(['!5min'], { instruction: 'x' }).resultat;
    expect(echec).toMatchObject({ succes: false, tours: 3, erreurs: [expect.stringMatching(/5 minutes/)] });
  });

  it('un autre « fetch failed » (Ollama arrêté : ECONNREFUSED) reste une panne', () => {
    expect(estTropLongue(new TypeError('fetch failed', { cause: Object.assign(new Error('connect'), { code: 'ECONNREFUSED' }) }))).toBe(false);
    expect(estTropLongue(new Error('Headers Timeout Error'))).toBe(false);
  });

  it('trois générations coupées : un échec lisible (pas une exception, donc pas un 503)', async () => {
    const r = await agent(['!boucle'], { instruction: 'Mets ce texte en gras.' }).resultat;
    expect(r).toMatchObject({ succes: false, tours: 3, erreurs: [expect.stringMatching(/répété le même texte/)] });
  });

  it('un document REÇU invalide est refusé sans appeler le modèle', async () => {
    const { resultat, requetes } = agent([], { instruction: 'x', document: { format: 'pivot-imbrique', versionMetamodele: 3, racine: { composant: 'Fusee' } } });
    const r = await resultat;
    expect(r).toMatchObject({ succes: false, tours: 0 });
    expect(requetes).toHaveLength(0);
  });
});

describe('executerAgent : avec une API', () => {
  const banqueMondiale = [{ page: 1 }, [{ country: { value: 'Cameroon' }, date: '2025', value: 29879337 }]];

  it('choix (schéma JSON limité aux candidates), vrai essai, puis la forme RÉELLE dans la demande du document', async () => {
    const choix = JSON.stringify({ api: 'population-pays', parametres: { pays: 'CM', inutile: 'x' } });
    const apres = doc([{ composant: 'Texte', proprietes: { contenu: '{{ population }}', x: 24, y: 24 } }], [
      { composant: 'Variable', proprietes: { nom: 'population', type: 'nombre', valeur: '0' } },
      { composant: 'Requete', proprietes: { nom: 'chargerPopulation', adresse: 'https://x.test', extraire: 'reponse[1][0].value', resultat: 'population' } },
    ]);
    const reseau = fauxReseau([['worldbank', banqueMondiale]]);
    const { resultat, requetes } = agent([choix, reponse(apres)], { instruction: 'Affiche la population du Cameroun.' }, reseau.recuperer);
    const r = await resultat;
    expect(r).toMatchObject({ succes: true, api: { id: 'population-pays', adresse: expect.stringContaining('/country/CM/') } });
    // 1er appel : le choix, contraint par un schéma qui n'autorise que les candidates.
    const format = requetes[0]?.format as { properties: { api: { enum: string[] } } };
    expect(format.properties.api.enum).toContain('population-pays');
    expect(format.properties.api.enum).toContain('aucune');
    expect(requetes[0]?.options?.temperature).toBe(0);
    // 2e appel : la forme réelle, avec le chemin introuvable à deviner.
    const message = requetes[1]?.messages?.[1]?.content ?? '';
    expect(message).toContain('GET https://api.worldbank.org/v2/country/CM/');
    expect(message).toContain('reponse[1][0].value : nombre (ex. 29879337)');
    expect(reseau.appels).toHaveLength(1); // le paramètre inventé (« inutile ») n'a pas cassé l'adresse
    expect(r.etapes.map((e) => e.etape)).toEqual(['choix-api', 'essai-api', 'document']);
  });

  it('météo : le modèle donne la VILLE, le service trouve les coordonnées (géocodage)', async () => {
    const choix = JSON.stringify({ api: 'meteo-actuelle', ville: 'Douala', parametres: {} });
    const reseau = fauxReseau([
      ['geocoding', { results: [{ name: 'Douala', country: 'Cameroun', latitude: 4.04827, longitude: 9.70428 }] }],
      ['forecast', { current: { temperature_2m: 30.2 } }],
    ]);
    const { resultat, requetes } = agent([choix, reponse(depart)], { instruction: 'Affiche la température à Douala.' }, reseau.recuperer);
    const r = await resultat;
    expect(r).toMatchObject({ succes: true, api: { id: 'meteo-actuelle', adresse: expect.stringContaining('latitude=4.04827&longitude=9.70428') } });
    expect(requetes[1]?.messages?.[1]?.content).toContain('reponse.current.temperature_2m : nombre (ex. 30.2)');
  });

  it('ville introuvable : pas de requête, et le modèle est prié de l’expliquer', async () => {
    const choix = JSON.stringify({ api: 'meteo-actuelle', ville: 'Zzzz', parametres: {} });
    const reseau = fauxReseau([['geocoding', { generationtime_ms: 0.1 }]]);
    const { resultat, requetes } = agent([choix, reponse(depart)], { instruction: 'Affiche la météo à Zzzz.' }, reseau.recuperer);
    expect(await resultat).toMatchObject({ succes: true, api: null });
    expect(requetes[1]?.messages?.[1]?.content).toContain('« Zzzz » est introuvable');
  });

  it('API en panne : pas de requête inventée, la panne est dite au modèle', async () => {
    const choix = JSON.stringify({ api: 'population-pays', parametres: { pays: 'CM' } });
    const { resultat, requetes } = agent([choix, reponse(depart)], { instruction: 'Affiche la population du Cameroun.' }, fauxReseau([]).recuperer);
    const r = await resultat;
    expect(r).toMatchObject({ succes: true, api: null });
    expect(requetes[1]?.messages?.[1]?.content).toContain('ne répond pas en ce moment');
    expect(r.etapes[1]).toMatchObject({ etape: 'essai-api', ok: false });
  });

  it('le modèle choisit « aucune » : aucun appel réseau', async () => {
    const reseau = fauxReseau([]);
    const { resultat } = agent([JSON.stringify({ api: 'aucune', parametres: {} }), reponse(depart)], { instruction: 'Ajoute un tableau de clients.' }, reseau.recuperer);
    expect(await resultat).toMatchObject({ succes: true, api: null });
    expect(reseau.appels).toEqual([]);
  });
});

describe('vérification avec les VRAIES données', () => {
  const adresse = 'https://jsonplaceholder.typicode.com/users';
  const json = [{ id: 1, name: 'Leanne Graham', email: 'Sincere@april.biz' }];
  const avecTableau = (entetes: string, extraire = 'reponse') =>
    doc([{ composant: 'Tableau', proprietes: { entetes, lignes: '', donnees: 'utilisateurs', x: 24, y: 24 } }], [
      { composant: 'Variable', proprietes: { nom: 'utilisateurs', type: 'liste', valeur: '[]' } },
      { composant: 'Requete', proprietes: { nom: 'chargerUtilisateurs', adresse, extraire, resultat: 'utilisateurs' } },
    ]);

  it('le cas réel : en-têtes « Nom;Courriel » sur des objets {name, email} → le tableau serait VIDE', () => {
    const [e] = verifierAvecDonnees(avecTableau('Nom;Courriel'), { adresse, json });
    expect(e?.message).toContain('« Nom », « Courriel » n\'existe pas');
    expect(e?.message).toContain('Champs disponibles : id, name, email');
  });

  it('en-têtes = vrais noms de champs : rien à redire', () => {
    expect(verifierAvecDonnees(avecTableau('name;email'), { adresse, json })).toEqual([]);
  });

  it('un « extraire » qui ne donne rien sur la vraie réponse', () => {
    const [e] = verifierAvecDonnees(avecTableau('name', 'reponse.utilisateurs'), { adresse, json });
    expect(e?.message).toContain('ne donne RIEN');
  });

  it('dans l’agent : valide mais faux → corrigé au tour suivant ; toujours faux → rendu avec un AVERTISSEMENT', async () => {
    const reseau = fauxReseau([['jsonplaceholder', json]]);
    const choix = JSON.stringify({ api: 'utilisateurs-fictifs', parametres: {} });
    const corrige = agent([choix, reponse(avecTableau('Nom;Courriel')), reponse(avecTableau('name;email'))], { instruction: 'Ajoute un tableau des utilisateurs.' }, reseau.recuperer);
    const r1 = await corrige.resultat;
    expect(r1).toMatchObject({ succes: true, tours: 2, avertissements: [] });
    expect(corrige.requetes[2]?.messages?.at(-1)?.content).toContain('Champs disponibles : id, name, email');

    const tetu = agent([choix, reponse(avecTableau('Nom;Courriel'))], { instruction: 'Ajoute un tableau des utilisateurs.' }, fauxReseau([['jsonplaceholder', json]]).recuperer);
    const r2 = await tetu.resultat;
    expect(r2).toMatchObject({ succes: true, tours: 3, avertissements: [expect.stringContaining('Champs disponibles')] });
  });
});

describe('messageCorrection', () => {
  it('un champ d’objet (etudiant.nom) : conseille une variable SIMPLE', () => {
    const m = messageCorrection([{ code: 'VARIABLE_INCONNUE', message: "ChampTexte.lieA : la variable « etudiant.nom » n'existe pas." }], null);
    expect(m).toContain('crée une Variable par champ (par exemple etudiantNom)');
  });

  it('une requête inconnue : liste les requêtes existantes', () => {
    const m = messageCorrection([{ code: 'REQUETE_INCONNUE', message: "Bouton.actions : la requête « envoyer » n'existe pas." }], depart);
    expect(m).toContain('→ Ajoute une Requete « envoyer »');
  });
});

describe('POST /agent', () => {
  const config = lireConfig({});
  const appAvec = (o: Parameters<typeof fauxOllama>[0]) => creerApp(config, new Modele(fauxOllama(o).client, 'm', 32768), { recuperer: fauxReseau([]).recuperer });
  const poster = (app: ReturnType<typeof appAvec>, corps: unknown) =>
    app.request('/agent', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: typeof corps === 'string' ? corps : JSON.stringify(corps) });

  it('200 et le document validé', async () => {
    const r = await poster(appAvec({ suite: [reponse(depart, 'Rien à changer.')] }), { instruction: 'Ne change rien.', document: depart });
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ succes: true, resume: 'Rien à changer.', document: depart });
  });

  it('400 : corps qui n’est pas du JSON, instruction vide, document absent', async () => {
    const app = appAvec({});
    expect((await poster(app, '{pas du json')).status).toBe(400);
    const vide = await poster(app, { instruction: '   ', document: depart });
    expect(vide.status).toBe(400);
    expect(await vide.json()).toMatchObject({ erreurs: ['instruction : instruction vide'] });
    expect((await poster(app, { instruction: 'x' })).status).toBe(400);
  });

  it('503 si le modèle ne répond pas (Ollama arrêté) : le service, lui, reste en vie', async () => {
    const r = await poster(appAvec({ chatEnPanne: true }), { instruction: 'Ne change rien.', document: depart });
    expect(r.status).toBe(503);
    expect(await r.json()).toMatchObject({ succes: false, erreurs: [expect.stringContaining('fetch failed')] });
  });
});

describe('ce que le modèle voit (corrections de l’évaluation)', () => {
  it('la sélection dit ce que contient le nœud, et qu’il faut le modifier à sa place (cas 21)', () => {
    expect(decrireSelection(depart, null)).toBe('Composant sélectionné : aucun.');
    const m = decrireSelection(depart, 'racine.enfants[0].enfants[0]');
    expect(m).toContain('le Texte {"contenu":"Population","x":24,"y":24}');
    expect(m).toContain('MODIFIE-LE à sa place');
    expect(decrireSelection(depart, 'racine.enfants[7]')).toBe('Composant sélectionné : racine.enfants[7].');
  });

  it('une API à coordonnées ne montre pas latitude/longitude, mais « ville » (cas 24)', () => {
    const meteo = CATALOGUE_API.find((a) => a.id === 'previsions-meteo')!;
    expect(decrireApi(meteo)).not.toMatch(/latitude|longitude/);
    expect(decrireApi(meteo)).toContain('ville');
    const change = CATALOGUE_API.find((a) => a.id === 'taux-de-change')!;
    expect(decrireApi(change)).toContain('base (');
  });
});
