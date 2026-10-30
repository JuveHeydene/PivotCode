import { describe, it, expect } from 'vitest';
import { composantsDeBase } from '@plateforme/noyau';
import { documentExemple, indexerCatalogue } from '../outils-editeur';
import type { DocumentPivot } from '@plateforme/noyau';
import { axeDesEnfants, cibleDepot, depotPermis, estLibre, GRILLE, positionEnCascade, positionLibre, zoneDepot } from './regles-depot';

const index = indexerCatalogue(composantsDeBase);
const rect = { left: 0, top: 0, width: 200, height: 100 };

describe('zoneDepot', () => {
  it.each([
    [10, true, 'avant'],
    [50, true, 'dedans'],
    [90, true, 'apres'],
    [40, false, 'avant'],
    [60, false, 'apres'],
  ] as const)('vertical, y = %d, conteneur = %s → %s', (y, conteneur, attendu) => {
    expect(zoneDepot(rect, { x: 100, y }, 'vertical', conteneur)).toBe(attendu);
  });

  it('horizontal : c’est x qui compte', () => {
    expect(zoneDepot(rect, { x: 20, y: 99 }, 'horizontal', false)).toBe('avant');
    expect(zoneDepot(rect, { x: 180, y: 1 }, 'horizontal', false)).toBe('apres');
  });

  it('élément sans taille : considéré au milieu', () => {
    const vide = { left: 0, top: 0, width: 0, height: 0 };
    expect(zoneDepot(vide, { x: 0, y: 0 }, 'vertical', true)).toBe('dedans');
  });
});

describe('axeDesEnfants', () => {
  it('conteneur en ligne → horizontal, en colonne → vertical', () => {
    expect(axeDesEnfants(documentExemple, 'c1')).toBe('horizontal');
    expect(axeDesEnfants(documentExemple, 'racine')).toBe('vertical');
  });
});

describe('cibleDepot', () => {
  // racine [t1, c1] ; c1 [b1, b2]
  it('dedans un conteneur : à la fin', () => {
    expect(cibleDepot(documentExemple, 'c1', 'dedans')).toEqual({ parentId: 'c1', position: 2, zone: 'dedans' });
  });

  it('avant / après un élément : dans son parent', () => {
    expect(cibleDepot(documentExemple, 'b2', 'avant')).toEqual({ parentId: 'c1', position: 1, zone: 'avant' });
    expect(cibleDepot(documentExemple, 't1', 'apres')).toEqual({ parentId: 'racine', position: 1, zone: 'apres' });
  });

  it('les positions sont comptées SANS l’élément déplacé', () => {
    // b1 glissé après b2 : sans b1, c1 = [b2], donc « après b2 » = position 1
    expect(cibleDepot(documentExemple, 'b2', 'apres', 'b1')).toEqual({ parentId: 'c1', position: 1, zone: 'apres' });
  });

  it('avant / après la racine n’a pas de sens : dedans', () => {
    expect(cibleDepot(documentExemple, 'racine', 'avant')?.zone).toBe('dedans');
  });

  it('survoler l’élément déplacé lui-même : aucune cible', () => {
    expect(cibleDepot(documentExemple, 'b1', 'avant', 'b1')).toBeNull();
  });
});

describe('depotPermis', () => {
  it('dans un conteneur : oui ; dans un bouton : non', () => {
    expect(depotPermis(documentExemple, index, { type: 'nouveau', composant: 'Texte' }, 'c1')).toBe(true);
    expect(depotPermis(documentExemple, index, { type: 'nouveau', composant: 'Texte' }, 'b1')).toBe(false);
  });

  it('un conteneur ne peut pas être déposé dans lui-même (cycle)', () => {
    expect(depotPermis(documentExemple, index, { type: 'deplacer', id: 'c1' }, 'c1')).toBe(false);
    expect(depotPermis(documentExemple, index, { type: 'deplacer', id: 'c1' }, 'racine')).toBe(true);
  });
});

