// Phase 18 : le LANGAGE D'EXPRESSIONS de la logique, et ses deux usages dans les textes :
// - les LIAISONS : « Bonjour {{ nom }} ! » dans un texte affiché ;
// - les ACTIONS : une par ligne, « définir compteur = compteur + 1 », « notifier "Merci" ».
//
// Le langage est volontairement petit, et SÛR : il n'est jamais exécuté par `eval`.
// Le noyau l'ANALYSE (arbre syntaxique) et le VALIDE ; l'éditeur l'INTERPRÈTE
// (`evaluer`) ; les générateurs le TRADUISENT en JavaScript (rendu-web, `versJs`).
//
//   expression := ternaire
//   ternaire   := ou ( '?' expression ':' expression )?
//   ou         := et ( '||' et )*
//   et         := egalite ( '&&' egalite )*
//   egalite    := comparaison ( ('==' | '!=') comparaison )*
//   comparaison:= somme ( ('<' | '<=' | '>' | '>=') somme )*
//   somme      := produit ( ('+' | '-') produit )*
//   produit    := unaire ( ('*' | '/' | '%') unaire )*
//   unaire     := ('!' | '-') unaire | suffixe
//   suffixe    := primaire ( '.' nom | '[' expression ']' )*
//   primaire   := nombre | "texte" | 'texte' | vrai | faux | nul | nom | nom '(' arguments ')'
//                 | '(' expression ')' | '[' éléments ']' | '{' clé ':' expression, … '}'   (phase 20)

export type Expression =
  | { readonly type: 'litteral'; readonly valeur: Valeur }
  | { readonly type: 'variable'; readonly nom: string }
  | { readonly type: 'membre'; readonly objet: Expression; readonly propriete: Expression }
  | { readonly type: 'appel'; readonly fonction: string; readonly arguments: readonly Expression[] }
  | { readonly type: 'liste'; readonly elements: readonly Expression[] }
  | { readonly type: 'objet'; readonly champs: readonly (readonly [string, Expression])[] }
  | { readonly type: 'unaire'; readonly operateur: '!' | '-'; readonly operande: Expression }
  | { readonly type: 'binaire'; readonly operateur: OperateurBinaire; readonly gauche: Expression; readonly droite: Expression }
  | { readonly type: 'condition'; readonly test: Expression; readonly alors: Expression; readonly sinon: Expression };

export type OperateurBinaire = '+' | '-' | '*' | '/' | '%' | '==' | '!=' | '<' | '<=' | '>' | '>=' | '&&' | '||';

/** Une valeur du langage : comme en JSON. */
export type Valeur = string | number | boolean | null | readonly Valeur[] | { readonly [cle: string]: Valeur };

export class ErreurExpression extends Error {}

/** Les fonctions disponibles, et leur nombre d'arguments (min, max). */
export const FONCTIONS: Readonly<Record<string, readonly [number, number]>> = {
  longueur: [1, 1],
  majuscules: [1, 1],
  minuscules: [1, 1],
  arrondi: [1, 2],
  nombre: [1, 1],
  texte: [1, 1],
  contient: [2, 2],
  joindre: [1, 2],
  somme: [1, 1],
  // Phase 20 : construire une liste (sans la modifier : une NOUVELLE liste est rendue).
  ajouter: [2, 2],
  sans: [2, 2],
};

/** Phase 20 : les noms donnés à l'élément courant et à son rang, dans un conteneur répété. */
export const NOMS_LOCAUX: readonly string[] = ['element', 'index'];

const MOTS: Readonly<Record<string, Valeur>> = { vrai: true, faux: false, nul: null, true: true, false: false, null: null };

type Jeton = { readonly sorte: 'nombre' | 'texte' | 'nom' | 'symbole'; readonly valeur: string; readonly position: number };

const SYMBOLES = ['==', '!=', '<=', '>=', '&&', '||', '+', '-', '*', '/', '%', '<', '>', '!', '(', ')', '[', ']', '{', '}', ',', '.', '?', ':'];

