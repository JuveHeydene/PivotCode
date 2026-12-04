// Le FLUX DE L'AGENT (étape 5) : des étapes FIXES, écrites dans le code, plutôt qu'un
// agent autonome qui choisirait lui-même ses outils (D191 bis : le modèle local est petit).
//
//   1. API ?      chercherApi (code) → si des candidates : le modèle CHOISIT (petit schéma JSON)
//   2. Essai      construireAdresse + trouverLieu + essayerApi (code) → la forme RÉELLE
//   3. Document   le modèle écrit le document complet (manuel + instruction + forme)
//   4. Réparer    réparations déterministes (code), toutes signalées
//   5. Juger      depuisImbrique : le NOYAU valide (D192)
//   6. Corriger   au plus 3 tours en tout ; le message dit QUOI FAIRE, pas seulement ce qui est faux
//
// Le service est SANS ÉTAT (D195) : tout arrive dans la demande, tout repart dans la réponse.
import { depuisImbrique } from '@plateforme/format-imbrique';
import type { DocumentImbrique, NoeudImbrique } from '@plateforme/format-imbrique';
import { analyserExpression, evaluer } from '@plateforme/noyau';
import type { Catalogue, ErreurModele } from '@plateforme/noyau';
import type { Message } from 'ollama';
import { CATALOGUE_API, chercherApi, construireAdresse, essayerApi, trouverLieu } from './api';
import type { Api, Recuperer } from './api';
import { MANUEL } from './manuel';
import type { Mesures, Modele } from './modele';
import { lireJsonReponse } from './json-reponse';
import { reparer, retirerLogique } from './reparer';
import type { Reparation } from './reparer';

export const TOURS_MAX = 3;

export type Demande = {
  readonly instruction: string;
  /** Le document actuel, au format imbriqué (il doit être VALIDE). */
  readonly document: unknown;
  /** Le chemin du composant sélectionné (racine.enfants[0]…), ou null. */
  readonly selection?: string | null;
};

/** Ce qui s'est passé pendant la demande : la matière du journal (étape 6) et du mémoire. */
export type Etape =
  | { readonly etape: 'choix-api'; readonly candidates: readonly string[]; readonly choix: string; readonly parametres: Record<string, string>; readonly mesures: Mesures }
  | { readonly etape: 'essai-api'; readonly api: string; readonly adresse: string; readonly ok: boolean; readonly cors?: boolean; readonly erreur?: string; readonly dureeMs: number }
  | {
      readonly etape: 'document';
      readonly tour: number;
      readonly valide: boolean;
      readonly reparations: readonly Reparation[];
      readonly erreurs: readonly string[];
      readonly mesures: Mesures;
    }
  /** Ollama a interrompu la génération (le modèle répétait sans fin) : un tour perdu, pas une panne. */
  | { readonly etape: 'boucle'; readonly tour: number; readonly erreur: string };

export type ResultatAgent =
  | {
      readonly succes: true;
      readonly document: DocumentImbrique;
      readonly resume: string;
      readonly reparations: readonly Reparation[];
      /** Valide pour le noyau, mais des doutes restent face aux VRAIES données (dernier tour). */
      readonly avertissements: readonly string[];
      readonly api: { readonly id: string; readonly adresse: string } | null;
      readonly tours: number;
      readonly etapes: readonly Etape[];
      readonly dureeMs: number;
    }
  | {
      readonly succes: false;
      readonly erreurs: readonly string[];
      readonly tours: number;
      readonly etapes: readonly Etape[];
      readonly dureeMs: number;
    };

export type Dependances = {
  readonly modele: Modele;
  readonly catalogue: Catalogue;
  readonly recuperer?: Recuperer;
  readonly apis?: readonly Api[];
  /** Le manuel envoyé au modèle. Défaut : MANUEL (l'évaluation le compare sans exemples). */
  readonly manuel?: string;
  /** Les réparations déterministes (étape 3). Défaut : oui (l'évaluation mesure ce qu'elles apportent). */
  readonly reparations?: boolean;
};

