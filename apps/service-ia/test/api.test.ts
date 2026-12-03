import { describe, expect, it } from 'vitest';
import { analyserExpression } from '@plateforme/noyau';
import type { Api, Recuperer } from '../src/api';
import { CATALOGUE_API, chercherApi, construireAdresse, essayerApi, lireCatalogueApi, resumerForme, trouverLieu } from '../src/api';

/** Un faux fetch : rend le corps et les en-têtes choisis, et note les adresses appelées. */
function fauxFetch(corps: unknown, options: { statut?: number; cors?: string | null; brut?: string } = {}) {
  const appels: { adresse: string; headers: Record<string, string> }[] = [];
  const recuperer: Recuperer = async (adresse, init) => {
    appels.push({ adresse, headers: init.headers });
    const headers = new Headers({ 'content-type': 'application/json' });
    if (options.cors !== null) headers.set('access-control-allow-origin', options.cors ?? '*');
    return new Response(options.brut ?? JSON.stringify(corps), { status: options.statut ?? 200, headers });
  };
  return { recuperer, appels };
}

describe('le catalogue d’API', () => {
  it('se lit et se vérifie au chargement (9 API)', () => {
    expect(CATALOGUE_API.map((a) => a.id)).toContain('meteo-actuelle');
    expect(CATALOGUE_API.length).toBeGreaterThanOrEqual(9);
  });

  it('chaque chemin d’extraction d’exemple est une expression valide pour le noyau', () => {
    for (const api of CATALOGUE_API) expect(() => analyserExpression(api.essai.extraire), api.id).not.toThrow();
  });

  it('refuse un catalogue dont l’adresse et les paramètres ne correspondent pas', () => {
    const mauvais = { description: '', api: [{ ...CATALOGUE_API[0], parametres: [] }] };
    expect(() => lireCatalogueApi(JSON.stringify(mauvais))).toThrow(/paramètres de l'adresse/);
  });

  it('refuse un identifiant utilisé deux fois', () => {
    const double = { description: '', api: [CATALOGUE_API[0], CATALOGUE_API[0]] };
    expect(() => lireCatalogueApi(JSON.stringify(double))).toThrow(/deux fois/);
  });

  it('ne contient plus REST Countries (v3.1 abandonnée, v5 exige une clé)', () => {
    expect(CATALOGUE_API.some((a) => a.adresse.includes('restcountries'))).toBe(false);
  });
});

describe('chercherApi', () => {
  it.each([
    ['affiche la température actuelle de Douala', 'meteo-actuelle'],
    ['la météo de demain et de la semaine', 'previsions-meteo'],
    ['combien d’habitants au Cameroun ?', 'population-pays'],
    ['convertir des euros en dollars', 'taux-de-change'],
    ['un tableau de clients fictifs', 'utilisateurs-fictifs'],
    ['la capitale du Sénégal', 'infos-pays'],
  ])('« %s » → %s en premier', (besoin, id) => {
    expect(chercherApi(besoin)[0]?.id).toBe(id);
  });

  it('rien ne correspond → aucune API (le modèle le dira à l’utilisateur)', () => {
    expect(chercherApi('réserver un billet de train')).toEqual([]);
  });

  it('les demandes de MISE EN PAGE ne proposent aucune API (faux positifs trouvés à l’étape 5)', () => {
    for (const besoin of ['Mets ce texte en gras.', 'Ne change rien.', 'Change la couleur du bouton en rouge.', 'Ajoute une page grise avec un formulaire.']) {
      expect(chercherApi(besoin), besoin).toEqual([]);
    }
  });
});

describe('construireAdresse', () => {
  const meteo = CATALOGUE_API.find((a) => a.id === 'meteo-actuelle') as Api;
  const geo = CATALOGUE_API.find((a) => a.id === 'geocodage') as Api;

  it('remplit et ENCODE chaque paramètre', () => {
    expect(construireAdresse(geo, { ville: 'Yaoundé & co' })).toContain('name=Yaound%C3%A9%20%26%20co&');
    expect(construireAdresse(meteo, { latitude: '4.05', longitude: '9.7' })).toContain('latitude=4.05&longitude=9.7&');
  });

  it('refuse un paramètre manquant ou inconnu', () => {
    expect(() => construireAdresse(meteo, { latitude: '4.05' })).toThrow(/manquant.*longitude/);
    expect(() => construireAdresse(geo, { ville: 'Douala', pays: 'CM' })).toThrow(/inconnu.*pays/);
  });
});

describe('resumerForme', () => {
  it('le cas Banque mondiale : un chemin introuvable à deviner devient évident', () => {
    const reponse = [{ page: 1, total: 1 }, [{ country: { id: 'CM', value: 'Cameroon' }, date: '2025', value: 29879337 }]];
    const forme = resumerForme(reponse);
    expect(forme).toContain('reponse[1][0].value : nombre (ex. 29879337)');
    expect(forme).toContain('reponse[1][0].country.value : texte (ex. "Cameroon")');
    expect(forme).toContain('reponse : liste de 2 élément(s) de formes DIFFÉRENTES');
    expect(forme).toContain('reponse[0].total : nombre (ex. 1)');
  });

  it('une liste est décrite par son PREMIER élément ; une liste de valeurs simples, par 3 exemples', () => {
    const forme = resumerForme({ results: [{ name: 'Douala' }, { name: 'Edéa' }], daily: { max: [32.7, 31.4, 31.7, 30] } });
    expect(forme).toContain('reponse.results : liste de 2 élément(s), chacun de la forme de reponse.results[0]');
    expect(forme).toContain('reponse.results[0].name : texte (ex. "Douala")');
    expect(forme).not.toContain('Edéa');
    expect(forme).toContain('reponse.daily.max : liste de 4 nombre(s) (ex. 32.7, 31.4, 31.7)');
  });

  it('garde l’ordre des clés de la réponse', () => {
    expect(resumerForme({ b: 1, a: 2 }).split('\n')).toEqual(['reponse.b : nombre (ex. 1)', 'reponse.a : nombre (ex. 2)']);
  });

  it('une clé non utilisable après un point est écrite entre crochets', () => {
    expect(resumerForme({ 'temperature-max': 30 })).toBe('reponse["temperature-max"] : nombre (ex. 30)');
  });

  it('reste court : textes tronqués, clés et lignes limitées', () => {
    expect(resumerForme({ t: 'x'.repeat(100) })).toContain('…');
    const beaucoup = Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`k${i}`, i]));
    expect(resumerForme(beaucoup)).toContain('objet de 30 clés (les 15 premières sont montrées)');
    expect(resumerForme(beaucoup, { maxLignes: 5 }).split('\n')).toHaveLength(6);
  });

  it('supporte une réponse très profonde sans déborder (pile explicite)', () => {
    let profond: unknown = 1;
    for (let i = 0; i < 10_000; i++) profond = { a: profond };
    expect(() => resumerForme(profond)).not.toThrow();
  });
});