function jetons(source: string): Jeton[] {
  const resultat: Jeton[] = [];
  let i = 0;
  while (i < source.length) {
    const c = source[i] ?? '';
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    if (/[0-9]/.test(c)) {
      const m = /^[0-9]+(\.[0-9]+)?/.exec(source.slice(i))!;
      resultat.push({ sorte: 'nombre', valeur: m[0], position: i });
      i += m[0].length;
      continue;
    }
    if (c === '"' || c === "'") {
      let j = i + 1;
      let texte = '';
      while (j < source.length && source[j] !== c) {
        if (source[j] === '\\' && j + 1 < source.length) {
          const suivant = source[j + 1] ?? '';
          texte += suivant === 'n' ? '\n' : suivant;
          j += 2;
        } else texte += source[j++];
      }
      if (j >= source.length) throw new ErreurExpression(`texte non fermé (guillemet ${c} en position ${i + 1})`);
      resultat.push({ sorte: 'texte', valeur: texte, position: i });
      i = j + 1;
      continue;
    }
    if (/[\p{L}_]/u.test(c)) {
      const m = /^[\p{L}_][\p{L}\p{N}_]*/u.exec(source.slice(i))!;
      resultat.push({ sorte: 'nom', valeur: m[0], position: i });
      i += m[0].length;
      continue;
    }
    const symbole = SYMBOLES.find((s) => source.startsWith(s, i));
    if (symbole === undefined) throw new ErreurExpression(`caractère inattendu « ${c} » en position ${i + 1}`);
    resultat.push({ sorte: 'symbole', valeur: symbole, position: i });
    i += symbole.length;
  }
  return resultat;
}

