// RÉPARATIONS DÉTERMINISTES de la réponse du modèle, AVANT la validation par le noyau.
//
// Le langage naturel dit « rouge », « noir » ; le document pivot attend un rôle du
// thème (« danger », qui suit le thème) ou une couleur libre « #rrggbb ». Le modèle
// recopie le mot de l'utilisateur malgré la règle écrite (essais réels de l'étape 3 :
// « rouge », puis « noir »). Plutôt qu'un aller-retour de correction (≈ 4 s), on
// traduit ici, sans aucun doute possible, et on SIGNALE chaque traduction.
//
// Sept réparations, toutes VÉRIFIÉES (essais réels des étapes 3 et 4) :
// - noms : une Variable ou une Requete nommée « prénom » ou « date naissance » → « prenom »,
//   « dateNaissance », renommée PARTOUT où elle est citée (jamais dans un texte entre guillemets) ;
// - couleurs : « noir » → #000000 ;
// - actions : « définir a = 1 ; définir b = 2 » → une action par ligne, SEULEMENT si le
//   vrai analyseur du noyau accepte le résultat (un « ; » dans un texte reste intact) ;
// - « reponse » hors d'extraire : "{{ reponse[1][0].value }}" → "{{ population }}", SEULEMENT
//   si une Requete a EXACTEMENT ce chemin dans extraire, et range sa valeur dans population ;
// - Tableau relié à des données (donnees) sans « lignes » : lignes = "" ;
// - propriétés inconnues : retirées d'un composant CONNU qui ne les a pas (x / y d'un enfant
//   de Conteneur, « requis » sur une ListeDeroulante) : elles n'auraient aucun effet.
//
// Seules les réparations SANS AMBIGUÏTÉ sont faites ici. Tout le reste reste au noyau,
// qui juge (D192), et à la boucle de correction (étape 5).
import { analyserActions, COULEURS, enfantPermis } from '@plateforme/noyau';
import type { Catalogue } from '@plateforme/noyau';

/** Les noms de couleur courants en français (masculin, féminin, pluriel) → #rrggbb. */
export const COULEURS_NOMMEES: Readonly<Record<string, string>> = (() => {
  const base: Record<string, string> = {
    noir: '#000000',
    rouge: '#e03131',
    vert: '#2f9e44',
    bleu: '#1971c2',
    jaune: '#fcc419',
    orange: '#f08c00',
    violet: '#7048e8',
    rose: '#e64980',
    marron: '#8b5a2b',
    turquoise: '#12b886',
    beige: '#f5f0e1',
    'bleu ciel': '#74c0fc',
    'bleu marine': '#1c2a5a',
    'vert clair': '#8ce99a',
    'vert foncé': '#2b8a3e',
    'gris foncé': '#495057',
    'gris clair': '#dee2e6',
    or: '#d4a017',
    argent: '#c0c0c0',
  };
  // Les formes accordées : noire, rouges, verte, vertes, bleue, violette, grise, blanche…
  const formes: Record<string, string> = { ...base };
  const feminin: Record<string, string> = { noir: 'noire', vert: 'verte', bleu: 'bleue', violet: 'violette' };
  for (const [nom, hex] of Object.entries(base)) {
    formes[`${nom}s`] = hex;
    const f = feminin[nom];
    if (f !== undefined) {
      formes[f] = hex;
      formes[`${f}s`] = hex;
    }
  }
  // Deux couleurs existent déjà dans la palette du thème : on renvoie vers elles.
  Object.assign(formes, { grise: 'gris', grises: 'gris', blanche: 'blanc', blanches: 'blanc', blancs: 'blanc' });
  return formes;
})();

export type Reparation = {
  readonly sorte: 'couleur' | 'actions' | 'position' | 'inconnue' | 'reponse' | 'nom' | 'tableau' | 'page' | 'choix' | 'proprietes' | 'liste' | 'enfants' | 'numero' | 'regroupement' | 'escalier' | 'logique';
  readonly chemin: string;
  readonly propriete: string;
  readonly avant: string;
  /** null : la propriété a été retirée. */
  readonly apres: string | null;
};

type NoeudLibre = { composant?: unknown; proprietes?: unknown; enfants?: unknown };
const estObjet = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

