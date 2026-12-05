// Phase 24, étape 3 : LIRE un cahier des charges déposé par l'auteur.
//
//   octets ─► sorte (lue dans les octets, pas dans le nom) ─► texte
//     PDF   : le texte de chaque page (unpdf, c'est-à-dire pdf.js) ; une page SANS texte mais avec
//             une image est un scan : rendue en image (1024 px), puis lue par le modèle (qwen3-vl)
//     Word  : mammoth (.docx) en HTML, puis en texte qui garde titres, listes et tableaux
//     image : une photo ou un scan (PNG, JPEG, WebP, GIF), réduite à 1024 px, lue par le modèle
//     texte : .txt ou .md, en UTF-8
//   puis `decouper` : des parties qui tiennent dans le contexte du modèle (32 768 jetons).
//
// Aucun OCR à part : le modèle de vision du service lit les scans (mesuré dans le document de
// l'étape). La lecture d'un scan coûte environ une minute par page : le nombre de pages lues par
// le modèle est borné, et un « Arrêter » est vu entre deux pages.
import mammoth from 'mammoth';
import { extractText, getDocumentProxy, inspectPages, renderPageAsImage } from 'unpdf';
import { COTE_MAX, dimensions } from './image';
import type { Modele } from './modele';

/** Le fichier déposé : 15 Mo au plus (un PDF scanné de 8 pages en fait 2 à 5). */
export const TAILLE_MAX_CAHIER = 15 * 1024 * 1024;
/** Le texte lu : 400 000 caractères au plus (≈ 130 000 jetons, une cinquantaine de parties). */
export const CARACTERES_MAX_CAHIER = 400_000;
/** Pages lues au plus dans un PDF (le texte d'une page coûte quelques millisecondes). */
export const PAGES_MAX = 80;
/** Pages lues PAR LE MODÈLE au plus (scans) : environ 70 s chacune, GPU bridé. */
export const PAGES_SCAN_MAX = 8;
/** En dessous de ce nombre de caractères visibles, une page n'a pas de vrai texte (un scan). */
export const TEXTE_MIN_PAGE = 20;
/**
 * Caractères par jeton, pour ESTIMER les jetons d'un texte français : mesuré 3,38 à 3,47 avec
 * le tokenizer de qwen3-vl (prompt_eval_count d'Ollama, voir le document de l'étape). On prend 3 :
 * l'estimation compte un peu TROP de jetons, jamais trop peu (Ollama couperait en silence).
 */
export const CARACTERES_PAR_JETON = 3;

export type Sorte = 'pdf' | 'word' | 'image' | 'texte';
export type PageLue = {
  readonly numero: number;
  readonly texte: string;
  /** « texte » : lu dans le fichier ; « modele » : un scan, lu par le modèle de vision. */
  readonly lecture: 'texte' | 'modele';
  readonly dureeMs: number;
};
export type CahierLu = {
  readonly nom: string;
  readonly sorte: Sorte;
  readonly pages: readonly PageLue[];
  /** Tout le texte, pages mises bout à bout. */
  readonly texte: string;
  readonly caracteres: number;
  readonly jetons: number;
  /** Ce qui n'a pas pu être lu (pages au-delà des limites, pages vides…). */
  readonly avertissements: readonly string[];
  readonly dureeMs: number;
};
export type LectureCahier = { readonly succes: true; readonly cahier: CahierLu } | { readonly succes: false; readonly erreur: string };

/** Lire une image (base64, sans préfixe) avec le modèle de vision : rend le texte recopié. */
export type LireImageTexte = (base64: string) => Promise<string>;

export const CONSIGNE_SCAN =
  'Recopie tout le texte de cette page scannée, mot pour mot, dans l’ordre. Garde les titres, les listes et les tableaux (une ligne par rangée, cellules séparées par « | »). N’ajoute rien, ne résume pas, ne commente pas. Un mot illisible devient « … ».';

/** Le vrai modèle de vision (qwen3-vl), température 0 : une recopie, pas une création. */
export function lireImageAvecModele(modele: Modele): LireImageTexte {
  return async (base64) => (await modele.discuter({ messages: [{ role: 'user', content: CONSIGNE_SCAN, images: [base64] }], temperature: 0 })).texte.trim();
}

