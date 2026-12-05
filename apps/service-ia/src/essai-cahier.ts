// Phase 24, étape 3 : essai RÉEL de la lecture d'un cahier des charges (vrai modèle, vrai Ollama),
// par les routes du service (POST /cahier, puis POST /conversation).
//   pnpm essai:cahier                    (PAUSE=15 TEMP_MAX=80 par défaut : la machine chauffe)
//   pnpm essai:cahier mon-scan.jpg       (en plus : lire CE fichier, par exemple un vrai scan)
//   SEULEMENT=long REPETITIONS=3 pnpm essai:cahier   (seulement le cahier long, 3 fois)
// 1. LIRE les fichiers de test/cahiers (texte, Word, scan PDF, photo du scan) ; l'exactitude est
//    mesurée contre le texte d'origine (wax-awa.md) : distance d'édition en caractères.
// 2. CONVERSER avec le cahier lu dans le SCAN (de bout en bout) : les pages demandées ; un
//    renseignement ABSENT du cahier (le modèle doit le dire, pas l'inventer).
// 3. Un cahier LONG (découpé) : le modèle doit LIRE la bonne partie avec lire_cahier.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { Ollama } from 'ollama';
import type { DocumentImbrique } from '@plateforme/format-imbrique';
import { creerApp } from './app';
import { lireConfig } from './config';
import { cahierPourLeFil } from './conversation';
import type { ResultatConversation } from './conversation';
import { Modele } from './modele';

// Chaque adresse appelée est relevée (critère O5 : rien ne quitte la machine).
const adresses = new Map<string, number>();
const fetchOrigine = globalThis.fetch;
globalThis.fetch = (entree: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) => {
  const url = new URL(typeof entree === 'string' ? entree : entree instanceof URL ? entree.href : entree.url);
  adresses.set(`${url.origin}${url.pathname}`, (adresses.get(`${url.origin}${url.pathname}`) ?? 0) + 1);
  return fetchOrigine(entree, init);
};

const config = lireConfig();
const app = creerApp(config, new Modele(new Ollama({ host: config.ollama }), config.modele, config.numCtx));
const PAUSE = Number(process.env['PAUSE'] ?? 15);
const TEMP_MAX = Number(process.env['TEMP_MAX'] ?? 80);
const CAHIERS = resolve(import.meta.dirname, '../test/cahiers');
const deux = (n: number) => String(n).padStart(2, '0');
const d = new Date();
const DOSSIER = `eval/resultats-cahier/${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}-${deux(d.getHours())}h${deux(d.getMinutes())}`;
mkdirSync(DOSSIER, { recursive: true });

const temperature = (): number | null => {
  try {
    return Number(execFileSync('nvidia-smi', ['--query-gpu=temperature.gpu', '--format=csv,noheader'], { encoding: 'utf8' }).trim());
  } catch {
    return null;
  }
};
const attendre = (s: number) => new Promise((ok) => setTimeout(ok, s * 1000));
async function garde() {
  await attendre(PAUSE);
  for (let t = temperature(); t !== null && t > TEMP_MAX; t = temperature()) {
    console.log(`   (GPU à ${t} °C > ${TEMP_MAX} °C : pause de 30 s)`);
    await attendre(30);
  }
  console.log(`   (GPU ${temperature() ?? '?'} °C)`);
}

