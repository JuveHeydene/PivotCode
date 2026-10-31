// Phase 18 : la LOGIQUE dans le canevas. En édition, les liaisons montrent la valeur de
// DÉPART des variables ; en aperçu, l'état évolue : un clic exécute ses actions, comme
// dans l'application générée. Le langage est celui du noyau (`evaluer`) : le canevas et
// le code généré ont le même sens (vérifié par rendu-web).
import { createContext } from 'react';
import { afficher, analyserExpression, decouperLiaisons, evaluer } from '@plateforme/noyau';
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
 * Phase 21 : ce que les actions peuvent faire : lire l'état LE PLUS RÉCENT, changer une
 * variable, notifier, appeler une requête (asynchrone).
 */
export type AccesLogique = {
  readonly lire: () => Readonly<Record<string, unknown>>;
  readonly definir: (variable: string, valeur: unknown) => void;
  readonly notifier: (message: string) => void;
  readonly appeler: (requete: string) => Promise<void>;
};

/**
 * Exécute des actions, DANS L'ORDRE : chacune voit l'effet de la précédente (comme
 * l'application générée) ; un appel est ATTENDU avant l'action suivante (phase 21).
 */
export async function executerActions(actions: readonly Action[], acces: AccesLogique): Promise<void> {
  for (const a of actions) {
    if (a.type === 'definir') acces.definir(a.variable, valeurDe(a.expression, acces.lire()));
    else if (a.type === 'notifier') acces.notifier(afficher(valeurDe(a.expression, acces.lire())));
    else await acces.appeler(a.requete);
  }
}

/** Phase 21 : la description d'une requête, lue dans son nœud. */
export type Requete = Readonly<Record<string, unknown>>;

/** Phase 21 : la partie réseau, injectée (le vrai fetch du navigateur, ou une doublure de test). */
export type Recuperer = (adresse: string, options: { method: string; headers?: Record<string, string>; body?: string }) => Promise<{ ok: boolean; status: number; text: () => Promise<string> }>;

/**
 * Phase 21 : appeler une requête, avec le MÊME déroulé que le module généré (APPELS_JS) :
 * « en cours » vrai et erreur vidée ; la réponse JSON, extraite, va dans sa variable ; une
 * erreur va dans la variable d'erreur (sinon elle est notifiée) ; « en cours » revient à faux.
 */
export async function appelerRequete(nom: string, r: Requete, acces: Omit<AccesLogique, 'appeler'>, recuperer: Recuperer): Promise<void> {
  const texte = (v: unknown) => (typeof v === 'string' ? v : '');
  const adresse = texteLieAffiche(decouperLiaisons(texte(r['adresse'])), acces.lire());
  const corps = texte(r['corps']).trim() === '' ? undefined : valeurDe(texte(r['corps']), acces.lire());
  const variable = (n: string) => texte(r[n]);
  if (variable('chargement') !== '') acces.definir(variable('chargement'), true);
  if (variable('erreur') !== '') acces.definir(variable('erreur'), '');
  try {
    const methode = texte(r['methode']) || 'GET';
    const options = corps === undefined ? { method: methode } : { method: methode, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps) };
    const reponse = await recuperer(adresse, options);
    if (!reponse.ok) throw new Error(`Erreur HTTP ${reponse.status}`);
    const contenu = await reponse.text();
    const donnees: unknown = contenu === '' ? null : JSON.parse(contenu);
    const extraire = texte(r['extraire']).trim();
    if (variable('resultat') !== '') acces.definir(variable('resultat'), extraire === '' ? donnees : valeurDe(extraire, { ...acces.lire(), reponse: donnees }));
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    if (variable('erreur') !== '') acces.definir(variable('erreur'), message);
    else acces.notifier(`La requête « ${nom} » a échoué : ${message}`);
  } finally {
    if (variable('chargement') !== '') acces.definir(variable('chargement'), false);
  }
}

/** Phase 19 : une condition est-elle vraie (même sens que le code généré : la « vérité » de JavaScript) ? */
export function estVrai(source: string | undefined, valeurs: Readonly<Record<string, unknown>>): boolean {
  return source === undefined || Boolean(valeurDe(source, valeurs));
}