describe('essayerApi', () => {
  it('rend la forme, et dit si le navigateur pourra l’appeler (CORS)', async () => {
    const { recuperer, appels } = fauxFetch({ current: { temperature_2m: 30.2 } });
    const r = await essayerApi('https://exemple.test/meteo', recuperer);
    expect(r).toMatchObject({ ok: true, statut: 200, cors: true, forme: 'reponse.current.temperature_2m : nombre (ex. 30.2)' });
    expect(appels[0]?.headers['Origin']).toBe('http://localhost:5173');
  });

  it('sans en-tête CORS : ok, mais cors = false (l’application générée serait bloquée)', async () => {
    const r = await essayerApi('https://exemple.test', fauxFetch({ a: 1 }, { cors: null }).recuperer);
    expect(r).toMatchObject({ ok: true, cors: false });
  });

  it('les échecs sont des résultats, jamais des exceptions', async () => {
    expect(await essayerApi('ftp://exemple.test')).toMatchObject({ ok: false, erreur: expect.stringMatching(/http/) });
    expect(await essayerApi('https://x.test', fauxFetch(null, { statut: 404, brut: 'introuvable' }).recuperer)).toMatchObject({
      ok: false,
      erreur: 'HTTP 404 : introuvable',
    });
    expect(await essayerApi('https://x.test', fauxFetch(null, { brut: '<html>' }).recuperer)).toMatchObject({ ok: false, erreur: expect.stringMatching(/pas du JSON/) });
    const enPanne: Recuperer = async () => {
      throw new TypeError('fetch failed');
    };
    expect(await essayerApi('https://x.test', enPanne)).toMatchObject({ ok: false, erreur: 'fetch failed' });
  });
});

describe('trouverLieu', () => {
  it('« Douala » → nom, pays, latitude, longitude', async () => {
    const { recuperer, appels } = fauxFetch({ results: [{ name: 'Douala', country: 'Cameroun', latitude: 4.04827, longitude: 9.70428 }] });
    expect(await trouverLieu('Douala', recuperer)).toEqual({ nom: 'Douala', pays: 'Cameroun', latitude: 4.04827, longitude: 9.70428 });
    expect(appels[0]?.adresse).toContain('geocoding-api.open-meteo.com');
  });

  it('ville inconnue → null', async () => {
    expect(await trouverLieu('Zzzz', fauxFetch({ generationtime_ms: 0.1 }).recuperer)).toBeNull();
  });
});
