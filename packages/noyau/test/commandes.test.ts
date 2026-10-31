import { describe, it, expect, beforeEach } from 'vitest';
import { appliquerCommande } from '../src/domaine/commandes';
import type { Commande, ResultatCommande } from '../src/domaine/commandes';
import { creerDocumentInitial } from '../src/domaine/document-initial';
import { Catalogue, COULEURS, composantsDeBase, PALETTE_PAR_DEFAUT, proprieteDeTheme, validerDocument } from '../src/index';
import type { DocumentPivot } from '../src/index';
import { copieProfonde } from './doublures';
import { documentExemple } from './exemple';

const catalogue = new Catalogue(composantsDeBase);

let n = 0;
const nouvelId = () => `n${++n}`;
beforeEach(() => {
  n = 0;
});

/** Applique la commande en vérifiant les deux invariants communs à TOUTES les commandes. */
function appliquer(document: DocumentPivot, commande: Commande): ResultatCommande {
  const avant = copieProfonde(document);
  const resultat = appliquerCommande(document, commande, catalogue, nouvelId);
  // 1. Le document reçu n'a jamais été modifié (immuabilité).
  expect(document).toEqual(avant);
  // 2. Le document produit respecte toujours le métamodèle (filet de sécurité).
  if (resultat.succes) expect(validerDocument(resultat.document, catalogue)).toEqual([]);
  return resultat;
}

function reussi(resultat: ResultatCommande) {
  if (!resultat.succes) throw new Error(`Commande refusée : ${JSON.stringify(resultat.erreurs)}`);
  return resultat;
}

function codesErreur(resultat: ResultatCommande): string[] {
  return resultat.succes ? [] : resultat.erreurs.map((e) => e.code);
}

describe('creerDocumentInitial', () => {
  it('une Application qui contient une page « Accueil » (phase 8, D104)', () => {
    const doc = creerDocumentInitial(catalogue, nouvelId);
    expect(doc).toEqual({
      versionMetamodele: 3,
      racineId: 'n1',
      noeuds: {
        n1: {
          id: 'n1',
          composant: 'Application',
          // Phase 9 : le thème, avec les couleurs de la palette par défaut.
          proprietes: { nom: 'Mon application', ...Object.fromEntries(COULEURS.map((c) => [proprieteDeTheme(c), PALETTE_PAR_DEFAUT[c]])) },
          parentId: null,
          enfants: ['n2'],
        },
        n2: {
          id: 'n2',
          composant: 'Page',
          proprietes: { titre: 'Accueil', auChargement: '', chemin: '/', largeur: 0, hauteur: 480, fond: 'aucun' }, // phase 21 : « au chargement »
          parentId: 'n1',
          enfants: [],
        },
      },
    });
    expect(validerDocument(doc, catalogue)).toEqual([]);
  });
});

