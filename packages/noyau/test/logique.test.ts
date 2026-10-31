// Phase 18 : le langage d'expressions, les liaisons, les actions, les variables et R11.
import { describe, expect, it } from 'vitest';
import { appliquerCommande } from '../src/domaine/commandes';
import { Catalogue } from '../src/domaine/composant';
import { composantsDeBase } from '../src/domaine/composants-base';
import { analyserActions, analyserExpression, decouperLiaisons, evaluer, variablesCitees } from '../src/domaine/expressions';
import { valeurInitiale, valeursInitiales } from '../src/domaine/logique';
import type { DocumentPivot, Noeud, NoeudId } from '../src/domaine/noeud';
import { validerDocument } from '../src/domaine/validation';

const catalogue = new Catalogue(composantsDeBase);
const val = (source: string, valeurs: Record<string, unknown> = {}) => evaluer(analyserExpression(source), valeurs);

describe('expressions : analyse et évaluation', () => {
  it('nombres, textes, priorités, parenthèses', () => {
    expect(val('1 + 2 * 3')).toBe(7);
    expect(val('(1 + 2) * 3')).toBe(9);
    expect(val('10 % 4 - -1')).toBe(3);
    expect(val('"Bonjour " + nom', { nom: 'Awa' })).toBe('Bonjour Awa');
    expect(val("'a' + 1")).toBe('a1'); // « + » avec un texte : bout à bout
  });

  it('comparaisons, logique, condition, mots-clés', () => {
    expect(val('age >= 18 ? "majeur" : "mineur"', { age: 20 })).toBe('majeur');
    expect(val('vrai && !faux || nul')).toBe(true);
    expect(val('a == "x" && b != 2', { a: 'x', b: 3 })).toBe(true);
  });

  it('listes, membres, indices ; lecture sûre (nul si absent)', () => {
    const clients = [{ nom: 'Awa', ville: 'Dakar' }];
    expect(val('clients[0].nom', { clients })).toBe('Awa');
    expect(val('clients[5].nom', { clients })).toBeNull();
    expect(val('inconnue.x')).toBeNull();
    expect(val('[1, 2, 3][1]')).toBe(2);
  });

  it('fonctions', () => {
    expect(val('longueur(l)', { l: [1, 2, 3] })).toBe(3);
    expect(val('majuscules("awa")')).toBe('AWA');
    expect(val('arrondi(3.14159, 2)')).toBe(3.14);
    expect(val('contient(l, 2)', { l: [1, 2] })).toBe(true);
    expect(val('joindre(["a", "b"], " / ")')).toBe('a / b');
    expect(val('somme([1, "2,5", 3])')).toBe(6.5);
  });

  it('erreurs lisibles', () => {
    expect(() => analyserExpression('1 +')).toThrow(/incomplète/);
    expect(() => analyserExpression('"abc')).toThrow(/non fermé/);
    expect(() => analyserExpression('foo(1)')).toThrow(/fonction inconnue/);
    expect(() => analyserExpression('arrondi()')).toThrow(/1 ou 2 argument/);
    expect(() => analyserExpression('a b')).toThrow(/inattendu/);
    expect(() => analyserExpression('#')).toThrow(/caractère inattendu/);
  });

  it('variables citées : les noms racines', () => {
    expect([...variablesCitees(analyserExpression('client.nom + longueur(panier) + x[i]'))].sort()).toEqual(['client', 'i', 'panier', 'x']);
  });
});

describe('liaisons et actions', () => {
  it('découper « Bonjour {{ nom }} ! » ; un « {{ » sans fin reste du texte', () => {
    expect(decouperLiaisons('Bonjour {{ nom }} !')).toEqual([{ texte: 'Bonjour ' }, { expression: 'nom' }, { texte: ' !' }]);
    expect(decouperLiaisons('{{a}}{{b}}')).toEqual([{ expression: 'a' }, { expression: 'b' }]);
    expect(decouperLiaisons('a {{ b')).toEqual([{ texte: 'a {{ b' }]);
  });

  it('actions : définir, notifier ; lignes vides et commentaires ignorés ; erreurs avec la ligne', () => {
    expect(analyserActions('définir compteur = compteur + 1\n\n# un commentaire\nnotifier "Merci " + nom')).toEqual([
      { type: 'definir', variable: 'compteur', expression: 'compteur + 1' },
      { type: 'notifier', expression: '"Merci " + nom' },
    ]);
    expect(analyserActions('definir x = 1')[0]?.type).toBe('definir'); // sans accent aussi
    expect(() => analyserActions('notifier "ok"\nsauter')).toThrow(/ligne 2 : action inconnue/);
    expect(() => analyserActions('définir x = 1 +')).toThrow(/ligne 1/);
  });
});