export const jetonsEstimes = (texte: string): number => Math.ceil(texte.length / CARACTERES_PAR_JETON);

const debutEst = (b: Uint8Array, ...octets: number[]) => octets.every((o, i) => b[i] === o);

/** La sorte du fichier, lue dans ses OCTETS (le nom et le type annoncé ne prouvent rien). */
export function sorteDe(b: Uint8Array): Sorte | 'zip' | 'doc' | null {
  if (debutEst(b, 0x25, 0x50, 0x44, 0x46, 0x2d)) return 'pdf'; // « %PDF- »
  if (debutEst(b, 0x50, 0x4b, 0x03, 0x04)) return 'zip'; // .docx, mais aussi .odt, .xlsx, .zip…
  if (debutEst(b, 0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1)) return 'doc'; // Word 97-2003
  if (dimensions(b) !== null) return 'image';
  if (b.includes(0)) return null;
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(b);
    return 'texte';
  } catch {
    return null;
  }
}

/** Nettoyer un texte : fins de ligne, espaces en fin de ligne, pas plus d'une ligne vide de suite. */
export const nettoyer = (t: string): string =>
  t
    .replace(/\r\n?/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

const ENTITES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const decoderEntites = (t: string) =>
  t.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (tout, e: string) =>
    e.startsWith('#x') || e.startsWith('#X') ? String.fromCodePoint(parseInt(e.slice(2), 16)) : e.startsWith('#') ? String.fromCodePoint(Number(e.slice(1))) : (ENTITES[e] ?? tout),
  );

/**
 * Le HTML de mammoth en texte qui GARDE la structure : « # Titre », « 1. » et « - » pour les
 * listes, « | a | b | » pour les tableaux. Le texte brut de mammoth perdait les numéros des listes
 * et mettait chaque cellule d'un tableau sur sa propre ligne (essai sur wax-awa.docx). Le HTML de
 * mammoth est simple et bien formé (h1–h6, p, ul/ol/li, table/tr/td/th, strong, em, a, img).
 */
export function htmlEnTexte(html: string): string {
  const lignes: string[] = [];
  let ligne = '';
  const listes: { ordonnee: boolean; n: number }[] = [];
  let cellules: string[] | null = null;
  const finir = () => {
    if (ligne.trim() !== '') lignes.push(ligne.trimEnd());
    ligne = '';
  };
  for (const m of html.matchAll(/<(\/?)([a-z0-9]+)[^>]*>|([^<]+)/gi)) {
    const [, ferme, balise, texte] = m;
    if (texte !== undefined) {
      const t = decoderEntites(texte).replace(/\s+/g, ' ');
      if (cellules !== null) cellules[cellules.length - 1] += t;
      else ligne += t;
      continue;
    }
    const b = (balise ?? '').toLowerCase();
    const fin = ferme === '/';
    if (/^h[1-6]$/.test(b)) {
      if (!fin) {
        finir();
        lignes.push('');
        ligne = `${'#'.repeat(Number(b[1]))} `;
      } else finir();
    } else if (b === 'p') {
      if (cellules !== null) continue;
      if (!fin && listes.length === 0) finir();
      if (fin && listes.length === 0) {
        finir();
        lignes.push('');
      }
    } else if (b === 'ul' || b === 'ol') {
      if (!fin) {
        finir();
        listes.push({ ordonnee: b === 'ol', n: 0 });
      } else {
        finir();
        listes.pop();
        if (listes.length === 0) lignes.push('');
      }
    } else if (b === 'li') {
      if (!fin) {
        finir();
        const l = listes.at(-1);
        if (l !== undefined) l.n++;
        ligne = `${'  '.repeat(Math.max(0, listes.length - 1))}${l?.ordonnee === true ? `${l.n}.` : '-'} `;
      } else finir();
    } else if (b === 'table' && !fin) {
      finir();
      lignes.push('');
    } else if (b === 'table' && fin) lignes.push('');
    else if (b === 'tr' && !fin) cellules = [];
    else if (b === 'tr' && fin && cellules !== null) {
      lignes.push(`| ${cellules.map((c) => c.trim()).join(' | ')} |`);
      cellules = null;
    } else if ((b === 'td' || b === 'th') && !fin && cellules !== null) cellules.push('');
    else if (b === 'br') {
      if (cellules !== null) cellules[cellules.length - 1] += ' ';
      else finir();
    }
  }
  finir();
  return nettoyer(lignes.join('\n'));
}