// --- 1 et 2 : l'API ---------------------------------------------------------------------

const PROMPT_CHOIX = `Tu aides un éditeur d'applications. On te donne une instruction et une liste d'API publiques.
Choisis l'API qui fournit les DONNÉES dont l'instruction a besoin, avec ses paramètres. Si l'instruction n'a besoin d'aucune donnée venant d'Internet (mise en page, formulaire, couleurs, textes fixes…), choisis "aucune".
Si l'API a besoin d'un lieu, donne le nom de la ville dans "ville" (sinon "ville": ""). Ne donne JAMAIS de latitude ni de longitude.
Réponds uniquement en JSON.`;

/** Les paramètres qu'on demande au modèle : latitude/longitude sont remplacées par « ville ». */
const aDesCoordonnees = (a: Api) => a.parametres.some((p) => p.nom === 'latitude') && a.parametres.some((p) => p.nom === 'longitude');

/**
 * Une API telle que le modèle la voit. Pour une API à coordonnées, on ne montre PAS latitude et
 * longitude : les montrer invitait le modèle à les donner lui-même, sans « ville », et le
 * géocodage n'avait plus rien à chercher (évaluation, cas 24).
 */
export const decrireApi = (a: Api): string => {
  const parametres = aDesCoordonnees(a)
    ? [...a.parametres.filter((p) => p.nom !== 'latitude' && p.nom !== 'longitude').map((p) => `${p.nom} (${p.description}, ex. ${p.exemple})`), 'ville : dans le champ "ville" (ex. Douala)']
    : a.parametres.map((p) => `${p.nom} (${p.description}, ex. ${p.exemple})`);
  return `- ${a.id} : ${a.description} Paramètres : ${parametres.length === 0 ? 'aucun' : parametres.join(', ')}.`;
};

export type ApiPrete = { readonly api: Api; readonly adresse: string; readonly forme: string; readonly cors: boolean; readonly json: unknown };

