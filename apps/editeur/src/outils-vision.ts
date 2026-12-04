// Phase 23 (étape 3) : règles PURES du bouton « Depuis une image… ».
// L'image part au service IA (POST /vision) ; le document reproduit revient, il est REVALIDÉ
// par l'éditeur, puis sa page est INTÉGRÉE au document courant (une commande, un Ctrl+Z).
import { depuisImbrique, versImbrique } from '@plateforme/format-imbrique';
import type { DocumentImbrique, NoeudImbrique } from '@plateforme/format-imbrique';
import type { Catalogue, DocumentPivot, ErreurModele, NoeudId } from '@plateforme/noyau';
import { COMPOSANT_PAGE, COMPOSANT_RACINE } from '@plateforme/noyau';
import type { Recuperer } from './outils-assistant';
import { SERVICE_IA } from './outils-assistant';
import { TYPES_IMAGES } from './outils-images';

/** Le côté le plus long accepté par le service (apps/service-ia/src/image.ts, COTE_MAX). */
export const COTE_MAX_VISION = 1024;

/** Les images qu'on peut redessiner en PNG dans le navigateur (le SVG n'est pas une capture). */
export const TYPES_VISION: readonly string[] = TYPES_IMAGES.filter((t) => t !== 'image/svg+xml');

/** Les dimensions envoyées au modèle : le côté le plus long ramené à 1 024 px, jamais agrandi. */
export function dimensionsVision(largeur: number, hauteur: number): { largeur: number; hauteur: number } {
  const plusLong = Math.max(largeur, hauteur);
  if (plusLong <= COTE_MAX_VISION) return { largeur, hauteur };
  const k = COTE_MAX_VISION / plusLong;
  return { largeur: Math.max(1, Math.round(largeur * k)), hauteur: Math.max(1, Math.round(hauteur * k)) };
}

export type ReponseVision =
  | {
      readonly succes: true;
      /** Le document reproduit, déjà vérifié par l'éditeur (`depuisImbrique`). */
      readonly document: DocumentImbrique;
      readonly resume: string;
      readonly tours: number;
      readonly dureeMs: number;
      readonly reparations: number;
      readonly imagesRemplacees: number;
    }
  | { readonly succes: false; readonly erreurs: readonly string[] };

/** Envoie l'image au service IA. Ne lève jamais : toute panne devient un message. */
export async function demanderVision(
  image: string,
  consigne: string,
  catalogue: Catalogue,
  recuperer: Recuperer,
  service: string = SERVICE_IA,
  signal?: AbortSignal,
): Promise<ReponseVision> {
  let reponse: Response;
  try {
    reponse = await recuperer(`${service}/vision`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ image, ...(consigne.trim() === '' ? {} : { consigne: consigne.trim() }) }),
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
  if (c['succes'] !== true) {
    const erreurs = Array.isArray(c['erreurs']) ? c['erreurs'].filter((e): e is string => typeof e === 'string') : [];
    return { succes: false, erreurs: erreurs.length > 0 ? erreurs : [`Le service IA a échoué (HTTP ${reponse.status}).`] };
  }
  // Ne jamais croire le réseau (D9) : le document doit passer le noyau DE L'ÉDITEUR.
  const verifie = depuisImbrique(c['document'], catalogue);
  if (!verifie.succes) return { succes: false, erreurs: verifie.erreurs.map((e: ErreurModele) => `Document refusé par l'éditeur : ${e.message}`) };
  const nombre = (x: unknown) => (typeof x === 'number' ? x : 0);
  return {
    succes: true,
    document: c['document'] as DocumentImbrique,
    resume: typeof c['resume'] === 'string' ? c['resume'] : '',
    tours: nombre(c['tours']),
    dureeMs: nombre(c['dureeMs']),
    reparations: Array.isArray(c['reparations']) ? c['reparations'].length : 0,
    imagesRemplacees: nombre(c['imagesRemplacees']),
  };
}

/** Un chemin de page à partir de son titre : « Nos formules » → « /nos-formules ». */
export function cheminDepuisTitre(titre: string): string {
  const morceau = titre
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return `/${morceau === '' ? 'page' : morceau}`;
}

