// Phase 10 : la première MIGRATION du métamodèle, version 1 → version 2.
import { describe, it, expect } from 'vitest';
import { Catalogue, composantsDeBase, EditeurApplicatif, migrerDocument, validerDocument, VERSION_METAMODELE } from '../src/index';
import { DepotMemoire, GenerateurSequentiel } from './doublures';

const catalogue = new Catalogue(composantsDeBase);

/** Un document de la phase 7 (version 1) : un bouton redimensionné dans une zone libre. */
const documentV1 = {
  versionMetamodele: 1,
  racineId: 'z',
  noeuds: {
    z: { id: 'z', composant: 'ZoneLibre', proprietes: { hauteur: 300 }, parentId: null, enfants: ['b', 'i'] },
    b: { id: 'b', composant: 'Bouton', proprietes: { libelle: 'OK', x: 10, y: 20, largeurCadre: 160, hauteurCadre: 0 }, parentId: 'z', enfants: [] },
    i: { id: 'i', composant: 'Image', proprietes: { source: 'data:,', description: 'I', largeur: 240, largeurCadre: 320 }, parentId: 'z', enfants: [] },
  },
};

describe('migration v1 → v2', () => {
  it('la version actuelle est 3 (phase 18 : les liaisons)', () => {
    expect(VERSION_METAMODELE).toBe(3);
  });

  it('largeurCadre devient la largeur COMMUNE ; une taille 0 (naturelle) disparaît', () => {
    const v2 = migrerDocument(documentV1) as typeof documentV1;
    expect(v2.versionMetamodele).toBe(3); // v1 → v2 → v3, d'un seul appel
    expect(v2.noeuds.b.proprietes).toEqual({ libelle: 'OK', x: 10, y: 20, largeur: 160 });
  });

  it('le cadre l’emporte sur la taille propre (il la remplaçait déjà à l’écran)', () => {
    const v2 = migrerDocument(documentV1) as typeof documentV1;
    expect(v2.noeuds.i.proprietes).toMatchObject({ largeur: 320 });
  });

  it('le document migré est VALIDE ; l’original n’est pas modifié', () => {
    const copie = JSON.parse(JSON.stringify(documentV1));
    expect(validerDocument(migrerDocument(documentV1), catalogue)).toEqual([]);
    expect(documentV1).toEqual(copie);
  });

  it('un document v2, ou qui n’est pas un document, est renvoyé tel quel', () => {
    const v2 = migrerDocument(documentV1);
    expect(migrerDocument(v2)).toBe(v2);
    expect(migrerDocument(null)).toBeNull();
    expect(migrerDocument('x')).toBe('x');
  });

  it('remplacer-document et le chargement du stockage migrent automatiquement', () => {
    const service = new EditeurApplicatif(catalogue, new GenerateurSequentiel(), new DepotMemoire(JSON.parse(JSON.stringify(documentV1))));
    expect(service.lireDocument().versionMetamodele).toBe(3);
    expect(service.lireDocument().noeuds['b']?.proprietes['largeur']).toBe(160);
    const r = service.executer({ type: 'remplacer-document', document: JSON.parse(JSON.stringify(documentV1)) });
    expect(r.succes).toBe(true);
  });
});

describe('propriétés communes (phase 10)', () => {
  it('tout composant visible a largeur, hauteur et fond ; l’Application non ; une Forme, pas de fond (phase 16)', () => {
    for (const d of catalogue.lister()) {
      const noms = d.proprietes.map((p) => p.nom);
      if (d.nom === 'Application' || d.nonVisuel === true) expect(noms).not.toContain('largeur'); // phase 18 : une Variable n'a pas de taille
      else if (d.nom === 'Forme') {
        expect(noms).toEqual(expect.arrayContaining(['largeur', 'hauteur']));
        expect(noms).not.toContain('fond'); // elle a son propre remplissage
      } else expect(noms, d.nom).toEqual(expect.arrayContaining(['largeur', 'hauteur', 'fond']));
    }
  });

  it('une couleur : un nom de la palette, une couleur libre, ou « aucun » pour un fond', () => {
    const fond = catalogue.trouverPropriete('Texte', 'fond')!;
    const couleur = catalogue.trouverPropriete('Texte', 'couleur')!;
    expect(fond.type).toBe('couleur');
    const doc = (proprietes: Record<string, unknown>) => ({
      versionMetamodele: 3,
      racineId: 't',
      noeuds: { t: { id: 't', composant: 'Texte', proprietes: { contenu: 'a', ...proprietes }, parentId: null, enfants: [] } },
    });
    const codes = (p: Record<string, unknown>) => validerDocument(doc(p), catalogue).map((e) => e.code);
    expect(codes({ fond: '#ffcc00', couleur: 'primaire' })).toEqual([]);
    expect(codes({ fond: 'aucun' })).toEqual([]);
    expect(codes({ couleur: 'aucun' })).toEqual(['PROPRIETE_TYPE_INVALIDE']); // « aucun » : seulement pour un fond
    expect(codes({ fond: 'rose' })).toEqual(['PROPRIETE_TYPE_INVALIDE']);
    expect(couleur.type).toBe('couleur');
  });
});

describe('migration v2 → v3 (phase 18)', () => {
  const v2 = (proprietes: Record<string, unknown>, composant = 'Texte') => ({
    versionMetamodele: 2,
    racineId: 'r',
    noeuds: { r: { id: 'r', composant, proprietes, parentId: null, enfants: [] } },
  });
  const proprietes = (d: unknown) => (d as { noeuds: { r: { proprietes: Record<string, unknown> } } }).noeuds.r.proprietes;

  it('un « {{ » d’un texte à liaisons est ÉCHAPPÉ : il s’affichait, il s’affichera encore', () => {
    const d = migrerDocument(v2({ contenu: 'Écrire {{ x }} ici' }));
    expect(proprietes(d)['contenu']).toBe('Écrire \\{{ x }} ici');
    expect(validerDocument(d, catalogue)).toEqual([]); // et le document est valide
  });

  it('seulement dans les textes à liaisons (pas l’adresse d’un lien) ; une v3 n’est pas touchée', () => {
    const d = migrerDocument(v2({ texte: '{{a}}', adresse: 'https://x/{{a}}' }, 'Lien'));
    expect(proprietes(d)).toMatchObject({ texte: '\\{{a}}', adresse: 'https://x/{{a}}' });
    const v3 = { ...v2({ contenu: '{{ x }}' }), versionMetamodele: 3 };
    expect(migrerDocument(v3)).toBe(v3);
  });

  it('une v1 passe par v2 puis v3', () => {
    const d = migrerDocument({ ...v2({ contenu: '{{', largeurCadre: 40 }), versionMetamodele: 1 });
    expect((d as { versionMetamodele: number }).versionMetamodele).toBe(3);
    expect(proprietes(d)).toMatchObject({ contenu: '\\{{', largeur: 40 });
  });
});