/** Analyse une expression ; lève ErreurExpression avec un message lisible. */
export function analyserExpression(source: string): Expression {
  const liste = jetons(source);
  let k = 0;
  const voir = () => liste[k];
  const est = (valeur: string) => voir()?.sorte === 'symbole' && voir()?.valeur === valeur;
  const attendre = (valeur: string) => {
    if (!est(valeur)) throw new ErreurExpression(`« ${valeur} » attendu ${voir() === undefined ? 'à la fin' : `avant « ${voir()?.valeur} »`}`);
    k++;
  };
  const binaire = (suivant: () => Expression, operateurs: readonly OperateurBinaire[]) => (): Expression => {
    let gauche = suivant();
    for (let op = operateurs.find(est); op !== undefined; op = operateurs.find(est)) {
      k++;
      gauche = { type: 'binaire', operateur: op, gauche, droite: suivant() };
    }
    return gauche;
  };
  const primaire = (): Expression => {
    const j = voir();
    if (j === undefined) throw new ErreurExpression('expression incomplète');
    k++;
    if (j.sorte === 'nombre') return { type: 'litteral', valeur: Number(j.valeur) };
    if (j.sorte === 'texte') return { type: 'litteral', valeur: j.valeur };
    if (j.sorte === 'nom') {
      if (Object.hasOwn(MOTS, j.valeur)) return { type: 'litteral', valeur: MOTS[j.valeur] ?? null };
      if (est('(')) {
        k++;
        const args: Expression[] = [];
        if (!est(')')) {
          args.push(expression());
          while (est(',')) {
            k++;
            args.push(expression());
          }
        }
        attendre(')');
        const bornes = FONCTIONS[j.valeur];
        if (bornes === undefined) throw new ErreurExpression(`fonction inconnue « ${j.valeur} » (connues : ${Object.keys(FONCTIONS).join(', ')})`);
        if (args.length < bornes[0] || args.length > bornes[1]) throw new ErreurExpression(`« ${j.valeur} » attend ${bornes[0] === bornes[1] ? bornes[0] : `${bornes[0]} ou ${bornes[1]}`} argument(s)`);
        return { type: 'appel', fonction: j.valeur, arguments: args };
      }
      return { type: 'variable', nom: j.valeur };
    }
    if (j.valeur === '(') {
      const e = expression();
      attendre(')');
      return e;
    }
    if (j.valeur === '[') {
      const elements: Expression[] = [];
      if (!est(']')) {
        elements.push(expression());
        while (est(',')) {
          k++;
          elements.push(expression());
        }
      }
      attendre(']');
      return { type: 'liste', elements };
    }
    if (j.valeur === '{') {
      // Phase 20 : un objet : { nom: "Pain", prix: 2 } (clé : un nom ou un texte).
      const champs: (readonly [string, Expression])[] = [];
      if (!est('}')) {
        do {
          if (est(',')) k++;
          const cle = voir();
          if (cle === undefined || (cle.sorte !== 'nom' && cle.sorte !== 'texte')) throw new ErreurExpression('une clé est attendue dans un objet');
          k++;
          attendre(':');
          champs.push([cle.valeur, expression()]);
        } while (est(','));
      }
      attendre('}');
      return { type: 'objet', champs };
    }
    throw new ErreurExpression(`« ${j.valeur} » inattendu`);
  };
  const suffixe = (): Expression => {
    let e = primaire();
    for (;;) {
      if (est('.')) {
        k++;
        const nom = voir();
        if (nom?.sorte !== 'nom') throw new ErreurExpression('un nom est attendu après « . »');
        k++;
        e = { type: 'membre', objet: e, propriete: { type: 'litteral', valeur: nom.valeur } };
      } else if (est('[')) {
        k++;
        const indice = expression();
        attendre(']');
        e = { type: 'membre', objet: e, propriete: indice };
      } else return e;
    }
  };
  const unaire = (): Expression => {
    if (est('!') || est('-')) {
      const operateur = voir()?.valeur as '!' | '-';
      k++;
      return { type: 'unaire', operateur, operande: unaire() };
    }
    return suffixe();
  };
  const produit = binaire(unaire, ['*', '/', '%']);
  const somme = binaire(produit, ['+', '-']);
  const comparaison = binaire(somme, ['<=', '>=', '<', '>']);
  const egalite = binaire(comparaison, ['==', '!=']);
  const et = binaire(egalite, ['&&']);
  const ou = binaire(et, ['||']);
  function expression(): Expression {
    const test = ou();
    if (!est('?')) return test;
    k++;
    const alors = expression();
    attendre(':');
    return { type: 'condition', test, alors, sinon: expression() };
  }
  if (liste.length === 0) throw new ErreurExpression('expression vide');
  const resultat = expression();
  if (k < liste.length) throw new ErreurExpression(`« ${voir()?.valeur} » inattendu`);
  return resultat;
}

/** Les variables citées par une expression (noms « racines » : `client` dans `client.nom`). */
export function variablesCitees(e: Expression): Set<string> {
  const noms = new Set<string>();
  const parcourir = (x: Expression): void => {
    switch (x.type) {
      case 'variable':
        noms.add(x.nom);
        return;
      case 'membre':
        parcourir(x.objet);
        parcourir(x.propriete);
        return;
      case 'appel':
        x.arguments.forEach(parcourir);
        return;
      case 'liste':
        x.elements.forEach(parcourir);
        return;
      case 'objet':
        x.champs.forEach(([, v]) => parcourir(v));
        return;
      case 'unaire':
        parcourir(x.operande);
        return;
      case 'binaire':
        parcourir(x.gauche);
        parcourir(x.droite);
        return;
      case 'condition':
        parcourir(x.test);
        parcourir(x.alors);
        parcourir(x.sinon);
        return;
      case 'litteral':
        return;
    }
  };
  parcourir(e);
  return noms;
}

// ---------------------------------------------------------------------------
// Sémantique : une seule définition, que l'éditeur interprète et que le code
// généré reproduit (rendu-web, AIDES_LOGIQUE_JS ; un test vérifie l'égalité).
// ---------------------------------------------------------------------------

