// Phase 24, étape 3 : recette « joindre un cahier des charges » dans un vrai Chrome, avec le VRAI
// modèle (Ollama), le vrai serveur (comptes) et le vrai service IA (lecture, fils dans PostgreSQL).
//
// Prérequis (comme recette:conversation), sur une base d'ESSAI vide :
//   - le serveur      : PORT=4401 PIVOT_PG_URL=…/pivot_essai pnpm --filter @plateforme/serveur start
//   - le service IA   : PORT=4301 PIVOT_PG_URL=…/pivot_essai pnpm --filter @plateforme/service-ia start
//   pnpm recette:cahier
// Le fichier déposé est le SCAN de test (un PDF sans texte) : il est lu par le modèle de vision.
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { preview } from 'vite';
import { chromium } from 'playwright-core';

const CHROME = process.env.CHROME ?? '/usr/bin/google-chrome';
process.env.PIVOT_SERVEUR ??= 'http://127.0.0.1:4401';
process.env.PIVOT_SERVICE_IA ??= 'http://127.0.0.1:4301';
const CAPTURES = resolve(import.meta.dirname, '../../../docs/24-phase-24-conversation-et-cahier-des-charges/captures');
const SCAN = resolve(import.meta.dirname, '../../service-ia/test/cahiers/wax-awa-scan.pdf');
mkdirSync(CAPTURES, { recursive: true });
const ATTENTE_MAX_MS = 6 * 60_000;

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
    await page.screenshot({ path: `${CAPTURES}/echec-cahier-${nom.slice(0, 2).replace('.', '')}.png` }).catch(() => {});
  }
  console.log(resultats.at(-1).join(' '));
}
function verifier(condition, message) {
  if (!condition) throw new Error(message);
}
const capture = (nom) => page.screenshot({ path: `${CAPTURES}/${nom}.png` });
const lire = (chemin) => page.evaluate(async (c) => (await fetch(c)).json(), chemin);
const panneau = page.locator('.panneau-conversation');
const piece = panneau.getByLabel('Cahier des charges joint');
let idApp;
let versionAvant;

await scenario('1. Créer un compte et une application', async () => {
  await page.goto(url);
  await page.getByRole('button', { name: 'Pas encore de compte ? En créer un' }).click();
  await page.getByLabel('Courriel').fill('awa.cahier@essai.sn');
  await page.getByLabel('Nom').fill('Awa');
  await page.getByLabel('Mot de passe').fill('Mot-de-passe-2026');
  await page.getByRole('button', { name: 'Créer mon compte' }).click();
  await page.getByLabel('Nouvelle application').fill('Wax Awa');
  await page.getByRole('button', { name: 'Créer' }).click();
  await page.getByRole('heading', { name: 'Wax Awa', exact: true }).waitFor();
  idApp = new URL(page.url()).hash.replace('#/app/', '');
});

await scenario('2. Joindre le SCAN : lu par le modèle ; le panneau montre ce qui a été lu', async () => {
  await garde();
  const debut = performance.now();
  await panneau.getByLabel('Fichier du cahier des charges').setInputFiles(SCAN);
  await panneau.getByText(/Lecture de « wax-awa-scan\.pdf »/).waitFor();
  await piece.or(panneau.getByRole('alert')).first().waitFor({ timeout: ATTENTE_MAX_MS });
  verifier(await piece.isVisible(), `erreur : ${await panneau.getByRole('alert').textContent().catch(() => '')}`);
  const description = (await piece.locator('.piece-entete').textContent()) ?? '';
  console.log(`   ${description.replace(/\s+/g, ' ')} — ${Math.round((performance.now() - debut) / 1000)} s`);
  verifier(/PDF, 1 page scannée \(lue par l’IA\)/.test(description), `description : ${description}`);
  await piece.getByText('Voir le texte lu').click();
  const texte = (await piece.locator('pre').textContent()) ?? '';
  verifier(texte.includes('Marché HLM') && texte.includes('Envoyer la commande'), `texte lu incomplet : ${texte.slice(0, 200)}`);
  // Le texte lu ouvert, la saisie et « Envoyer » restent VISIBLES (dans la section, sans la faire défiler).
  for (const [l, h] of [[1440, 900], [1280, 720]]) {
    await page.setViewportSize({ width: l, height: h });
    for (const nom of ['Message à l’assistant', 'Envoyer']) {
      const element = nom === 'Envoyer' ? panneau.getByRole('button', { name: 'Envoyer' }) : panneau.getByLabel(nom);
      const visible = await element.evaluate((e) => {
        const r = e.getBoundingClientRect();
        const s = e.closest('.section-assistant').getBoundingClientRect();
        return r.top >= s.top && r.bottom <= s.bottom && r.bottom <= window.innerHeight;
      });
      verifier(visible, `« ${nom} » caché en ${l} × ${h}, texte lu ouvert`);
    }
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await capture('04-cahier-joint-scan-lu');
});

await scenario('3. Envoyer (message par défaut) : l’assistant dit les pages du cahier ; l’application ne change pas', async () => {
  await garde();
  versionAvant = (await lire(`/api/applications/${idApp}`)).application.version;
  await panneau.getByRole('button', { name: 'Envoyer' }).click();
  const reponse = panneau.locator('li.message.assistant:not(.attente)').first();
  await reponse.or(panneau.getByRole('alert')).first().waitFor({ timeout: ATTENTE_MAX_MS });
  verifier(!(await panneau.getByRole('alert').isVisible()), `erreur : ${await panneau.getByRole('alert').textContent().catch(() => '')}`);
  const texte = (await reponse.locator('p').textContent()) ?? '';
  console.log(`   ← ${texte.replace(/\s+/g, ' ')}`);
  const pages = ['Accueil', 'Catalogue', 'Commande', 'Contact'].filter((p) => texte.includes(p));
  verifier(pages.length === 4, `pages citées : ${pages.join(', ')}`);
  verifier(await panneau.getByText('📎 wax-awa-scan.pdf').isVisible(), 'le message ne montre pas le cahier joint');
  verifier(!(await piece.isVisible()), 'le cahier est encore joint après l’envoi');
  const versionApres = (await lire(`/api/applications/${idApp}`)).application.version;
  verifier(versionApres === versionAvant, `l’application a changé (version ${versionAvant} → ${versionApres})`);
  await capture('05-cahier-reponse');
});

await scenario('4. RECHARGER : le fil rouvert rappelle le cahier joint', async () => {
  await page.reload();
  await page.getByRole('heading', { name: 'Wax Awa', exact: true }).waitFor();
  const choix = panneau.getByLabel('Conversation', { exact: true });
  await choix.locator('option').nth(1).waitFor({ state: 'attached' });
  await choix.selectOption({ index: 1 });
  await panneau.getByText('📎 wax-awa-scan.pdf').waitFor();
});

await navigateur.close();
await serveur.close();
console.log('');
for (const [s, n] of resultats) console.log(`${s} ${n}`);
console.log(erreursConsole.length === 0 ? '✅ aucune erreur dans la console' : `❌ console :\n${erreursConsole.join('\n')}`);
console.log(`\n${resultats.filter(([s]) => s === '✅').length}/${resultats.length} scénarios`);
process.exit(resultats.every(([s]) => s === '✅') && erreursConsole.length === 0 ? 0 : 1);