/** Sans identifiants : ceux du modèle (s'il en écrit) pourraient heurter ceux du document courant. */
const sansIds = (n: NoeudImbrique): NoeudImbrique => {
  const { id: _id, ...reste } = n;
  return { ...reste, ...(n.enfants === undefined ? {} : { enfants: n.enfants.map(sansIds) }) };
};

export type Integration =
  | {
      readonly succes: true;
      readonly document: DocumentPivot;
      /** La page reproduite, à afficher. */
      readonly pageId: NoeudId;
      /** 'ajout' : une page de plus ; 'remplacement' : la page vide (ou le document sans Application) est remplacée. */
      readonly mode: 'ajout' | 'remplacement';
      readonly titre: string;
    }
  | { readonly succes: false; readonly erreurs: readonly string[] };

/**
 * La page reproduite entre dans le document COURANT, sans rien écraser :
 * - le document est une Application : la page est AJOUTÉE (chemin rendu unique), sauf si
 *   l'application n'a qu'une page VIDE (« Nouveau document ») : elle la remplace ;
 * - sinon (racine Conteneur…), il n'y a pas de place pour une page : le document reproduit
 *   remplace le tout (Ctrl+Z le rend).
 * Le thème et le nom de l'application courante sont gardés.
 */
export function integrerReproduction(courant: DocumentPivot, produit: DocumentImbrique, catalogue: Catalogue): Integration {
  const racineProduite = produit.racine;
  const pageProduite =
    racineProduite.composant === COMPOSANT_PAGE ? racineProduite : racineProduite.enfants?.find((e) => e.composant === COMPOSANT_PAGE);
  if (pageProduite === undefined) return { succes: false, erreurs: ['Le document reproduit ne contient pas de page.'] };
  const page = sansIds(pageProduite);
  const titre = String(page.proprietes['titre'] ?? 'Page');

  const racineCourante = courant.noeuds[courant.racineId];
  if (racineCourante?.composant !== COMPOSANT_RACINE) {
    const remplace = depuisImbrique(racineProduite.composant === COMPOSANT_RACINE ? produit : { ...produit, racine: page }, catalogue);
    if (!remplace.succes) return { succes: false, erreurs: remplace.erreurs.map((e) => e.message) };
    const pageId = Object.values(remplace.document.noeuds).find((n) => n.composant === COMPOSANT_PAGE)?.id ?? remplace.document.racineId;
    return { succes: true, document: remplace.document, pageId, mode: 'remplacement', titre };
  }

  const imbrique = versImbrique(courant);
  const enfants = [...(imbrique.racine.enfants ?? [])];
  const pages = enfants.filter((e) => e.composant === COMPOSANT_PAGE);
  const seulePageVide = pages.length === 1 && (pages[0]?.enfants?.length ?? 0) === 0;
  let rang: number;
  let mode: 'ajout' | 'remplacement';
  if (seulePageVide) {
    rang = enfants.indexOf(pages[0] as NoeudImbrique);
    // La page vide garde son identifiant et son chemin (« / ») : un lien vers elle reste juste.
    enfants[rang] = { ...page, id: pages[0]?.id, proprietes: { ...page.proprietes, chemin: pages[0]?.proprietes['chemin'] ?? '/' } } as NoeudImbrique;
    mode = 'remplacement';
  } else {
    const pris = new Set(pages.map((p) => p.proprietes['chemin']));
    const base = cheminDepuisTitre(titre);
    let chemin = base;
    for (let k = 2; pris.has(chemin); k++) chemin = `${base}-${k}`;
    const derniere = enfants.reduce((r, e, i) => (e.composant === COMPOSANT_PAGE ? i : r), -1);
    rang = derniere + 1;
    enfants.splice(rang, 0, { ...page, proprietes: { ...page.proprietes, chemin } });
    mode = 'ajout';
  }
  const resultat = depuisImbrique({ ...imbrique, racine: { ...imbrique.racine, enfants } }, catalogue);
  if (!resultat.succes) return { succes: false, erreurs: resultat.erreurs.map((e) => e.message) };
  const pageId = resultat.document.noeuds[resultat.document.racineId]?.enfants[rang];
  if (pageId === undefined) return { succes: false, erreurs: ['La page reproduite est introuvable après l’import.'] };
  return { succes: true, document: resultat.document, pageId, mode, titre };
}
