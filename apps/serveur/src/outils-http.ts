// Ce que toutes les routes partagent : le type du contexte, les réponses d'erreur, la lecture du corps.
import type { Context } from 'hono';
import type { z } from 'zod';
import type { Utilisateur } from '@plateforme/base-de-donnees';

export type Env = { Variables: { utilisateur: Utilisateur | null } };

export type StatutErreur = 400 | 401 | 403 | 404 | 409 | 413 | 415 | 429;

export const erreur = (c: Context, statut: StatutErreur, ...erreurs: string[]) => c.json({ succes: false, erreurs }, statut);

export async function lireCorps<T>(c: Context, schema: z.ZodType<T>): Promise<{ ok: true; valeur: T } | { ok: false; reponse: Response }> {
  let brut: unknown;
  try {
    brut = await c.req.json();
  } catch {
    return { ok: false, reponse: erreur(c, 400, 'Le corps de la demande doit être du JSON.') };
  }
  const lu = schema.safeParse(brut);
  if (!lu.success) return { ok: false, reponse: erreur(c, 400, ...lu.error.issues.map((i) => `${i.path.join('.') || 'demande'} : ${i.message}`)) };
  return { ok: true, valeur: lu.data };
}