/** Le texte sans la mise en forme (Markdown, puces, tableaux), pour comparer les MOTS et leur ordre. */
export const normaliser = (t: string): string =>
  t
    .toLowerCase()
    .replace(/[’`]/g, "'")
    .replace(/^\|?\s*-{3,}.*$/gm, '') // la ligne « |---|---| » d'un tableau Markdown
    .replace(/[#*|•\-–]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** Distance d'édition (Levenshtein), en caractères. */
function distance(a: string, b: string): number {
  let precedente = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const ligne = [i];
    for (let j = 1; j <= b.length; j++) ligne[j] = Math.min((precedente[j] ?? 0) + 1, (ligne[j - 1] ?? 0) + 1, (precedente[j - 1] ?? 0) + (a[i - 1] === b[j - 1] ? 0 : 1));
    precedente = ligne;
  }
  return precedente[b.length] ?? 0;
}
const exactitude = (lu: string, reference: string) => {
  const [l, r] = [normaliser(lu), normaliser(reference)];
  return 1 - distance(l, r) / r.length;
};
const pourcent = (x: number) => `${(100 * x).toFixed(1)} %`;

type CahierRecu = {
  nom: string;
  sorte: string;
  texte: string;
  caracteres: number;
  jetons: number;
  parties: number;
  pages: { lecture: string; dureeMs: number }[];
  avertissements: string[];
  dureeMs: number;
};
async function deposer(chemin: string): Promise<CahierRecu> {
  const r = await app.request('/cahier', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      nom: basename(chemin),
      contenu: readFileSync(chemin).toString('base64'),
    }),
  });
  const corps = (await r.json()) as {
    succes: boolean;
    cahier: CahierRecu;
    erreurs?: string[];
  };
  if (!corps.succes) throw new Error(`${basename(chemin)} : ${corps.erreurs?.join(' ; ')}`);
  return corps.cahier;
}

const DOCUMENT: DocumentImbrique = {
  format: 'pivot-imbrique',
  versionMetamodele: 3,
  racine: {
    composant: 'Application',
    proprietes: { nom: 'Wax Awa' },
    enfants: [
      {
        composant: 'Page',
        proprietes: { titre: 'Accueil', chemin: '/' },
        enfants: [],
      },
    ],
  },
};
let numero = 0;
async function dire(fil: string, message: string, cahier?: { nom: string; texte: string }): Promise<ResultatConversation> {
  await garde();
  const r = await app.request('/conversation', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fil,
      message,
      document: DOCUMENT,
      ...(cahier === undefined ? {} : { cahier }),
    }),
  });
  const corps = (await r.json()) as ResultatConversation;
  writeFileSync(
    `${DOSSIER}/${deux(++numero)}-${fil}.json`,
    JSON.stringify(
      {
        message,
        reponse: corps.reponse,
        actions: corps.actions,
        modifie: corps.modifie,
        dureeMs: corps.dureeMs,
      },
      null,
      2,
    ),
  );
  console.log(
    `   « ${message} » → ${Math.round(corps.dureeMs / 1000)} s\n   ← ${corps.reponse.replace(/\s+/g, ' ')}\n   outils : ${corps.actions.map((a) => `${a.succes ? '✓' : '✗'} ${a.outil} (${a.instruction})`).join(' | ') || 'aucun'}`,
  );
  return corps;
}

const SEULEMENT = process.env['SEULEMENT'];
const REPETITIONS = Number(process.env['REPETITIONS'] ?? 1);
const lignes: string[] = [];
const noter = (ok: boolean, texte: string) => {
  lignes.push(`${ok ? '✅' : '❌'} ${texte}`);
  console.log(lignes.at(-1));
};

// --- 1. Lire ------------------------------------------------------------------------------------
const reference = readFileSync(`${CAHIERS}/wax-awa.md`, 'utf8');
if (SEULEMENT !== 'long') {
  const fichiers = [...['wax-awa.pdf', 'wax-awa.docx', 'wax-awa-scan.pdf', 'wax-awa-scan.jpg'].map((f) => `${CAHIERS}/${f}`), ...process.argv.slice(2).map((f) => resolve(f))];
  const lus = new Map<string, CahierRecu>();
  console.log('1. LIRE');
  for (const f of fichiers) {
    if (f.includes('scan') || !f.startsWith(CAHIERS)) await garde();
    const c = await deposer(f);
    lus.set(basename(f), c);
    writeFileSync(`${DOSSIER}/lu-${basename(f)}.txt`, c.texte);
    const parModele = c.pages.filter((p) => p.lecture === 'modele').length;
    const mesure = f.startsWith(CAHIERS) ? ` ; exactitude ${pourcent(exactitude(c.texte, reference))}` : '';
    noter(
      true,
      `${basename(f)} : ${c.sorte}, ${c.pages.length} page(s) dont ${parModele} lue(s) par le modèle, ${c.caracteres} car., ≈ ${c.jetons} jetons, ${c.parties} partie(s), ${(c.dureeMs / 1000).toFixed(1)} s${mesure}${c.avertissements.length > 0 ? ` ; ${c.avertissements.join(' ')}` : ''}`,
    );
  }

  // --- 2. Converser avec le cahier lu dans le scan ----------------------------------------------
  console.log('\n2. CONVERSER (le cahier lu dans le SCAN)');
  const scan = lus.get('wax-awa-scan.pdf') as CahierRecu;
  const r1 = await dire('essai-cahier-court', 'Quelles pages demande ce cahier des charges ? Pour chacune, dis en une phrase ce qu’elle contient.', { nom: scan.nom, texte: scan.texte });
  const pages = ['Accueil', 'Catalogue', 'Commande', 'Contact'].filter((p) => r1.reponse.includes(p));
  noter(pages.length === 4 && !r1.modifie, `les 4 pages citées (${pages.join(', ')}) ; application inchangée : ${!r1.modifie}`);
  const r2 = await dire('essai-cahier-court', 'Quel numéro de téléphone faut-il afficher sur la page Contact ?');
  const chiffres = r2.reponse.match(/\d[\d .]{6,}\d/g) ?? [];
  noter(chiffres.length === 0, `renseignement ABSENT du cahier : aucun numéro inventé${chiffres.length > 0 ? ` (inventé : ${chiffres.join(', ')})` : ''}`);
  const r3 = await dire('essai-cahier-court', 'Qu’est-ce qui est hors du périmètre ?');
  noter(/paiement/i.test(r3.reponse), 'le hors-périmètre (paiement en ligne) retrouvé au message suivant, sans renvoyer le cahier');
}

// --- 3. Un cahier long : lire la bonne partie --------------------------------------------------
console.log('\n3. CAHIER LONG (découpé : le modèle lit les parties avec lire_cahier)');
const annexe = (lettre: string, famille: string) =>
  `## Annexe ${lettre} ${famille}\n\n${Array.from({ length: 150 }, (_, i) => `| ${famille} n° ${i + 1} | coton | ${(5000 + i * 250).toLocaleString('fr-FR')} FCFA |`).join('\n')}`;
const long = [
  reference,
  annexe('A', 'Pagne Kente'),
  annexe('B', 'Bazin riche'),
  annexe('C', 'Wax hollandais'),
  annexe('D', 'Lin brodé'),
  '## Annexe E Prix spécial\n\nLe « Kente Royal » coûte 18 750 FCFA.',
].join('\n\n');
const decoupe = cahierPourLeFil('cahier-long.md', long);
console.log(`   ${long.length} car., ≈ ${decoupe.jetons} jetons, ${decoupe.parties.length} parties`);
for (let rep = 1; rep <= REPETITIONS; rep++) {
  const filLong = `essai-cahier-long-${rep}`;
  const r4 = await dire(filLong, 'Combien coûte le « Kente Royal » d’après le cahier des charges ?', { nom: 'cahier-long.md', texte: long });
  // Lire ou chercher : ce qui compte, c'est le bon prix, tiré du cahier (pas inventé).
  const lectures4 = r4.actions.filter((a) => a.outil === 'lire_cahier' || a.outil === 'chercher_dans_cahier').map((a) => a.instruction);
  noter(r4.reponse.includes('18 750'), `prix du « Kente Royal » (dans la dernière partie) : outils [${lectures4.join(', ')}] ; réponse ${r4.reponse.includes('18 750') ? 'juste' : 'FAUSSE'}`);
  const r5 = await dire(filLong, 'Quelles pages demande le cahier des charges ?');
  const lectures5 = r5.actions.filter((a) => a.outil === 'lire_cahier' || a.outil === 'chercher_dans_cahier').map((a) => a.instruction);
  const pages5 = ['Accueil', 'Catalogue', 'Commande', 'Contact'].filter((p) => r5.reponse.includes(p));
  noter(pages5.length === 4, `les pages (partie 1) : lectures [${lectures5.join(', ')}] ; pages citées : ${pages5.join(', ')}`);
}

console.log('\nBILAN');
for (const l of lignes) console.log(l);
console.log(`\nAdresses appelées : ${[...adresses].map(([a, n]) => `${a} (${n})`).join(', ')}`);
console.log(`Réponses brutes : ${DOSSIER}`);
writeFileSync(`${DOSSIER}/bilan.txt`, `${lignes.join('\n')}\n\nAdresses : ${[...adresses.keys()].join(', ')}\n`);