describe('phase 5 : placement libre', () => {
  const indexComplet = indexerCatalogue(composantsDeBase);

  it('estLibre : lu dans le catalogue (le parent attache x et y)', () => {
    expect(estLibre(indexComplet, 'ZoneLibre')).toBe(true);
    expect(estLibre(indexComplet, 'Conteneur')).toBe(false);
    expect(estLibre(indexComplet, undefined)).toBe(false);
  });

  it('positionLibre : coordonnées dans la zone, bordure et prise retirées ; au pixel par défaut', () => {
    const rect = { left: 100, top: 50, width: 600, height: 400 };
    expect(positionLibre(rect, { x: 1, y: 1 }, { x: 263, y: 171 }, { x: 10, y: 4 })).toEqual({ x: 152, y: 116 });
  });

  it('positionLibre avec la grille de 8 px (phase 6 : une option)', () => {
    const rect = { left: 100, top: 50, width: 600, height: 400 };
    expect(positionLibre(rect, { x: 1, y: 1 }, { x: 263, y: 171 }, { x: 10, y: 4 }, GRILLE)).toEqual({ x: 152, y: 120 }); // 116 / 8 = 14,5 → 15 × 8
    expect(GRILLE).toBe(8);
  });

  it('positionLibre : jamais négative', () => {
    expect(positionLibre({ left: 0, top: 0, width: 10, height: 10 }, { x: 0, y: 0 }, { x: 3, y: 2 }, { x: 40, y: 40 })).toEqual({ x: 0, y: 0 });
  });

  it('positionEnCascade : 44 px plus bas à chaque enfant, nouvelle colonne tous les 10', () => {
    const zone = (n: number): DocumentPivot => ({
      versionMetamodele: 3,
      racineId: 'z',
      noeuds: {
        z: { id: 'z', composant: 'ZoneLibre', proprietes: {}, parentId: null, enfants: Array.from({ length: n }, (_, i) => `e${i}`) },
        ...Object.fromEntries(Array.from({ length: n }, (_, i) => [`e${i}`, { id: `e${i}`, composant: 'Texte', proprietes: { contenu: 'a' }, parentId: 'z', enfants: [] }])),
      },
    });
    expect(positionEnCascade(zone(0), 'z')).toEqual({ x: 16, y: 16 });
    expect(positionEnCascade(zone(2), 'z')).toEqual({ x: 16, y: 104 });
    expect(positionEnCascade(zone(10), 'z')).toEqual({ x: 216, y: 16 });
  });
});

describe('phase 8 : règles d’imbrication dans le glisser-déposer', () => {
  const indexComplet = indexerCatalogue(composantsDeBase);
  const site: DocumentPivot = {
    versionMetamodele: 3,
    racineId: 'app',
    noeuds: {
      app: { id: 'app', composant: 'Application', proprietes: { nom: 'A' }, parentId: null, enfants: ['p1', 'p2'] },
      p1: { id: 'p1', composant: 'Page', proprietes: { titre: 'A', chemin: '/' }, parentId: 'app', enfants: ['t'] },
      p2: { id: 'p2', composant: 'Page', proprietes: { titre: 'B', chemin: '/b' }, parentId: 'app', enfants: [] },
      t: { id: 't', composant: 'Texte', proprietes: { contenu: 'x' }, parentId: 'p1', enfants: [] },
    },
  };

  it('un Texte ne se dépose pas dans l’Application, mais dans une page', () => {
    expect(depotPermis(site, indexComplet, { type: 'deplacer', id: 't' }, 'app')).toBe(false);
    expect(depotPermis(site, indexComplet, { type: 'deplacer', id: 't' }, 'p2')).toBe(true);
    expect(depotPermis(site, indexComplet, { type: 'nouveau', composant: 'Bouton' }, 'app')).toBe(false);
  });

  it('une Page se réordonne dans l’Application, mais ne va pas dans une autre page', () => {
    expect(depotPermis(site, indexComplet, { type: 'deplacer', id: 'p2' }, 'app')).toBe(true);
    expect(depotPermis(site, indexComplet, { type: 'deplacer', id: 'p2' }, 'p1')).toBe(false);
  });
});
