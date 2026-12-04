// Phase 23, étape 4 : le jeu de test est VALIDE, mesurable, et NEUF (rien du réglage).
import { describe, expect, it } from 'vitest';
import { depuisImbrique } from '@plateforme/format-imbrique';
import { Catalogue, composantsDeBase } from '@plateforme/noyau';
import { JEU_DE_TEST } from '../eval/vision/jeu-de-test';
import { MISE_AU_POINT } from '../eval/vision/mise-au-point';
import { composantsVisibles, mesurer, textesVisibles } from '../src/mesures-vision';
import { EXEMPLE_VISION } from '../src/vision';

describe('le jeu de test de la vision', () => {
  it('douze cas, identifiants uniques, chacun VALIDE pour le noyau et parfait face à lui-même', () => {
    const catalogue = new Catalogue(composantsDeBase);
    expect(JEU_DE_TEST).toHaveLength(12);
    expect(new Set(JEU_DE_TEST.map((c) => c.id)).size).toBe(12);
    for (const c of JEU_DE_TEST) {
      const r = depuisImbrique(c.document, catalogue);
      expect(r.succes, `${c.id} : ${r.succes ? '' : r.erreurs.map((e) => e.message).join(' | ')}`).toBe(true);
      expect(mesurer(c.document.racine, c.document.racine), c.id).toMatchObject({ composants: { f1: 1 }, textes: { rappel: 1, inventes: 0 }, positionsAbsolues: 0 });
    }
  });

  it('aucun cas ne reprend un identifiant ni un texte visible du réglage (mise au point, exemple du manuel)', () => {
    const regles = new Set([...MISE_AU_POINT.flatMap((c) => textesVisibles(c.document.racine)), ...textesVisibles(EXEMPLE_VISION.document.racine)]);
    for (const c of JEU_DE_TEST) {
      expect(MISE_AU_POINT.map((m) => m.id)).not.toContain(c.id);
      // (sauf les textes de moins de 4 caractères : « 2 » ou « Pro » ne font pas reconnaître un cas)
      const communs = textesVisibles(c.document.racine).filter((t) => t.length >= 4 && regles.has(t));
      expect(communs, c.id).toEqual([]);
    }
  });

  it('il couvre des composants que le réglage n’a jamais vus', () => {
    const vus = new Set(MISE_AU_POINT.flatMap((c) => [...composantsVisibles(c.document.racine).keys()]));
    const nouveaux = new Set(JEU_DE_TEST.flatMap((c) => [...composantsVisibles(c.document.racine).keys()]).filter((k) => !vus.has(k)));
    expect([...nouveaux].sort()).toEqual(expect.arrayContaining(['Icone', 'Image', 'Onglets', 'ZoneTexte']));
  });
});
