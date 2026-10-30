// Phase 18 : la LOGIQUE dans le canevas. En édition, les liaisons montrent la valeur de
// DÉPART des variables ; en aperçu, l'état évolue : un clic exécute ses actions, comme
// dans l'application générée. Le langage est celui du noyau (`evaluer`) : le canevas et
// le code généré ont le même sens (vérifié par rendu-web).
import { createContext } from 'react';
import { afficher, analyserExpression, evaluer } from '@plateforme/noyau';
import type { Action, PartieTexte } from '@plateforme/noyau';

export type Notification = { readonly id: number; readonly message: string };

export type LogiqueCanevas = {
  /** Les valeurs des variables à afficher. */
  readonly valeurs: Readonly<Record<string, unknown>>;
  /** En aperçu : exécuter les actions d'un clic. */
  readonly executer?: (actions: readonly Action[]) => void;
  /** Phase 19 : en aperçu, un champ relié change sa variable. */
  readonly definir?: (variable: string, valeur: unknown) => void;
};

export const ContexteLogique = createContext<LogiqueCanevas>({ valeurs: {} });

/** La valeur d'une expression (une expression incorrecte, refusée par R11, ne devrait pas arriver : '' par prudence). */
export function valeurDe(source: string, valeurs: Readonly<Record<string, unknown>>): unknown {
  try {
    return evaluer(analyserExpression(source), valeurs);
  } catch {
    return null;
  }
}

/** Un texte lié, affiché avec ces valeurs. */
export function texteLieAffiche(parties: readonly PartieTexte[], valeurs: Readonly<Record<string, unknown>>): string {
  return parties.map((p) => ('expression' in p ? afficher(valeurDe(p.expression, valeurs)) : p.texte)).join('');
}

/**
 * Exécute des actions, DANS L'ORDRE : chacune voit l'effet de la précédente (comme
 * l'application générée). Renvoie les nouvelles valeurs et les messages à afficher.
 */
export function executerActions(actions: readonly Action[], valeurs: Readonly<Record<string, unknown>>): { valeurs: Record<string, unknown>; messages: string[] } {
  const v: Record<string, unknown> = { ...valeurs };
  const messages: string[] = [];
  for (const a of actions) {
    if (a.type === 'definir') v[a.variable] = valeurDe(a.expression, v);
    else messages.push(afficher(valeurDe(a.expression, v)));
  }
  return { valeurs: v, messages };
}

/** Phase 19 : une condition est-elle vraie (même sens que le code généré : la « vérité » de JavaScript) ? */
export function estVrai(source: string | undefined, valeurs: Readonly<Record<string, unknown>>): boolean {
  return source === undefined || Boolean(valeurDe(source, valeurs));
}