describe('ajouter-noeud', () => {
  it('ajoute un nœud à la fin, avec les valeurs par défaut', () => {
    const { document, evenements } = reussi(appliquer(documentExemple, { type: 'ajouter-noeud', parentId: 'racine', composant: 'Bouton' }));
    expect(document.noeuds['n1']).toEqual({
      id: 'n1',
      composant: 'Bouton',
      proprietes: {
        libelle: 'Bouton', actions: '', variante: 'principal', couleur: 'primaire', pleineLargeur: false, desactive: false, versPage: '', marge: 0,
        // Phase 15 : la mise en forme du texte (valeurs neutres).
        gras: false, italique: false, souligne: false, barre: false, police: 'défaut', tailleTexte: 0, couleurTexte: 'aucun', interligne: 0, espacementLettres: 0, casse: 'normale',
        largeur: 0, hauteur: 0, fond: 'aucun', rotation: 0, // phase 17 : rotation commune
        visibleSi: '', // phase 19 : affichage conditionnel commun
      },
      parentId: 'racine',
      enfants: [],
    });
    expect(document.noeuds['racine']?.enfants).toEqual(['t1', 'c1', 'n1']);
    expect(evenements).toEqual([{ type: 'noeud-ajoute', id: 'n1', parentId: 'racine' }]);
  });

  it('respecte la position demandée', () => {
    const { document } = reussi(appliquer(documentExemple, { type: 'ajouter-noeud', parentId: 'racine', composant: 'Texte', position: 1 }));
    expect(document.noeuds['racine']?.enfants).toEqual(['t1', 'n1', 'c1']);
  });

  it.each([
    [-5, ['n1', 't1', 'c1']],
    [99, ['t1', 'c1', 'n1']],
  ])('ramène une position hors limites (%d) dans les limites', (position, attendu) => {
    const { document } = reussi(appliquer(documentExemple, { type: 'ajouter-noeud', parentId: 'racine', composant: 'Texte', position }));
    expect(document.noeuds['racine']?.enfants).toEqual(attendu);
  });

  it('partage les nœuds non touchés avec l’ancien document (copie superficielle)', () => {
    const { document } = reussi(appliquer(documentExemple, { type: 'ajouter-noeud', parentId: 'racine', composant: 'Texte' }));
    expect(document.noeuds['b1']).toBe(documentExemple.noeuds.b1);
    expect(document.noeuds['racine']).not.toBe(documentExemple.noeuds.racine);
  });

  it('refuse un parent inexistant', () => {
    expect(codesErreur(appliquer(documentExemple, { type: 'ajouter-noeud', parentId: 'absent', composant: 'Texte' }))).toEqual(['NOEUD_INTROUVABLE']);
  });

  it('refuse un parent qui n’accepte pas d’enfants', () => {
    expect(codesErreur(appliquer(documentExemple, { type: 'ajouter-noeud', parentId: 'b1', composant: 'Texte' }))).toEqual(['ENFANTS_INTERDITS']);
  });

  it('refuse un composant inconnu', () => {
    expect(codesErreur(appliquer(documentExemple, { type: 'ajouter-noeud', parentId: 'racine', composant: 'Carrousel' }))).toEqual(['COMPOSANT_INCONNU']);
  });

  it('refuse un identifiant déjà utilisé', () => {
    const resultat = appliquerCommande(documentExemple, { type: 'ajouter-noeud', parentId: 'racine', composant: 'Texte' }, catalogue, () => 'b1');
    expect(codesErreur(resultat)).toEqual(['IDENTIFIANT_DEJA_UTILISE']);
  });
});

describe('supprimer-noeud', () => {
  it('supprime un nœud et le retire des enfants de son parent', () => {
    const { document, evenements } = reussi(appliquer(documentExemple, { type: 'supprimer-noeud', id: 't1' }));
    expect(document.noeuds['t1']).toBeUndefined();
    expect(document.noeuds['racine']?.enfants).toEqual(['c1']);
    expect(evenements).toEqual([{ type: 'noeud-supprime', id: 't1' }]);
  });

  it('supprime aussi tous les descendants', () => {
    const { document, evenements } = reussi(appliquer(documentExemple, { type: 'supprimer-noeud', id: 'c1' }));
    expect(Object.keys(document.noeuds).sort()).toEqual(['racine', 't1']);
    expect(evenements.map((e) => (e.type === 'noeud-supprime' ? e.id : '')).sort()).toEqual(['b1', 'b2', 'c1']);
  });

  it('refuse de supprimer la racine', () => {
    expect(codesErreur(appliquer(documentExemple, { type: 'supprimer-noeud', id: 'racine' }))).toEqual(['SUPPRESSION_RACINE']);
  });

  it('refuse un nœud inexistant', () => {
    expect(codesErreur(appliquer(documentExemple, { type: 'supprimer-noeud', id: 'absent' }))).toEqual(['NOEUD_INTROUVABLE']);
  });
});

