// Le CATALOGUE D'API de l'agent (étape 4) : quelles API publiques il peut utiliser,
// comment construire leur adresse, et à quoi ressemble VRAIMENT leur réponse.
//
// Le point clé : le modèle ne doit jamais DEVINER le chemin « extraire » (D194). Ici, on
// fait un vrai GET et on rend la FORME de la réponse en chemins prêts à l'emploi :
//   reponse[1][0].value : nombre (ex. 29879337)
// Le modèle n'a plus qu'à recopier un chemin.
import { readFileSync } from 'node:fs';
import net from 'node:net';
import { z } from 'zod';

// RÉSEAU : depuis Node 20, une connexion essaie chaque adresse (IPv4, puis IPv6) pendant
// 250 ms seulement (« happy eyeballs »). Mesuré à l'étape 4 : le serveur de géocodage
// d'Open-Meteo accepte la connexion en 260 à 280 ms ; Node abandonne l'IPv4, l'IPv6 est
// injoignable ici, et l'appel échoue (« fetch failed », ETIMEDOUT), alors que curl réussit.
// 2 s par adresse : l'appel réussit (≈ 1,1 s). Réglage global du processus, fait ici parce
// que c'est ce module qui appelle Internet.
net.setDefaultAutoSelectFamilyAttemptTimeout(2000);

// --- Le catalogue ---------------------------------------------------------------------

const schemaParametre = z.object({ nom: z.string().regex(/^[a-z][a-zA-Z0-9]*$/), description: z.string(), exemple: z.string() });
const schemaApi = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  nom: z.string(),
  description: z.string(),
  motsCles: z.array(z.string()).min(1),
  adresse: z.string().regex(/^https?:\/\//),
  parametres: z.array(schemaParametre),
  essai: z.object({
    parametres: z.record(z.string(), z.string()),
    extraire: z.string(),
    type: z.enum(['nombre', 'texte', 'booleen', 'liste', 'objet']),
  }),
});
const schemaCatalogue = z.object({ description: z.string(), api: z.array(schemaApi).min(1) });

export type Api = z.infer<typeof schemaApi>;

/** Lit et VÉRIFIE le catalogue : un fichier mal écrit est refusé au démarrage, pas à l'usage. */
export function lireCatalogueApi(contenu: string): readonly Api[] {
  const catalogue = schemaCatalogue.parse(JSON.parse(contenu)).api;
  const ids = new Set<string>();
  for (const api of catalogue) {
    if (ids.has(api.id)) throw new Error(`Catalogue d'API : l'identifiant « ${api.id} » est utilisé deux fois.`);
    ids.add(api.id);
    const dansAdresse = [...api.adresse.matchAll(/\{([a-zA-Z0-9]+)\}/g)].map((m) => m[1]).sort();
    const declares = api.parametres.map((p) => p.nom).sort();
    if (JSON.stringify(dansAdresse) !== JSON.stringify(declares)) {
      throw new Error(`Catalogue d'API, « ${api.id} » : les paramètres de l'adresse (${dansAdresse.join(', ')}) ≠ ceux déclarés (${declares.join(', ')}).`);
    }
  }
  return catalogue;
}

export const CATALOGUE_API: readonly Api[] = lireCatalogueApi(readFileSync(new URL('../donnees/catalogue-api.json', import.meta.url), 'utf8'));

// --- Chercher une API pour un besoin --------------------------------------------------

/** minuscules, sans accents, sans ponctuation. */
export const normaliser = (texte: string): string =>
  texte
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, ' ');

/** Deux mots « se ressemblent » s'ils ont le même début (température / temperatures). */
const proches = (a: string, b: string) => a === b || (a.length >= 5 && b.length >= 5 && a.slice(0, 5) === b.slice(0, 5));

/**
 * Les API qui correspondent à un besoin, de la plus pertinente à la moins pertinente.
 * Un score SIMPLE et explicable : un mot-clé vaut 3 points, un mot du nom ou de la
 * description vaut 1 ; il faut au moins un mot-clé pour être candidate. Le choix FINAL est fait par le modèle, parmi ces candidates (étape 5).
 */
export function chercherApi(besoin: string, catalogue: readonly Api[] = CATALOGUE_API, combien = 3): readonly Api[] {
  const mots = normaliser(besoin)
    .split(' ')
    .filter((m) => m.length >= 3);
  const scores = catalogue.map((api) => {
    const cles = api.motsCles.flatMap((c) => normaliser(c).split(' '));
    const texte = normaliser(`${api.nom} ${api.description}`).split(' ');
    const parCles = mots.filter((m) => cles.some((c) => proches(c, m))).length;
    const parTexte = mots.filter((m) => texte.some((t) => proches(t, m))).length;
    return { api, score: 3 * parCles + parTexte, parCles };
  });
  // Une API n'est CANDIDATE que si un de ses MOTS-CLÉS correspond : la description ne sert
  // qu'à départager. Sinon « Mets ce texte en gras » proposait les articles (« titre et texte »).
  return scores
    .filter((s) => s.parCles > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, combien)
    .map((s) => s.api);
}

