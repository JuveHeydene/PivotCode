// Phase 24 : les OUTILS que le graphe LangGraph donne au modèle.
//
// Chaque outil a un nom, une description et un schéma zod : c'est exactement la forme d'un outil
// MCP, pour que la phase 25 puisse les exposer à d'autres IA sans les réécrire.
// Les outils n'apportent aucune règle nouvelle : ils APPELLENT le code existant (le noyau, puis
// les boucles des phases 22 et 23). Le noyau reste le seul juge d'un document.
import { tool } from '@langchain/core/tools';
import { depuisImbrique } from '@plateforme/format-imbrique';
import type { Catalogue } from '@plateforme/noyau';
import { z } from 'zod';

export const NOM_VALIDER = 'valider_document';

/** Le noyau, comme outil : « VALIDE. », ou la liste de ses erreurs (ses propres messages). */
export function outilValiderDocument(catalogue: Catalogue) {
  return tool(
    ({ document }) => {
      let lu: unknown;
      try {
        lu = JSON.parse(document);
      } catch {
        return 'ERREUR : le paramètre « document » n’est pas du JSON.';
      }
      const r = depuisImbrique(lu, catalogue);
      return r.succes ? 'VALIDE.' : `INVALIDE :\n${r.erreurs.map((e) => `- ${e.message}`).join('\n')}`;
    },
    {
      name: NOM_VALIDER,
      description: 'Vérifie un document pivot avec le noyau de PivotCode. Rend « VALIDE. » ou la liste des erreurs.',
      schema: z.object({ document: z.string().describe('Le document pivot complet, en JSON (format pivot-imbrique).') }),
    },
  );
}