/** Une valeur affichée : nul → '', liste → éléments séparés par « , », nombre sans « .0 ». */
export function afficher(v: unknown): string {
  if (v === null || v === undefined) return '';
  if (Array.isArray(v)) return v.map(afficher).join(', ');
  if (typeof v === 'boolean') return v ? 'vrai' : 'faux';
  if (typeof v === 'object') return JSON.stringify(v);
  return String(v);
}

/** « + » : additionne deux nombres, sinon met bout à bout leurs textes. */
export function plus(a: unknown, b: unknown): unknown {
  return typeof a === 'number' && typeof b === 'number' ? a + b : afficher(a) + afficher(b);
}

/** Lecture sûre de `objet[propriete]` : nul si l'objet n'en a pas. */
export function lire(objet: unknown, propriete: unknown): unknown {
  if (objet === null || typeof objet !== 'object') return null;
  const cle = typeof propriete === 'number' ? propriete : String(propriete);
  return Object.hasOwn(objet, cle) ? (objet as Record<string | number, unknown>)[cle] : null;
}

const nombreDe = (v: unknown) => (typeof v === 'number' ? v : Number(afficher(v).replace(',', '.')) || 0);

export const BIBLIOTHEQUE: Readonly<Record<string, (...args: unknown[]) => unknown>> = {
  longueur: (v) => (Array.isArray(v) ? v.length : afficher(v).length),
  majuscules: (v) => afficher(v).toUpperCase(),
  minuscules: (v) => afficher(v).toLowerCase(),
  arrondi: (v, d) => {
    const f = 10 ** (typeof d === 'number' ? d : 0);
    return Math.round(nombreDe(v) * f) / f;
  },
  nombre: (v) => nombreDe(v),
  texte: (v) => afficher(v),
  contient: (a, b) => (Array.isArray(a) ? a.includes(b) : afficher(a).includes(afficher(b))),
  joindre: (l, s) => (Array.isArray(l) ? l.map(afficher).join(s === undefined ? ', ' : afficher(s)) : afficher(l)),
  somme: (l) => (Array.isArray(l) ? l.reduce((t: number, x) => t + nombreDe(x), 0) : nombreDe(l)),
  ajouter: (l, v) => [...(Array.isArray(l) ? l : []), v],
  sans: (l, i) => (Array.isArray(l) ? l.filter((_, j) => j !== nombreDe(i)) : []),
};

