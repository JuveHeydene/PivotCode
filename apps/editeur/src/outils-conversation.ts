// Phase 24, étape 2 : règles PURES du panneau « Conversation » (le fil de discussion avec l'IA).
// L'appel réseau est injecté (`Recuperer`) : les tests passent une doublure. Comme pour
// l'assistant de la phase 22, la réponse est REVALIDÉE par le noyau avant d'être appliquée.
import { depuisImbrique } from '@plateforme/format-imbrique';
import type { Catalogue, DocumentPivot, ErreurModele } from '@plateforme/noyau';
import { documentPourLeModele, masquerImages, restaurerImages } from './outils-assistant';
import type { Recuperer } from './outils-assistant';

/** Ce qu'un outil a fait pendant une réponse (modifier le document, annuler…). */
export type OutilFait = { readonly outil: string; readonly succes: boolean; readonly resume: string };

export type MessageFil =
  | { readonly role: 'auteur'; readonly texte: string; /** Le cahier des charges joint à ce message (phase 24, étape 3). */ readonly cahier?: string }
  | { readonly role: 'assistant'; readonly texte: string; readonly outils: readonly OutilFait[] };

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
  entree: { readonly message: string; readonly fil: string | null; readonly application?: string; readonly cahier?: { readonly nom: string; readonly texte: string } },
  document: DocumentPivot,
  catalogue: Catalogue,
  recuperer: Recuperer,
  service: string,
  images: Map<string, string>,
  signal?: AbortSignal,
): Promise<ReponseConversation> {
  const { document: envoye, images: nouvelles } = masquerImages(documentPourLeModele(document), (image) => jetonImage(image));
  for (const [j, image] of nouvelles) images.set(j, image);
  const corpsDemande = {
    message: entree.message,
    document: envoye,
    ...(entree.fil === null ? {} : { fil: entree.fil }),
    ...(entree.application === undefined ? {} : { application: entree.application }),
    ...(entree.cahier === undefined ? {} : { cahier: entree.cahier }),
  };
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
      m['role'] === 'auteur'
        ? { role: 'auteur', texte: String(m['texte'] ?? ''), ...(typeof m['cahier'] === 'string' ? { cahier: m['cahier'] } : {}) }
        : { role: 'assistant', texte: String(m['texte'] ?? ''), outils: outilsDe(m['outils']) },
    ),
  };
}

/** Supprimer un fil et tout son contenu. */
export async function supprimerFil(recuperer: Recuperer, service: string, fil: string): Promise<{ ok: true } | { erreurs: string[] }> {
  const r = await appeler(recuperer, `${service}/conversations/${encodeURIComponent(fil)}`, { method: 'DELETE' });
  if ('panne' in r) return { erreurs: [r.panne] };
  return r.corps['succes'] === true ? { ok: true } : { erreurs: echec(r.statut, r.corps).erreurs.slice() };
}

// --- Phase 24, étape 3 : déposer un cahier des charges -----------------------------------------

/** La limite du service (15 Mo) : un fichier plus lourd est refusé ICI, sans l'envoyer. */
export const TAILLE_MAX_CAHIER = 15 * 1024 * 1024;
export const FORMATS_CAHIER = '.pdf,.docx,.txt,.md,.png,.jpg,.jpeg,.webp';

/** Ce que le service a lu dans le fichier : l'éditeur le MONTRE (surtout un scan, lu par l'IA). */
export type CahierLu = {
  readonly nom: string;
  readonly sorte: 'pdf' | 'word' | 'image' | 'texte';
  readonly pages: readonly { readonly numero: number; readonly lecture: 'texte' | 'modele' }[];
  readonly texte: string;
  readonly caracteres: number;
  /** En combien de parties le modèle le lira (1 : en entier). */
  readonly parties: number;
  readonly avertissements: readonly string[];
  readonly dureeMs: number;
};

/** Des octets en base64, par tranches (String.fromCharCode(...tout) déborde la pile au-delà de ~100 000 octets). */
export function enBase64(octets: Uint8Array): string {
  let binaire = '';
  for (let i = 0; i < octets.length; i += 0x8000) binaire += String.fromCharCode(...octets.subarray(i, i + 0x8000));
  return btoa(binaire);
}

