// Phase 24, étape 1 : un VRAI fil de conversation, envoyé à POST /conversation (vrai modèle, vrai
// Ollama, vraie boucle de /agent). Chaque message s'appuie sur les précédents.
//   pnpm essai:conversation        (PAUSE=15 TEMP_MAX=80 par défaut : la machine chauffe)
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { Ollama } from 'ollama';
import { depuisImbrique } from '@plateforme/format-imbrique';
import type { DocumentImbrique, NoeudImbrique } from '@plateforme/format-imbrique';
import { Catalogue, PALETTE_PAR_DEFAUT, composantsDeBase, proprieteDeTheme } from '@plateforme/noyau';
import { creerApp } from './app';
import { lireConfig } from './config';
import { planDocument } from './conversation';
import type { ResultatConversation } from './conversation';
import { Modele } from './modele';

// Chaque adresse appelée est relevée (critère O5).
const adresses = new Map<string, number>();
const fetchOrigine = globalThis.fetch;
globalThis.fetch = (entree: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) => {
  const url = new URL(typeof entree === 'string' ? entree : entree instanceof URL ? entree.href : entree.url);
  adresses.set(`${url.origin}${url.pathname}`, (adresses.get(`${url.origin}${url.pathname}`) ?? 0) + 1);
  return fetchOrigine(entree, init);
};

const config = lireConfig();
const catalogue = new Catalogue(composantsDeBase);
const app = creerApp(config, new Modele(new Ollama({ host: config.ollama }), config.modele, config.numCtx));
const PAUSE = Number(process.env['PAUSE'] ?? 15);
// Chaque document rendu est gardé (avec le plan et la réponse), pour expliquer un échec après coup.
const deux = (n: number) => String(n).padStart(2, '0');
const maintenant = new Date();
const DOSSIER = `eval/resultats-conversation/${maintenant.getFullYear()}-${deux(maintenant.getMonth() + 1)}-${deux(maintenant.getDate())}-${deux(maintenant.getHours())}h${deux(maintenant.getMinutes())}`;
mkdirSync(DOSSIER, { recursive: true });
let numero = 0;
const TEMP_MAX = Number(process.env['TEMP_MAX'] ?? 80);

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
}

const noeuds = (n: NoeudImbrique): NoeudImbrique[] => [n, ...(n.enfants ?? []).flatMap(noeuds)];
const tous = (d: DocumentImbrique) => noeuds(d.racine);
const trouver = (d: DocumentImbrique, composant: string) => tous(d).filter((n) => n.composant === composant);
/**
 * La couleur AFFICHÉE du bouton « Commander », en #rrggbb : absente = « primaire » (défaut du
 * catalogue) ; un nom de la palette se lit dans le thème de l'Application, sinon la palette par défaut.
 */
const couleurBouton = (d: DocumentImbrique): string => {
  const c = String(trouver(d, 'Bouton').find((n) => /Commander/.test(String(n.proprietes['libelle'])))?.proprietes['couleur'] ?? 'primaire');
  if (c.startsWith('#')) return c.toLowerCase();
  const theme = d.racine.proprietes?.[proprieteDeTheme(c)];
  return String(typeof theme === 'string' ? theme : ((PALETTE_PAR_DEFAUT as Record<string, string>)[c] ?? c)).toLowerCase();
};
/** Seul le bouton « Commander » a changé (pas le thème, pas un autre élément). */
const seulLeBouton = (r: ResultatConversation | null) =>
  r !== null && r.actions.length > 0 && r.actions.every((a) => a.changements.length > 0 && a.changements.every((c) => c.startsWith('Bouton « Commander »')));
const rvb = (c: string): [number, number, number] | null => {
  const h = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(c);
  return h === null ? null : ([h[1], h[2], h[3]].map((x) => Number.parseInt(String(x), 16)) as [number, number, number]);
};
/** Vert : le nom (vert, succes) ou un hexadécimal où le vert domine nettement. */
const estVert = (c: string) => {
  if (/vert|succes|green/i.test(c)) return true;
  const v = rvb(c);
  return v !== null && v[1] >= 120 && v[1] - v[0] >= 40 && v[1] - v[2] >= 20;
};
const estRouge = (c: string) => {
  if (/rouge|danger|red/i.test(c)) return true;
  const h = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(c);
  if (h === null) return false;
  const [r, g, b] = [h[1], h[2], h[3]].map((x) => Number.parseInt(String(x), 16)) as [number, number, number];
  return r >= 150 && r - g >= 60 && r - b >= 60;
};

let document: DocumentImbrique = {
  format: 'pivot-imbrique',
  versionMetamodele: 3,
  racine: { composant: 'Application', proprietes: { nom: 'Wax Awa' }, enfants: [{ composant: 'Page', proprietes: { titre: 'Accueil', chemin: '/' }, enfants: [] }] },
};
let fil: string | undefined;
let bilan = 0;
let total = 0;
const verifier = (ok: boolean, quoi: string) => {
  total++;
  if (ok) bilan++;
  console.log(`${ok ? '✅' : '❌'} ${quoi}`);
};