export async function preparerApi(demande: Demande, deps: Dependances, etapes: Etape[]): Promise<{ prete: ApiPrete | null; note: string }> {
  const candidates = chercherApi(demande.instruction, deps.apis ?? CATALOGUE_API);
  if (candidates.length === 0) return { prete: null, note: '' };

  const schema = {
    type: 'object',
    properties: {
      api: { type: 'string', enum: [...candidates.map((a) => a.id), 'aucune'] },
      ville: { type: 'string' },
      parametres: { type: 'object', additionalProperties: { type: 'string' } },
    },
    required: ['api', 'ville', 'parametres'],
  };
  const { texte, mesures } = await deps.modele.discuter({
    messages: [
      { role: 'system', content: PROMPT_CHOIX },
      { role: 'user', content: `Instruction : « ${demande.instruction} »\nAPI possibles :\n${candidates.map(decrireApi).join('\n')}\n- aucune : l'instruction n'a besoin d'aucune donnée d'une API.` },
    ],
    format: schema,
    temperature: 0,
  });
  let choix: { api?: unknown; ville?: unknown; parametres?: unknown } = {};
  try {
    choix = JSON.parse(texte) as typeof choix;
  } catch {
    // Choix illisible : on continue SANS API (le document peut encore être fait).
  }
  const parametres: Record<string, string> = {};
  if (typeof choix.parametres === 'object' && choix.parametres !== null) {
    for (const [k, v] of Object.entries(choix.parametres)) if (typeof v === 'string' || typeof v === 'number') parametres[k] = String(v);
  }
  const api = candidates.find((a) => a.id === choix.api);
  etapes.push({ etape: 'choix-api', candidates: candidates.map((a) => a.id), choix: api?.id ?? 'aucune', parametres, mesures });
  if (api === undefined) return { prete: null, note: '' };

  // Les coordonnées viennent du géocodage (D22-4f), jamais du modèle.
  if (aDesCoordonnees(api)) {
    const ville = typeof choix.ville === 'string' && choix.ville.trim() !== '' ? choix.ville : (parametres['ville'] ?? '');
    const lieu = ville === '' ? null : await trouverLieu(ville, deps.recuperer);
    if (lieu === null) return { prete: null, note: `Le lieu « ${ville} » est introuvable : explique-le dans "resume", sans ajouter de requête.` };
    parametres['latitude'] = String(lieu.latitude);
    parametres['longitude'] = String(lieu.longitude);
    delete parametres['ville'];
  }
  // On ne garde que les paramètres déclarés (le modèle en ajoute parfois).
  const declares = Object.fromEntries(api.parametres.map((p) => [p.nom, parametres[p.nom] ?? '']));
  let adresse: string;
  try {
    adresse = construireAdresse(api, declares);
  } catch (e) {
    return { prete: null, note: `L'API « ${api.id} » ne peut pas être utilisée (${(e as Error).message}) : explique-le dans "resume".` };
  }
  const essai = await essayerApi(adresse, deps.recuperer);
  etapes.push(
    essai.ok
      ? { etape: 'essai-api', api: api.id, adresse, ok: true, cors: essai.cors, dureeMs: essai.dureeMs }
      : { etape: 'essai-api', api: api.id, adresse, ok: false, erreur: essai.erreur, dureeMs: essai.dureeMs },
  );
  if (!essai.ok) return { prete: null, note: `L'API « ${api.nom} » ne répond pas en ce moment (${essai.erreur}) : explique-le dans "resume", sans ajouter de requête.` };
  return { prete: { api, adresse, forme: essai.forme, cors: essai.cors, json: essai.json }, note: '' };
}

// --- 3 à 6 : le document --------------------------------------------------------------

/**
 * La sélection, avec ce qu'elle CONTIENT : un chemin seul (« racine.enfants[0].enfants[1] ») ne
 * suffisait pas, le modèle ajoutait parfois un nouveau nœud au lieu de modifier celui-ci
 * (évaluation, cas 21).
 */
export function decrireSelection(document: DocumentImbrique, selection: string | null): string {
  if (selection === null) return 'Composant sélectionné : aucun.';
  let noeud: NoeudImbrique | undefined = /^racine(\.enfants\[\d+\])*$/.test(selection) ? document.racine : undefined;
  for (const m of selection.matchAll(/\[(\d+)\]/g)) noeud = noeud?.enfants?.[Number(m[1])];
  if (noeud === undefined) return `Composant sélectionné : ${selection}.`;
  return `Composant sélectionné : ${selection}, le ${noeud.composant} ${JSON.stringify(noeud.proprietes)}. L'instruction parle de CE nœud (« ce texte », « ce bouton ») : MODIFIE-LE à sa place, ne crée pas un autre nœud pour le remplacer.`;
}

export function messageUtilisateur(demande: Demande, document: DocumentImbrique, api: ApiPrete | null, note: string): string {
  return [
    `Instruction : « ${demande.instruction} »`,
    decrireSelection(document, demande.selection ?? null),
    ...(api === null
      ? []
      : [
          `API à utiliser : ${api.api.nom}, GET ${api.adresse}`,
          `Forme de sa réponse (chemins à recopier dans le champ extraire de la Requete, et nulle part ailleurs) :\n${api.forme}`,
        ]),
    ...(note === '' ? [] : [note]),
    `Document actuel : ${JSON.stringify(document)}`,
  ].join('\n');
}

