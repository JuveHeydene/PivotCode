import { describe, it, expect } from 'vitest';
import { basculerMarque } from './outils-texte';

describe('phase 15 : mettre en forme la sélection d’un texte riche', () => {
  const texte = 'Un mot important ici';
  const debut = texte.indexOf('important');
  const fin = debut + 'important'.length;

  it('entoure la sélection de ses marqueurs ; la sélection reste sur le même passage', () => {
    expect(basculerMarque(texte, debut, fin, 'gras')).toEqual({ texte: 'Un mot **important** ici', debut: debut + 2, fin: fin + 2 });
    expect(basculerMarque(texte, debut, fin, 'italique').texte).toBe('Un mot *important* ici');
    expect(basculerMarque(texte, debut, fin, 'souligne').texte).toBe('Un mot __important__ ici');
    expect(basculerMarque(texte, debut, fin, 'barre').texte).toBe('Un mot ~~important~~ ici');
  });

  it('bouton BASCULE : appliqué deux fois, la mise en forme disparaît', () => {
    const r = basculerMarque(texte, debut, fin, 'gras');
    expect(basculerMarque(r.texte, r.debut, r.fin, 'gras')).toEqual({ texte, debut, fin });
    // Aussi quand les marqueurs sont DANS la sélection.
    expect(basculerMarque('Un **mot**', 3, 10, 'gras').texte).toBe('Un mot');
  });

  it('gras puis italique : les deux (***mot***) ; l’italique ne se confond pas avec le gras', () => {
    const g = basculerMarque('mot', 0, 3, 'gras');
    expect(basculerMarque(g.texte, g.debut, g.fin, 'italique').texte).toBe('***mot***');
  });

  it('les espaces au bord de la sélection restent dehors ; sans sélection, des marqueurs vides et le curseur entre eux', () => {
    expect(basculerMarque('Un mot ici', 2, 7, 'gras').texte).toBe('Un **mot** ici');
    expect(basculerMarque('Un ', 3, 3, 'gras')).toEqual({ texte: 'Un ****', debut: 5, fin: 5 });
  });
});
