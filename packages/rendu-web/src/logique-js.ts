// Phase 18 : la logique du modèle TRADUITE en JavaScript, pour les générateurs React et Vue.
// Une expression (arbre du noyau) devient du code qui appelle de petites AIDES, écrites
// ICI une seule fois (`AIDES_LOGIQUE_JS`) et rangées dans le module `src/logique.js` du
// projet. Elles reproduisent la sémantique de l'interprète du noyau (`evaluer`) : un test
// exécute ce code et compare ses résultats à ceux du noyau, expression par expression.
import { analyserExpression, decouperLiaisons, NOMS_LOCAUX } from '@plateforme/noyau';
import type { Action, Expression, PartieTexte } from '@plateforme/noyau';
import type { NoeudWeb } from './element-web';

/** Les aides, en JavaScript, à placer en tête de `src/logique.js` (exportées). */
export const AIDES_LOGIQUE_JS = `/** Une valeur affichée : nul → '', liste → éléments séparés par « , », vrai / faux. */
export function afficher(v) {
  if (v === null || v === undefined) return '';
  if (Array.isArray(v)) return v.map(afficher).join(', ');
  if (typeof v === 'boolean') return v ? 'vrai' : 'faux';
  if (typeof v === 'object') return JSON.stringify(v);
  return String(v);
}

/** « + » : additionne deux nombres, sinon met bout à bout leurs textes. */
export function plus(a, b) {
  return typeof a === 'number' && typeof b === 'number' ? a + b : afficher(a) + afficher(b);
}

/** Lecture sûre de objet[propriete] : nul si l'objet n'en a pas. */
export function lire(objet, propriete) {
  if (objet === null || typeof objet !== 'object') return null;
  const cle = typeof propriete === 'number' ? propriete : String(propriete);
  return Object.hasOwn(objet, cle) ? objet[cle] : null;
}

/** Une valeur vue comme un nombre (« 2,5 » → 2.5 ; sinon 0). */
export function nb(v) {
  return typeof v === 'number' ? v : Number(afficher(v).replace(',', '.')) || 0;
}

/** Phase 20 : une valeur vue comme une liste (pour la répéter) : sinon, une liste vide. */
export function liste(v) {
  return Array.isArray(v) ? v : [];
}

/** Les fonctions du langage. */
export const fn = {
  longueur: (v) => (Array.isArray(v) ? v.length : afficher(v).length),
  majuscules: (v) => afficher(v).toUpperCase(),
  minuscules: (v) => afficher(v).toLowerCase(),
  arrondi: (v, d) => {
    const f = 10 ** (typeof d === 'number' ? d : 0);
    return Math.round(nb(v) * f) / f;
  },
  nombre: (v) => nb(v),
  texte: (v) => afficher(v),
  contient: (a, b) => (Array.isArray(a) ? a.includes(b) : afficher(a).includes(afficher(b))),
  joindre: (l, s) => (Array.isArray(l) ? l.map(afficher).join(s === undefined ? ', ' : afficher(s)) : afficher(l)),
  somme: (l) => (Array.isArray(l) ? l.reduce((t, x) => t + nb(x), 0) : nb(l)),
  ajouter: (l, v) => [...(Array.isArray(l) ? l : []), v],
  sans: (l, i) => (Array.isArray(l) ? l.filter((_, j) => j !== nb(i)) : []),
};
`;

const IDENTIFIANT_JS = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

/**
 * Une expression en JavaScript. `etat` : comment le code atteint les variables
 * (« etat » dans un composant React, « L.etat » en Vue, « L.etatActuel() » dans un
 * gestionnaire de clic React) ; `aides` : le nom du module importé (« L »).
 */