/** Les noms des Variables et des Requetes d'un document (même invalide) : pour les conseils. */
function nomsDuDocument(doc: unknown): { variables: string[]; requetes: string[] } {
  const variables: string[] = [];
  const requetes: string[] = [];
  const pile: unknown[] = [typeof doc === 'object' && doc !== null ? (doc as Record<string, unknown>)['racine'] : undefined];
  while (pile.length > 0) {
    const n = pile.pop() as { composant?: unknown; proprietes?: { nom?: unknown }; enfants?: unknown } | undefined;
    if (typeof n !== 'object' || n === null) continue;
    const nom = n.proprietes?.nom;
    if (typeof nom === 'string' && n.composant === 'Variable') variables.push(nom);
    if (typeof nom === 'string' && n.composant === 'Requete') requetes.push(nom);
    if (Array.isArray(n.enfants)) pile.push(...(n.enfants as unknown[]));
  }
  return { variables, requetes };
}

/**
 * Le message de correction : chaque erreur du noyau, TELLE QUELLE (un fait, pas un reproche),
 * suivie de ce qu'il faut FAIRE quand on le sait. Essais de l'étape 4 : l'erreur seule ne
 * suffisait pas (3 tours bloqués sur la même erreur).
 */
export function messageCorrection(erreurs: readonly { readonly code?: string; readonly message: string }[], document: unknown): string {
  const { variables, requetes } = nomsDuDocument(document);
  const liste = (noms: string[]) => (noms.length === 0 ? 'aucune pour l’instant' : noms.join(', '));
  const lignes = erreurs.map((e) => {
    const variable = /la variable « ([^»]+) » n'existe pas/.exec(e.message)?.[1];
    if (variable !== undefined && variable.includes('.')) {
      return `- ${e.message}\n  → Relie à une variable SIMPLE : crée une Variable par champ (par exemple ${variable.replace(/\.(\w)/g, (_, c: string) => c.toUpperCase())}), sans objet.`;
    }
    if (variable !== undefined) {
      return `- ${e.message}\n  → Ajoute une Variable « ${variable} » dans l'Application (avec type et valeur de départ), ou utilise une variable existante : ${liste(variables)}.`;
    }
    const requete = /la requête « ([^»]+) » n'existe pas/.exec(e.message)?.[1];
    if (requete !== undefined) return `- ${e.message}\n  → Ajoute une Requete « ${requete} » dans l'Application, ou appelle une requête existante : ${liste(requetes)}.`;
    if (/n'existe que dans un conteneur répété/.test(e.message)) {
      return `- ${e.message}\n  → element et index ne s'utilisent que DANS les enfants d'un Conteneur, d'une Grille ou d'une Liste qui a repeterPour.`;
    }
    return `- ${e.message}`;
  });
  return `INVALIDE :\n${lignes.join('\n')}\nCorrige UNIQUEMENT ces points. Garde tout le reste identique : ne retire aucune Variable, aucune Requete, aucun composant. Rends le document complet.`;
}

/**
 * La vérification avec les VRAIES DONNÉES (étape 5). Le noyau juge la structure, mais il ne
 * connaît pas la réponse de l'API ; le service, lui, vient de l'appeler. Essai réel : un
 * Tableau aux en-têtes « Nom;Courriel » sur des objets {name, email} est VALIDE pour le
 * noyau… et s'affiche VIDE (une colonne lit le champ qui porte le nom de son en-tête).
 */
export type ErreurDonnees = { readonly code: 'DONNEES_ABSENTES'; readonly message: string };

