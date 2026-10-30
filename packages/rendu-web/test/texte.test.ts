// Phase 15 : la mise en forme du texte (élément entier) et le texte riche (des passages).
import { describe, expect, it } from 'vitest';
import { Catalogue, composantsDeBase } from '@plateforme/noyau';
import type { Noeud, NoeudId, ValeurPropriete } from '@plateforme/noyau';
import { decrireNoeud } from '../src/regles';
import { analyserTexteRiche, estTexteRiche, texteSansMarques } from '../src/texte-riche';
import type { ElementWeb } from '../src';

const catalogue = new Catalogue(composantsDeBase);
const decrire = (composant: string, proprietes: Record<string, ValeurPropriete> = {}): ElementWeb =>
  decrireNoeud({ id: 'n' as NoeudId, composant, proprietes, parentId: null, enfants: [] } as Noeud, catalogue)!;
const forme = (p: { texte: string; gras: boolean; italique: boolean; souligne: boolean; barre: boolean }) =>
  [p.texte, p.gras ? 'G' : '', p.italique ? 'I' : '', p.souligne ? 'S' : '', p.barre ? 'B' : ''].join('');

describe('texte riche : les passages', () => {
  it('**gras**, *italique*, __souligné__, ~~barré~~, et leurs combinaisons', () => {
    expect(analyserTexteRiche('Un **mot** et *un autre*, __ici__ ~~là~~.').map(forme)).toEqual(['Un ', 'motG', ' et ', 'un autreI', ', ', 'iciS', ' ', 'làB', '.']);
    expect(analyserTexteRiche('***les deux***').map(forme)).toEqual(['les deuxGI']);
    expect(analyserTexteRiche('**gras *et italique* puis gras**').map(forme)).toEqual(['gras G', 'et italiqueGI', ' puis grasG']);
  });

  it('un marqueur SEUL reste du texte ; « \\* » donne une étoile', () => {
    expect(analyserTexteRiche('5 * 3 = 15').map(forme)).toEqual(['5 * 3 = 15']);
    expect(analyserTexteRiche('\\*pas italique\\*').map(forme)).toEqual(['*pas italique*']);
    expect(estTexteRiche('5 * 3')).toBe(false);
    expect(estTexteRiche('un **mot**')).toBe(true);
    expect(texteSansMarques('Un **mot** *là*')).toBe('Un mot là');
  });

  it('le Texte : sans marqueur, un simple texte (code inchangé) ; avec, des passages qui disent leur sens', () => {
    expect(decrire('Texte', { contenu: 'Bonjour' }).texte).toBe('Bonjour');
    const e = decrire('Texte', { contenu: 'Un **mot** *penché* __ici__ ~~non~~' });
    expect(e.texte).toBeUndefined();
    expect(e.interne?.map((i) => [i.balise, i.texte, i.style])).toEqual([
      ['span', 'Un ', {}],
      ['strong', 'mot', { fontWeight: '700' }],
      ['span', ' ', {}],
      ['em', 'penché', { fontStyle: 'italic' }],
      ['span', ' ', {}],
      ['u', 'ici', { textDecorationLine: 'underline' }],
      ['span', ' ', {}],
      ['s', 'non', { textDecorationLine: 'line-through' }],
    ]);
  });
});

describe('mise en forme du texte : l’élément entier', () => {
  it('police, taille, italique, souligné + barré, couleur, interligne, espacement, casse', () => {
    const s = decrire('Texte', {
      police: 'Georgia', tailleTexte: 22, italique: true, souligne: true, barre: true, couleurTexte: '#aa0000', interligne: 150, espacementLettres: 2, casse: 'majuscules',
    }).style;
    expect(s).toMatchObject({
      fontFamily: "Georgia, 'Times New Roman', serif",
      fontSize: '22px',
      fontStyle: 'italic',
      textDecorationLine: 'underline line-through',
      color: '#aa0000',
      lineHeight: '1.5',
      letterSpacing: '2px',
      textTransform: 'uppercase',
    });
  });

  it('valeurs neutres : rien n’est écrit, le style du composant reste', () => {
    const s = decrire('Bouton').style;
    for (const p of ['fontStyle', 'textDecorationLine', 'letterSpacing', 'textTransform', 'fontWeight']) expect(s[p]).toBeUndefined();
    expect(s['fontSize']).toBe('1rem'); // les valeurs propres du bouton
    expect(s['fontFamily']).toBe('inherit');
  });

  it('gras : un titre et un badge sont gras par défaut, on peut l’enlever ; un bouton peut le devenir', () => {
    expect(decrire('Titre').style['fontWeight']).toBe('700');
    expect(decrire('Titre', { gras: false }).style['fontWeight']).toBe('400');
    expect(decrire('Badge').style['fontWeight']).toBe('600'); // son poids propre est gardé
    expect(decrire('Bouton', { gras: true }).style['fontWeight']).toBe('700');
  });

  it('un lien est souligné par défaut ; « non souligné » est écrit (le navigateur le soulignerait)', () => {
    expect(decrire('Lien').style['textDecorationLine']).toBe('underline');
    expect(decrire('Lien', { souligne: false }).style['textDecorationLine']).toBe('none');
  });

  it('alignement justifié', () => {
    expect(decrire('Texte', { alignementTexte: 'justifie' }).style['textAlign']).toBe('justify');
  });
});