/** Une image trop grande pour le modèle (bord > 1024 px), réduite en JPEG ; sinon telle quelle. */
async function imagePourLeModele(octets: Uint8Array): Promise<string> {
  const d = dimensions(octets);
  if (d !== null && Math.max(d.largeur, d.hauteur) <= COTE_MAX && d.type !== 'gif') return Buffer.from(octets).toString('base64');
  const { createCanvas, loadImage } = await import('@napi-rs/canvas');
  const image = await loadImage(Buffer.from(octets));
  const echelle = Math.min(1, COTE_MAX / Math.max(image.width, image.height));
  const toile = createCanvas(Math.max(1, Math.round(image.width * echelle)), Math.max(1, Math.round(image.height * echelle)));
  const ctx = toile.getContext('2d');
  ctx.fillStyle = '#ffffff'; // un PNG transparent devient noir en JPEG sans fond
  ctx.fillRect(0, 0, toile.width, toile.height);
  ctx.drawImage(image, 0, 0, toile.width, toile.height);
  return (await toile.encode('jpeg', 90)).toString('base64');
}

const visibles = (t: string) => t.replace(/\s/g, '').length;
const arrete = (signal?: AbortSignal) => signal?.aborted === true;
const ARRETEE = 'Lecture arrêtée.';

async function lirePdf(octets: Uint8Array, lireImage: LireImageTexte, signal?: AbortSignal): Promise<{ pages: PageLue[]; avertissements: string[] } | { erreur: string }> {
  let pdf: Awaited<ReturnType<typeof getDocumentProxy>>;
  try {
    // pdf.js « détache » le tampon qu'on lui donne : on lui en passe une copie.
    pdf = await getDocumentProxy(new Uint8Array(octets));
  } catch (e) {
    const nom = e instanceof Error ? e.name : '';
    if (nom === 'PasswordException') return { erreur: 'Ce PDF est protégé par un mot de passe : enregistre-le sans protection, puis dépose-le de nouveau.' };
    return { erreur: 'Ce PDF est illisible (fichier abîmé ou incomplet).' };
  }
  const avertissements: string[] = [];
  const total = Math.min(pdf.numPages, PAGES_MAX);
  if (pdf.numPages > PAGES_MAX) avertissements.push(`Le PDF a ${pdf.numPages} pages : seules les ${PAGES_MAX} premières sont lues.`);
  const { text } = await extractText(pdf, { mergePages: false });
  const { pages: inspections } = await inspectPages(pdf);
  const pages: PageLue[] = [];
  const vides: number[] = [];
  const nonLues: number[] = [];
  let scans = 0;
  for (let numero = 1; numero <= total; numero++) {
    const debut = performance.now();
    const texte = nettoyer(text[numero - 1] ?? '');
    if (visibles(texte) >= TEXTE_MIN_PAGE) {
      pages.push({ numero, texte, lecture: 'texte', dureeMs: 0 });
      continue;
    }
    if ((inspections[numero - 1]?.imageCount ?? 0) === 0) {
      vides.push(numero);
      continue;
    }
    if (scans >= PAGES_SCAN_MAX) {
      nonLues.push(numero);
      continue;
    }
    if (arrete(signal)) return { erreur: ARRETEE };
    // Un scan : la page rendue en image (1024 px au plus grand côté), lue par le modèle.
    const page = await pdf.getPage(numero);
    const { width, height } = page.getViewport({ scale: 1 });
    const image = await renderPageAsImage(pdf, numero, { canvasImport: () => import('@napi-rs/canvas'), scale: COTE_MAX / Math.max(width, height) });
    const lu = nettoyer(await lireImage(Buffer.from(image).toString('base64')));
    scans++;
    pages.push({ numero, texte: lu, lecture: 'modele', dureeMs: Math.round(performance.now() - debut) });
  }
  if (vides.length > 0) avertissements.push(`Page(s) sans texte ni image, ignorée(s) : ${vides.join(', ')}.`);
  if (nonLues.length > 0) avertissements.push(`Page(s) scannée(s) non lue(s) (${PAGES_SCAN_MAX} au plus, environ une minute chacune) : ${nonLues.join(', ')}.`);
  return { pages, avertissements };
}

