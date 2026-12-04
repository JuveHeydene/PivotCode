// Phase 24, étape 2 : recette du panneau « Conversation » dans un vrai Chrome, avec le VRAI modèle
// (Ollama), le vrai serveur (comptes, applications) et le vrai service IA (fils dans PostgreSQL).
//
// Prérequis : sur une base d'ESSAI vide,
//   - le serveur      : PORT=4401 PIVOT_PG_URL=…/pivot_essai pnpm --filter @plateforme/serveur start
//   - le service IA   : PORT=4301 PIVOT_PG_URL=…/pivot_essai pnpm --filter @plateforme/service-ia start
//   PIVOT_SERVEUR=http://127.0.0.1:4401 PIVOT_SERVICE_IA=http://127.0.0.1:4301 pnpm recette:conversation
// Entre deux messages, une pause si le GPU dépasse 80 °C (la machine chauffe).
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { preview } from 'vite';
import { chromium } from 'playwright-core';

const CHROME = process.env.CHROME ?? '/usr/bin/google-chrome';
process.env.PIVOT_SERVEUR ??= 'http://127.0.0.1:4401';
process.env.PIVOT_SERVICE_IA ??= 'http://127.0.0.1:4301';
const CAPTURES = resolve(import.meta.dirname, '../../../docs/24-phase-24-conversation-et-cahier-des-charges/captures');
mkdirSync(CAPTURES, { recursive: true });
const REPONSE_MAX_MS = 6 * 60_000;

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
    await page.screenshot({ path: `${CAPTURES}/echec-${nom.slice(0, 2).replace('.', '')}.png` }).catch(() => {});
  }
  console.log(resultats.at(-1).join(' '));
}
function verifier(condition, message) {
  if (!condition) throw new Error(message);
}
const capture = (nom) => page.screenshot({ path: `${CAPTURES}/${nom}.png` });
/** Ce que disent le SERVEUR et le SERVICE IA (pas l'écran), avec le cookie de la page. */
const lire = (chemin) => page.evaluate(async (c) => (await fetch(c)).json(), chemin);

const panneau = page.locator('.panneau-conversation');
const messages = panneau.getByRole('list', { name: 'Messages de la conversation' });
let idApp;

/** Les boutons de l'application, lus sur le serveur (après l'enregistrement automatique). */
async function boutonsEnregistres(versionMin) {
  for (let i = 0; i < 100; i++) {
    const a = (await lire(`/api/applications/${idApp}`)).application;
    if (a.version >= versionMin && (await page.getByRole('status').first().textContent()) === 'Enregistré') {
      const noeuds = (n) => [n, ...(n.enfants ?? []).flatMap(noeuds)];
      return { version: a.version, boutons: noeuds(a.document.racine).filter((n) => n.composant === 'Bouton').map((n) => ({ libelle: n.proprietes.libelle, couleur: n.proprietes.couleur ?? '(défaut)' })) };
    }
    await page.waitForTimeout(100);
  }
  throw new Error(`version ${versionMin} jamais enregistrée`);
}

/** Vert : la couleur « succes » du thème, ou un #rrggbb où le vert domine nettement. */
function estVert(couleur) {
  if (couleur === 'succes') return true;
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(couleur);
  if (m === null) return false;
  const [r, v, b] = m.slice(1).map((x) => parseInt(x, 16));
  return v > r + 30 && v > b + 30;
}

/** Envoie un message, attend la réponse ; rend le texte de la réponse et ses outils. */
async function dire(message) {
  await garde();
  const avant = await messages.locator('li.message.assistant:not(.attente)').count().catch(() => 0);
  await panneau.getByLabel('Message à l’assistant').fill(message);
  const debut = performance.now();
  await panneau.getByRole('button', { name: 'Envoyer' }).click();
  await panneau.locator('li.message.assistant:not(.attente)').nth(avant).or(panneau.getByRole('alert')).first().waitFor({ timeout: REPONSE_MAX_MS });
  const alerte = await panneau.getByRole('alert').isVisible();
  verifier(!alerte, `erreur : ${alerte ? await panneau.getByRole('alert').textContent() : ''}`);
  const derniere = panneau.locator('li.message.assistant:not(.attente)').nth(avant);
  const texte = (await derniere.locator('p').textContent()) ?? '';
  const outils = await derniere.locator('.outils li').allTextContents();
  console.log(`   « ${message} » → ${Math.round((performance.now() - debut) / 1000)} s\n   ← ${texte.replace(/\s+/g, ' ')}\n   ${outils.join(' | ') || '(aucun outil)'}`);
  return { texte, outils };
}

await scenario('1. Créer un compte et une application ; l’onglet « Conversation » est ouvert par défaut', async () => {
  await page.goto(url);
  await page.getByRole('button', { name: 'Pas encore de compte ? En créer un' }).click();
  await page.getByLabel('Courriel').fill('awa@essai.sn');
  await page.getByLabel('Nom').fill('Awa');
  await page.getByLabel('Mot de passe').fill('Mot-de-passe-2026');
  await page.getByRole('button', { name: 'Créer mon compte' }).click();
  await page.getByLabel('Nouvelle application').fill('Wax Awa');
  await page.getByRole('button', { name: 'Créer' }).click();
  await page.getByRole('heading', { name: 'Wax Awa', exact: true }).waitFor();
  idApp = new URL(page.url()).hash.replace('#/app/', '');
  verifier((await page.getByRole('tab', { name: 'Conversation' }).getAttribute('aria-selected')) === 'true', 'onglet Conversation non choisi');
  verifier((await lire(`/ia/conversations?application=${idApp}`)).fils.length === 0, 'des fils existent déjà');
});

