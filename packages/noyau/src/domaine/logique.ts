// Phase 18 : la LOGIQUE d'un document : ses variables, leur valeur de départ, et la
// règle R11 : chaque liaison et chaque action est une expression CORRECTE, qui ne cite
// que des variables EXISTANTES. Fonctions pures, en lecture seule.
import type { Catalogue } from './composant';
import { erreur } from './erreur';
import type { ErreurModele } from './erreur';
import { analyserActions, analyserExpression, decouperLiaisons, ErreurExpression, expressionsDe, FONCTIONS, NOMS_LOCAUX, variablesCitees } from './expressions';
import type { Valeur } from './expressions';
import type { DocumentPivot, Noeud } from './noeud';

export const COMPOSANT_VARIABLE = 'Variable';
export const COMPOSANT_REQUETE = 'Requete';

/** Phase 21 : les requêtes du document, par nom. O(n). */
export function requetesDuDocument(document: DocumentPivot): Map<string, Noeud> {
  const requetes = new Map<string, Noeud>();
  for (const n of Object.values(document.noeuds)) {
    if (n.composant === COMPOSANT_REQUETE && typeof n.proprietes['nom'] === 'string') requetes.set(n.proprietes['nom'], n);
  }
  return requetes;
}

/** Les variables du document, par nom. O(n). */
export function variablesDuDocument(document: DocumentPivot): Map<string, Noeud> {
  const variables = new Map<string, Noeud>();
  for (const n of Object.values(document.noeuds)) {
    if (n.composant === COMPOSANT_VARIABLE && typeof n.proprietes['nom'] === 'string') variables.set(n.proprietes['nom'], n);
  }
  return variables;
}

/**
 * La valeur de départ d'une variable, selon son type : un texte tel quel ; un nombre
 * (« 3,5 » accepté) ; un booléen (« vrai » / « faux ») ; une liste écrite en JSON.
 * Lève une erreur lisible si la valeur ne convient pas au type.
 */
export function valeurInitiale(variable: Noeud): Valeur {
  const brut = typeof variable.proprietes['valeur'] === 'string' ? variable.proprietes['valeur'] : '';
  switch (variable.proprietes['type']) {
    case 'nombre': {
      const n = Number(brut.trim().replace(',', '.') || '0');
      if (!Number.isFinite(n)) throw new ErreurExpression(`« ${brut} » n'est pas un nombre`);
      return n;
    }
    case 'booléen': {
      const v = brut.trim().toLowerCase();
      if (v === '' || v === 'faux' || v === 'false') return false;
      if (v === 'vrai' || v === 'true') return true;
      throw new ErreurExpression(`« ${brut} » : « vrai » ou « faux » attendu`);
    }
    case 'liste': {
      if (brut.trim() === '') return [];
      let v: unknown;
      try {
        v = JSON.parse(brut);
      } catch {
        throw new ErreurExpression('la liste doit être écrite en JSON, par exemple ["a", "b"] ou [{"nom": "Awa"}]');
      }
      if (!Array.isArray(v)) throw new ErreurExpression('une liste (entre [ et ]) est attendue');
      return v as Valeur[];
    }
    default:
      return brut;
  }
}

/** Les valeurs de départ de toutes les variables (une valeur incorrecte vaut nul). */
export function valeursInitiales(document: DocumentPivot): Record<string, Valeur> {
  const valeurs: Record<string, Valeur> = {};
  for (const [nom, v] of variablesDuDocument(document)) {
    try {
      valeurs[nom] = valeurInitiale(v);
    } catch {
      valeurs[nom] = null;
    }
  }
  return valeurs;
}

const RESERVES = new Set(['vrai', 'faux', 'nul', 'true', 'false', 'null', 'reponse', ...Object.keys(FONCTIONS), ...NOMS_LOCAUX]);

/** Phase 20 : la propriété d'un conteneur qui le RÉPÈTE (ses enfants sont un modèle, un par élément). */
export const PROPRIETE_REPETITION = 'repeterPour';

/**
 * Phase 20 : pour chaque nœud, est-il DANS un conteneur répété (un ancêtre strict qui a
 * « répéter pour ») ? Alors `element` et `index` y existent. Calculé UNE fois pour tout le
 * document, en mémorisant chaque réponse : O(n) au total, même pour un arbre très profond
 * (remonter les ancêtres de chaque nœud coûterait O(n × profondeur), P20-01).
 */
