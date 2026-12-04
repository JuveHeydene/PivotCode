import { describe, expect, it } from 'vitest';
import { depuisImbrique } from '@plateforme/format-imbrique';
import type { NoeudImbrique } from '@plateforme/format-imbrique';
import { Catalogue, composantsDeBase } from '@plateforme/noyau';
import { MISE_AU_POINT } from '../eval/vision/mise-au-point';
import { apparierTextes, composantsVisibles, distanceArbres, levenshtein, mesurer, ressemblance, ressemblanceStructure, textesVisibles } from '../src/mesures-vision';

const n = (composant: string, proprietes: Record<string, string | number | boolean>, enfants?: NoeudImbrique[]): NoeudImbrique => ({ composant, proprietes, ...(enfants === undefined ? {} : { enfants }) });
const racine = (enfants: NoeudImbrique[]) => n('Application', { nom: 'A' }, [n('Page', { titre: 'Accueil', chemin: '/' }, [n('Conteneur', { direction: 'colonne', x: 0, y: 0 }, enfants)])]);

describe('levenshtein / ressemblance', () => {
  it('les valeurs classiques', () => {
    expect(levenshtein('chat', 'chats')).toBe(1);
    expect(levenshtein('kitten', 'sitting')).toBe(3);
    expect(levenshtein('', 'abc')).toBe(3);
    expect(levenshtein('Réglages', 'Régles')).toBe(2); // la faute lue à l'étape 0
    expect(ressemblance('Réglages', 'Réglages')).toBe(1);
    expect(ressemblance('Réglages', 'Régles')).toBeCloseTo(0.75);
  });
});

describe('ce qu’on compte', () => {
  const r = racine([
    n('Titre', { contenu: 'Notes', niveau: '2' }),
    n('Grille', { colonnes: 2 }, [n('Carte', { titre: 'Pro' }, [n('Bouton', { libelle: 'Choisir' })]), n('Carte', { titre: '' }, [n('Bouton', { libelle: 'Choisir' })])]),
    n('Tableau', { entetes: 'Nom;Ville', lignes: 'Awa;Dakar\nKoffi;Abidjan' }),
    n('GroupeRadio', { libelle: 'Formule', options: 'Gratuite\nPro', selection: 'Pro' }),
    n('Image', { source: 'IMAGE', description: 'invisible à l’écran' }),
  ]);

  it('composants visibles : sans la mise en page (Application, Page, Conteneur, Grille…)', () => {
    expect(Object.fromEntries(composantsVisibles(r))).toEqual({ Titre: 1, Carte: 2, Bouton: 2, Tableau: 1, GroupeRadio: 1, Image: 1 });
  });

  it('textes visibles : découpés (lignes, cellules) ; ni nom d’application, ni titre de page, ni description d’image, ni titre vide', () => {
    expect(textesVisibles(r)).toEqual(['Notes', 'Pro', 'Choisir', 'Choisir', 'Nom', 'Ville', 'Awa', 'Dakar', 'Koffi', 'Abidjan', 'Formule', 'Gratuite', 'Pro']);
  });

  it('ce qui ne s’affiche PAS ne compte pas : la valeur et la description d’une barre (aria) ; la valeur d’un champ, si', () => {
    const r2 = racine([n('BarreProgression', { valeur: 60, description: '3 tâches sur 5' }), n('ChampTexte', { libelle: 'Nom', valeur: 'Awa' })]);
    expect(textesVisibles(r2)).toEqual(['Nom', 'Awa']);
  });

  it('appariement : un texte produit ne sert qu’une fois ; une petite faute passe (≥ 0,9), une grosse non', () => {
    expect(apparierTextes(['Choisir', 'Choisir'], ['Choisir'])).toEqual({ trouves: 1, manquants: ['Choisir'], inventes: [] });
    expect(apparierTextes(['Développer le prototype'], ['Developper le prototype']).trouves).toBe(1);
    expect(apparierTextes(['Réglages'], ['Régles', 'Bonus'])).toEqual({ trouves: 0, manquants: ['Réglages'], inventes: ['Régles', 'Bonus'] });
  });
});

