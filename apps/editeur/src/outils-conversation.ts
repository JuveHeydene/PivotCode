// Phase 24, étape 2 : règles PURES du panneau « Conversation » (le fil de discussion avec l'IA).
// L'appel réseau est injecté (`Recuperer`) : les tests passent une doublure. Comme pour
// l'assistant de la phase 22, la réponse est REVALIDÉE par le noyau avant d'être appliquée.
import { depuisImbrique } from '@plateforme/format-imbrique';
import type { Catalogue, DocumentPivot, ErreurModele } from '@plateforme/noyau';
import { documentPourLeModele, masquerImages, restaurerImages } from './outils-assistant';
import type { Recuperer } from './outils-assistant';

/** Ce qu'un outil a fait pendant une réponse (modifier le document, annuler…). */
export type OutilFait = { readonly outil: string; readonly succes: boolean; readonly resume: string };

export type MessageFil = { readonly role: 'auteur'; readonly texte: string } | { readonly role: 'assistant'; readonly texte: string; readonly outils: readonly OutilFait[] };

export type ResumeFil = { readonly id: string; readonly titre: string; readonly modifieLe: string };

export type ReponseConversation =
  | {
      readonly succes: true;
      readonly fil: string;
      readonly reponse: string;
      /** Le document importé ET revalidé par l'éditeur ; null si la réponse ne change rien. */
      readonly document: DocumentPivot | null;
      readonly outils: readonly OutilFait[];
      readonly dureeMs: number;
    }
  | { readonly succes: false; readonly erreurs: readonly string[]; readonly sessionExpiree?: boolean };

/** Le début d'un jeton d'image (voir `jetonImage`). */
const PREFIXE_JETON = 'data:image/png;base64,IMG-';

/**
 * Un jeton court et STABLE pour une image intégrée : le même pour la même image, d'un message à
 * l'autre. Une annulation rend un document d'un message PRÉCÉDENT : ses jetons doivent encore
 * désigner les mêmes images (avec un numéro d'ordre, « IMAGE1 » pourrait désigner une autre image).
 * FNV-1a sur 2 × 32 bits : 16 chiffres hexadécimaux.
 */
export function jetonImage(image: string): string {
  let a = 0x811c9dc5;
  let b = 0x01000193 ^ image.length;
  for (let i = 0; i < image.length; i++) {
    const c = image.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193) >>> 0;
    b = Math.imul(b ^ c, 0x0100019d) >>> 0;
  }
  return `${PREFIXE_JETON}${a.toString(16).padStart(8, '0')}${b.toString(16).padStart(8, '0')}`;
}

/** Les jetons qui restent dans une valeur (une image que ce navigateur ne connaît plus). */
function jetonsRestants(valeur: unknown): number {
  if (typeof valeur === 'string') return valeur.startsWith(PREFIXE_JETON) ? 1 : 0;
  if (Array.isArray(valeur)) return valeur.reduce((n: number, v) => n + jetonsRestants(v), 0);
  if (valeur !== null && typeof valeur === 'object') return Object.values(valeur).reduce((n: number, v) => n + jetonsRestants(v), 0);
  return 0;
}

const liste = (x: unknown): string[] => (Array.isArray(x) ? x.filter((e): e is string => typeof e === 'string') : []);
const objet = (x: unknown): Record<string, unknown> => (x !== null && typeof x === 'object' ? (x as Record<string, unknown>) : {});
const outilsDe = (x: unknown): OutilFait[] =>
  Array.isArray(x)
    ? x.map(objet).map((o) => ({ outil: typeof o['outil'] === 'string' ? o['outil'] : '', succes: o['succes'] === true, resume: typeof o['resume'] === 'string' ? o['resume'] : '' }))
    : [];

const INJOIGNABLE = 'Le service IA est injoignable. Lance-le avec « pnpm --filter @plateforme/service-ia start ».';

/** Un appel au service, qui ne lève jamais : toute panne devient un message en français. */
async function appeler(recuperer: Recuperer, adresse: string, options: RequestInit = {}): Promise<{ statut: number; corps: Record<string, unknown> } | { panne: string }> {
  let reponse: Response;
  try {
    reponse = await recuperer(adresse, options);
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') return { panne: 'Demande arrêtée.' };
    return { panne: INJOIGNABLE };
  }
  try {
    return { statut: reponse.status, corps: objet(await reponse.json()) };
  } catch {
    // 502 / 504 sans JSON : c'est le proxy de l'éditeur (/ia) qui répond, le service est éteint.
    if (reponse.status === 502 || reponse.status === 504) return { panne: INJOIGNABLE };
    return { panne: `Réponse illisible du service IA (HTTP ${reponse.status}).` };
  }
}