/**
 * Phase 23 (étape 2, cas « taches ») : le modèle recopie « 1. Choisir le sujet » dans une Liste
 * numérotée, qui affiche DÉJÀ « 1. » : l'écran montre « 1. 1. Choisir le sujet ». Une règle du
 * manuel n'y a rien changé (variante v4, mesurée). Sans ambiguïté seulement si CHAQUE Texte de la
 * liste commence par SON numéro, dans l'ordre (1., 2., 3.…) ; pour une liste à puces, si chacun
 * commence par la même puce (•, -, *). Sinon, rien n'est touché.
 */
function retirerNumeros(liste: Record<string, unknown>, catalogue: Catalogue, chemin: string, reparations: Reparation[]): void {
  const enfants = liste['enfants'] as unknown[];
  // Les enfants sont parcourus APRÈS la liste : leurs propriétés mal rangées (« propriete »…) sont
  // ramenées dès maintenant, sinon leur texte resterait invisible ici (variante v2, cas « taches »).
  enfants.forEach((e, i) => {
    if (estObjet(e)) ramenerProprietes(e, catalogue, 'Liste', `${chemin}.enfants[${i}]`, reparations);
  });
  const proprietes = estObjet(liste['proprietes']) ? liste['proprietes'] : {};
  const textes = enfants.map((e) => (estObjet(e) && e['composant'] === 'Texte' && estObjet(e['proprietes']) && typeof e['proprietes']['contenu'] === 'string' ? e['proprietes'] : null));
  if (textes.length === 0 || textes.some((t) => t === null)) return;
  const contenus = textes.map((t) => (t as Record<string, unknown>)['contenu'] as string);
  const numerotee = proprietes['numerotee'] === true;
  const motif = (i: number) => (numerotee ? new RegExp(`^\\s*${i + 1}\\s*[.)]\\s+`) : /^\s*[•\-*]\s+/);
  if (!contenus.every((c, i) => motif(i).test(c))) return;
  if (!numerotee && new Set(contenus.map((c) => c.trim()[0])).size !== 1) return;
  contenus.forEach((c, i) => {
    const apres = c.replace(motif(i), '');
    (textes[i] as Record<string, unknown>)['contenu'] = apres;
    reparations.push({ sorte: 'numero', chemin: `${chemin}.enfants[${i}]`, propriete: 'Texte.contenu', avant: c, apres });
  });
}

/**
 * Phase 23 (étape 2, blocage 5) : le modèle ferme trop tôt la liste du Conteneur principal, et la
 * suite de l'interface devient des enfants DIRECTS de la Page. Une Page place ses enfants en
 * absolu : sans x ni y, tous tombent en (0, 0), les uns SUR les autres (rendu vu sur « accueil »).
 * Sans ambiguïté seulement si le premier enfant est un Conteneur en (0, 0) et qu'AUCUN des
 * suivants n'a de x ni de y : ils vont alors, dans l'ordre, à la fin de ce Conteneur (le flux).
 * Un enfant placé (x ou y), comme ceux de l'agent de la phase 22, ne déclenche rien.
 */
function regrouperPage(page: Record<string, unknown>, catalogue: Catalogue, chemin: string, reparations: Reparation[]): void {
  const enfants = page['enfants'] as unknown[];
  if (enfants.length < 2) return;
  enfants.forEach((e, i) => {
    if (estObjet(e)) ramenerProprietes(e, catalogue, 'Page', `${chemin}.enfants[${i}]`, reparations);
  });
  const [premier, ...suivants] = enfants;
  if (!estObjet(premier) || premier['composant'] !== 'Conteneur') return;
  const p = estObjet(premier['proprietes']) ? premier['proprietes'] : {};
  if ((p['x'] ?? 0) !== 0 || (p['y'] ?? 0) !== 0) return;
  const place = (e: unknown) => !estObjet(e) || (estObjet(e['proprietes']) && ('x' in e['proprietes'] || 'y' in e['proprietes']));
  if (suivants.some(place)) return;
  premier['enfants'] = [...(Array.isArray(premier['enfants']) ? premier['enfants'] : []), ...suivants];
  page['enfants'] = [premier];
  reparations.push({
    sorte: 'regroupement',
    chemin,
    propriete: 'Page.enfants',
    avant: `${suivants.length} enfant(s) de la Page sans position, posés en (0, 0)`,
    apres: `à la fin du Conteneur ${chemin}.enfants[0]`,
  });
}