describe('deplacer-noeud', () => {
  // documentExemple : racine [t1, c1] ; c1 [b1, b2]
  it('réordonne dans le même parent (descendre b1 après b2)', () => {
    const { document, evenements } = reussi(appliquer(documentExemple, { type: 'deplacer-noeud', id: 'b1', nouveauParentId: 'c1', position: 1 }));
    expect(document.noeuds['c1']?.enfants).toEqual(['b2', 'b1']);
    expect(evenements).toEqual([{ type: 'noeud-deplace', id: 'b1', ancienParentId: 'c1', nouveauParentId: 'c1' }]);
  });

  it('change de parent : met à jour les deux listes d’enfants ET le parentId', () => {
    const { document } = reussi(appliquer(documentExemple, { type: 'deplacer-noeud', id: 'b2', nouveauParentId: 'racine', position: 0 }));
    expect(document.noeuds['c1']?.enfants).toEqual(['b1']);
    expect(document.noeuds['racine']?.enfants).toEqual(['b2', 't1', 'c1']);
    expect(document.noeuds['b2']?.parentId).toBe('racine');
  });

  it('sans position : à la fin du nouveau parent', () => {
    const { document } = reussi(appliquer(documentExemple, { type: 'deplacer-noeud', id: 't1', nouveauParentId: 'c1' }));
    expect(document.noeuds['c1']?.enfants).toEqual(['b1', 'b2', 't1']);
  });

  it('déplace un conteneur avec tout son contenu', () => {
    const avecConteneur = reussi(appliquer(documentExemple, { type: 'ajouter-noeud', parentId: 'racine', composant: 'Conteneur' })).document;
    const { document } = reussi(appliquer(avecConteneur, { type: 'deplacer-noeud', id: 'c1', nouveauParentId: 'n1' }));
    expect(document.noeuds['n1']?.enfants).toEqual(['c1']);
    expect(document.noeuds['c1']?.enfants).toEqual(['b1', 'b2']); // les enfants suivent
  });

  it('même place : renvoie LE MÊME document, sans événement', () => {
    const { document, evenements } = reussi(appliquer(documentExemple, { type: 'deplacer-noeud', id: 'b1', nouveauParentId: 'c1', position: 0 }));
    expect(document).toBe(documentExemple);
    expect(evenements).toEqual([]);
  });

  it.each([
    [-3, ['b1', 'b2']],
    [99, ['b2', 'b1']],
  ])('ramène une position hors limites (%d)', (position, attendu) => {
    const r = appliquer(documentExemple, { type: 'deplacer-noeud', id: 'b1', nouveauParentId: 'c1', position });
    expect(r.succes ? r.document.noeuds['c1']?.enfants : null).toEqual(attendu);
  });

  it.each<[string, Commande, string]>([
    ['la racine', { type: 'deplacer-noeud', id: 'racine', nouveauParentId: 'c1' }, 'RACINE_IMMOBILE'],
    ['dans lui-même', { type: 'deplacer-noeud', id: 'c1', nouveauParentId: 'c1' }, 'DEPLACEMENT_CYCLIQUE'],
    ['un nœud inexistant', { type: 'deplacer-noeud', id: 'absent', nouveauParentId: 'c1' }, 'NOEUD_INTROUVABLE'],
    ['vers un parent inexistant', { type: 'deplacer-noeud', id: 'b1', nouveauParentId: 'absent' }, 'NOEUD_INTROUVABLE'],
    ['dans un Bouton', { type: 'deplacer-noeud', id: 't1', nouveauParentId: 'b1' }, 'ENFANTS_INTERDITS'],
  ])('refuse de déplacer %s', (_nom, commande, code) => {
    expect(codesErreur(appliquer(documentExemple, commande))).toEqual([code]);
  });

  it('refuse de déplacer un conteneur dans un de ses descendants (cycle)', () => {
    const imbrique = reussi(appliquer(documentExemple, { type: 'ajouter-noeud', parentId: 'c1', composant: 'Conteneur' })).document; // n1 dans c1
    expect(codesErreur(appliquer(imbrique, { type: 'deplacer-noeud', id: 'c1', nouveauParentId: 'n1' }))).toEqual(['DEPLACEMENT_CYCLIQUE']);
  });
});