describe('mesurer', () => {
  it('le document vrai face à LUI-MÊME : tout est parfait, sur chaque cas de mise au point', () => {
    const catalogue = new Catalogue(composantsDeBase);
    for (const c of MISE_AU_POINT) {
      expect(depuisImbrique(c.document, catalogue).succes, c.id).toBe(true);
      expect(mesurer(c.document.racine, c.document.racine), c.id).toEqual({ composants: { precision: 1, rappel: 1, f1: 1 }, textes: { rappel: 1, inventes: 0, manquants: [] }, positionsAbsolues: 0, structure: 1 });
    }
  });

  it('les AUTRES enfants de la Page sont placés en absolu même sans x ni y (et tout ce qu’ils contiennent)', () => {
    const produit = n('Application', { nom: 'A' }, [
      n('Page', { titre: 'Accueil', chemin: '/' }, [
        n('Conteneur', { direction: 'colonne', x: 0, y: 0 }, [n('Titre', { contenu: 'Saveurs' })]),
        n('Separateur', {}),
        n('Conteneur', { direction: 'ligne' }, [n('Bouton', { libelle: 'Voir' })]),
      ]),
    ]);
    // visibles : Titre, Separateur, Bouton ; hors du flux : Separateur, Bouton
    expect(mesurer(produit, produit).positionsAbsolues).toBeCloseTo(2 / 3);
  });

  it('un composant de moins, un en trop, un texte inventé, des positions absolues', () => {
    const vrai = racine([n('Titre', { contenu: 'Connexion' }), n('ChampTexte', { libelle: 'E-mail' }), n('Bouton', { libelle: 'Entrer' })]);
    const produit = n('Application', { nom: 'A' }, [
      n('Page', { titre: 'Accueil', chemin: '/' }, [
        n('Conteneur', { x: 0, y: 0 }, [n('Titre', { contenu: 'Connexion', x: 10, y: 10 }), n('Texte', { contenu: 'Bienvenue !', x: 10, y: 50 }), n('Bouton', { libelle: 'Entrer' })]),
      ]),
    ]);
    const m = mesurer(vrai, produit);
    // vrais : Titre, ChampTexte, Bouton ; produits : Titre, Texte, Bouton → 2 communs sur 3 et 3
    expect(m.composants.precision).toBeCloseTo(2 / 3);
    expect(m.composants.rappel).toBeCloseTo(2 / 3);
    expect(m.textes).toEqual({ rappel: 2 / 3, inventes: 1 / 3, manquants: ['E-mail'] });
    expect(m.positionsAbsolues).toBeCloseTo(2 / 3);
  });
});

describe('structure : distance d’édition entre arbres (Zhang et Shasha)', () => {
  const t = (c: string, enfants?: NoeudImbrique[]) => n(c, {}, enfants);
  it('les cas d’école', () => {
    expect(distanceArbres(t('A', [t('B'), t('C')]), t('A', [t('B'), t('C')]))).toBe(0);
    expect(distanceArbres(t('A', [t('B'), t('C')]), t('A', [t('B')]))).toBe(1); // une suppression
    expect(distanceArbres(t('A', [t('B')]), t('A', [t('X')]))).toBe(1); // un renommage
    // un nœud intermédiaire inséré : A(B,C) → A(D(B,C)) coûte 1, pas 3
    expect(distanceArbres(t('A', [t('B'), t('C')]), t('A', [t('D', [t('B'), t('C')])]))).toBe(1);
    // l'exemple classique de Zhang et Shasha : f(d(a, c(b)), e) → f(c(d(a, b)), e) = 2
    expect(distanceArbres(t('f', [t('d', [t('a'), t('c', [t('b')])]), t('e')]), t('f', [t('c', [t('d', [t('a'), t('b')])]), t('e')]))).toBe(2);
  });

  it('le sens d’un Conteneur compte ; la ressemblance porte sur le contenu de la Page', () => {
    const vrai = racine([n('Conteneur', { direction: 'ligne' }, [n('Bouton', { libelle: 'A' }), n('Bouton', { libelle: 'B' })])]);
    const empile = racine([n('Conteneur', { direction: 'colonne' }, [n('Bouton', { libelle: 'A' }), n('Bouton', { libelle: 'B' })])]);
    expect(ressemblanceStructure(vrai, vrai)).toBe(1);
    // Page, Conteneur colonne (x/y), Conteneur ligne→colonne, Bouton, Bouton : 1 renommage sur 5
    expect(ressemblanceStructure(vrai, empile)).toBeCloseTo(1 - 1 / 5);
  });
});