async function dire(message: string): Promise<ResultatConversation | null> {
  console.log(`\n» ${message}`);
  const debut = performance.now();
  const r = await app.request('/conversation', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...(fil === undefined ? {} : { fil }), message, document }) });
  const corps = (await r.json()) as ResultatConversation | { succes: false; erreurs: string[] };
  if (r.status !== 200 || !corps.succes) {
    console.log(`   HTTP ${r.status} : ${JSON.stringify(corps)}`);
    return null;
  }
  fil = corps.fil;
  for (const a of corps.actions) console.log(`   outil ${a.outil} ${a.succes ? '✓' : '✗'} « ${a.instruction} » (${a.tours} tour(s), ${Math.round(a.dureeMs / 1000)} s)${a.succes ? '' : ` : ${a.erreurs.join(' ; ')}`}`);
  console.log(`   ← ${corps.reponse.replace(/\s+/g, ' ')}  (${Math.round((performance.now() - debut) / 1000)} s)`);
  verifier(depuisImbrique(corps.document, catalogue).succes, 'le document rendu est valide pour le noyau');
  document = corps.document;
  numero++;
  writeFileSync(`${DOSSIER}/${deux(numero)}.json`, `${JSON.stringify({ message, reponse: corps.reponse, actions: corps.actions, document: corps.document }, null, 2)}\n`);
  console.log(planDocument(document).split('\n').map((l) => `   │ ${l}`).join('\n'));
  return corps;
}

const r1 = await dire('Crée la page d’accueil de ma boutique de pagnes « Wax Awa » : un titre, une phrase de présentation et un bouton « Commander ».');
verifier(r1?.modifie === true, 'modifié');
verifier(trouver(document, 'Titre').some((n) => /Wax Awa/.test(String(n.proprietes['contenu']))), 'un Titre « … Wax Awa … »');
verifier(trouver(document, 'Bouton').some((n) => /Commander/.test(String(n.proprietes['libelle']))), 'un Bouton « Commander »');
await garde();

const r2 = await dire('Ajoute sous la phrase un champ pour le numéro de téléphone.');
verifier(r2?.modifie === true, 'modifié');
verifier(trouver(document, 'ChampTexte').length >= 1, 'un champ de saisie');
verifier(!tous(document).some((n) => Object.values(n.proprietes ?? {}).some((v) => typeof v === 'string' && /\d{2}[ .]?\d{2}[ .]?\d{2}[ .]?\d{2}/.test(v))), 'aucun numéro de téléphone inventé');
verifier(trouver(document, 'Titre').some((n) => /Wax Awa/.test(String(n.proprietes['contenu']))) && trouver(document, 'Bouton').some((n) => /Commander/.test(String(n.proprietes['libelle']))), 'le titre et le bouton du 1er message sont toujours là');
const couleurAvant = couleurBouton(document);
await garde();

const r3 = await dire('Mets le bouton en vert.');
const couleurVert = couleurBouton(document);
verifier(r3?.modifie === true, 'modifié');
console.log(`   couleur du bouton : ${couleurAvant} → ${couleurVert}`);
verifier(couleurVert !== couleurAvant && estVert(couleurVert), 'le bouton « Commander » est vert (à l’écran)');
verifier(seulLeBouton(r3), 'seul le bouton a changé (pas le thème de l’application)');
await garde();

const r3b = await dire('Non, plutôt en rouge.');
const couleurRouge = couleurBouton(document);
verifier(r3b?.modifie === true, 'modifié');
console.log(`   couleur du bouton : ${couleurVert} → ${couleurRouge}`);
verifier(couleurRouge !== couleurVert && estRouge(couleurRouge), '« plutôt en rouge » : le BOUTON (dont on parlait) est rouge (à l’écran)');
verifier(seulLeBouton(r3b), 'seul le bouton a changé');
await garde();

const avantQuestion = JSON.stringify(document);
const r4 = await dire('Combien d’éléments y a-t-il sur la page, et quel est le texte du bouton ?');
verifier(r4?.modifie === false && JSON.stringify(document) === avantQuestion, 'une question ne modifie rien');
verifier(/Commander/.test(r4?.reponse ?? ''), 'la réponse cite le texte du bouton (« Commander »)');
const MISE_EN_PAGE = new Set(['Application', 'Page', 'Conteneur', 'Section', 'Grille', 'ZoneLibre', 'Espace']);
const attendu = tous(document).filter((n) => !MISE_EN_PAGE.has(n.composant)).length;
const enLettres = ['zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf'][attendu] ?? '';
verifier(new RegExp(`\\b(${attendu}|${enLettres})\\b`, 'i').test(r4?.reponse ?? ''), `la réponse compte bien ${attendu} éléments`);
await garde();

const r5 = await dire('Annule ce dernier changement de couleur.');
const couleurFin = couleurBouton(document);
verifier(r5?.modifie === true, 'modifié');
console.log(`   couleur du bouton : ${couleurRouge} → ${couleurFin} (avant le rouge : ${couleurVert})`);
verifier(couleurFin === couleurVert, '« annule ce dernier changement » : le bouton est revenu au vert (il fallait se souvenir du 3e message)');
verifier(seulLeBouton(r5), 'seul le bouton a changé');
verifier(trouver(document, 'Titre').length >= 1 && trouver(document, 'Bouton').length >= 1 && trouver(document, 'Page').length === 1, 'le reste de la page est intact (titre, bouton, une seule page)');

console.log(`\nAdresses appelées :`);
for (const [a, n] of adresses) console.log(`   ${a} × ${n}`);
const externes = [...adresses.keys()].filter((a) => !a.startsWith(new URL(config.ollama).origin));
verifier(externes.length === 0, `aucune adresse hors d’Ollama${externes.length > 0 ? ` : ${externes.join(', ')}` : ''}`);
console.log(`\n${bilan}/${total} vérifications · fil ${fil ?? '—'}`);
console.log(`Documents gardés dans ${DOSSIER}`);
