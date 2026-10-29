// La palette : nom de couleur (dans le modèle) → valeur CSS.
// Le modèle pivot ne contient que des NOMS ('primaire'). Phase 9 : les valeurs
// par défaut viennent du catalogue (PALETTE_PAR_DEFAUT), et une APPLICATION
// peut les remplacer par son thème (voir ContexteRendu.palette).
import { PALETTE_PAR_DEFAUT } from '@plateforme/noyau';

export const PALETTE: Readonly<Record<string, string>> = PALETTE_PAR_DEFAUT;

/** Police commune au canevas et aux applications générées (parité). */
export const POLICE = "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";

/** Feuille de style de base des applications générées. */
export const CSS_DE_BASE = `*,
*::before,
*::after {
  box-sizing: border-box;
}

body {
  margin: 0;
  padding: 16px;
  font-family: ${POLICE};
  color: ${PALETTE['neutre']};
  background: #ffffff;
}
`;
