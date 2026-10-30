// Phase 18 : la LOGIQUE d'un document : ses variables, leur valeur de départ, et la
// règle R11 : chaque liaison et chaque action est une expression CORRECTE, qui ne cite
// que des variables EXISTANTES. Fonctions pures, en lecture seule.
import type { Catalogue } from './composant';
import { erreur } from './erreur';
import type { ErreurModele } from './erreur';
import { analyserActions, analyserExpression, decouperLiaisons, ErreurExpression, FONCTIONS, variablesCitees } from './expressions';
import type { Valeur } from './expressions';
import type { DocumentPivot, Noeud } from './noeud';

export const COMPOSANT_VARIABLE = 'Variable';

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

const RESERVES = new Set(['vrai', 'faux', 'nul', 'true', 'false', 'null', ...Object.keys(FONCTIONS)]);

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
  const citer = (noeud: Noeud, ou: string, noms: Iterable<string>) => {
    for (const nom of noms) {
      if (!variables.has(nom)) erreurs.push(erreur('VARIABLE_INCONNUE', `${noeud.composant}.${ou} : la variable « ${nom} » n'existe pas.`, noeud.id));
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
    for (const [nom, valeur] of Object.entries(noeud.proprietes)) {
      if (typeof valeur !== 'string') continue;
      const def = catalogue.trouverPropriete(noeud.composant, nom);
      if (def?.type !== 'texte') continue;
      try {
        if (def.liaison === true) {
          for (const p of decouperLiaisons(valeur)) if ('expression' in p) citer(noeud, nom, variablesCitees(analyserExpression(p.expression)));
        } else if (def.presentation === 'expression' && valeur.trim() !== '') {
          // Phase 19 : une expression ENTIÈRE (« visible si »).
          citer(noeud, nom, variablesCitees(analyserExpression(valeur)));
        } else if (def.presentation === 'variable' && valeur !== '') {
          // Phase 19 : le NOM d'une variable (champ relié, modale, onglets).
          citer(noeud, nom, [valeur]);
        } else if (def.presentation === 'actions') {
          for (const a of analyserActions(valeur)) {
            citer(noeud, nom, variablesCitees(analyserExpression(a.expression)));
            if (a.type === 'definir') citer(noeud, nom, [a.variable]);
          }
        }
      } catch (e) {
        erreurs.push(erreur('EXPRESSION_INVALIDE', `${noeud.composant}.${nom} : ${(e as Error).message}.`, noeud.id));
      }
    }
  }
  return erreurs;
}
