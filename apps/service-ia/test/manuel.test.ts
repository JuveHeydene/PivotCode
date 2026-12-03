import { describe, expect, it } from 'vitest';
import { analyserActions, analyserExpression, Catalogue, COULEURS, composantsDeBase } from '@plateforme/noyau';
import type { DefinitionComposant } from '@plateforme/noyau';
import { depuisImbrique } from '@plateforme/format-imbrique';
import { EXEMPLES } from '../src/exemples';
import { EXEMPLES_ACTIONS, EXEMPLES_EXPRESSIONS, genererCatalogue, genererManuel, MANUEL, SENS_COULEURS } from '../src/manuel';

const catalogue = new Catalogue(composantsDeBase);
const erreurs = (doc: unknown) => {
  const r = depuisImbrique(doc, catalogue);
  return r.succes ? [] : r.erreurs.map((e) => `${e.code} : ${e.message}`);
};

describe('les exemples du manuel', () => {
  it.each(EXEMPLES.map((e) => [e.titre, e]))('« %s » : avant ET après sont des documents VALIDES pour le noyau', (_, e) => {
    expect(erreurs(e.avant)).toEqual([]);
    expect(erreurs(e.apres)).toEqual([]);
    expect(e.apres).not.toEqual(e.avant);
  });

  it('chaque exemple de code cité dans les règles est accepté par le vrai analyseur', () => {
    for (const x of EXEMPLES_EXPRESSIONS) expect(() => analyserExpression(x), x).not.toThrow();
    for (const a of EXEMPLES_ACTIONS) expect(analyserActions(a)).toHaveLength(1);
  });
});

describe('le catalogue est GÉNÉRÉ depuis le noyau', () => {
  it('chaque composant du noyau a sa ligne', () => {
    for (const c of composantsDeBase) expect(MANUEL).toContain(`- ${c.nom} (`);
  });

  it('chaque propriété de chaque composant est nommée (dans sa ligne, ou dans les communes / la mise en forme)', () => {
    const lignes = genererCatalogue().split('\n');
    const communes = lignes.find((l) => l.startsWith('Communes')) ?? '';
    const texte = lignes.find((l) => l.startsWith('Mise en forme')) ?? '';
    for (const c of composantsDeBase) {
      const i = lignes.findIndex((l) => l.startsWith(`- ${c.nom} (`));
      const sienne = `${lignes[i]}\n${lignes[i + 1] ?? ''}`;
      for (const p of c.proprietes) {
        const ou = sienne.includes('+ communes') ? `${sienne}${communes}` : sienne;
        const ici = sienne.includes('+ mise en forme du texte') ? `${ou}${texte}` : ou;
        expect(ici, `${c.nom}.${p.nom}`).toMatch(new RegExp(`\\b${p.nom}\\b`));
      }
    }
  });

  it('« + communes » n’est écrit que pour un composant qui a VRAIMENT toutes les communes', () => {
    const lignes = genererCatalogue().split('\n');
    const communes = ['largeur', 'hauteur', 'fond', 'rotation', 'visibleSi'];
    for (const c of composantsDeBase) {
      const ligne = lignes.find((l) => l.startsWith(`- ${c.nom} (`)) ?? '';
      if (ligne.includes('+ communes')) for (const n of communes) expect(c.proprietes.map((p) => p.nom), `${c.nom}.${n}`).toContain(n);
    }
  });

  it('un composant AJOUTÉ au catalogue apparaît sans toucher au manuel', () => {
    const nouveau: DefinitionComposant = {
      nom: 'Horloge',
      libelle: 'Horloge',
      categorie: 'donnees',
      accepteEnfants: false,
      proprietes: [{ nom: 'fuseau', libelle: 'Fuseau', type: 'choix', choix: ['UTC', 'Afrique/Douala'], defaut: 'UTC', obligatoire: true }],
    };
    expect(genererCatalogue([...composantsDeBase, nouveau])).toContain('- Horloge (sans enfants) : fuseau*: UTC|"Afrique/Douala"');
  });

  it('« garder » restreint la liste (pour comparer un manuel court et un manuel complet)', () => {
    const court = genererManuel({ garder: ['Application', 'Page', 'Texte'], exemples: [] });
    expect(court).toContain('- Texte (');
    expect(court).not.toContain('- Bouton (');
    expect(court.length).toBeLessThan(MANUEL.length / 2);
  });

  it('le sens des couleurs suit EXACTEMENT la palette du noyau (aucune oubliée, aucune en trop)', () => {
    expect(Object.keys(SENS_COULEURS).sort()).toEqual([...COULEURS].sort());
    expect(MANUEL).toContain('danger = rouge');
  });

  it('ne contient ni « undefined » ni « [object Object] »', () => {
    expect(MANUEL).not.toMatch(/undefined|\[object Object\]/);
  });

  it('reste compact (garde-fou : moins de 20 000 caractères)', () => {
    expect(MANUEL.length).toBeLessThan(20_000);
  });
});
