// Phase 24, étape 4 : recette « cahier des charges → plan → application de plusieurs pages » dans
// un vrai Chrome, avec le VRAI modèle (Ollama), le vrai serveur (comptes, enregistrement) et le vrai
// service IA (fils dans PostgreSQL).
//
// Prérequis (comme recette:cahier), sur une base d'ESSAI vide :
//   - le serveur      : PORT=4401 PIVOT_PG_URL=…/pivot_essai pnpm --filter @plateforme/serveur start
//   - le service IA   : PORT=4301 PIVOT_PG_URL=…/pivot_essai pnpm --filter @plateforme/service-ia start
//   pnpm recette:construction
// La construction dure une dizaine de minutes (une page après l'autre, garde thermique comprise).
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { preview } from 'vite';
import { chromium } from 'playwright-core';

const CHROME = process.env.CHROME ?? '/usr/bin/google-chrome';
process.env.PIVOT_SERVEUR ??= 'http://127.0.0.1:4401';
process.env.PIVOT_SERVICE_IA ??= 'http://127.0.0.1:4301';
const CAPTURES = resolve(import.meta.dirname, '../../../docs/24-phase-24-conversation-et-cahier-des-charges/captures');
const CAHIER = resolve(import.meta.dirname, '../../service-ia/test/cahiers/wax-awa.pdf');
mkdirSync(CAPTURES, { recursive: true });
const PLAN_MAX_MS = 6 * 60_000;
const CONSTRUCTION_MAX_MS = 25 * 60_000;

function temperature() {
  try {
    return Number(execFileSync('nvidia-smi', ['--query-gpu=temperature.gpu', '--format=csv,noheader'], { encoding: 'utf8' }).trim());
  } catch {
    return null;
  }
}
async function garde() {
  for (let t = temperature(); t !== null && t > 80; t = temperature()) {
    console.log(`   GPU ${t} °C : pause 30 s`);
    await new Promise((r) => setTimeout(r, 30_000));
  }
  console.log(`   (GPU ${temperature() ?? '?'} °C)`);
}

const serveur = await preview({ preview: { port: 4173, strictPort: true }, logLevel: 'silent' });
const url = serveur.resolvedUrls.local[0];
const navigateur = await chromium.launch({ executablePath: CHROME, headless: true });
const contexte = await navigateur.newContext({ viewport: { width: 1440, height: 900 } });
const page = await contexte.newPage();
const erreursConsole = [];
page.on('console', (m) => m.type() === 'error' && !/status of (401|404|503)/.test(m.text()) && erreursConsole.push(m.text()));
page.on('pageerror', (e) => erreursConsole.push(e.message));

const resultats = [];
async function scenario(nom, fn) {
  const debut = performance.now();
  try {
    await fn();
    resultats.push(['✅', `${nom} (${Math.round((performance.now() - debut) / 1000)} s)`]);
  } catch (e) {
    resultats.push(['❌', `${nom} — ${e.message.split('\n')[0]}`]);
    await page.screenshot({ path: `${CAPTURES}/echec-construction-${nom.slice(0, 2).replace('.', '')}.png` }).catch(() => {});
  }
  console.log(resultats.at(-1).join(' '));
}
function verifier(condition, message) {
  if (!condition) throw new Error(message);
}
const capture = (nom) => page.screenshot({ path: `${CAPTURES}/${nom}.png` });
const lire = (chemin) => page.evaluate(async (c) => (await fetch(c)).json(), chemin);
const panneau = page.locator('.panneau-conversation');
const messages = panneau.getByRole('list', { name: 'Messages de la conversation' });
const noeuds = (n) => [n, ...(n.enfants ?? []).flatMap(noeuds)];
let idApp;

/** L'application lue sur le SERVEUR, une fois l'enregistrement automatique fait. */
async function enregistree(versionMin) {
  for (let i = 0; i < 200; i++) {
    const a = (await lire(`/api/applications/${idApp}`)).application;
    if (a.version >= versionMin && (await page.getByRole('status').first().textContent()) === 'Enregistré') return a;
    await page.waitForTimeout(100);
  }
  throw new Error(`version ${versionMin} jamais enregistrée`);
}
const pagesDe = (a) => (a.document.racine.enfants ?? []).filter((n) => n.composant === 'Page');