describe('modifier-propriete', () => {
  it('modifie une propriété', () => {
    const { document, evenements } = reussi(appliquer(documentExemple, { type: 'modifier-propriete', id: 'b1', nom: 'libelle', valeur: 'Envoyer' }));
    expect(document.noeuds['b1']?.proprietes['libelle']).toBe('Envoyer');
    expect(evenements).toEqual([{ type: 'propriete-modifiee', id: 'b1', nom: 'libelle' }]);
  });

  it('accepte les propriétés de mise en page et de style (phase 2)', () => {
    let doc: DocumentPivot = documentExemple;
    for (const [id, nom, valeur] of [
      ['c1', 'alignement', 'centre'],
      ['c1', 'justification', 'espace'],
      ['c1', 'fond', 'clair'],
      ['c1', 'arrondi', 12],
      ['t1', 'gras', true],
      ['t1', 'couleur', 'primaire'],
      ['b2', 'pleineLargeur', true],
    ] as const) {
      doc = reussi(appliquer(doc, { type: 'modifier-propriete', id, nom, valeur })).document;
    }
    expect(doc.noeuds['c1']?.proprietes).toMatchObject({ alignement: 'centre', justification: 'espace', fond: 'clair', arrondi: 12 });
  });

  it('ajoute une propriété facultative absente', () => {
    const { document } = reussi(appliquer(documentExemple, { type: 'modifier-propriete', id: 'b1', nom: 'desactive', valeur: true }));
    expect(document.noeuds['b1']?.proprietes['desactive']).toBe(true);
  });

  it('renvoie LE MÊME document si la valeur ne change pas', () => {
    const { document, evenements } = reussi(appliquer(documentExemple, { type: 'modifier-propriete', id: 'b1', nom: 'libelle', valeur: 'Valider' }));
    expect(document).toBe(documentExemple);
    expect(evenements).toEqual([]);
  });

  it.each<[string, Commande, string]>([
    ['nœud inexistant', { type: 'modifier-propriete', id: 'absent', nom: 'libelle', valeur: 'x' }, 'NOEUD_INTROUVABLE'],
    ['propriété inconnue', { type: 'modifier-propriete', id: 'b1', nom: 'clignotement', valeur: true }, 'PROPRIETE_INCONNUE'],
    ['nombre sous le minimum', { type: 'modifier-propriete', id: 'c1', nom: 'margeInterne', valeur: -4 }, 'PROPRIETE_TYPE_INVALIDE'],
    ['couleur ni de la palette ni #rrggbb', { type: 'modifier-propriete', id: 't1', nom: 'couleur', valeur: 'rose' }, 'PROPRIETE_TYPE_INVALIDE'],
    ['mauvais type', { type: 'modifier-propriete', id: 'c1', nom: 'espacement', valeur: '8' }, 'PROPRIETE_TYPE_INVALIDE'],
    ['nombre non fini', { type: 'modifier-propriete', id: 'c1', nom: 'espacement', valeur: Number.NaN }, 'PROPRIETE_TYPE_INVALIDE'],
    ['choix non permis', { type: 'modifier-propriete', id: 'b1', nom: 'variante', valeur: 'danger' }, 'PROPRIETE_CHOIX_INVALIDE'],
  ])('refuse : %s', (_nom, commande, code) => {
    expect(codesErreur(appliquer(documentExemple, commande))).toEqual([code]);
  });
});

describe('remplacer-document', () => {
  it('remplace par un document valide', () => {
    const nouveau = copieProfonde(documentExemple);
    nouveau.noeuds.b1.proprietes.libelle = 'Envoyer';
    const { document, evenements } = reussi(appliquer(creerDocumentInitial(catalogue, nouvelId), { type: 'remplacer-document', document: nouveau }));
    expect(document).toEqual(nouveau);
    expect(evenements).toEqual([{ type: 'document-remplace' }]);
  });

  it('ne partage aucun objet avec le candidat reçu', () => {
    const candidat = copieProfonde(documentExemple);
    const { document } = reussi(appliquer(documentExemple, { type: 'remplacer-document', document: candidat }));
    candidat.noeuds.b1.proprietes.libelle = 'modifié après coup';
    expect(document.noeuds['b1']?.proprietes['libelle']).toBe('Valider');
  });

  it('ne garde que les champs du métamodèle', () => {
    const candidat = { ...copieProfonde(documentExemple), commentaire: 'champ en trop' };
    const { document } = reussi(appliquer(documentExemple, { type: 'remplacer-document', document: candidat }));
    expect(document).not.toHaveProperty('commentaire');
  });

  it('refuse un document invalide et renvoie toutes les erreurs de validation', () => {
    const candidat = copieProfonde(documentExemple) as unknown as { noeuds: { t1: { enfants: string[] } } };
    candidat.noeuds.t1.enfants = ['b1'];
    const codes = codesErreur(appliquer(documentExemple, { type: 'remplacer-document', document: candidat }));
    expect(codes).toContain('ENFANTS_INTERDITS');
    expect(codes.length).toBeGreaterThan(1);
  });

  it('refuse n’importe quoi sans planter', () => {
    expect(codesErreur(appliquer(documentExemple, { type: 'remplacer-document', document: 'pas un document' }))).toEqual(['FORME_INVALIDE']);
  });
});