// --- Construire l'adresse -------------------------------------------------------------

/** Remplit `{nom}` dans l'adresse. Chaque paramètre est encodé (« Yaoundé » → Yaound%C3%A9). */
export function construireAdresse(api: Api, parametres: Readonly<Record<string, string>>): string {
  const manquants = api.parametres.filter((p) => (parametres[p.nom] ?? '').trim() === '').map((p) => p.nom);
  if (manquants.length > 0) throw new Error(`API « ${api.id} » : paramètre(s) manquant(s) : ${manquants.join(', ')}.`);
  const inconnus = Object.keys(parametres).filter((n) => !api.parametres.some((p) => p.nom === n));
  if (inconnus.length > 0) throw new Error(`API « ${api.id} » : paramètre(s) inconnu(s) : ${inconnus.join(', ')}.`);
  return api.adresse.replace(/\{([a-zA-Z0-9]+)\}/g, (_, nom: string) => encodeURIComponent((parametres[nom] ?? '').trim()));
}

// --- La forme d'une réponse -----------------------------------------------------------

export type OptionsForme = {
  /** Nombre maximal de lignes (le reste est annoncé, pas montré). Défaut : 40. */
  readonly maxLignes?: number;
  /** Nombre maximal de clés montrées par objet. Défaut : 15. */
  readonly maxCles?: number;
  /** Profondeur maximale. Défaut : 6. */
  readonly maxProfondeur?: number;
};

const typeDe = (v: unknown): string =>
  v === null ? 'nul' : Array.isArray(v) ? 'liste' : typeof v === 'number' ? 'nombre' : typeof v === 'boolean' ? 'booléen' : typeof v === 'string' ? 'texte' : 'objet';

const apercu = (v: unknown): string => {
  if (typeof v === 'string') return JSON.stringify(v.length > 40 ? `${v.slice(0, 40)}…` : v);
  return JSON.stringify(v);
};

/** Un nom de clé utilisable après un point (sinon : ["…"]). */
const acces = (cle: string) => (/^[A-Za-z_][A-Za-z0-9_]*$/.test(cle) ? `.${cle}` : `[${JSON.stringify(cle)}]`);

/**
 * La FORME d'une valeur JSON, en chemins que le modèle peut recopier dans « extraire » :
 *   reponse.current.temperature_2m : nombre (ex. 30.2)
 *   reponse.results : liste de 5 éléments ; le premier :
 *   reponse.results[0].name : texte (ex. "Douala")
 * Une liste homogène est décrite par son PREMIER élément ; une liste aux éléments de formes
 * différentes, élément par élément.
 */
export function resumerForme(valeur: unknown, options: OptionsForme = {}): string {
  const maxLignes = options.maxLignes ?? 40;
  const maxCles = options.maxCles ?? 15;
  const maxProfondeur = options.maxProfondeur ?? 6;
  const lignes: string[] = [];
  let coupe = 0;
  const ecrire = (ligne: string) => (lignes.length < maxLignes ? lignes.push(ligne) : coupe++);

  // Pile explicite (comme partout dans le projet) : pas de récursion sur une réponse profonde.
  const pile: { v: unknown; chemin: string; profondeur: number }[] = [{ v: valeur, chemin: 'reponse', profondeur: 0 }];
  while (pile.length > 0) {
    const { v, chemin, profondeur } = pile.pop() as (typeof pile)[number];
    const t = typeDe(v);
    if (t === 'liste') {
      const l = v as unknown[];
      if (l.length === 0) {
        ecrire(`${chemin} : liste vide`);
        continue;
      }
      const premier = l[0];
      if (typeDe(premier) !== 'objet' && typeDe(premier) !== 'liste') {
        ecrire(`${chemin} : liste de ${l.length} ${typeDe(premier)}(s) (ex. ${l.slice(0, 3).map(apercu).join(', ')})`);
        continue;
      }
      // Une liste HOMOGÈNE (mêmes types, mêmes clés) est décrite par son premier élément.
      // Sinon (Banque mondiale : [métadonnées, données]), chaque élément est décrit : le
      // chemin utile peut être dans le 2e (reponse[1][0].value).
      const signature = (x: unknown) => (typeDe(x) === 'objet' ? `objet:${Object.keys(x as object).join(',')}` : typeDe(x));
      if (l.every((x) => signature(x) === signature(premier))) {
        ecrire(`${chemin} : liste de ${l.length} élément(s), chacun de la forme de ${chemin}[0]`);
        if (profondeur < maxProfondeur) pile.push({ v: premier, chemin: `${chemin}[0]`, profondeur: profondeur + 1 });
      } else {
        const montres = Math.min(l.length, 5);
        ecrire(`${chemin} : liste de ${l.length} élément(s) de formes DIFFÉRENTES${montres < l.length ? ` (les ${montres} premiers sont montrés)` : ''}`);
        if (profondeur < maxProfondeur) for (let i = montres - 1; i >= 0; i--) pile.push({ v: l[i], chemin: `${chemin}[${i}]`, profondeur: profondeur + 1 });
      }
    } else if (t === 'objet') {
      const entrees = Object.entries(v as Record<string, unknown>);
      if (entrees.length === 0) ecrire(`${chemin} : objet vide`);
      if (profondeur >= maxProfondeur) {
        ecrire(`${chemin} : objet (${entrees.length} clés, non détaillé : trop profond)`);
        continue;
      }
      if (entrees.length > maxCles) ecrire(`${chemin} : objet de ${entrees.length} clés (les ${maxCles} premières sont montrées)`);
      // Empilées à l'envers : elles ressortent dans l'ordre de la réponse.
      for (const [cle, x] of entrees.slice(0, maxCles).reverse()) pile.push({ v: x, chemin: `${chemin}${acces(cle)}`, profondeur: profondeur + 1 });
    } else {
      ecrire(`${chemin} : ${t}${t === 'nul' ? '' : ` (ex. ${apercu(v)})`}`);
    }
  }
  if (coupe > 0) lignes.push(`… et ${coupe} ligne(s) de plus, non montrées`);
  return lignes.join('\n');
}