function noeudsRepetes(document: DocumentPivot): (id: Noeud['id']) => boolean {
  const memo = new Map<string, boolean>();
  const repete = (n: Noeud) => {
    const r = n.proprietes[PROPRIETE_REPETITION];
    return typeof r === 'string' && r.trim() !== '';
  };
  return (id) => {
    // On remonte jusqu'à un ancêtre déjà connu (ou la racine), puis on redescend en notant.
    const chemin: string[] = [];
    let courant: string | null = id;
    let reponse = false;
    const vus = new Set<string>();
    while (courant !== null && !memo.has(courant) && !vus.has(courant)) {
      vus.add(courant);
      chemin.push(courant);
      courant = document.noeuds[courant]?.parentId ?? null;
    }
    if (courant !== null) reponse = memo.get(courant) ?? false;
    // `reponse` vaut pour `courant` : « est-il DANS une répétition ? ». Pour son enfant, il faut
    // aussi savoir si `courant` lui-même répète ses enfants.
    for (let i = chemin.length - 1; i >= 0; i--) {
      const ici = chemin[i] ?? '';
      const parentId = document.noeuds[ici]?.parentId ?? null;
      const parent = parentId === null ? undefined : document.noeuds[parentId];
      const dedans = parent !== undefined && (repete(parent) || (memo.get(parentId ?? '') ?? false));
      memo.set(ici, dedans);
      reponse = dedans;
    }
    return memo.get(id) ?? reponse;
  };
}

/**
 * R11 : la logique du document est correcte. Pour chaque texte à liaisons, chaque
 * expression `{{ … }}` s'analyse et ne cite que des variables existantes ; de même
 * pour chaque ligne d'actions (et « définir » vise une variable existante) ; chaque
 * variable a un nom non réservé et une valeur de départ conforme à son type.
 * Règle GLOBALE (elle relie des nœuds à des variables). O(taille des textes).
 */
export function verifierLogique(document: DocumentPivot, catalogue: Catalogue): ErreurModele[] {
  const erreurs: ErreurModele[] = [];
  const variables = variablesDuDocument(document);
  const dansUneRepetition = noeudsRepetes(document);
  const requetes = requetesDuDocument(document);
  const citer = (noeud: Noeud, ou: string, noms: Iterable<string>, locaux = false, autres: readonly string[] = []) => {
    for (const nom of noms) {
      if (locaux && NOMS_LOCAUX.includes(nom)) continue; // phase 20 : l'élément courant d'une répétition
      if (autres.includes(nom)) continue; // phase 21 : « reponse » dans « extraire »
      if (!variables.has(nom)) {
        const message = NOMS_LOCAUX.includes(nom)
          ? `${noeud.composant}.${ou} : « ${nom} » n'existe que dans un conteneur répété (« Répéter pour »).`
          : `${noeud.composant}.${ou} : la variable « ${nom} » n'existe pas.`;
        erreurs.push(erreur('VARIABLE_INCONNUE', message, noeud.id));
      }
    }
  };
  for (const noeud of Object.values(document.noeuds)) {
    if (noeud.composant === COMPOSANT_VARIABLE) {
      const nom = String(noeud.proprietes['nom'] ?? '');
      if (RESERVES.has(nom)) erreurs.push(erreur('EXPRESSION_INVALIDE', `Variable : « ${nom} » est un mot réservé du langage.`, noeud.id));
      try {
        valeurInitiale(noeud);
      } catch (e) {
        erreurs.push(erreur('EXPRESSION_INVALIDE', `Variable « ${nom} », valeur de départ : ${(e as Error).message}.`, noeud.id));
      }
      continue;
    }
    // Phase 20 : dans un conteneur répété, `element` et `index` sont permis. La source de la
    // répétition elle-même est évaluée HORS de la répétition (elle donne la liste).
    const locaux = dansUneRepetition(noeud.id);
    for (const [nom, valeur] of Object.entries(noeud.proprietes)) {
      if (typeof valeur !== 'string') continue;
      const def = catalogue.trouverPropriete(noeud.composant, nom);
      if (def?.type !== 'texte') continue;
      const citerIci = (noms: Iterable<string>) => citer(noeud, nom, noms, locaux, def.locaux ?? []);
      try {
        if (def.liaison === true) {
          for (const p of decouperLiaisons(valeur)) if ('expression' in p) citerIci(variablesCitees(analyserExpression(p.expression)));
        } else if (def.presentation === 'expression' && valeur.trim() !== '') {
          // Phase 19 : une expression ENTIÈRE (« visible si » ; phase 20 : « répéter pour », « données »).
          citerIci(variablesCitees(analyserExpression(valeur)));
        } else if (def.presentation === 'variable' && valeur !== '') {
          // Phase 19 : le NOM d'une variable (champ relié, modale, onglets).
          citer(noeud, nom, [valeur]);
        } else if (def.presentation === 'actions') {
          for (const a of analyserActions(valeur)) {
            for (const e of expressionsDe(a)) citerIci(variablesCitees(analyserExpression(e)));
            if (a.type === 'definir') citer(noeud, nom, [a.variable]); // on ne « définit » qu'une VARIABLE
            if (a.type === 'appeler' && !requetes.has(a.requete)) {
              erreurs.push(erreur('REQUETE_INCONNUE', `${noeud.composant}.${nom} : la requête « ${a.requete} » n'existe pas.`, noeud.id));
            }
          }
        }
      } catch (e) {
        erreurs.push(erreur('EXPRESSION_INVALIDE', `${noeud.composant}.${nom} : ${(e as Error).message}.`, noeud.id));
      }
    }
  }
  return erreurs;
}