function echec(statut: number, corps: Record<string, unknown>): Extract<ReponseConversation, { succes: false }> {
  if (statut === 401) return { succes: false, erreurs: ['Session expirée : reconnecte-toi pour continuer la conversation.'], sessionExpiree: true };
  const erreurs = liste(corps['erreurs']);
  return { succes: false, erreurs: erreurs.length > 0 ? erreurs : [`Le service IA a échoué (HTTP ${statut}).`] };
}

/**
 * Un message dans un fil. Sans `fil`, le service en ouvre un (son identifiant revient dans la
 * réponse). `images` garde, d'un message à l'autre, les images derrière leurs jetons.
 */
export async function envoyerMessage(
  entree: { readonly message: string; readonly fil: string | null; readonly application?: string },
  document: DocumentPivot,
  catalogue: Catalogue,
  recuperer: Recuperer,
  service: string,
  images: Map<string, string>,
  signal?: AbortSignal,
): Promise<ReponseConversation> {
  const { document: envoye, images: nouvelles } = masquerImages(documentPourLeModele(document), (image) => jetonImage(image));
  for (const [j, image] of nouvelles) images.set(j, image);
  const corpsDemande = { message: entree.message, document: envoye, ...(entree.fil === null ? {} : { fil: entree.fil }), ...(entree.application === undefined ? {} : { application: entree.application }) };
  const r = await appeler(recuperer, `${service}/conversation`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(corpsDemande),
    ...(signal === undefined ? {} : { signal }),
  });
  if ('panne' in r) return { succes: false, erreurs: [r.panne] };
  if (r.corps['succes'] !== true) return echec(r.statut, r.corps);
  const outils = outilsDe(r.corps['actions']);
  const commun = {
    succes: true as const,
    fil: typeof r.corps['fil'] === 'string' ? r.corps['fil'] : (entree.fil ?? ''),
    reponse: typeof r.corps['reponse'] === 'string' ? r.corps['reponse'] : '',
    outils,
    dureeMs: typeof r.corps['dureeMs'] === 'number' ? r.corps['dureeMs'] : 0,
  };
  if (r.corps['modifie'] !== true) return { ...commun, document: null };
  const restaure = restaurerImages(r.corps['document'], images);
  if (jetonsRestants(restaure) > 0) return { succes: false, erreurs: ['Le document rendu contient une image que ce navigateur ne connaît plus (conversation reprise après un rechargement). Rien n’a été appliqué.'] };
  const importe = depuisImbrique(restaure, catalogue);
  if (!importe.succes) return { succes: false, erreurs: importe.erreurs.map((e: ErreurModele) => `Document refusé par l'éditeur : ${e.message}`) };
  return { ...commun, document: importe.document };
}

/** Les fils de l'application ouverte ; null quand le service n'a pas de comptes (rien à lister). */
export async function listerFils(recuperer: Recuperer, service: string, application?: string): Promise<{ fils: ResumeFil[] | null } | { erreurs: string[] }> {
  const r = await appeler(recuperer, `${service}/conversations${application === undefined ? '' : `?application=${encodeURIComponent(application)}`}`);
  if ('panne' in r) return { erreurs: [r.panne] };
  if (r.statut === 404) return { fils: null };
  if (r.corps['succes'] !== true) return { erreurs: echec(r.statut, r.corps).erreurs.slice() };
  const fils = Array.isArray(r.corps['fils']) ? r.corps['fils'].map(objet) : [];
  return { fils: fils.map((f) => ({ id: String(f['id'] ?? ''), titre: String(f['titre'] ?? ''), modifieLe: String(f['modifieLe'] ?? '') })) };
}

/** Les messages d'un fil, pour le rouvrir. */
export async function lireFil(recuperer: Recuperer, service: string, fil: string): Promise<{ messages: MessageFil[] } | { erreurs: string[] }> {
  const r = await appeler(recuperer, `${service}/conversations/${encodeURIComponent(fil)}`);
  if ('panne' in r) return { erreurs: [r.panne] };
  if (r.corps['succes'] !== true) return { erreurs: echec(r.statut, r.corps).erreurs.slice() };
  const messages = Array.isArray(r.corps['messages']) ? r.corps['messages'].map(objet) : [];
  return {
    messages: messages.map((m): MessageFil =>
      m['role'] === 'auteur' ? { role: 'auteur', texte: String(m['texte'] ?? '') } : { role: 'assistant', texte: String(m['texte'] ?? ''), outils: outilsDe(m['outils']) },
    ),
  };
}

/** Supprimer un fil et tout son contenu. */
export async function supprimerFil(recuperer: Recuperer, service: string, fil: string): Promise<{ ok: true } | { erreurs: string[] }> {
  const r = await appeler(recuperer, `${service}/conversations/${encodeURIComponent(fil)}`, { method: 'DELETE' });
  if ('panne' in r) return { erreurs: [r.panne] };
  return r.corps['succes'] === true ? { ok: true } : { erreurs: echec(r.statut, r.corps).erreurs.slice() };
}