/**
 * Phase 23 (étape 5, jeu de test, cas « article ») : l'« escalier ». À chaque nouvel élément, le
 * modèle remonte d'un niveau : le Conteneur se ferme, puis la Page, et le dernier élément (un
 * Lien) devient enfant de l'APPLICATION, où le catalogue ne le permet pas. Les tours de correction
 * ne font que déplacer la marche (3 tours vus, 3 marches différentes). Un élément visible ne peut
 * aller qu'à la fin de la Page qui le PRÉCÈDE : il y est remis (puis `regrouperPage` le ramène
 * dans le flux). Sans Page avant lui, rien n'est touché.
 */
function redescendre(racine: unknown, catalogue: Catalogue, reparations: Reparation[]): void {
  if (!estObjet(racine) || !Array.isArray(racine['enfants'])) return;
  const app = typeof racine['composant'] === 'string' ? catalogue.trouver(racine['composant']) : undefined;
  const defPage = catalogue.trouver('Page');
  if (app === undefined || defPage === undefined) return;
  const gardes: unknown[] = [];
  let page: Record<string, unknown> | null = null;
  for (const [i, enfant] of (racine['enfants'] as unknown[]).entries()) {
    const def = estObjet(enfant) && typeof enfant['composant'] === 'string' ? catalogue.trouver(enfant['composant']) : undefined;
    if (def !== undefined && def.nom === 'Page') page = enfant as Record<string, unknown>;
    if (def !== undefined && page !== null && !enfantPermis(app, def) && enfantPermis(defPage, def)) {
      page['enfants'] = [...(Array.isArray(page['enfants']) ? page['enfants'] : []), enfant];
      reparations.push({ sorte: 'escalier', chemin: `racine.enfants[${i}]`, propriete: `${def.nom} (enfant de ${app.nom})`, avant: `enfant de ${app.nom}`, apres: 'à la fin de la Page qui le précède' });
    } else gardes.push(enfant);
  }
  racine['enfants'] = gardes;
}

/** Les autres noms sous lesquels un modèle range les propriétés d'un nœud. */
// « propriete » (singulier) : la forme RÉELLEMENT vue (étape 2, variante v2, 4 cas sur 6) ;
// les autres sont celles essayées à l'étape 1, quand la réponse fautive n'avait pas été gardée.
const AUTRES_CLES_PROPRIETES = ['propriete', 'propriété', 'properties', 'props', 'propriétés', 'proprietés', 'attributs', 'attributes'] as const;
const CLES_DU_NOEUD = new Set(['id', 'composant', 'proprietes', 'enfants']);

/**
 * Phase 23 : le format imbriqué IGNORE une clé de nœud qu'il ne connaît pas. Des propriétés
 * rangées sous « properties », ou posées à côté de « composant », sont donc perdues, et le noyau
 * dit seulement « propriété obligatoire absente » : 3 tours de correction sans effet (essai réel
 * de /vision). On les remet dans « proprietes » quand c'est sans ambiguïté :
 *   - une autre clé connue (properties, props…) qui contient un objet ;
 *   - une clé posée sur le nœud qui est une propriété de CE composant (ou x / y donnés par le parent).
 * Ce qui est déjà dans « proprietes » garde la priorité.
 */
function ramenerProprietes(noeud: Record<string, unknown>, catalogue: Catalogue, parent: string | null, chemin: string, reparations: Reparation[]): void {
  const composant = noeud['composant'];
  if (typeof composant !== 'string' || catalogue.trouver(composant) === undefined) return;
  const proprietes: Record<string, unknown> = estObjet(noeud['proprietes']) ? noeud['proprietes'] : {};
  const fournies = new Set(parent === null ? [] : catalogue.proprietesAttachees(parent).map((p) => p.nom));
  for (const cle of Object.keys(noeud)) {
    if (CLES_DU_NOEUD.has(cle)) continue;
    const valeur = noeud[cle];
    if ((AUTRES_CLES_PROPRIETES as readonly string[]).includes(cle) && estObjet(valeur)) {
      for (const [nom, v] of Object.entries(valeur)) if (!(nom in proprietes)) proprietes[nom] = v;
      delete noeud[cle];
      reparations.push({ sorte: 'proprietes', chemin, propriete: `${composant}.${cle}`, avant: cle, apres: 'proprietes' });
    } else if (catalogue.trouverPropriete(composant, cle) !== undefined || fournies.has(cle)) {
      if (!(cle in proprietes)) proprietes[cle] = valeur;
      delete noeud[cle];
      reparations.push({ sorte: 'proprietes', chemin, propriete: `${composant}.${cle}`, avant: `${cle} (à côté de « composant »)`, apres: `proprietes.${cle}` });
    }
  }
  noeud['proprietes'] = proprietes;
}

