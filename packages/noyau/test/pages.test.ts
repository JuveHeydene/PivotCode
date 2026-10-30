// Phase 8 : plusieurs pages. Règles d'imbrication, références, unicité.
import { describe, it, expect, beforeEach } from 'vitest';
import { appliquerCommande } from '../src/domaine/commandes';
import type { Commande, ResultatCommande } from '../src/domaine/commandes';
import { Catalogue, composantsDeBase, enfantPermis, pageDuNoeud, pagesDuDocument, racinePermise, validerDocument } from '../src/index';
import type { DocumentPivot } from '../src/index';
import { copieProfonde } from './doublures';

const catalogue = new Catalogue(composantsDeBase);
let n = 0;
const nouvelId = () => `n${++n}`;
beforeEach(() => {
  n = 0;
});

/** Une application : deux pages ; sur l'accueil, un bouton qui mène au contact. */
const site: DocumentPivot = {
  versionMetamodele: 2,
  racineId: 'app',
  noeuds: {
    app: { id: 'app', composant: 'Application', proprietes: { nom: 'Site' }, parentId: null, enfants: ['accueil', 'contact'] },
    accueil: { id: 'accueil', composant: 'Page', proprietes: { titre: 'Accueil', chemin: '/' }, parentId: 'app', enfants: ['b'] },
    contact: { id: 'contact', composant: 'Page', proprietes: { titre: 'Contact', chemin: '/contact' }, parentId: 'app', enfants: [] },
    b: { id: 'b', composant: 'Bouton', proprietes: { libelle: 'Écrire', versPage: 'contact', x: 10, y: 10 }, parentId: 'accueil', enfants: [] },
  },
};

const codes = (d: unknown) => validerDocument(d, catalogue).map((e) => e.code);
function appliquer(document: DocumentPivot, commande: Commande): ResultatCommande {
  const avant = copieProfonde(document);
  const r = appliquerCommande(document, commande, catalogue, nouvelId);
  expect(document).toEqual(avant);
  if (r.succes) expect(validerDocument(r.document, catalogue)).toEqual([]);
  return r;
}
const codesDe = (r: ResultatCommande) => (r.succes ? [] : r.erreurs.map((e) => e.code));
function modifier(d: DocumentPivot, id: string, champ: string, valeur: unknown): DocumentPivot {
  const c = copieProfonde(d) as unknown as { noeuds: Record<string, Record<string, unknown> & { proprietes: Record<string, unknown> }> };
  c.noeuds[id]!.proprietes[champ] = valeur;
  return c as unknown as DocumentPivot;
}

describe('règles d’imbrication (R3 bis, R6 bis)', () => {
  it('enfantPermis et racinePermise, lus dans le catalogue', () => {
    const d = (nom: string) => catalogue.trouver(nom)!;
    expect(enfantPermis(d('Application'), d('Page'))).toBe(true);
    expect(enfantPermis(d('Application'), d('Texte'))).toBe(false); // une application ne contient que des pages
    expect(enfantPermis(d('Conteneur'), d('Page'))).toBe(false); // une page n'est que dans une application
    expect(enfantPermis(d('Page'), d('Texte'))).toBe(true);
    expect(racinePermise(d('Application'))).toBe(true);
    expect(racinePermise(d('Page'))).toBe(false);
    expect(racinePermise(d('Conteneur'))).toBe(true); // les documents d'une seule page restent valides
  });

  it('le site est valide', () => {
    expect(codes(site)).toEqual([]);
  });

  it('une Page comme racine, une Page dans un Conteneur, un Texte dans une Application : refusés', () => {
    const pageRacine = { versionMetamodele: 2, racineId: 'p', noeuds: { p: { id: 'p', composant: 'Page', proprietes: { titre: 'A', chemin: '/' }, parentId: null, enfants: [] } } };
    expect(codes(pageRacine)).toEqual(['RACINE_NON_PERMISE']);
    const pageDansConteneur = {
      versionMetamodele: 2,
      racineId: 'c',
      noeuds: {
        c: { id: 'c', composant: 'Conteneur', proprietes: {}, parentId: null, enfants: ['p'] },
        p: { id: 'p', composant: 'Page', proprietes: { titre: 'A', chemin: '/' }, parentId: 'c', enfants: [] },
      },
    };
    expect(codes(pageDansConteneur)).toEqual(['ENFANT_NON_PERMIS']);
    expect(codesDe(appliquer(site, { type: 'ajouter-noeud', parentId: 'app', composant: 'Texte' }))).toEqual(['ENFANT_NON_PERMIS']);
    expect(codesDe(appliquer(site, { type: 'deplacer-noeud', id: 'b', nouveauParentId: 'app' }))).toEqual(['ENFANT_NON_PERMIS']);
    expect(codesDe(appliquer(site, { type: 'deplacer-noeud', id: 'contact', nouveauParentId: 'accueil' }))).toEqual(['ENFANT_NON_PERMIS']);
  });

  it('réordonner les pages : permis', () => {
    const r = appliquer(site, { type: 'deplacer-noeud', id: 'contact', nouveauParentId: 'app', position: 0 });
    expect(r.succes && r.document.noeuds['app']?.enfants).toEqual(['contact', 'accueil']);
  });
});