export function versJs(e: Expression, etat: string, aides = 'L', locaux: readonly string[] = []): string {
  const js = (x: Expression): string => versJs(x, etat, aides, locaux);
  // Phase 21 : dans le module logique.js lui-même, les aides sont locales : pas de préfixe.
  const a = aides === '' ? '' : `${aides}.`;
  switch (e.type) {
    case 'litteral':
      return JSON.stringify(e.valeur);
    case 'variable':
      // Phase 20 : `element` et `index` sont des noms LOCAUX (le .map de React, le v-for de Vue).
      if (NOMS_LOCAUX.includes(e.nom) || locaux.includes(e.nom)) return e.nom;
      return IDENTIFIANT_JS.test(e.nom) ? `${etat}.${e.nom}` : `${etat}[${JSON.stringify(e.nom)}]`;
    case 'membre':
      return `${a}lire(${js(e.objet)}, ${js(e.propriete)})`;
    case 'appel':
      return `${a}fn.${e.fonction}(${e.arguments.map(js).join(', ')})`;
    case 'liste':
      return `[${e.elements.map(js).join(', ')}]`;
    case 'objet':
      return `{ ${e.champs.map(([cle, v]) => `${JSON.stringify(cle)}: ${js(v)}`).join(', ')} }`;
    case 'unaire':
      return e.operateur === '!' ? `!${js(e.operande)}` : `-${a}nb(${js(e.operande)})`;
    case 'condition':
      return `(${js(e.test)} ? ${js(e.alors)} : ${js(e.sinon)})`;
    case 'binaire':
      switch (e.operateur) {
        case '+':
          return `${a}plus(${js(e.gauche)}, ${js(e.droite)})`;
        case '-':
        case '*':
        case '/':
        case '%':
          return `(${a}nb(${js(e.gauche)}) ${e.operateur} ${a}nb(${js(e.droite)}))`;
        case '==':
          return `(${js(e.gauche)} === ${js(e.droite)})`;
        case '!=':
          return `(${js(e.gauche)} !== ${js(e.droite)})`;
        default:
          return `(${js(e.gauche)} ${e.operateur} ${js(e.droite)})`;
      }
  }
}

/** Le source d'une expression (du modèle) en JavaScript. */
export const expressionJs = (source: string, etat: string, aides = 'L', locaux: readonly string[] = []) => versJs(analyserExpression(source), etat, aides, locaux);

/** Les actions d'un clic, en instructions JavaScript (une par action). */
export function actionsJs(actions: readonly Action[], etat: string, aides = 'L'): string[] {
  const une = (a: Action) =>
    a.type === 'definir'
      ? `${aides}.definir(${JSON.stringify(a.variable)}, ${expressionJs(a.expression, etat, aides)})`
      : a.type === 'notifier'
        ? `${aides}.notifier(${expressionJs(a.expression, etat, aides)})`
        : `${aides}.appeler(${JSON.stringify(a.requete)})`;
  // Phase 21 : s'il y a un APPEL, les actions s'enchaînent dans L.suite : chacune attend la
  // précédente (une requête prend du temps) et lit l'état le plus récent au moment de s'exécuter.
  // (Une seule action n'a rien à attendre : elle reste simple.)
  if (actions.length > 1 && actions.some((a) => a.type === 'appeler')) return [`${aides}.suite([${actions.map((a) => `() => ${une(a)}`).join(', ')}]);`];
  return actions.map((a) => `${une(a)};`);
}

/**
 * Phase 21 : la table des REQUÊTES, en JavaScript, pour le module logique.js. Chaque requête
 * prépare son adresse et son corps AU MOMENT de l'appel (avec l'état de ce moment).
 */
export function requetesJs(requetes: readonly Readonly<Record<string, unknown>>[]): string {
  if (requetes.length === 0) return 'const requetes = {};';
  const texte = (v: unknown) => (typeof v === 'string' ? v : '');
  const lignes = requetes.map((r) => {
    const adresse = decouperLiaisons(texte(r['adresse']));
    const adresseJs = adresse.length === 0 ? '""' : adresse.map((p) => ('expression' in p ? `afficher(${expressionJs(p.expression, 'etat', '')})` : JSON.stringify(p.texte))).join(' + ');
    const corps = texte(r['corps']).trim();
    const extraire = texte(r['extraire']).trim();
    const variable = (nom: string) => (texte(r[nom]) === '' ? 'null' : JSON.stringify(texte(r[nom])));
    return [
      `  ${JSON.stringify(texte(r['nom']))}: {`,
      `    methode: ${JSON.stringify(texte(r['methode']) || 'GET')},`,
      `    preparer: () => ({ adresse: ${adresseJs}, corps: ${corps === '' ? 'undefined' : expressionJs(corps, 'etat', '')} }),`,
      `    extraire: (reponse) => ${extraire === '' ? 'reponse' : expressionJs(extraire, 'etat', '', ['reponse'])},`,
      `    resultat: ${variable('resultat')},`,
      `    chargement: ${variable('chargement')},`,
      `    erreur: ${variable('erreur')},`,
      '  },',
    ].join('\n');
  });
  return `const requetes = {\n${lignes.join('\n')}\n};`;
}

