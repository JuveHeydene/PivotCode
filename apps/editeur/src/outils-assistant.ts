// Phase 22 (étape 6) : règles PURES du panneau « Assistant » (l'agent IA local).
// L'appel réseau est injecté (`Recuperer`) : les tests passent une doublure.
import { depuisImbrique, versImbrique } from '@plateforme/format-imbrique';
import type { DocumentImbrique, NoeudImbrique } from '@plateforme/format-imbrique';
import type { Catalogue, DocumentPivot, ErreurModele, Noeud, NoeudId } from '@plateforme/noyau';
import { estImageIntegree } from './outils-images';

/** L'adresse du service IA (apps/service-ia). Réglable par VITE_SERVICE_IA. */
export const SERVICE_IA = 'http://127.0.0.1:4300';

/**
 * Le chemin LISIBLE d'un nœud dans le format imbriqué : « racine.enfants[0].enfants[2] ».
 * C'est ce que le modèle comprend (il ne voit pas d'identifiants, voir `documentPourLeModele`).
 */
export function cheminDuNoeud(document: DocumentPivot, id: NoeudId): string | null {
  const morceaux: string[] = [];
  let noeud = document.noeuds[id];
  if (noeud === undefined) return null;
  while (noeud.parentId !== null) {
    const parent: Noeud | undefined = document.noeuds[noeud.parentId];
    if (parent === undefined) return null;
    morceaux.push(`.enfants[${parent.enfants.indexOf(noeud.id)}]`);
    noeud = parent;
  }
  return `racine${morceaux.reverse().join('')}`;
}

/** L'inverse : le nœud qui se trouve à ce chemin (après l'import, les identifiants ont changé). */
export function noeudAuChemin(document: DocumentPivot, chemin: string): NoeudId | null {
  if (!/^racine(\.enfants\[\d+\])*$/.test(chemin)) return null;
  let noeud = document.noeuds[document.racineId];
  for (const m of chemin.matchAll(/\[(\d+)\]/g)) {
    const enfant = noeud?.enfants[Number(m[1])];
    noeud = enfant === undefined ? undefined : document.noeuds[enfant];
  }
  return noeud?.id ?? null;
}

/**
 * Le document tel qu'il part au modèle : SANS identifiants (le manuel n'en montre pas, et des UUID
 * coûtent des jetons), SAUF ceux des Pages. Un Bouton ou un Lien y renvoie par `versPage` :
 * sans l'id de sa Page, le document envoyé serait invalide et le service le refuserait.
 */
export function documentPourLeModele(document: DocumentPivot): DocumentImbrique {
  const garder = (noeud: NoeudImbrique): NoeudImbrique => {
    const { id, ...reste } = noeud;
    return {
      ...(reste.composant === 'Page' && id !== undefined ? { id } : {}),
      ...reste,
      ...(noeud.enfants === undefined ? {} : { enfants: noeud.enfants.map(garder) }),
    };
  };
  const complet = versImbrique(document);
  return { ...complet, racine: garder(complet.racine) };
}

/** Une image intégrée remplacée par ce jeton court : le modèle le recopie, on remet l'image au retour. */
const jeton = (n: number) => `data:image/png;base64,IMAGE${n}`;

/**
 * Les images téléversées (adresses `data:` de centaines de milliers de caractères) rempliraient
 * le contexte du modèle (32 768 jetons) : elles sont remplacées par un jeton court avant l'envoi.
 */
export function masquerImages(document: DocumentImbrique, jetonDe?: (image: string, rang: number) => string): { document: DocumentImbrique; images: ReadonlyMap<string, string> } {
  const images = new Map<string, string>();
  const parJeton = new Map<string, string>();
  const masquer = (noeud: NoeudImbrique): NoeudImbrique => ({
    ...noeud,
    proprietes: Object.fromEntries(
      Object.entries(noeud.proprietes).map(([cle, valeur]) => {
        if (typeof valeur !== 'string' || !estImageIntegree(valeur) || valeur.length < 200) return [cle, valeur];
        let j = parJeton.get(valeur);
        if (j === undefined) {
          j = jetonDe === undefined ? jeton(images.size + 1) : jetonDe(valeur, images.size + 1);
          parJeton.set(valeur, j);
          images.set(j, valeur);
        }
        return [cle, j];
      }),
    ),
    ...(noeud.enfants === undefined ? {} : { enfants: noeud.enfants.map(masquer) }),
  });
  return { document: { ...document, racine: masquer(document.racine) }, images };
}