/** Un petit site : une page, un texte lié, un bouton qui compte, deux variables. */
function site(): DocumentPivot {
  const n = (id: string, composant: string, proprietes: Noeud['proprietes'], parentId: string | null, enfants: string[] = []): Noeud => ({
    id: id as NoeudId,
    composant,
    proprietes,
    parentId: parentId as NoeudId | null,
    enfants: enfants as NoeudId[],
  });
  return {
    versionMetamodele: 3,
    racineId: 'app' as NoeudId,
    noeuds: Object.fromEntries(
      [
        n('app', 'Application', { nom: 'Compteur' }, null, ['v1', 'v2', 'p']),
        n('v1', 'Variable', { nom: 'compteur', type: 'nombre', valeur: '0' }, 'app'),
        n('v2', 'Variable', { nom: 'nom', type: 'texte', valeur: 'Awa' }, 'app'),
        n('p', 'Page', { titre: 'Accueil', chemin: '/' }, 'app', ['t', 'b']),
        n('t', 'Texte', { contenu: 'Bonjour {{ nom }}, vous avez cliqué {{ compteur }} fois.' }, 'p'),
        n('b', 'Bouton', { libelle: '+1', actions: 'définir compteur = compteur + 1\nnotifier "Encore !"' }, 'p'),
      ].map((x) => [x.id, x]),
    ) as DocumentPivot['noeuds'],
  };
}