// --- Essayer une API pour de vrai -----------------------------------------------------

/** L'origine des applications générées en développement : sert à vérifier le CORS. */
export const ORIGINE_NAVIGATEUR = 'http://localhost:5173';

export type ResultatEssai =
  | {
      readonly ok: true;
      readonly statut: number;
      /** L'API autorise-t-elle un appel depuis le NAVIGATEUR (en-tête CORS) ? */
      readonly cors: boolean;
      readonly json: unknown;
      readonly forme: string;
      readonly dureeMs: number;
    }
  | { readonly ok: false; readonly erreur: string; readonly dureeMs: number };

export type Recuperer = (adresse: string, init: { headers: Record<string, string>; signal: AbortSignal }) => Promise<Response>;

/**
 * Un vrai GET, avec un délai maximal, et la forme de la réponse. Ne lève jamais d'exception.
 * `recuperer` est injecté (comme le client Ollama) : les tests passent un faux.
 */
export async function essayerApi(adresse: string, recuperer: Recuperer = fetch, delaiMs = 8000): Promise<ResultatEssai> {
  const debut = performance.now();
  const duree = () => Math.round(performance.now() - debut);
  if (!/^https?:\/\//.test(adresse)) return { ok: false, erreur: 'seules les adresses http(s) sont permises', dureeMs: 0 };
  try {
    const r = await recuperer(adresse, { headers: { Accept: 'application/json', Origin: ORIGINE_NAVIGATEUR }, signal: AbortSignal.timeout(delaiMs) });
    const texte = await r.text();
    if (!r.ok) return { ok: false, erreur: `HTTP ${r.status} : ${texte.slice(0, 200)}`, dureeMs: duree() };
    let json: unknown;
    try {
      json = JSON.parse(texte);
    } catch {
      return { ok: false, erreur: `la réponse n'est pas du JSON : ${texte.slice(0, 120)}`, dureeMs: duree() };
    }
    const cors = r.headers.get('access-control-allow-origin');
    return { ok: true, statut: r.status, cors: cors === '*' || cors === ORIGINE_NAVIGATEUR, json, forme: resumerForme(json), dureeMs: duree() };
  } catch (e) {
    const message = e instanceof Error ? (e.name === 'TimeoutError' ? `pas de réponse en ${delaiMs / 1000} s` : e.message) : String(e);
    return { ok: false, erreur: message, dureeMs: duree() };
  }
}

// --- Trouver un lieu (pour la météo) --------------------------------------------------

export type Lieu = { readonly nom: string; readonly pays: string; readonly latitude: number; readonly longitude: number };

/**
 * « Douala » → latitude et longitude, par l'API de géocodage. Le SERVICE le fait lui-même
 * (étape 5) : le modèle n'a pas à connaître les coordonnées des villes, ni à enchaîner
 * deux requêtes dans l'application.
 */
export async function trouverLieu(ville: string, recuperer: Recuperer = fetch): Promise<Lieu | null> {
  const api = CATALOGUE_API.find((a) => a.id === 'geocodage');
  if (api === undefined) return null;
  const r = await essayerApi(construireAdresse(api, { ville }), recuperer);
  if (!r.ok) return null;
  const premier = (r.json as { results?: { name?: unknown; country?: unknown; latitude?: unknown; longitude?: unknown }[] }).results?.[0];
  if (premier === undefined || typeof premier.latitude !== 'number' || typeof premier.longitude !== 'number') return null;
  return { nom: String(premier.name ?? ville), pays: String(premier.country ?? ''), latitude: premier.latitude, longitude: premier.longitude };
}