/** Lire le cahier des charges déposé. Ne lève pas pour un mauvais fichier : rend une erreur en français. */
export async function lireCahier(fichier: { readonly nom: string; readonly octets: Uint8Array }, lireImage: LireImageTexte, signal?: AbortSignal): Promise<LectureCahier> {
  const debut = performance.now();
  const { octets } = fichier;
  if (octets.length === 0) return { succes: false, erreur: 'Le fichier est vide.' };
  if (octets.length > TAILLE_MAX_CAHIER) return { succes: false, erreur: `Fichier trop lourd : ${(octets.length / 1024 / 1024).toFixed(1)} Mo (15 Mo au plus).` };
  const sorte = sorteDe(octets);
  let pages: PageLue[];
  let avertissements: string[] = [];
  switch (sorte) {
    case 'pdf': {
      const r = await lirePdf(octets, lireImage, signal);
      if ('erreur' in r) return { succes: false, erreur: r.erreur };
      ({ pages, avertissements } = r);
      break;
    }
    case 'zip': {
      let html: string;
      try {
        // Les images du document Word ne sont pas lues (seulement son texte) : on ne les décode pas.
        html = (await mammoth.convertToHtml({ buffer: Buffer.from(octets) }, { convertImage: mammoth.images.imgElement(async () => ({ src: '' })) })).value;
      } catch {
        return { succes: false, erreur: 'Ce fichier compressé n’est pas un document Word (.docx). Un document OpenDocument (.odt) : enregistre-le en .docx ou en PDF.' };
      }
      pages = [{ numero: 1, texte: htmlEnTexte(html), lecture: 'texte', dureeMs: 0 }];
      break;
    }
    case 'doc':
      return { succes: false, erreur: 'Ancien format Word (.doc) : enregistre-le en .docx ou en PDF, puis dépose-le de nouveau.' };
    case 'image': {
      const t = performance.now();
      const lu = nettoyer(await lireImage(await imagePourLeModele(octets)));
      pages = [{ numero: 1, texte: lu, lecture: 'modele', dureeMs: Math.round(performance.now() - t) }];
      break;
    }
    case 'texte':
      pages = [{ numero: 1, texte: nettoyer(new TextDecoder().decode(octets)), lecture: 'texte', dureeMs: 0 }];
      break;
    default:
      return { succes: false, erreur: 'Format non reconnu : PDF, Word (.docx), texte (.txt, .md) ou image (PNG, JPEG, WebP).' };
  }
  const texte = pages.map((p) => p.texte).filter((t) => t !== '').join('\n\n');
  if (visibles(texte) === 0) return { succes: false, erreur: 'Aucun texte trouvé dans ce fichier.' };
  if (texte.length > CARACTERES_MAX_CAHIER) {
    return { succes: false, erreur: `Cahier trop long : ${texte.length.toLocaleString('fr-FR')} caractères (${CARACTERES_MAX_CAHIER.toLocaleString('fr-FR')} au plus). Dépose seulement les parties utiles.` };
  }
  return {
    succes: true,
    cahier: { nom: fichier.nom, sorte: sorte === 'zip' ? 'word' : sorte, pages, texte, caracteres: texte.length, jetons: jetonsEstimes(texte), avertissements, dureeMs: Math.round(performance.now() - debut) },
  };
}

// --- Découper un texte trop long pour le contexte du modèle -----------------------------------

export type Partie = { readonly numero: number; readonly titres: readonly string[]; readonly texte: string };