describe('variables et R11', () => {
  it('valeurs de départ selon le type', () => {
    const v = (type: string, valeur: string) => valeurInitiale({ id: 'v' as NoeudId, composant: 'Variable', proprietes: { nom: 'v', type, valeur }, parentId: null, enfants: [] });
    expect(v('nombre', '3,5')).toBe(3.5);
    expect(v('booléen', 'vrai')).toBe(true);
    expect(v('liste', '[{"nom": "Awa"}]')).toEqual([{ nom: 'Awa' }]);
    expect(v('texte', 'bonjour')).toBe('bonjour');
    expect(() => v('nombre', 'douze')).toThrow(/pas un nombre/);
    expect(() => v('liste', '{')).toThrow(/JSON/);
    expect(valeursInitiales(site())).toEqual({ compteur: 0, nom: 'Awa' });
  });

  it('un site logique correct est valide', () => {
    expect(validerDocument(site(), catalogue)).toEqual([]);
  });

  it('R11 : expression incorrecte, variable inconnue, action vers une variable inconnue, nom réservé', () => {
    const avec = (id: string, proprietes: Record<string, string>) => {
      const d = site();
      const n = d.noeuds[id as NoeudId]!;
      return { ...d, noeuds: { ...d.noeuds, [id]: { ...n, proprietes: { ...n.proprietes, ...proprietes } } } };
    };
    expect(validerDocument(avec('t', { contenu: '{{ 1 + }}' }), catalogue).map((e) => e.code)).toEqual(['EXPRESSION_INVALIDE']);
    expect(validerDocument(avec('t', { contenu: '{{ prenom }}' }), catalogue)[0]?.message).toMatch(/la variable « prenom » n'existe pas/);
    expect(validerDocument(avec('b', { actions: 'définir total = 1' }), catalogue).map((e) => e.code)).toEqual(['VARIABLE_INCONNUE']);
    expect(validerDocument(avec('v1', { nom: 'longueur' }), catalogue).map((e) => e.code)).toContain('EXPRESSION_INVALIDE');
    expect(validerDocument(avec('v1', { valeur: 'douze' }), catalogue).map((e) => e.code)).toContain('EXPRESSION_INVALIDE');
  });

  it('commandes : une liaison fausse est refusée ; supprimer ou renommer une variable UTILISÉE est refusé', () => {
    const id = () => 'nouveau' as NoeudId;
    const d = site();
    const r1 = appliquerCommande(d, { type: 'modifier-propriete', id: 't' as NoeudId, nom: 'contenu', valeur: '{{ age }}' }, catalogue, id);
    expect(r1.succes ? [] : r1.erreurs.map((e) => e.code)).toEqual(['VARIABLE_INCONNUE']);
    const r2 = appliquerCommande(d, { type: 'supprimer-noeud', id: 'v1' as NoeudId }, catalogue, id);
    expect(r2.succes ? '' : r2.erreurs[0]?.message).toMatch(/« compteur » est encore utilisée \(par t, b\)/);
    const r3 = appliquerCommande(d, { type: 'modifier-propriete', id: 'v2' as NoeudId, nom: 'nom', valeur: 'prenom' }, catalogue, id);
    expect(r3.succes ? '' : r3.erreurs[0]?.code).toBe('VARIABLE_UTILISEE');
    // Une variable NON utilisée se renomme et se supprime librement.
    const sans = appliquerCommande(d, { type: 'modifier-propriete', id: 't' as NoeudId, nom: 'contenu', valeur: 'Bonjour {{ compteur }}' }, catalogue, id);
    expect(sans.succes).toBe(true);
    if (sans.succes) expect(appliquerCommande(sans.document, { type: 'supprimer-noeud', id: 'v2' as NoeudId }, catalogue, id).succes).toBe(true);
  });

  it('une variable est un nœud de l’application, pas d’une page ; sans taille ni rendu', () => {
    const d = site();
    const r = appliquerCommande(d, { type: 'ajouter-noeud', parentId: 'p' as NoeudId, composant: 'Variable', proprietes: { nom: 'x' } }, catalogue, () => 'v3' as NoeudId);
    expect(r.succes ? '' : r.erreurs[0]?.code).toBe('ENFANT_NON_PERMIS');
    expect(catalogue.trouver('Variable')?.nonVisuel).toBe(true);
  });
});

describe('phase 19 : champs reliés, « visible si », modale, onglets (R11)', () => {
  const avec = (id: string, composant: string, proprietes: Record<string, string>) => {
    const d = site();
    const p = d.noeuds['p' as NoeudId]!;
    return {
      ...d,
      noeuds: {
        ...d.noeuds,
        p: { ...p, enfants: [...p.enfants, id as NoeudId] },
        [id]: { id: id as NoeudId, composant, proprietes, parentId: 'p' as NoeudId, enfants: [] },
      },
    } as DocumentPivot;
  };
  it('un champ relié à une variable existante, une condition correcte : valides', () => {
    expect(validerDocument(avec('c', 'ChampTexte', { libelle: 'Nom', lieA: 'nom' }), catalogue)).toEqual([]);
    expect(validerDocument(avec('c', 'Texte', { contenu: 'x', visibleSi: 'compteur > 2 && nom != ""' }), catalogue)).toEqual([]);
    expect(validerDocument(avec('m', 'Modale', { titre: 'Fenêtre', ouverture: 'nom' }), catalogue)).toEqual([]);
  });
  it('variable inconnue, condition fausse : refusées', () => {
    expect(validerDocument(avec('c', 'ChampTexte', { libelle: 'Nom', lieA: 'age' }), catalogue).map((e) => e.code)).toEqual(['VARIABLE_INCONNUE']);
    expect(validerDocument(avec('c', 'Texte', { contenu: 'x', visibleSi: 'compteur >' }), catalogue).map((e) => e.code)).toEqual(['EXPRESSION_INVALIDE']);
    expect(validerDocument(avec('o', 'Onglets', { onglets: 'A', variable: 'onglet' }), catalogue).map((e) => e.code)).toEqual(['VARIABLE_INCONNUE']);
  });
  it('une page n’a pas de « visible si » (toujours affichée)', () => {
    expect(catalogue.trouverPropriete('Page', 'visibleSi')).toBeUndefined();
    expect(catalogue.trouverPropriete('Bouton', 'visibleSi')?.groupe).toBe('Logique');
  });
});

describe('phase 20 : listes répétées, objets, ajouter / sans', () => {
  it('objets et fonctions de liste', () => {
    expect(val('{nom: "Pain", "prix TTC": 2 + 1}')).toEqual({ nom: 'Pain', 'prix TTC': 3 });
    expect(val('{}')).toEqual({});
    expect(val('ajouter(l, {n: 3})', { l: [{ n: 1 }] })).toEqual([{ n: 1 }, { n: 3 }]);
    expect(val('sans(l, 1)', { l: ['a', 'b', 'c'] })).toEqual(['a', 'c']);
    expect(() => analyserExpression('{1: 2}')).toThrow(/clé/);
  });

  const avecRepetition = (texte: string, repeter = 'liste') => {
    const d = site();
    const p = d.noeuds['p' as NoeudId]!;
    const app = d.noeuds['app' as NoeudId]!;
    return {
      ...d,
      noeuds: {
        ...d.noeuds,
        app: { ...app, enfants: [...app.enfants, 'v3' as NoeudId] },
        v3: { id: 'v3' as NoeudId, composant: 'Variable', proprietes: { nom: 'liste', type: 'liste', valeur: '[{"nom": "Awa"}]' }, parentId: 'app' as NoeudId, enfants: [] },
        p: { ...p, enfants: [...p.enfants, 'c' as NoeudId] },
        c: { id: 'c' as NoeudId, composant: 'Conteneur', proprietes: { repeterPour: repeter }, parentId: 'p' as NoeudId, enfants: ['e' as NoeudId] },
        e: { id: 'e' as NoeudId, composant: 'Texte', proprietes: { contenu: texte }, parentId: 'c' as NoeudId, enfants: [] },
      },
    } as DocumentPivot;
  };
  it('R11 : « element » et « index » existent DANS un conteneur répété, pas ailleurs', () => {
    expect(validerDocument(avecRepetition('{{ index + 1 }}. {{ element.nom }}'), catalogue)).toEqual([]);
    const hors = validerDocument(avecRepetition('{{ element.nom }}', ''), catalogue);
    expect(hors[0]?.message).toMatch(/« element » n'existe que dans un conteneur répété/);
    // La source de la répétition, elle, est HORS de la répétition : « element » n'y est pas permis.
    expect(validerDocument(avecRepetition('x', 'element'), catalogue).map((e) => e.code)).toEqual(['VARIABLE_INCONNUE']);
    // « element » et « index » sont réservés : pas de variable de ce nom.
    const d = site();
    const v = d.noeuds['v1' as NoeudId]!;
    expect(validerDocument({ ...d, noeuds: { ...d.noeuds, v1: { ...v, proprietes: { ...v.proprietes, nom: 'index' } } } }, catalogue).map((e) => e.code)).toContain('EXPRESSION_INVALIDE');
  });
});

describe('phase 21 : requêtes et « appeler »', () => {
  const avecRequete = (requete: Record<string, string>, actions = 'appeler meteo') => {
    const d = site();
    const app = d.noeuds['app' as NoeudId]!;
    const b = d.noeuds['b' as NoeudId]!;
    return {
      ...d,
      noeuds: {
        ...d.noeuds,
        app: { ...app, enfants: [...app.enfants, 'r' as NoeudId] },
        r: { id: 'r' as NoeudId, composant: 'Requete', proprietes: { nom: 'meteo', adresse: 'https://api/{{ nom }}', ...requete }, parentId: 'app' as NoeudId, enfants: [] },
        b: { ...b, proprietes: { ...b.proprietes, actions } },
      },
    } as DocumentPivot;
  };
  it('analyse de « appeler »', () => {
    expect(analyserActions('appeler meteo\nnotifier "ok"')).toEqual([{ type: 'appeler', requete: 'meteo' }, { type: 'notifier', expression: '"ok"' }]);
    expect(() => analyserActions('appeler')).toThrow(/action inconnue/);
  });
  it('une requête correcte, appelée par un bouton : valide ; « reponse » permis dans « extraire » seulement', () => {
    expect(validerDocument(avecRequete({ resultat: 'nom', extraire: 'reponse.ville', chargement: 'compteur' }), catalogue)).toEqual([]);
    expect(validerDocument(avecRequete({ corps: 'reponse' }), catalogue).map((e) => e.code)).toEqual(['VARIABLE_INCONNUE']);
  });
  it('requête inconnue, variable de résultat inconnue, adresse avec une liaison fausse : refusées', () => {
    expect(validerDocument(avecRequete({}, 'appeler meteo2'), catalogue).map((e) => e.code)).toEqual(['REQUETE_INCONNUE']);
    expect(validerDocument(avecRequete({ resultat: 'temps' }), catalogue).map((e) => e.code)).toEqual(['VARIABLE_INCONNUE']);
    expect(validerDocument(avecRequete({ adresse: 'https://{{ 1 + }}' }), catalogue).map((e) => e.code)).toEqual(['EXPRESSION_INVALIDE']);
  });
  it('supprimer une requête appelée est refusé', () => {
    const r = appliquerCommande(avecRequete({}), { type: 'supprimer-noeud', id: 'r' as NoeudId }, catalogue, () => 'x' as NoeudId);
    expect(r.succes ? '' : r.erreurs[0]?.message).toMatch(/La requête « meteo » est encore utilisée \(par b\)/);
  });
});