/** Envoie un message, attend la réponse ; rend son texte et les lignes de ses outils. */
async function dire(message, max, pendant = async () => {}) {
  await garde();
  const avant = await messages.locator('li.message.assistant:not(.attente)').count().catch(() => 0);
  await panneau.getByLabel('Message à l’assistant').fill(message);
  const debut = performance.now();
  await panneau.getByRole('button', { name: 'Envoyer' }).click();
  await pendant();
  const reponse = panneau.locator('li.message.assistant:not(.attente)').nth(avant);
  await reponse.or(panneau.getByRole('alert')).first().waitFor({ timeout: max });
  const alerte = await panneau.getByRole('alert').isVisible();
  verifier(!alerte, `erreur : ${alerte ? await panneau.getByRole('alert').textContent() : ''}`);
  const texte = ((await reponse.locator('p').first().textContent()) ?? '').replace(/\s+/g, ' ');
  const outils = (await reponse.locator('li').allTextContents()).map((t) => t.replace(/\s+/g, ' ').trim());
  console.log(`   « ${message} » → ${Math.round((performance.now() - debut) / 1000)} s\n   ← ${texte}\n   ${outils.join('\n   ')}`);
  return { texte, outils };
}

let versionAvant;
let pagesAvant;

await scenario('1. Créer un compte et une application', async () => {
  await page.goto(url);
  await page.getByRole('button', { name: 'Pas encore de compte ? En créer un' }).click();
  await page.getByLabel('Courriel').fill('awa.construction@essai.sn');
  await page.getByLabel('Nom').fill('Awa');
  await page.getByLabel('Mot de passe').fill('Mot-de-passe-2026');
  await page.getByRole('button', { name: 'Créer mon compte' }).click();
  await page.getByLabel('Nouvelle application').fill('Wax Awa');
  await page.getByRole('button', { name: 'Créer' }).click();
  await page.getByRole('heading', { name: 'Wax Awa', exact: true }).waitFor();
  idApp = new URL(page.url()).hash.replace('#/app/', '');
});

await scenario('2. Joindre le cahier, demander le PLAN : il est montré ; l’application ne change pas', async () => {
  const a = await enregistree(0);
  versionAvant = a.version;
  pagesAvant = pagesDe(a).length;
  await panneau.getByLabel('Fichier du cahier des charges').setInputFiles(CAHIER);
  await panneau.getByLabel('Cahier des charges joint').waitFor({ timeout: 60_000 });
  const r = await dire('Propose-moi le plan de l’application d’après ce cahier des charges.', PLAN_MAX_MS);
  verifier(
    r.outils.some((o) => o.startsWith('✓ Plan')),
    `pas de plan : ${r.outils.join(' | ')}`,
  );
  const cites = ['Accueil', 'Catalogue', 'Commande', 'Contact'].filter((p) => r.texte.includes(p));
  verifier(cites.length === 4, `pages citées dans la réponse : ${cites.join(', ')}`);
  const apres = (await lire(`/api/applications/${idApp}`)).application.version;
  verifier(apres === versionAvant, `l’application a changé (version ${versionAvant} → ${apres})`);
  await capture('06-construction-plan');
});