export function verifierAvecDonnees(document: unknown, api: { readonly adresse: string; readonly json: unknown }): ErreurDonnees[] {
  const erreurs: ErreurDonnees[] = [];
  const noeuds: { composant?: unknown; proprietes?: Record<string, unknown> }[] = [];
  const pile: unknown[] = [typeof document === 'object' && document !== null ? (document as Record<string, unknown>)['racine'] : undefined];
  while (pile.length > 0) {
    const n = pile.pop() as { composant?: unknown; proprietes?: Record<string, unknown>; enfants?: unknown } | undefined;
    if (typeof n !== 'object' || n === null) continue;
    noeuds.push(n);
    if (Array.isArray(n.enfants)) pile.push(...(n.enfants as unknown[]));
  }
  // Les variables remplies par une requête vers NOTRE API, avec leur VRAIE valeur.
  const valeurs = new Map<string, unknown>();
  for (const n of noeuds) {
    const p = n.proprietes ?? {};
    if (n.composant !== 'Requete' || p['adresse'] !== api.adresse) continue;
    const extraire = typeof p['extraire'] === 'string' && p['extraire'].trim() !== '' ? p['extraire'] : 'reponse';
    let valeur: unknown;
    try {
      valeur = evaluer(analyserExpression(extraire), { reponse: api.json });
    } catch {
      continue; // expression invalide : le noyau l'a déjà dit
    }
    if (valeur === null || valeur === undefined) {
      erreurs.push({ code: 'DONNEES_ABSENTES', message: `Requete « ${String(p['nom'])} » : extraire « ${extraire} » ne donne RIEN sur la vraie réponse de l'API. Recopie exactement un chemin de la forme de la réponse.` });
    } else if (typeof p['resultat'] === 'string') valeurs.set(p['resultat'], valeur);
  }
  // Un Tableau relié à l'une de ces variables : chaque en-tête doit être un VRAI champ.
  for (const n of noeuds) {
    const p = n.proprietes ?? {};
    if (n.composant !== 'Tableau' || typeof p['donnees'] !== 'string' || !valeurs.has(p['donnees'].trim())) continue;
    const liste = valeurs.get(p['donnees'].trim());
    const premier = Array.isArray(liste) ? (liste[0] as unknown) : undefined;
    if (typeof premier !== 'object' || premier === null || Array.isArray(premier)) continue;
    const champs = Object.keys(premier);
    const entetes = String(p['entetes'] ?? '').split(';').map((e) => e.trim()).filter((e) => e !== '');
    const absents = entetes.filter((e) => !champs.includes(e));
    if (absents.length > 0) {
      erreurs.push({
        code: 'DONNEES_ABSENTES',
        message: `Tableau : chaque colonne lit le champ qui porte EXACTEMENT le nom de son en-tête ; ${absents.map((a) => `« ${a} »`).join(', ')} n'existe pas dans les éléments de « ${p['donnees']} ». Champs disponibles : ${champs.join(', ')}. Écris entetes avec ces noms, séparés par ; (par exemple "${champs.slice(0, 2).join(';')}").`,
      });
    }
  }
  return erreurs;
}

type ReponseModele = { readonly resume?: unknown; readonly document?: unknown };

/** Les erreurs lisibles d'une réponse qui n'est même pas un document. */
const pasUnDocument = (texte: string): ErreurModele[] => [
  { code: 'FORME_INVALIDE', message: `La réponse doit être un objet JSON {"resume": "…", "document": {…}}. Reçu : ${texte.slice(0, 120)}` },
];

/** Message renvoyé par le serveur Ollama quand il coupe une génération qui répète le même jeton. */
export const estUneBoucle = (e: unknown): boolean => e instanceof Error && /token repeat limit/.test(e.message);

/**
 * Phase 23 (étape 2, cas « accueil ») : `fetch` (undici, Node 24) abandonne une requête dont les
 * en-têtes ne sont pas arrivés en 300 s : « fetch failed », cause UND_ERR_HEADERS_TIMEOUT (mesuré :
 * 300,8 s contre un serveur muet). Avec stream: false, Ollama n'envoie ses en-têtes qu'à la fin :
 * une génération de plus de 5 minutes (≈ 2 300 jetons à 7,6 jetons/s, 7 fois la moyenne) finit
 * ainsi. Ollama répond, mais trop tard : ce n'est pas une panne (503), le tour est perdu, comme
 * pour une boucle. Ollama arrête alors la génération (journal : 500 après 5m0s), le GPU est libéré.
 */