/** Remet les images à la place des jetons, n'importe où dans le document rendu par le modèle. */
export function restaurerImages(valeur: unknown, images: ReadonlyMap<string, string>): unknown {
  if (images.size === 0) return valeur;
  if (typeof valeur === 'string') return images.get(valeur) ?? valeur;
  if (Array.isArray(valeur)) return valeur.map((v) => restaurerImages(v, images));
  if (valeur !== null && typeof valeur === 'object') return Object.fromEntries(Object.entries(valeur).map(([c, v]) => [c, restaurerImages(v, images)]));
  return valeur;
}

export type Recuperer = (adresse: string, options?: RequestInit) => Promise<Response>;

export type ReponseAssistant =
  | {
      readonly succes: true;
      /** Le document importé ET revalidé par l'éditeur (jamais celui du réseau tel quel). */
      readonly document: DocumentPivot;
      readonly resume: string;
      readonly avertissements: readonly string[];
      readonly reparations: number;
      readonly tours: number;
      readonly dureeMs: number;
      /** Le nœud à resélectionner (même chemin qu'avant), s'il existe encore. */
      readonly selection: NoeudId | null;
    }
  | { readonly succes: false; readonly erreurs: readonly string[] };

/**
 * Envoie la demande au service IA, puis REVALIDE la réponse avec `depuisImbrique`
 * (ne jamais croire le réseau, D9). Ne lève jamais : toute panne devient un message.
 */
export async function demanderAssistant(
  instruction: string,
  document: DocumentPivot,
  selectionId: NoeudId | null,
  catalogue: Catalogue,
  recuperer: Recuperer,
  service: string = SERVICE_IA,
  signal?: AbortSignal,
): Promise<ReponseAssistant> {
  const selection = selectionId === null ? null : cheminDuNoeud(document, selectionId);
  const { document: envoye, images } = masquerImages(documentPourLeModele(document));
  let reponse: Response;
  try {
    reponse = await recuperer(`${service}/agent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ instruction, document: envoye, selection }),
      ...(signal === undefined ? {} : { signal }),
    });
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') return { succes: false, erreurs: ['Demande arrêtée.'] };
    return { succes: false, erreurs: [`Le service IA est injoignable (${service}). Lance-le avec « pnpm --filter @plateforme/service-ia start ».`] };
  }
  let corps: unknown;
  try {
    corps = await reponse.json();
  } catch {
    return { succes: false, erreurs: [`Réponse illisible du service IA (HTTP ${reponse.status}).`] };
  }
  const c = (corps ?? {}) as Record<string, unknown>;
  const liste = (x: unknown): string[] => (Array.isArray(x) ? x.filter((e): e is string => typeof e === 'string') : []);
  if (c['succes'] !== true) {
    const erreurs = liste(c['erreurs']);
    return { succes: false, erreurs: erreurs.length > 0 ? erreurs : [`Le service IA a échoué (HTTP ${reponse.status}).`] };
  }
  const importe = depuisImbrique(restaurerImages(c['document'], images), catalogue);
  if (!importe.succes) return { succes: false, erreurs: importe.erreurs.map((e: ErreurModele) => `Document refusé par l'éditeur : ${e.message}`) };
  const nombre = (x: unknown) => (typeof x === 'number' ? x : 0);
  return {
    succes: true,
    document: importe.document,
    resume: typeof c['resume'] === 'string' ? c['resume'] : '',
    avertissements: liste(c['avertissements']),
    reparations: Array.isArray(c['reparations']) ? c['reparations'].length : 0,
    tours: nombre(c['tours']),
    dureeMs: nombre(c['dureeMs']),
    selection: selection === null ? null : noeudAuChemin(importe.document, selection),
  };
}