await scenario('3. « C’est bon, construis-la. » : la progression s’affiche ; 4 pages arrivent et sont ENREGISTRÉES', async () => {
  const vues = new Set();
  let suivi;
  const r = await dire('C’est bon, construis-la.', CONSTRUCTION_MAX_MS, async () => {
    // Pendant l'attente, l'éditeur demande toutes les 3 s où en est la construction.
    const statut = panneau.getByText(/construction : page \d+ sur \d+/);
    await statut.waitFor({ timeout: PLAN_MAX_MS });
    vues.add(((await statut.textContent()) ?? '').match(/page \d+ sur \d+/)?.[0]);
    // VISIBLE en entier dans la liste, pas seulement dans le DOM (voir recette:progression).
    const dedans = await statut.evaluate((e) => {
      const r = e.getBoundingClientRect();
      const l = e.closest('ol').getBoundingClientRect();
      return r.top >= l.top - 0.5 && r.bottom <= l.bottom + 0.5;
    });
    verifier(dedans, 'la ligne de progression est coupée en bas de la liste');
    await capture('07-construction-progression');
    suivi = setInterval(async () => {
      const t = await statut.textContent({ timeout: 500 }).catch(() => null);
      const m = t?.match(/page \d+ sur \d+/)?.[0];
      if (m !== undefined) vues.add(m);
    }, 1000);
  });
  clearInterval(suivi);
  console.log(`   progression vue : ${[...vues].join(', ')}`);
  verifier(vues.size >= 2, `progression vue une seule fois : ${[...vues].join(', ')}`);
  verifier(
    r.outils.some((o) => o.startsWith('✓ Construction')),
    `construction non faite : ${r.outils.join(' | ')}`,
  );
  verifier((await panneau.getByText(/construction : page/).count()) === 0, 'la progression reste affichée');
  const a = await enregistree(versionAvant + 1);
  const pages = pagesDe(a);
  console.log(`   enregistrée (version ${a.version}) : ${pages.map((p) => `${p.proprietes.titre} (${p.proprietes.chemin}, ${noeuds(p).length - 1} nœuds)`).join(', ')}`);
  verifier(pages.length >= 4, `${pages.length} page(s) enregistrée(s)`);
  const ids = new Set(pages.map((p) => p.id));
  const liens = noeuds(a.document.racine).filter((n) => typeof n.proprietes.versPage === 'string');
  verifier(liens.length > 0 && liens.every((l) => ids.has(l.proprietes.versPage)), `liens : ${liens.map((l) => l.proprietes.versPage).join(', ')}`);
  // Le cahier : « Chaque pagne a … un bouton « Commander » » ; la page Commande est la seule à laquelle il peut mener.
  const commande = pages.find((p) => String(p.proprietes.chemin).includes('commande'));
  const commander = noeuds(a.document.racine).filter((n) => n.composant === 'Bouton' && /^commander$/i.test(String(n.proprietes.libelle ?? '')));
  verifier(commander.length > 0 && commander.every((b) => b.proprietes.versPage === commande?.id), `« Commander » : ${commander.map((b) => b.proprietes.versPage ?? '(aucune page)').join(', ')}`);
  const grille = pages.filter((p) => noeuds(p).some((n) => n.composant === 'Grille' && (n.enfants ?? []).some((e) => e.composant === 'Carte')));
  const egarees = grille.flatMap((p) => (p.enfants ?? []).filter((n) => n.composant === 'Carte'));
  verifier(egarees.length === 0, `${egarees.length} Carte(s) hors de la Grille`);
  const externes = noeuds(a.document.racine).filter((n) => n.composant === 'Image' && /^https?:/.test(String(n.proprietes.source)));
  verifier(externes.length === 0, `images à une adresse inventée : ${externes.map((n) => n.proprietes.source).join(', ')}`);
  versionAvant = a.version;
});

await scenario('4. Chaque page s’affiche dans l’éditeur (captures)', async () => {
  const onglets = page.getByRole('tablist', { name: 'Pages de l’application' }).getByRole('tab');
  const n = await onglets.count();
  verifier(n >= 4, `${n} onglet(s)`);
  for (let i = 0; i < n; i++) {
    await onglets.nth(i).click();
    const nom = ((await onglets.nth(i).textContent()) ?? '').split('/')[0].trim().toLowerCase().normalize('NFD').replace(/[^a-z]/g, '');
    await page.waitForTimeout(300);
    await capture(`08-construction-page-${i + 1}-${nom}`);
  }
});

await scenario('5. Ctrl+Z défait TOUTE la construction en une fois', async () => {
  await page.locator('.canevas').click({ position: { x: 5, y: 5 } });
  await page.keyboard.press('Control+z');
  const a = await enregistree(versionAvant + 1);
  verifier(pagesDe(a).length === pagesAvant, `${pagesDe(a).length} page(s) après Ctrl+Z (attendu ${pagesAvant})`);
});

await navigateur.close();
await serveur.close();
console.log('');
for (const [s, n] of resultats) console.log(`${s} ${n}`);
console.log(erreursConsole.length === 0 ? '✅ aucune erreur dans la console' : `❌ console :\n${erreursConsole.join('\n')}`);
console.log(`\n${resultats.filter(([s]) => s === '✅').length}/${resultats.length} scénarios`);
process.exit(resultats.every(([s]) => s === '✅') && erreursConsole.length === 0 ? 0 : 1);