export const estTropLongue = (e: unknown): boolean =>
  e instanceof Error && typeof e.cause === 'object' && e.cause !== null && (e.cause as { code?: unknown }).code === 'UND_ERR_HEADERS_TIMEOUT';
const REPRISE_APRES_LONGUE =
  'Ta réponse précédente a été coupée : au bout de 5 minutes, elle n’était pas finie. Recommence, en écrivant le document en entier une seule fois, sans rien répéter, avec seulement les propriétés nécessaires.';
const REPRISE_APRES_BOUCLE =
  'Ta réponse précédente a été coupée : tu répétais le même texte sans fin. Recommence, en écrivant le document en entier une seule fois, sans rien répéter.';

export async function executerAgent(demande: Demande, deps: Dependances): Promise<ResultatAgent> {
  const debut = performance.now();
  const duree = () => Math.round(performance.now() - debut);
  const etapes: Etape[] = [];

  // 0. Le document reçu doit être valide : l'agent ne répare pas l'existant.
  const depart = depuisImbrique(demande.document, deps.catalogue);
  if (!depart.succes) {
    return { succes: false, erreurs: depart.erreurs.map((e) => `Document reçu invalide : ${e.message}`), tours: 0, etapes, dureeMs: duree() };
  }
  const document = demande.document as DocumentImbrique;

  // 1 et 2.
  const { prete, note } = await preparerApi(demande, deps, etapes);

  // 3 à 6.
  const messages: Message[] = [
    { role: 'system', content: deps.manuel ?? MANUEL },
    { role: 'user', content: messageUtilisateur(demande, document, prete, note) },
  ];
  const fin = await produireDocument(messages, deps, etapes, prete === null ? undefined : (d) => verifierAvecDonnees(d, prete));
  return fin.succes
    ? { ...fin, api: prete === null ? null : { id: prete.api.id, adresse: prete.adresse }, etapes, dureeMs: duree() }
    : { ...fin, etapes, dureeMs: duree() };
}

/**
 * Une réponse du modèle, examinée : lecture JSON (avec la fusion des "enfants" en double),
 * réparations, puis le NOYAU. Utilisée par la boucle ET par la re-notation des réglages vision
 * (eval/vision/renoter.ts) : on re-note avec exactement le même code.
 */
export function examinerReponse(texte: string, deps: Pick<Dependances, 'catalogue' | 'reparations'> & { readonly sansLogique?: boolean }) {
  let reponse: ReponseModele | null = null;
  let fusions: readonly string[] = [];
  try {
    // Des "enfants" en double sont mis bout à bout (json-reponse.ts) ; sans réparations, JSON.parse.
    const lu = deps.reparations === false ? { valeur: JSON.parse(texte) as unknown, fusions: [] } : lireJsonReponse(texte);
    if (typeof lu.valeur === 'object' && lu.valeur !== null) reponse = lu.valeur as ReponseModele;
    fusions = lu.fusions;
  } catch {
    reponse = null;
  }
  const repares = deps.reparations === false ? { document: reponse?.document, reparations: [] } : reparer(reponse?.document, deps.catalogue);
  // /vision ne fait aucune logique (règle 10) : elle est retirée, pas « corrigée » (étape 5, « aide »).
  const sansLogique = deps.sansLogique === true && deps.reparations !== false ? retirerLogique(repares.document, deps.catalogue) : { document: repares.document, reparations: [] };
  const repare = sansLogique.document;
  const reparations: Reparation[] = [
    ...fusions.map((chemin): Reparation => ({ sorte: 'enfants', chemin: chemin.replace(/^document\.?/, '').replace(/\.enfants$/, ''), propriete: 'enfants', avant: '"enfants" en double', apres: 'listes mises bout à bout' })),
    ...repares.reparations,
    ...sansLogique.reparations,
  ];
  const verdict = reponse === null || reponse.document === undefined ? { succes: false as const, erreurs: pasUnDocument(texte) } : depuisImbrique(repare, deps.catalogue);
  return { reponse, repare, reparations, verdict };
}

