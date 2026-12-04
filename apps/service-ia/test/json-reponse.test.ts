import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { lireJsonReponse } from '../src/json-reponse';
import { MISE_AU_POINT } from '../eval/vision/mise-au-point';

describe('lireJsonReponse : exactement JSON.parse sur du JSON ordinaire', () => {
  const echantillons = [
    readFileSync(new URL('../eval/cas.json', import.meta.url), 'utf8'), // les 30 cas de la phase 22
    ...MISE_AU_POINT.map((c) => JSON.stringify(c.document, null, 2)),
    '"\\u00e9t\\u00e9 \\"cité\\" \\\\ \\n fin"',
    '[1, -2.5, 3e2, 0, -0.0, 1E-3, true, false, null, "", {}, []]',
    '  {"a": {"b": [{"c": "}"}]}, "d": "[" }  ',
    '{"x": 1, "x": 2}', // une clé en double qui n'est pas "enfants" : la dernière gagne, comme JSON.parse
  ];
  it.each(echantillons.map((e, i) => [i, e]))('échantillon %i', (_, texte) => {
    expect(lireJsonReponse(texte as string)).toEqual({ valeur: JSON.parse(texte as string), fusions: [] });
  });

  it.each(['', '{', '{"a" 1}', '[1,]', '{"a": 1,}', 'nul', '{"a": 1} x', '"non fermée', "{'a': 1}"])('refuse « %s » (SyntaxError), comme JSON.parse', (texte) => {
    expect(() => JSON.parse(texte)).toThrow(SyntaxError);
    expect(() => lireJsonReponse(texte)).toThrow(SyntaxError);
  });
});

describe('lireJsonReponse : des "enfants" en double sont mis bout à bout', () => {
  it('la forme RÉELLE du cas « profil » : trois clés "enfants" sur la Carte', () => {
    const texte =
      '{"document": {"racine": {"composant": "Carte", "proprietes": {"titre": ""}, ' +
      '"enfants": [{"composant": "Conteneur", "enfants": [{"composant": "Avatar"}, {"composant": "Titre"}, {"composant": "Badge"}]}], ' +
      '"enfants": [{"composant": "Texte"}], "enfants": [{"composant": "Bouton"}]}}}';
    // Ce que JSON.parse en fait : seul le Bouton reste.
    expect((JSON.parse(texte) as { document: { racine: { enfants: { composant: string }[] } } }).document.racine.enfants.map((e) => e.composant)).toEqual(['Bouton']);
    const { valeur, fusions } = lireJsonReponse(texte);
    expect((valeur as { document: { racine: { enfants: { composant: string }[] } } }).document.racine.enfants.map((e) => e.composant)).toEqual(['Conteneur', 'Texte', 'Bouton']);
    expect(fusions).toEqual(['document.racine.enfants', 'document.racine.enfants']);
  });

  it('seulement si les deux valeurs sont des listes ; sinon, la dernière gagne', () => {
    expect(lireJsonReponse('{"enfants": [1], "enfants": "x"}')).toEqual({ valeur: { enfants: 'x' }, fusions: [] });
  });
});