describe('références (R9)', () => {
  it('une référence vers une page qui n’existe pas, ou vers autre chose qu’une page : refusée', () => {
    expect(codes(modifier(site, 'b', 'versPage', 'fantome'))).toEqual(['REFERENCE_INVALIDE']);
    expect(codes(modifier(site, 'b', 'versPage', 'b'))).toEqual(['REFERENCE_INVALIDE']); // b est un Bouton
    expect(codes(modifier(site, 'b', 'versPage', ''))).toEqual([]); // '' = aucune
  });

  it('les commandes vérifient la référence', () => {
    expect(codesDe(appliquer(site, { type: 'modifier-propriete', id: 'b', nom: 'versPage', valeur: 'fantome' }))).toEqual(['REFERENCE_INVALIDE']);
    expect(codesDe(appliquer(site, { type: 'ajouter-noeud', parentId: 'contact', composant: 'Bouton', proprietes: { versPage: 'app' } }))).toEqual(['REFERENCE_INVALIDE']);
    expect(appliquer(site, { type: 'modifier-propriete', id: 'b', nom: 'versPage', valeur: 'accueil' }).succes).toBe(true);
  });

  it('supprimer une page VIDE les références qui la visaient (comme ON DELETE SET NULL)', () => {
    const r = appliquer(site, { type: 'supprimer-noeud', id: 'contact' });
    expect(r.succes && r.document.noeuds['b']?.proprietes['versPage']).toBe('');
    expect(r.succes && r.evenements).toContainEqual({ type: 'propriete-modifiee', id: 'b', nom: 'versPage' });
  });
});

describe('unicité (R10) et forme des chemins', () => {
  it('deux pages avec le même chemin : refusé', () => {
    expect(codes(modifier(site, 'contact', 'chemin', '/'))).toEqual(['VALEUR_EN_DOUBLE']);
    expect(codesDe(appliquer(site, { type: 'modifier-propriete', id: 'contact', nom: 'chemin', valeur: '/' }))).toEqual(['VALEUR_EN_DOUBLE']);
    expect(codesDe(appliquer(site, { type: 'ajouter-noeud', parentId: 'app', composant: 'Page' }))).toEqual(['VALEUR_EN_DOUBLE']); // « / » par défaut
  });

  it('ajouter une page avec un chemin libre : permis', () => {
    const r = appliquer(site, { type: 'ajouter-noeud', parentId: 'app', composant: 'Page', proprietes: { titre: 'Services', chemin: '/services' } });
    expect(r.succes).toBe(true);
  });

  it('un chemin doit commencer par « / » et ne contenir que a-z, 0-9, - et /', () => {
    expect(codes(modifier(site, 'contact', 'chemin', 'contact'))).toEqual(['PROPRIETE_TYPE_INVALIDE']);
    expect(codes(modifier(site, 'contact', 'chemin', '/Contact Nous'))).toEqual(['PROPRIETE_TYPE_INVALIDE']);
    expect(codes(modifier(site, 'contact', 'chemin', '/aide/faq-2'))).toEqual([]);
  });
});

describe('requêtes sur les pages', () => {
  it('pagesDuDocument : les pages dans l’ordre ; aucune pour un document d’une seule page', () => {
    expect(pagesDuDocument(site).map((p) => p.id)).toEqual(['accueil', 'contact']);
    const unePage = { versionMetamodele: 2 as const, racineId: 'c', noeuds: { c: { id: 'c', composant: 'Conteneur', proprietes: {}, parentId: null, enfants: [] } } };
    expect(pagesDuDocument(unePage)).toEqual([]);
  });

  it('pageDuNoeud : la page qui contient un nœud', () => {
    expect(pageDuNoeud(site, 'b')).toBe('accueil');
    expect(pageDuNoeud(site, 'contact')).toBe('contact');
    expect(pageDuNoeud(site, 'app')).toBeUndefined();
  });
});

describe('phase 9 : le thème de l’application', () => {
  it('une couleur de thème a la forme #rrggbb', () => {
    expect(codes(modifier(site, 'app', 'couleurPrimaire', '#AbCdEf'))).toEqual([]);
    expect(codes(modifier(site, 'app', 'couleurPrimaire', 'rouge'))).toEqual(['PROPRIETE_TYPE_INVALIDE']);
    expect(codes(modifier(site, 'app', 'couleurPrimaire', '#fff'))).toEqual(['PROPRIETE_TYPE_INVALIDE']);
  });

  it('les couleurs du thème sont des propriétés de l’Application, présentées comme des couleurs', () => {
    const p = catalogue.trouverPropriete('Application', 'couleurPrimaire');
    expect(p).toMatchObject({ type: 'texte', defaut: '#2f6fde', presentation: 'couleur' });
  });
});