export type ResultatBoucle =
  | {
      readonly succes: true;
      readonly document: DocumentImbrique;
      readonly resume: string;
      readonly reparations: readonly Reparation[];
      readonly avertissements: readonly string[];
      readonly tours: number;
    }
  | { readonly succes: false; readonly erreurs: readonly string[]; readonly tours: number };

/**
 * La boucle commune à /agent et /vision (phase 23) : le modèle propose, les réparations
 * s'appliquent, le NOYAU juge, et les erreurs repartent au modèle (TOURS_MAX tours au plus).
 * `controler` ajoute des vérifications après le noyau (les vraies données d'une API).
 * `messages` est complété en place (réponses et corrections).
 */
export async function produireDocument(
  messages: Message[],
  deps: Pick<Dependances, 'modele' | 'catalogue' | 'reparations'> & { readonly format?: 'json' | Record<string, unknown>; readonly sansLogique?: boolean },
  etapes: Etape[],
  controler: (document: unknown) => readonly { readonly message: string }[] = () => [],
): Promise<ResultatBoucle> {
  let dernieres: string[] = [];
  for (let tour = 1; tour <= TOURS_MAX; tour++) {
    let appel: Awaited<ReturnType<Dependances['modele']['discuter']>>;
    try {
      appel = await deps.modele.discuter({ messages, format: deps.format ?? 'json', temperature: 0.1 });
    } catch (e) {
      // Seule une génération qui s'égare (boucle, plus de 5 min) coûte un tour ; une vraie panne
      // (Ollama arrêté) remonte (503).
      const longue = estTropLongue(e);
      if (!estUneBoucle(e) && !longue) throw e;
      const erreur = longue ? 'génération de plus de 5 minutes, abandonnée (UND_ERR_HEADERS_TIMEOUT)' : (e as Error).message;
      dernieres = [longue ? 'Le modèle n’a pas fini sa réponse en 5 minutes.' : `Le modèle a répété le même texte sans fin (Ollama : « ${erreur} »).`];
      etapes.push({ etape: 'boucle', tour, erreur });
      messages.push({ role: 'user', content: longue ? REPRISE_APRES_LONGUE : REPRISE_APRES_BOUCLE });
      continue;
    }
    const { texte, mesures } = appel;
    const { reponse, repare, reparations, verdict } = examinerReponse(texte, deps);
    // Valide pour le noyau ? Alors les vérifications en plus (les VRAIES données d'une API).
    const donnees = verdict.succes ? controler(repare) : [];
    const erreurs: readonly { readonly message: string }[] = verdict.succes ? donnees : verdict.erreurs;
    dernieres = erreurs.map((e) => e.message);
    etapes.push({ etape: 'document', tour, valide: verdict.succes && donnees.length === 0, reparations, erreurs: dernieres, mesures });

    // Au dernier tour, un document VALIDE est rendu même si un doute reste sur les données :
    // il est signalé (avertissements), l'utilisateur décide.
    if (verdict.succes && (donnees.length === 0 || tour === TOURS_MAX)) {
      return {
        succes: true,
        document: repare as DocumentImbrique,
        resume: typeof reponse?.resume === 'string' ? reponse.resume : '',
        reparations,
        avertissements: donnees.map((e) => e.message),
        tours: tour,
      };
    }
    // Le modèle repart de SA réponse déjà RÉPARÉE : il n'a pas à refaire les petites fautes.
    const precedente = reponse?.document === undefined ? texte : JSON.stringify({ resume: reponse.resume, document: repare });
    messages.push({ role: 'assistant', content: precedente }, { role: 'user', content: messageCorrection(erreurs, repare) });
  }
  return { succes: false, erreurs: dernieres, tours: TOURS_MAX };
}