/** Traduit une valeur de couleur, ou rend null si elle n'a pas à changer. */
export function traduireCouleur(valeur: string): string | null {
  const v = valeur.trim().toLowerCase().replace(/\s+/g, ' ');
  if ((COULEURS as readonly string[]).includes(v)) return v === valeur ? null : v; // « Danger » → « danger »
  if (/^#[0-9a-f]{6}$/.test(v)) return v === valeur ? null : v;
  const court = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/.exec(v); // #000 → #000000
  if (court !== null) return `#${court[1]}${court[1]}${court[2]}${court[2]}${court[3]}${court[3]}`;
  return COULEURS_NOMMEES[v] ?? null;
}

/** Coupe sur les « ; » qui ne sont PAS dans un texte entre guillemets. */
function couperHorsGuillemets(source: string): string[] {
  const morceaux: string[] = [];
  let courant = '';
  let guillemet: string | null = null;
  for (const c of source) {
    if (guillemet !== null) {
      if (c === guillemet) guillemet = null;
    } else if (c === '"' || c === "'") guillemet = c;
    else if (c === ';') {
      morceaux.push(courant);
      courant = '';
      continue;
    }
    courant += c;
  }
  morceaux.push(courant);
  return morceaux.map((m) => m.trim()).filter((m) => m !== '');
}

/** Des actions écrites sur une ligne avec des « ; » → une par ligne, si (et seulement si) le noyau l'accepte. */
export function traduireActions(valeur: string): string | null {
  try {
    analyserActions(valeur);
    return null; // déjà correct
  } catch {
    const lignes = valeur.split('\n').flatMap(couperHorsGuillemets).join('\n');
    if (lignes === valeur) return null;
    try {
      analyserActions(lignes);
      return lignes;
    } catch {
      return null; // pas réparable sans deviner : le noyau jugera
    }
  }
}

const MOTIF_NOM = /^[A-Za-z_][A-Za-z0-9_]*$/;

/** « prénom » → « prenom », « date de naissance » → « dateDeNaissance », « 2e choix » → « _2eChoix ». null si impossible. */
export function nomValide(nom: string): string | null {
  if (MOTIF_NOM.test(nom)) return null;
  const mots = nom
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .split(/[^A-Za-z0-9_]+/)
    .filter((m) => m !== '');
  if (mots.length === 0) return null;
  const colle = mots.map((m, i) => (i === 0 ? m : m.charAt(0).toUpperCase() + m.slice(1))).join('');
  const resultat = /^[0-9]/.test(colle) ? `_${colle}` : colle;
  return MOTIF_NOM.test(resultat) ? resultat : null;
}

/** Renomme des identifiants dans une EXPRESSION, sans toucher aux textes entre guillemets ni aux champs (a.prénom). */
export function renommerDansExpression(expression: string, noms: ReadonlyMap<string, string>): string {
  let sortie = '';
  let i = 0;
  while (i < expression.length) {
    const c = expression[i] ?? '';
    if (c === '"' || c === "'") {
      const fin = expression.indexOf(c, i + 1);
      const bout = fin < 0 ? expression.slice(i) : expression.slice(i, fin + 1);
      sortie += bout;
      i += bout.length;
      continue;
    }
    const mot = /^[\p{L}_][\p{L}\p{N}_]*/u.exec(expression.slice(i))?.[0];
    if (mot !== undefined) {
      const precedent = sortie.trimEnd().at(-1);
      sortie += precedent !== '.' && noms.has(mot) ? (noms.get(mot) as string) : mot;
      i += mot.length;
      continue;
    }
    sortie += c;
    i++;
  }
  return sortie;
}

/** Les liaisons « {{ … }} » d'un texte (pas celles échappées par \{{). */
const renommerDansLiaisons = (texte: string, noms: ReadonlyMap<string, string>) =>
  texte.replace(/(?<!\\)\{\{([\s\S]*?)\}\}/g, (_, e: string) => `{{${renommerDansExpression(e, noms)}}}`);

/** Une ligne d'actions : « définir X = expr » renomme X et l'expression ; « appeler R » renomme R. */
const renommerDansActions = (texte: string, noms: ReadonlyMap<string, string>) =>
  texte
    .split('\n')
    .map((ligne) => {
      const def = /^(\s*d[ée]finir\s+)([\p{L}_][\p{L}\p{N}_]*)(\s*=\s*)([\s\S]*)$/u.exec(ligne);
      if (def !== null) return `${def[1]}${noms.get(def[2] ?? '') ?? def[2]}${def[3]}${renommerDansExpression(def[4] ?? '', noms)}`;
      const app = /^(\s*appeler\s+)([\p{L}_][\p{L}\p{N}_]*)(\s*)$/u.exec(ligne);
      if (app !== null) return `${app[1]}${noms.get(app[2] ?? '') ?? app[2]}${app[3]}`;
      const notif = /^(\s*notifier\s+)([\s\S]*)$/u.exec(ligne);
      if (notif !== null) return `${notif[1]}${renommerDansExpression(notif[2] ?? '', noms)}`;
      return ligne;
    })
    .join('\n');

/** Les Variables et Requetes au nom invalide : ancien nom → nouveau nom (sans collision). */
function nomsARenommer(racine: unknown): Map<string, string> {
  const existants = new Set<string>();
  const fautifs: string[] = [];
  const pile: unknown[] = [racine];
  while (pile.length > 0) {
    const n = pile.pop();
    if (!estObjet(n)) continue;
    const p = n['proprietes'];
    if ((n['composant'] === 'Variable' || n['composant'] === 'Requete') && estObjet(p) && typeof p['nom'] === 'string') {
      if (MOTIF_NOM.test(p['nom'])) existants.add(p['nom']);
      else fautifs.push(p['nom']);
    }
    if (Array.isArray(n['enfants'])) pile.push(...(n['enfants'] as unknown[]));
  }
  const noms = new Map<string, string>();
  for (const ancien of fautifs) {
    const nouveau = nomValide(ancien);
    if (nouveau === null || existants.has(nouveau)) continue; // collision : il faudrait choisir, le noyau jugera
    existants.add(nouveau);
    noms.set(ancien, nouveau);
  }
  return noms;
}

/** Remplace, dans une expression, chaque chemin `reponse…` connu par sa variable (frontières respectées). */
export function remplacerChemins(expression: string, chemins: ReadonlyMap<string, string>): string {
  let resultat = expression;
  for (const [chemin, variable] of chemins) {
    const echappe = chemin.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    resultat = resultat.replace(new RegExp(`(?<![\\p{L}\\p{N}_.])${echappe}(?![\\p{L}\\p{N}_.\\[])`, 'gu'), variable);
  }
  return resultat;
}

/** Les requêtes du document : chemin « extraire » exact → variable « resultat ». */
function cheminsDesRequetes(racine: unknown): Map<string, string> {
  const chemins = new Map<string, string>();
  const pile: unknown[] = [racine];
  while (pile.length > 0) {
    const n = pile.pop();
    if (!estObjet(n)) continue;
    const p = n['proprietes'];
    if (n['composant'] === 'Requete' && estObjet(p) && typeof p['extraire'] === 'string' && typeof p['resultat'] === 'string') {
      const extraire = p['extraire'].replace(/\s+/g, '');
      if (/^reponse[.[]/.test(extraire) && p['resultat'] !== '') chemins.set(extraire, p['resultat']);
    }
    if (Array.isArray(n['enfants'])) pile.push(...(n['enfants'] as unknown[]));
  }
  return chemins;
}

/**
 * Parcourt le document imbriqué (sans le supposer valide) et traduit les couleurs des
 * propriétés de type couleur. Rend une COPIE : l'entrée n'est jamais modifiée.
 */
/** Un identifiant de page lisible et unique, tiré de son chemin (« /a-propos » → « page-a-propos »). */
function idDePage(chemin: unknown, rang: number, pris: Set<string>): string {
  const morceau = typeof chemin === 'string' ? chemin.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') : '';
  const base = `page-${morceau === '' ? rang + 1 : morceau}`;
  let id = base;
  for (let n = 2; pris.has(id); n++) id = `${base}-${n}`;
  pris.add(id);
  return id;
}

/**
 * versPage attend l'IDENTIFIANT d'une Page ; le modèle écrit souvent son CHEMIN (« /produits »)
 * ou son titre (évaluation, cas 16). Si une Page correspond, elle reçoit un id (au besoin) et
 * versPage le reprend ; sinon, la navigation est retirée (versPage = "") : un bouton qui ne mène
 * nulle part vaut mieux qu'un document refusé.
 */
function reparerVersPage(racine: unknown, reparations: Reparation[]): void {
  const pages: Record<string, unknown>[] = [];
  const liens: { proprietes: Record<string, unknown>; composant: string; chemin: string }[] = [];
  const pris = new Set<string>();
  const pile: { noeud: unknown; chemin: string }[] = [{ noeud: racine, chemin: 'racine' }];
  while (pile.length > 0) {
    const { noeud, chemin } = pile.pop() as (typeof pile)[number];
    if (!estObjet(noeud)) continue;
    if (typeof noeud['id'] === 'string') pris.add(noeud['id']);
    const proprietes = noeud['proprietes'];
    if (noeud['composant'] === 'Page') pages.push(noeud);
    if (estObjet(proprietes) && typeof proprietes['versPage'] === 'string' && proprietes['versPage'] !== '') liens.push({ proprietes, composant: String(noeud['composant']), chemin });
    // Empilés à l'envers : on les dépile dans l'ORDRE du document (les pages sont numérotées ainsi).
    if (Array.isArray(noeud['enfants'])) for (let i = noeud['enfants'].length - 1; i >= 0; i--) pile.push({ noeud: noeud['enfants'][i], chemin: `${chemin}.enfants[${i}]` });
  }
  const simplifier = (x: unknown) => (typeof x === 'string' ? x.trim().toLowerCase().replace(/^\/+|\/+$/g, '') : null);
  for (const { proprietes, composant, chemin } of liens) {
    const cible = proprietes['versPage'] as string;
    if (pages.some((p) => p['id'] === cible)) continue;
    const page = pages.find((p) => {
      const pr = estObjet(p['proprietes']) ? p['proprietes'] : {};
      return simplifier(pr['chemin']) === simplifier(cible) || simplifier(pr['titre']) === simplifier(cible);
    });
    if (page !== undefined && typeof page['id'] !== 'string') page['id'] = idDePage(estObjet(page['proprietes']) ? page['proprietes']['chemin'] : null, pages.indexOf(page), pris);
    const apres = page === undefined ? '' : (page['id'] as string);
    proprietes['versPage'] = apres;
    reparations.push({ sorte: 'page', chemin, propriete: `${composant}.versPage`, avant: cible, apres });
  }
}

export function reparer(document: unknown, catalogue: Catalogue): { document: unknown; reparations: Reparation[] } {
  const reparations: Reparation[] = [];
  if (!estObjet(document)) return { document, reparations };
  const copie = structuredClone(document) as Record<string, unknown>;
  redescendre(copie['racine'], catalogue, reparations);
  reparerVersPage(copie['racine'], reparations);
  // Les noms de propriétés qu'un parent peut donner à ses enfants (x, y…).
  // D'abord les noms (les autres réparations voient alors les noms corrigés).
  const noms = nomsARenommer(copie['racine']);
  const chemins = new Map([...cheminsDesRequetes(copie['racine'])].map(([c, v]) => [c, noms.get(v) ?? v]));
  const attachables = new Set(catalogue.lister().flatMap((d) => (d.proprietesEnfants ?? []).map((p) => p.nom)));
  const pile: { noeud: unknown; chemin: string; parent: string | null }[] = [{ noeud: copie['racine'], chemin: 'racine', parent: null }];
  while (pile.length > 0) {
    const { noeud, chemin, parent } = pile.pop() as (typeof pile)[number];
    if (!estObjet(noeud)) continue;
    ramenerProprietes(noeud, catalogue, parent, chemin, reparations);
    const { composant, proprietes, enfants } = noeud as NoeudLibre;
    if (composant === 'Liste' && Array.isArray(enfants)) retirerNumeros(noeud, catalogue, chemin, reparations);
    if (composant === 'Page' && Array.isArray(enfants)) regrouperPage(noeud, catalogue, chemin, reparations);
    if (typeof composant === 'string' && estObjet(proprietes)) {
      // Un Tableau relié à des données (donnees) n'a pas de lignes écrites à la main : "" (essai réel de l'étape 5).
      if (composant === 'Tableau' && typeof proprietes['donnees'] === 'string' && proprietes['donnees'].trim() !== '' && proprietes['lignes'] === undefined) {
        proprietes['lignes'] = '';
        reparations.push({ sorte: 'tableau', chemin, propriete: 'Tableau.lignes', avant: '(absente)', apres: '' });
      }
      const fournies = new Set(parent === null ? [] : catalogue.proprietesAttachees(parent).map((p) => p.nom));
      for (const [nom, valeur] of Object.entries(proprietes)) {
        // Une propriété que ce composant n'a pas (et que son parent ne lui donne pas) ne peut
        // rien faire : on la retire. x / y dans un Conteneur, « requis » sur une ListeDeroulante…
        if (catalogue.trouver(composant) !== undefined && catalogue.trouverPropriete(composant, nom) === undefined && !fournies.has(nom)) {
          delete proprietes[nom];
          reparations.push({ sorte: attachables.has(nom) ? 'position' : 'inconnue', chemin, propriete: `${composant}.${nom}`, avant: JSON.stringify(valeur), apres: null });
          continue;
        }
        // Un choix écrit en nombre (« niveau »: 2) alors que les choix sont des TEXTES ("1"…"6") :
        // sans ambiguïté, si ce nombre écrit en texte est l'un des choix (phase 23).
        const defChoix = catalogue.trouverPropriete(composant, nom);
        if (typeof valeur === 'number' && defChoix?.type === 'choix' && defChoix.choix.includes(String(valeur))) {
          proprietes[nom] = String(valeur);
          reparations.push({ sorte: 'choix', chemin, propriete: `${composant}.${nom}`, avant: JSON.stringify(valeur), apres: String(valeur) });
          continue;
        }
        // Une liste écrite en tableau JSON (["Gratuite", "Pro"]) là où le catalogue attend une
        // valeur par ligne ; des rangées [["Awa", "Dakar"], …] là où il attend « a;b » par ligne.
        if (Array.isArray(valeur) && defChoix?.type === 'texte' && (defChoix.presentation === 'liste' || defChoix.presentation === 'tableau')) {
          const simple = (v: unknown) => typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean';
          const texte =
            defChoix.presentation === 'liste' && valeur.every(simple)
              ? valeur.map(String).join('\n')
              : defChoix.presentation === 'tableau' && valeur.every((r) => Array.isArray(r) && r.every(simple))
                ? (valeur as unknown[][]).map((r) => r.map(String).join(';')).join('\n')
                : null;
          if (texte !== null) {
            proprietes[nom] = texte;
            reparations.push({ sorte: 'liste', chemin, propriete: `${composant}.${nom}`, avant: JSON.stringify(valeur), apres: texte });
          }
          continue;
        }
        if (typeof valeur !== 'string') continue;
        const def = catalogue.trouverPropriete(composant, nom);
        if (noms.size > 0 && def?.type === 'texte') {
          const renomme =
            (composant === 'Variable' || composant === 'Requete') && nom === 'nom'
              ? (noms.get(valeur) ?? valeur)
              : def.presentation === 'variable'
                ? (noms.get(valeur) ?? valeur)
                : def.presentation === 'actions'
                  ? renommerDansActions(valeur, noms)
                  : def.presentation === 'expression'
                    ? renommerDansExpression(valeur, noms)
                    : def.liaison === true
                      ? renommerDansLiaisons(valeur, noms)
                      : valeur;
          if (renomme !== valeur) {
            proprietes[nom] = renomme;
            reparations.push({ sorte: 'nom', chemin, propriete: `${composant}.${nom}`, avant: valeur, apres: renomme });
          }
        }
        const apresNoms = proprietes[nom] as string;
        // « reponse » n'existe que dans extraire : ailleurs, on le remplace par la variable résultat.
        if (def?.type === 'texte' && nom !== 'extraire' && chemins.size > 0 && apresNoms.includes('reponse') && (def.liaison === true || def.presentation === 'expression' || def.presentation === 'actions')) {
          const remplace = remplacerChemins(apresNoms, chemins);
          if (remplace !== apresNoms) {
            proprietes[nom] = remplace;
            reparations.push({ sorte: 'reponse', chemin, propriete: `${composant}.${nom}`, avant: apresNoms, apres: remplace });
          }
        }
        const valeurActuelle = proprietes[nom] as string;
        if (def?.type === 'texte' && def.presentation === 'actions') {
          const actions = traduireActions(valeurActuelle);
          if (actions !== null) {
            proprietes[nom] = actions;
            reparations.push({ sorte: 'actions', chemin, propriete: `${composant}.${nom}`, avant: valeurActuelle, apres: actions });
          }
          continue;
        }
        const estCouleur = def?.type === 'couleur' || (def?.type === 'texte' && def.presentation === 'couleur');
        if (!estCouleur) continue;
        let apres = traduireCouleur(valeur);
        // Les couleurs du THÈME (Application) n'acceptent que #rrggbb : pas de rôle.
        if (apres !== null && def?.type === 'texte' && !apres.startsWith('#')) apres = null;
        if (apres !== null) {
          proprietes[nom] = apres;
          reparations.push({ sorte: 'couleur', chemin, propriete: `${composant}.${nom}`, avant: valeur, apres });
        }
      }
    }
    const ici = typeof composant === 'string' ? composant : null;
    if (Array.isArray(enfants)) enfants.forEach((e, i) => pile.push({ noeud: e, chemin: `${chemin}.enfants[${i}]`, parent: ici }));
  }
  return { document: copie, reparations };
}

/** Les composants qui ne sont QUE de la logique (ils ne s'affichent pas). */
const COMPOSANTS_LOGIQUE = new Set(['Variable', 'Requete']);
/** Une propriété de logique se reconnaît à sa présentation dans le catalogue. */
const PRESENTATIONS_LOGIQUE = new Set(['actions', 'variable', 'expression']);

/**
 * Phase 23 (étape 5, cas « aide ») : la VISION ne fait aucune logique (règle 10 du manuel). Le
 * modèle a pourtant relié des Onglets à une variable qui n'existe pas ; les messages du noyau
 * l'ont ensuite poussé, tour après tour, à INVENTER une Variable, puis une Requête vers
 * https://api.example.com. Pour /vision seulement : les propriétés de logique (présentation
 * « actions », « variable » ou « expression » dans le catalogue : actions, lieA, visibleSi,
 * repeterPour, donnees…) et les nœuds Variable / Requete sont retirés, chacun signalé.
 */
export function retirerLogique(document: unknown, catalogue: Catalogue): { document: unknown; reparations: Reparation[] } {
  const reparations: Reparation[] = [];
  if (!estObjet(document) || !estObjet(document['racine'])) return { document, reparations };
  const copie = structuredClone(document) as Record<string, unknown>;
  const pile: { noeud: Record<string, unknown>; chemin: string }[] = [{ noeud: copie['racine'] as Record<string, unknown>, chemin: 'racine' }];
  while (pile.length > 0) {
    const { noeud, chemin } = pile.pop() as (typeof pile)[number];
    const composant = typeof noeud['composant'] === 'string' ? noeud['composant'] : '';
    const proprietes = estObjet(noeud['proprietes']) ? noeud['proprietes'] : {};
    for (const nom of Object.keys(proprietes)) {
      const def = catalogue.trouverPropriete(composant, nom);
      const presentation = (def as { presentation?: string } | undefined)?.presentation;
      if (presentation !== undefined && PRESENTATIONS_LOGIQUE.has(presentation) && proprietes[nom] !== '') {
        reparations.push({ sorte: 'logique', chemin, propriete: `${composant}.${nom}`, avant: JSON.stringify(proprietes[nom]), apres: null });
        delete proprietes[nom];
      }
    }
    if (!Array.isArray(noeud['enfants'])) continue;
    const gardes: unknown[] = [];
    (noeud['enfants'] as unknown[]).forEach((e, i) => {
      if (estObjet(e) && typeof e['composant'] === 'string' && COMPOSANTS_LOGIQUE.has(e['composant'])) {
        reparations.push({ sorte: 'logique', chemin: `${chemin}.enfants[${i}]`, propriete: e['composant'], avant: e['composant'], apres: null });
        return;
      }
      gardes.push(e);
      if (estObjet(e)) pile.push({ noeud: e, chemin: `${chemin}.enfants[${i}]` });
    });
    noeud['enfants'] = gardes;
  }
  return { document: copie, reparations };
}