// ---------------------------------------------------------------------------
// Phase 5 : valeurs de départ, Zone libre et propriétés attachées.
// ---------------------------------------------------------------------------

/** Une Zone libre (z) contenant un Bouton (b) en x = 10, y = 20, à côté d'un Conteneur (c). */
const docLibre: DocumentPivot = {
  versionMetamodele: 3,
  racineId: 'z',
  noeuds: {
    z: { id: 'z', composant: 'ZoneLibre', proprietes: {}, parentId: null, enfants: ['b', 'c'] },
    b: { id: 'b', composant: 'Bouton', proprietes: { libelle: 'OK', x: 10, y: 20 }, parentId: 'z', enfants: [] },
    c: { id: 'c', composant: 'Conteneur', proprietes: { x: 0, y: 100 }, parentId: 'z', enfants: [] },
  },
};

describe('ajouter-noeud : valeurs de départ (phase 5)', () => {
  it('une variante : un Conteneur déjà « en ligne », en une seule commande', () => {
    const { document } = reussi(appliquer(documentExemple, { type: 'ajouter-noeud', parentId: 'racine', composant: 'Conteneur', proprietes: { direction: 'ligne' } }));
    expect(document.noeuds['n1']?.proprietes['direction']).toBe('ligne');
    expect(document.noeuds['n1']?.proprietes['espacement']).toBe(8); // les autres gardent leur défaut
  });

  it('dans une Zone libre : à la position demandée (propriétés attachées)', () => {
    const { document } = reussi(appliquer(docLibre, { type: 'ajouter-noeud', parentId: 'z', composant: 'Texte', proprietes: { x: 40, y: 64 } }));
    expect(document.noeuds['n1']?.proprietes).toMatchObject({ contenu: 'Nouveau texte', x: 40, y: 64 });
  });

  it.each<[string, Record<string, unknown>, string]>([
    ['x hors d’une Zone libre', { x: 4 }, 'PROPRIETE_ATTACHEE_HORS_CONTEXTE'],
    ['propriété inconnue', { couleurFluo: true }, 'PROPRIETE_INCONNUE'],
    ['mauvais type', { contenu: 3 }, 'PROPRIETE_TYPE_INVALIDE'],
    ['choix non permis', { taille: 'enorme' }, 'PROPRIETE_CHOIX_INVALIDE'],
  ])('refuse : %s', (_nom, proprietes, code) => {
    const r = appliquer(documentExemple, { type: 'ajouter-noeud', parentId: 'racine', composant: 'Texte', proprietes } as Commande);
    expect(codesErreur(r)).toEqual([code]);
  });

  it('x négatif dans une Zone libre : refusé (min 0)', () => {
    expect(codesErreur(appliquer(docLibre, { type: 'ajouter-noeud', parentId: 'z', composant: 'Texte', proprietes: { x: -5 } }))).toEqual(['PROPRIETE_TYPE_INVALIDE']);
  });
});