await scenario('2. « Crée la page d’accueil… » : la page apparaît, enregistrée sur le serveur', async () => {
  const r = await dire('Crée la page d’accueil de ma boutique de pagnes « Wax Awa » : un titre, une phrase de présentation et un bouton « Commander ».');
  verifier(r.outils.some((o) => o.startsWith('✓')), 'aucune modification réussie');
  const { boutons } = await boutonsEnregistres(2);
  console.log(`   boutons enregistrés : ${JSON.stringify(boutons)}`);
  verifier(boutons.some((b) => /commander/i.test(b.libelle)), 'pas de bouton « Commander » sur le serveur');
  await capture('01-conversation-premier-message');
});

let couleurAvant;
let versionVert;
await scenario('3. « Mets le bouton en vert. » : il s’appuie sur le message précédent', async () => {
  couleurAvant = (await boutonsEnregistres(2)).boutons.find((b) => /commander/i.test(b.libelle)).couleur;
  const r = await dire('Mets le bouton en vert.');
  verifier(r.outils.some((o) => o.startsWith('✓')), 'aucune modification réussie');
  const e = await boutonsEnregistres(3);
  versionVert = e.version;
  const b = e.boutons.find((x) => /commander/i.test(x.libelle));
  console.log(`   bouton : ${couleurAvant} → ${b.couleur}`);
  verifier(estVert(b.couleur), `couleur inattendue : ${b.couleur}`);
});

await scenario('4. « Annule ce dernier changement. » (document passé par l’éditeur) : la couleur d’avant revient', async () => {
  const r = await dire('Annule ce dernier changement.');
  verifier(r.outils.some((o) => o.startsWith('✓ Annulation')), `annulation non faite : ${r.outils.join(' | ')}`);
  const b = (await boutonsEnregistres(versionVert + 1)).boutons.find((x) => /commander/i.test(x.libelle));
  verifier(b.couleur === couleurAvant, `couleur ${b.couleur}, attendue ${couleurAvant}`);
  await capture('02-conversation-annulation');
});

await scenario('5. Ctrl+Z dans l’éditeur défait la dernière réponse appliquée (le bouton redevient vert)', async () => {
  await page.locator('.canevas').click({ position: { x: 5, y: 5 } });
  await page.keyboard.press('Control+z');
  const b = (await boutonsEnregistres(versionVert + 2)).boutons.find((x) => /commander/i.test(x.libelle));
  verifier(b.couleur !== couleurAvant, `Ctrl+Z n’a rien défait (${b.couleur})`);
});

await scenario('6. RECHARGER la page : le fil est dans la liste ; le rouvrir montre les 3 échanges', async () => {
  await page.reload();
  await page.getByRole('heading', { name: 'Wax Awa', exact: true }).waitFor();
  const choix = panneau.getByLabel('Conversation', { exact: true });
  await choix.locator('option').nth(1).waitFor({ state: 'attached' });
  const options = await choix.locator('option').allTextContents();
  verifier(options.length === 2 && options[1].startsWith('Crée la page d’accueil'), `options : ${JSON.stringify(options)}`);
  await choix.selectOption({ index: 1 });
  await messages.waitFor();
  const n = await messages.locator('li.message').count();
  verifier(n === 6, `${n} messages au lieu de 6`);
  await capture('03-conversation-rouverte');
});

await scenario('7. « Arrêter » : la demande est coupée, et le SERVICE s’arrête aussi (aucune réponse gardée dans le fil)', async () => {
  await garde();
  const fil = await panneau.getByLabel('Conversation', { exact: true }).inputValue();
  verifier(fil !== '', 'aucun fil ouvert (le scénario 6 a échoué)');
  await panneau.getByLabel('Message à l’assistant').fill('Ajoute une page « Contact » avec un formulaire.');
  await panneau.getByRole('button', { name: 'Envoyer' }).click();
  await page.waitForTimeout(4000);
  await panneau.getByRole('button', { name: 'Arrêter' }).click();
  verifier((await panneau.getByRole('alert').textContent()).includes('Demande arrêtée.'), 'pas de message « Demande arrêtée. »');
  // Laisser au service le temps de finir s'il ne s'était PAS arrêté (une modification dure ~40 s).
  await page.waitForTimeout(90_000);
  const historique = (await lire(`/ia/conversations/${fil}`)).messages;
  const dernier = historique.at(-1);
  console.log(`   fil côté service : ${historique.length} messages ; le dernier : ${dernier.role} « ${dernier.texte.slice(0, 60)} »`);
  verifier(dernier.role === 'auteur', 'le service a continué et répondu après l’arrêt');
});

await navigateur.close();
await serveur.close();
console.log('');
for (const [s, n] of resultats) console.log(`${s} ${n}`);
console.log(erreursConsole.length === 0 ? '✅ aucune erreur dans la console' : `❌ console :\n${erreursConsole.join('\n')}`);
console.log(`\n${resultats.filter(([s]) => s === '✅').length}/${resultats.length} scénarios`);
process.exit(resultats.every(([s]) => s === '✅') && erreursConsole.length === 0 ? 0 : 1);