/**
 * Phase 21 : appeler une requête et enchaîner des actions, dans le module logique.js (React et
 * Vue). Même déroulé que l'éditeur : « en cours » vrai, erreur vidée ; la réponse JSON, extraite,
 * va dans sa variable ; une erreur (réseau, statut HTTP) va dans la variable d'erreur, sinon
 * elle est notifiée ; « en cours » revient à faux.
 */
export const APPELS_JS = `/** Des actions l'une après l'autre : une requête est attendue avant la suivante. */
export async function suite(etapes) {
  for (const etape of etapes) await etape();
}

/** Appeler une requête (une API) : sa réponse JSON va dans sa variable. */
export async function appeler(nom) {
  const r = requetes[nom];
  if (r === undefined) return;
  const { adresse, corps } = r.preparer();
  if (r.chargement) definir(r.chargement, true);
  if (r.erreur) definir(r.erreur, '');
  try {
    const options = corps === undefined ? { method: r.methode } : { method: r.methode, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps) };
    const reponse = await fetch(adresse, options);
    if (!reponse.ok) throw new Error(\`Erreur HTTP \${reponse.status}\`);
    const texte = await reponse.text();
    const donnees = texte === '' ? null : JSON.parse(texte);
    if (r.resultat) definir(r.resultat, r.extraire(donnees));
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    if (r.erreur) definir(r.erreur, message);
    else notifier(\`La requête « \${nom} » a échoué : \${message}\`);
  } finally {
    if (r.chargement) definir(r.chargement, false);
  }
}
`;

/** Une partie de texte lié, en JavaScript à AFFICHER. */
export const partieJs = (p: PartieTexte & { expression: string }, etat: string, aides = 'L') => `${aides}.afficher(${expressionJs(p.expression, etat, aides)})`;

/** Phase 18 : cet arbre (une page) utilise-t-il la logique (liaisons ou actions) ? */
export function utiliseLogique(arbre: NoeudWeb): boolean {
  const pile: { texteLie?: unknown; actions?: unknown; visibleSi?: unknown; styleSi?: unknown; champLie?: unknown; repeter?: unknown; auChargement?: unknown; interne?: readonly unknown[]; enfants?: readonly unknown[] }[] = [arbre];
  while (pile.length > 0) {
    const n = pile.pop()!;
    if (n.texteLie !== undefined || n.actions !== undefined || n.visibleSi !== undefined || n.styleSi !== undefined || n.champLie !== undefined || n.repeter !== undefined || n.auChargement !== undefined) return true;
    pile.push(...((n.interne ?? []) as typeof pile), ...((n.enfants ?? []) as typeof pile));
  }
  return false;
}

/** Les valeurs de départ des variables, en un objet JavaScript lisible (une variable par ligne). */
export function etatDeDepartJs(valeurs: Readonly<Record<string, unknown>>): string {
  const lignes = Object.entries(valeurs).map(([nom, v]) => `  ${IDENTIFIANT_JS.test(nom) ? nom : JSON.stringify(nom)}: ${JSON.stringify(v)},`);
  return lignes.length === 0 ? '{}' : `{\n${lignes.join('\n')}\n}`;
}

/**
 * Phase 18 : le style des NOTIFICATIONS (messages éphémères en bas à droite), le même
 * pour le canevas et les applications générées.
 */
export const STYLE_ZONE_NOTIFICATIONS = {
  position: 'fixed',
  right: '16px',
  bottom: '16px',
  display: 'flex',
  flexDirection: 'column',
  gap: '8px',
  zIndex: '1000',
} as const;
export const STYLE_NOTIFICATION = {
  padding: '10px 14px',
  borderRadius: '8px',
  backgroundColor: '#1d2129',
  color: '#ffffff',
  boxShadow: '0 4px 12px rgba(0, 0, 0, 0.25)',
  fontSize: '0.95rem',
} as const;
/** Durée d'affichage d'une notification (ms). */
export const DUREE_NOTIFICATION = 4000;