describe('deplacer-noeud : placement libre (phase 5)', () => {
  it('dans la même Zone libre : seule la position change (le rang ne bouge pas)', () => {
    const { document, evenements } = reussi(appliquer(docLibre, { type: 'deplacer-noeud', id: 'b', nouveauParentId: 'z', position: 0, proprietes: { x: 200, y: 48 } }));
    expect(document.noeuds['b']?.proprietes).toEqual({ libelle: 'OK', x: 200, y: 48 });
    expect(document.noeuds['z']?.enfants).toEqual(['b', 'c']);
    expect(evenements).toHaveLength(1);
  });

  it('même rang, même position : LE MÊME document', () => {
    const r = reussi(appliquer(docLibre, { type: 'deplacer-noeud', id: 'b', nouveauParentId: 'z', position: 0, proprietes: { x: 10, y: 20 } }));
    expect(r.document).toBe(docLibre);
    expect(r.evenements).toEqual([]);
  });

  it('sortir d’une Zone libre retire x et y (elles n’ont plus de sens)', () => {
    const { document } = reussi(appliquer(docLibre, { type: 'deplacer-noeud', id: 'b', nouveauParentId: 'c' }));
    expect(document.noeuds['b']?.proprietes).toEqual({ libelle: 'OK' });
  });

  it('entrer dans une Zone libre avec une position', () => {
    const sorti = reussi(appliquer(docLibre, { type: 'deplacer-noeud', id: 'b', nouveauParentId: 'c' })).document;
    const { document } = reussi(appliquer(sorti, { type: 'deplacer-noeud', id: 'b', nouveauParentId: 'z', proprietes: { x: 5, y: 6 } }));
    expect(document.noeuds['b']?.proprietes).toEqual({ libelle: 'OK', x: 5, y: 6 });
  });

  it('refuse un placement qui n’est pas une propriété attachée du nouveau parent', () => {
    expect(codesErreur(appliquer(docLibre, { type: 'deplacer-noeud', id: 'b', nouveauParentId: 'c', proprietes: { x: 1 } }))).toEqual(['PROPRIETE_ATTACHEE_HORS_CONTEXTE']);
    expect(codesErreur(appliquer(docLibre, { type: 'deplacer-noeud', id: 'b', nouveauParentId: 'z', proprietes: { libelle: 'non' } }))).toEqual(['PROPRIETE_INCONNUE']);
  });
});

describe('modifier-propriete : propriétés attachées (phase 5)', () => {
  it('modifie x d’un enfant de Zone libre', () => {
    const { document } = reussi(appliquer(docLibre, { type: 'modifier-propriete', id: 'b', nom: 'x', valeur: 99 }));
    expect(document.noeuds['b']?.proprietes['x']).toBe(99);
  });

  it('refuse x sur un nœud qui n’est pas dans une Zone libre', () => {
    expect(codesErreur(appliquer(documentExemple, { type: 'modifier-propriete', id: 'b1', nom: 'x', valeur: 1 }))).toEqual(['PROPRIETE_ATTACHEE_HORS_CONTEXTE']);
  });
});

describe('modifier-proprietes (phase 7)', () => {
  it('largeur et hauteur du cadre en UNE commande (un seul Ctrl+Z)', () => {
    const { document, evenements } = reussi(appliquer(docLibre, { type: 'modifier-proprietes', id: 'b', valeurs: { largeur: 200, hauteur: 60 } }));
    expect(document.noeuds['b']?.proprietes).toMatchObject({ largeur: 200, hauteur: 60 });
    expect(evenements).toHaveLength(2);
  });

  it('tout ou rien : une valeur refusée annule tout', () => {
    expect(codesErreur(appliquer(docLibre, { type: 'modifier-proprietes', id: 'b', valeurs: { largeur: 200, hauteur: -1 } }))).toEqual(['PROPRIETE_TYPE_INVALIDE']);
    expect(codesErreur(appliquer(documentExemple, { type: 'modifier-proprietes', id: 'b1', valeurs: { largeur: 200, x: 5 } }))).toEqual(['PROPRIETE_ATTACHEE_HORS_CONTEXTE']);
  });

  it('valeurs identiques : LE MÊME document', () => {
    const r = reussi(appliquer(docLibre, { type: 'modifier-proprietes', id: 'b', valeurs: { x: 10, libelle: 'OK' } }));
    expect(r.document).toBe(docLibre);
    expect(r.evenements).toEqual([]);
  });

  it('nœud inexistant', () => {
    expect(codesErreur(appliquer(docLibre, { type: 'modifier-proprietes', id: 'absent', valeurs: {} }))).toEqual(['NOEUD_INTROUVABLE']);
  });
});
