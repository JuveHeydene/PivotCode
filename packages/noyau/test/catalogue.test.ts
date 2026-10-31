import { describe, it, expect } from 'vitest';
import { Catalogue, composantsDeBase } from '../src/index';

const catalogue = new Catalogue(composantsDeBase);

describe('Catalogue', () => {

  it('trouve un composant par son nom', () => {
    expect(catalogue.trouver('Bouton')?.accepteEnfants).toBe(false);
    expect(catalogue.trouver('Conteneur')?.accepteEnfants).toBe(true);
  });

  it('renvoie undefined pour un composant inconnu, y compris un nom hérité de Object', () => {
    expect(catalogue.trouver('Inconnu')).toBeUndefined();
    expect(catalogue.trouver('toString')).toBeUndefined();
  });

  it('liste les 30 composants dans l’ordre de déclaration, rangés par rubrique', () => {
    expect(catalogue.lister().map((d) => d.nom)).toEqual([
      'Conteneur', 'ZoneLibre', 'Grille', 'Section', 'Espace',
      'Texte', 'Titre', 'Lien',
      'ChampTexte', 'ZoneTexte', 'CaseACocher', 'GroupeRadio', 'ListeDeroulante',
      'Bouton', 'Icone',
      'Image', 'Liste', 'Tableau', 'Carte', 'Badge', 'Avatar',
      'Modale', 'Onglets',
      'Forme',
      'Separateur', 'BarreProgression',
      'Application', 'Variable', 'Requete', 'Page',
    ]);
    const rubriques = [...new Set(catalogue.lister().map((d) => d.categorie))];
    expect(rubriques).toEqual(['conteneurs', 'typographie', 'formulaires', 'actions', 'donnees', 'formes', 'structure', 'application']);
  });

  it('les composants qui acceptent des enfants', () => {
    expect(catalogue.lister().filter((d) => d.accepteEnfants).map((d) => d.nom)).toEqual([
      'Conteneur', 'ZoneLibre', 'Grille', 'Section', 'Liste', 'Carte', 'Modale', 'Onglets', 'Application', 'Page',
    ]);
  });

  it('chaque valeur par défaut est permise (le constructeur l’a vérifié) et chaque obligatoire a un défaut non vide', () => {
    for (const d of catalogue.lister()) {
      for (const p of d.proprietes.filter((q) => q.obligatoire && q.type === 'texte')) {
        expect(p.defaut, `${d.nom}.${p.nom}`).not.toBe('');
      }
    }
  });
});

describe('Catalogue — propriétés attachées (phase 5)', () => {
  const catalogue = new Catalogue(composantsDeBase);

  it('la Zone libre attache x et y à ses enfants', () => {
    expect(catalogue.proprietesAttachees('ZoneLibre').map((p) => p.nom)).toEqual(['x', 'y']);
    expect(catalogue.proprietesAttachees('Conteneur')).toEqual([]);
    expect(catalogue.estNomAttache('x')).toBe(true);
    expect(catalogue.estNomAttache('libelle')).toBe(false);
  });

  it('proprieteDuNoeud : la sienne, sinon celle du parent', () => {
    expect(catalogue.proprieteDuNoeud('Bouton', 'ZoneLibre', 'libelle')).toMatchObject({ attachee: false });
    expect(catalogue.proprieteDuNoeud('Bouton', 'ZoneLibre', 'x')).toMatchObject({ attachee: true, definition: { type: 'nombre', min: 0 } });
    expect(catalogue.proprieteDuNoeud('Bouton', 'Conteneur', 'x')).toBeUndefined();
    expect(catalogue.proprieteDuNoeud('Bouton', undefined, 'x')).toBeUndefined();
  });

  it('refuse une propriété attachée qui porte le nom d’une propriété propre', () => {
    const base = { libelle: 'X', categorie: 'conteneurs' as const, proprietes: [] };
    expect(
      () =>
        new Catalogue([
          { ...base, nom: 'P', accepteEnfants: true, proprietesEnfants: [{ nom: 'libelle', libelle: 'l', type: 'texte', defaut: '', obligatoire: false }] },
          { ...base, nom: 'E', accepteEnfants: false, proprietes: [{ nom: 'libelle', libelle: 'l', type: 'texte', defaut: '', obligatoire: false }] },
        ]),
    ).toThrow(/propriété attachée/);
  });
});

describe('Catalogue — variantes de palette (phase 5)', () => {
  it('« Ligne » et « Colonne » sont des Conteneurs préréglés', () => {
    const catalogue = new Catalogue(composantsDeBase);
    expect(catalogue.trouver('Conteneur')?.variantes).toEqual([
      { libelle: 'Ligne', proprietes: { direction: 'ligne' } },
      { libelle: 'Colonne', proprietes: { direction: 'colonne' } },
    ]);
  });

  it('refuse une variante dont une valeur n’est pas permise', () => {
    expect(
      () =>
        new Catalogue([
          {
            nom: 'X',
            libelle: 'X',
            categorie: 'conteneurs',
            accepteEnfants: false,
            proprietes: [{ nom: 'p', libelle: 'p', type: 'choix', choix: ['a'], defaut: 'a', obligatoire: false }],
            variantes: [{ libelle: 'V', proprietes: { p: 'b' } }],
          },
        ]),
    ).toThrow(/variante/);
  });

  it('trouve une propriété d’un composant', () => {
    expect(catalogue.trouverPropriete('Bouton', 'libelle')?.type).toBe('texte');
    expect(catalogue.trouverPropriete('Bouton', 'inexistante')).toBeUndefined();
  });

  it('refuse un composant défini deux fois', () => {
    expect(() => new Catalogue([composantsDeBase[0]!, composantsDeBase[0]!])).toThrow(/deux fois/);
  });

  it('refuse une valeur par défaut hors des bornes', () => {
    expect(
      () =>
        new Catalogue([
          {
            nom: 'X',
            libelle: 'X',
            categorie: 'conteneurs',
            accepteEnfants: false,
            proprietes: [{ nom: 'p', libelle: 'p', type: 'nombre', defaut: -1, min: 0, obligatoire: false }],
          },
        ]),
    ).toThrow(/minimale/);
  });

  it('refuse une valeur par défaut hors des choix', () => {
    expect(
      () =>
        new Catalogue([
          {
            nom: 'X',
            libelle: 'X',
            categorie: 'conteneurs',
            accepteEnfants: false,
            proprietes: [{ nom: 'p', libelle: 'p', type: 'choix', choix: ['a'], defaut: 'b', obligatoire: false }],
          },
        ]),
    ).toThrow(/valeur par défaut/);
  });
});