/** Envoyer le fichier au service, qui le lit (texte, ou scan lu par le modèle) et rend son texte. */
export async function deposerCahier(recuperer: Recuperer, service: string, fichier: { readonly nom: string; readonly octets: Uint8Array }, signal?: AbortSignal): Promise<{ cahier: CahierLu } | { erreurs: string[] }> {
  if (fichier.octets.length > TAILLE_MAX_CAHIER) return { erreurs: [`Fichier trop lourd : ${(fichier.octets.length / 1024 / 1024).toFixed(1)} Mo (15 Mo au plus).`] };
  const r = await appeler(recuperer, `${service}/cahier`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ nom: fichier.nom, contenu: enBase64(fichier.octets) }),
    ...(signal === undefined ? {} : { signal }),
  });
  if ('panne' in r) return { erreurs: [r.panne] };
  if (r.corps['succes'] !== true) return { erreurs: echec(r.statut, r.corps).erreurs.slice() };
  const c = objet(r.corps['cahier']);
  const sorte = c['sorte'];
  const pages = Array.isArray(c['pages']) ? c['pages'].map(objet) : [];
  return {
    cahier: {
      nom: String(c['nom'] ?? fichier.nom),
      sorte: sorte === 'pdf' || sorte === 'word' || sorte === 'image' ? sorte : 'texte',
      pages: pages.map((p) => ({ numero: Number(p['numero'] ?? 0), lecture: p['lecture'] === 'modele' ? 'modele' : 'texte' })),
      texte: String(c['texte'] ?? ''),
      caracteres: Number(c['caracteres'] ?? 0),
      parties: Number(c['parties'] ?? 1),
      avertissements: liste(c['avertissements']),
      dureeMs: Number(c['dureeMs'] ?? 0),
    },
  };
}

const SORTES = { pdf: 'PDF', word: 'Word', image: 'image', texte: 'texte' } as const;

/** « PDF, 3 pages dont 2 scannées (lues par l’IA), 4 210 caractères » : ce que l'auteur voit du fichier lu. */
export function decrireCahier(c: CahierLu): string {
  const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`;
  const scans = c.pages.filter((p) => p.lecture === 'modele').length;
  let sorte: string = SORTES[c.sorte];
  if (c.sorte === 'pdf') {
    sorte += `, ${pluriel(c.pages.length, 'page')}`;
    if (scans === c.pages.length) sorte += ` ${scans > 1 ? 'scannées' : 'scannée'} (lue${scans > 1 ? 's' : ''} par l’IA)`;
    else if (scans > 0) sorte += ` dont ${scans} ${scans > 1 ? 'scannées' : 'scannée'} (lue${scans > 1 ? 's' : ''} par l’IA)`;
  }
  if (c.sorte === 'image') sorte += ' (lue par l’IA)';
  const parties = c.parties > 1 ? `, lu par l’assistant en ${c.parties} parties` : '';
  return `${sorte}, ${c.caracteres.toLocaleString('fr-FR')} caractères${parties}`;
}

// --- Phase 24, étape 4 : la progression d'une construction ---------------------------------------

export type Progression = { readonly page: number; readonly total: number; readonly titre: string; readonly faites: number };

/** Où en est la construction de ce fil ; null si rien n'est en cours (ou en cas de panne : ce n'est qu'un affichage). */
export async function lireProgression(recuperer: Recuperer, service: string, fil: string): Promise<Progression | null> {
  const r = await appeler(recuperer, `${service}/conversations/${encodeURIComponent(fil)}/progression`);
  if ('panne' in r || r.corps['succes'] !== true) return null;
  const p = objet(r.corps['progression']);
  if (typeof p['page'] !== 'number' || typeof p['total'] !== 'number') return null;
  return { page: p['page'], total: p['total'], titre: String(p['titre'] ?? ''), faites: Number(p['faites'] ?? 0) };
}