/** Un titre : « # … » (Markdown, Word), ou une ligne courte numérotée « 2. Objectifs », « 3.1 Accueil ». */
export const estTitre = (ligne: string): boolean =>
  /^#{1,6} \S/.test(ligne) || (ligne.length <= 70 && /^(\d+(\.\d+)*\.?|[IVX]+\.|[A-Z]\.|Annexe\s+\w+)\s+\S/i.test(ligne) && !/[.:;,]$/.test(ligne) && !/\s:\s/.test(ligne));

/**
 * Le texte en parties d'au plus `jetonsMax` jetons (estimés), coupées entre deux paragraphes, et
 * de préférence AVANT un titre : une partie commence par sa section quand c'est possible. Un
 * paragraphe trop long est coupé entre deux lignes, puis entre deux phrases, puis n'importe où.
 * Chaque partie garde ses titres : ils font le sommaire que lit le modèle.
 */
export function decouper(texte: string, jetonsMax: number): Partie[] {
  const max = jetonsMax * CARACTERES_PAR_JETON;
  /** Des bouts mis bout à bout tant qu'ils tiennent dans `max`. */
  const emballer = (bouts: readonly string[]): string[] => {
    const r: string[] = [];
    let courant = '';
    for (const b of bouts) {
      if (courant !== '' && courant.length + b.length > max) {
        r.push(courant);
        courant = '';
      }
      courant += b;
    }
    return courant === '' ? r : [...r, courant];
  };
  /** Un bloc trop long : coupé entre deux lignes, puis entre deux phrases, puis n'importe où. */
  const couper = (bloc: string, niveaux: readonly RegExp[] = [/(?<=\n)/, /(?<=[.!?…»]\s)/]): string[] => {
    if (bloc.length <= max) return [bloc];
    const [separateur, ...reste] = niveaux;
    if (separateur === undefined) return bloc.match(new RegExp(`[\\s\\S]{1,${max}}`, 'g')) ?? [bloc];
    return emballer(bloc.split(separateur)).flatMap((x) => couper(x, reste));
  };
  // Les blocs : paragraphes ; une ligne de titre commence toujours un nouveau bloc.
  const blocs: string[] = [];
  for (const paragraphe of nettoyer(texte).split(/\n\s*\n/)) {
    let courant: string[] = [];
    for (const ligne of paragraphe.split('\n')) {
      if (estTitre(ligne.trim()) && courant.length > 0) {
        blocs.push(courant.join('\n'));
        courant = [];
      }
      courant.push(ligne);
    }
    if (courant.length > 0) blocs.push(courant.join('\n'));
  }
  // Un bloc qui n'est QU'UN titre est collé au bloc suivant : un titre ne finit jamais une partie
  // (essai réel : « Annexe A » restait en fin de partie 1, son tableau ouvrait la partie 2, et le
  // sommaire envoyait le modèle lire la mauvaise partie).
  const colles: string[] = [];
  let enAttente = '';
  for (const b of blocs) {
    const seulementTitres = b.split('\n').every((l) => estTitre(l.trim()));
    if (seulementTitres) enAttente += `${b}\n\n`;
    else {
      colles.push(`${enAttente}${b}`);
      enAttente = '';
    }
  }
  if (enAttente !== '') colles.push(enAttente.trim());
  const morceaux = colles.flatMap((b) => couper(b).map((m) => m.trim())).filter((m) => m !== '');
  const parties: string[][] = [];
  let courante: string[] = [];
  let taille = 0;
  for (const m of morceaux) {
    const titre = estTitre(m.split('\n')[0]?.trim() ?? '');
    // Nouvelle partie : plus de place, ou un titre alors que la partie est déjà à moitié pleine.
    if (courante.length > 0 && (taille + m.length + 2 > max || (titre && taille > max / 2))) {
      parties.push(courante);
      courante = [];
      taille = 0;
    }
    courante.push(m);
    taille += m.length + 2;
  }
  if (courante.length > 0) parties.push(courante);
  return parties.map((p, i) => ({
    numero: i + 1,
    titres: p.flatMap((m) => m.split('\n').filter((l) => estTitre(l.trim()))).map((l) => l.replace(/^#+\s*/, '').trim()),
    texte: p.join('\n\n'),
  }));
}
