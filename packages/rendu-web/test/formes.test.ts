// Phase 16 : les formes.
import { describe, expect, it } from 'vitest';
import { Catalogue, composantsDeBase, NOMS_FORMES } from '@plateforme/noyau';
import type { Noeud, NoeudId, ValeurPropriete } from '@plateforme/noyau';
import { decrireNoeud } from '../src/regles';
import { DESSINS_FORMES } from '../src/formes';
import type { ElementWeb } from '../src';

const catalogue = new Catalogue(composantsDeBase);
const decrire = (proprietes: Record<string, ValeurPropriete> = {}): ElementWeb =>
  decrireNoeud({ id: 'f' as NoeudId, composant: 'Forme', proprietes, parentId: null, enfants: [] } as Noeud, catalogue)!;

describe('phase 16 : les formes', () => {
  it('chaque forme du métamodèle a un dessin, et seulement celles-là (une seule liste de noms)', () => {
    expect(Object.keys(DESSINS_FORMES).sort()).toEqual([...NOMS_FORMES].sort());
    expect(NOMS_FORMES.length).toBeGreaterThanOrEqual(25);
  });

  it('chaque polygone a ses points DANS le cadre (0 à 100 %)', () => {
    for (const [nom, dessin] of Object.entries(DESSINS_FORMES)) {
      if (!dessin.startsWith('polygon(')) continue;
      const valeurs = [...dessin.matchAll(/(-?[\d.]+)%/g)].map((m) => Number(m[1]));
      expect(valeurs.length, nom).toBeGreaterThanOrEqual(6);
      for (const v of valeurs) expect(v >= 0 && v <= 100, `${nom} : ${v}`).toBe(true);
    }
  });

  it('un cadre et, dedans, la forme découpée ; un nom inconnu donne un rectangle', () => {
    const e = decrire({ forme: 'triangle', texte: 'A' });
    expect(e.balise).toBe('div');
    expect(e.interne?.[0]?.style['clipPath']).toBe('polygon(50% 0%, 100% 100%, 0% 100%)');
    expect(e.interne?.[0]?.texte).toBe('A');
    expect(decrire({ forme: 'cercle' }).interne?.[0]?.style['clipPath']).toBe('ellipse(50% 50% at 50% 50%)');
    expect(decrire({ forme: 'forme-du-futur' }).interne?.[0]?.style['clipPath']).toBeUndefined();
  });

  it('remplissages : uni, dégradés linéaire, radial et CONIQUE', () => {
    const fond = (p: Record<string, ValeurPropriete>) => decrire(p).interne?.[0]?.style ?? {};
    expect(fond({ couleur: '#112233' })['backgroundColor']).toBe('#112233');
    expect(fond({ couleur: '#112233', couleur2: '#445566', remplissage: 'dégradé linéaire', angleDegrade: 90 })['backgroundImage']).toBe('linear-gradient(90deg, #112233, #445566)');
    expect(fond({ couleur: '#112233', couleur2: '#445566', remplissage: 'dégradé radial' })['backgroundImage']).toBe('radial-gradient(circle, #112233, #445566)');
    expect(fond({ couleur: '#112233', couleur2: '#445566', remplissage: 'dégradé conique', angleDegrade: 30 })['backgroundImage']).toBe('conic-gradient(from 30deg, #112233, #445566, #112233)');
  });

  it('contour (4 ombres sans flou), ombre portée, rotation, opacité : sur le cadre', () => {
    const s = decrire({ contour: 2, couleurContour: '#000000', ombre: true, rotation: 15, opacite: 50 }).style;
    expect(s['filter']).toBe(
      'drop-shadow(2px 0 0 #000000) drop-shadow(-2px 0 0 #000000) drop-shadow(0 2px 0 #000000) drop-shadow(0 -2px 0 #000000) drop-shadow(0 6px 8px rgba(0, 0, 0, 0.35))',
    );
    expect(s).toMatchObject({ transform: 'rotate(15deg)', opacity: '0.5' });
    // Sans réglage : rien de tout cela.
    const neutre = decrire().style;
    expect(neutre['filter'] ?? neutre['transform'] ?? neutre['opacity']).toBeUndefined();
  });

  it('une forme a la mise en forme du texte (phase 15) mais pas de « fond » rectangulaire', () => {
    expect(decrire({ couleurTexte: '#123456', gras: true }).style).toMatchObject({ color: '#123456', fontWeight: '700' });
    expect(decrire({ largeur: 150, hauteur: 90 }).style).toMatchObject({ width: '150px', height: '90px', flexShrink: '0' }); // pas comprimée
    expect(catalogue.trouverPropriete('Forme', 'fond')).toBeUndefined();
  });
});