/** Évalue une expression avec les valeurs des variables. Une variable absente vaut nul. */
export function evaluer(e: Expression, valeurs: Readonly<Record<string, unknown>>): unknown {
  switch (e.type) {
    case 'litteral':
      return e.valeur;
    case 'variable':
      return Object.hasOwn(valeurs, e.nom) ? valeurs[e.nom] : null;
    case 'membre':
      return lire(evaluer(e.objet, valeurs), evaluer(e.propriete, valeurs));
    case 'appel':
      return BIBLIOTHEQUE[e.fonction]?.(...e.arguments.map((a) => evaluer(a, valeurs))) ?? null;
    case 'liste':
      return e.elements.map((x) => evaluer(x, valeurs));
    case 'objet':
      return Object.fromEntries(e.champs.map(([cle, v]) => [cle, evaluer(v, valeurs)]));
    case 'unaire': {
      const v = evaluer(e.operande, valeurs);
      return e.operateur === '!' ? !v : -nombreDe(v);
    }
    case 'condition':
      return evaluer(e.test, valeurs) ? evaluer(e.alors, valeurs) : evaluer(e.sinon, valeurs);
    case 'binaire': {
      if (e.operateur === '&&') return evaluer(e.gauche, valeurs) && evaluer(e.droite, valeurs);
      if (e.operateur === '||') return evaluer(e.gauche, valeurs) || evaluer(e.droite, valeurs);
      const a = evaluer(e.gauche, valeurs);
      const b = evaluer(e.droite, valeurs);
      switch (e.operateur) {
        case '+':
          return plus(a, b);
        case '-':
          return nombreDe(a) - nombreDe(b);
        case '*':
          return nombreDe(a) * nombreDe(b);
        case '/':
          return nombreDe(a) / nombreDe(b);
        case '%':
          return nombreDe(a) % nombreDe(b);
        case '==':
          return a === b;
        case '!=':
          return a !== b;
        case '<':
          return (a as number) < (b as number);
        case '<=':
          return (a as number) <= (b as number);
        case '>':
          return (a as number) > (b as number);
        case '>=':
          return (a as number) >= (b as number);
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Les LIAISONS dans un texte : « Bonjour {{ nom }} ! »
// ---------------------------------------------------------------------------

export type PartieTexte = { readonly texte: string } | { readonly expression: string };

/**
 * Découpe un texte en parties fixes et en expressions `{{ … }}`. Un « {{ » sans « }} »
 * reste du texte ; « \{{ » s'affiche « {{ » (échappement, utilisé par la migration v3).
 * Les parties fixes voisines sont réunies.
 */
export function decouperLiaisons(texte: string): PartieTexte[] { 
  const parties: PartieTexte[] = [];
  const fixe = (t: string) => {
    if (t === '') return;
    const dernier = parties.at(-1);
    if (dernier !== undefined && 'texte' in dernier) parties[parties.length - 1] = { texte: dernier.texte + t };
    else parties.push({ texte: t });
  };
  let i = 0;
  while (i < texte.length) {
    if (texte.startsWith('\\{{', i)) {
      fixe('{{');
      i += 3;
      continue;
    }
    const fin = texte.startsWith('{{', i) ? texte.indexOf('}}', i + 2) : -1;
    if (fin >= 0) {
      parties.push({ expression: texte.slice(i + 2, fin).trim() });
      i = fin + 2;
      continue;
    }
    fixe(texte[i] ?? '');
    i++;
  }
  return parties;
}

/** Vrai si le texte contient au moins une liaison `{{ … }}`. */
export const aDesLiaisons = (texte: string) => decouperLiaisons(texte).some((p) => 'expression' in p);

/** Phase 21 : les expressions d'une action (aucune pour « appeler »). */
export const expressionsDe = (a: Action): string[] => (a.type === 'appeler' ? [] : [a.expression]);

// ---------------------------------------------------------------------------
// Les ACTIONS : une par ligne.
// ---------------------------------------------------------------------------

export type Action =
  | { readonly type: 'definir'; readonly variable: string; readonly expression: string }
  | { readonly type: 'notifier'; readonly expression: string }
  // Phase 21 : appeler une REQUÊTE (une API) ; les actions suivantes attendent sa réponse.
  | { readonly type: 'appeler'; readonly requete: string };

/** Analyse les lignes d'actions ; lève ErreurExpression en citant la ligne fautive. */
export function analyserActions(source: string): Action[] {
  return source
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l !== '' && !l.startsWith('#'))
    .map((ligne, i) => {
      try {
        const definir = /^d[ée]finir\s+([\p{L}_][\p{L}\p{N}_]*)\s*=\s*(.+)$/u.exec(ligne);
        if (definir !== null) {
          analyserExpression(definir[2] ?? '');
          return { type: 'definir', variable: definir[1] ?? '', expression: (definir[2] ?? '').trim() } as const;
        }
        const notifier = /^notifier\s+(.+)$/u.exec(ligne);
        if (notifier !== null) {
          analyserExpression(notifier[1] ?? '');
          return { type: 'notifier', expression: (notifier[1] ?? '').trim() } as const;
        }
        const appeler = /^appeler\s+([\p{L}_][\p{L}\p{N}_]*)\s*$/u.exec(ligne);
        if (appeler !== null) return { type: 'appeler', requete: appeler[1] ?? '' } as const;
        throw new ErreurExpression('action inconnue (connues : « définir variable = expression », « notifier expression », « appeler requête »)');
      } catch (e) {
        throw new ErreurExpression(`ligne ${i + 1} : ${e instanceof Error ? e.message : String(e)}`);
      }
    });
}
