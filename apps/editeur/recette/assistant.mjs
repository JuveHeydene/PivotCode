// Phase 22, étape 7 : essai RÉEL du panneau « Assistant » dans un vrai navigateur,
// avec le vrai service IA et le vrai modèle (rien n'est simulé).
//   1. pnpm --filter @plateforme/service-ia start      (Ollama doit tourner)
//   2. pnpm --filter @plateforme/editeur recette:assistant
// Vérifie : la demande part, le document change dans le canevas, Ctrl+Z défait tout.
// Capture : docs/reference/captures/phase22-assistant.png
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { preview } from 'vite';
import { chromium } from 'playwright-core';

const CHROME = process.env.CHROME ?? '/usr/bin/google-chrome';
const CAPTURES = resolve(import.meta.dirname, '../../../docs/reference/captures');
const DEMANDE = process.env.DEMANDE ?? 'Ajoute un titre « Bonjour PivotCode » en rouge, au-dessus du reste.';
const ATTENDU = process.env.ATTENDU ?? 'Bonjour PivotCode';
mkdirSync(CAPTURES, { recursive: true });

const sante = await fetch('http://127.0.0.1:4300/sante').then((r) => r.json()).catch(() => null);
if (sante?.pret !== true) {
  console.error('❌ Le service IA n’est pas prêt (http://127.0.0.1:4300/sante). Lance-le d’abord.');
  process.exit(1);
}

const serveur = await preview({ preview: { port: 4173, strictPort: true }, logLevel: 'silent' });
const url = serveur.resolvedUrls.local[0];
const navigateur = await chromium.launch({ executablePath: CHROME, headless: true });
const page = await navigateur.newPage({ viewport: { width: 1440, height: 900 } });
const erreursConsole = [];
page.on('console', (m) => m.type() === 'error' && erreursConsole.push(m.text()));
let echec = false;
const verifier = (condition, message) => {
  console.log(`${condition ? '✅' : '❌'} ${message}`);
  if (!condition) echec = true;
};

try {
  await page.goto(url);
  const canevas = page.locator('.canevas');
  verifier((await canevas.getByText(ATTENDU).count()) === 0, `au départ, « ${ATTENDU} » n’est pas dans le canevas`);

  const panneau = page.locator('.section-assistant');
  await panneau.getByRole('tab', { name: 'Une seule demande' }).click(); // phase 24 : la conversation est l'onglet par défaut
  await panneau.getByLabel('Demande à l’assistant').fill(DEMANDE);
  const debut = Date.now();
  await panneau.getByRole('button', { name: 'Envoyer' }).click();
  verifier(await panneau.getByText(/L’assistant travaille…/).isVisible(), 'le chronomètre s’affiche pendant l’attente');

  // Un appel local peut durer plusieurs minutes quand le GPU est bridé (voir l'étape 5).
  await panneau.locator('.assistant-resultat, .erreurs').first().waitFor({ timeout: 300_000 });
  const secondes = Math.round((Date.now() - debut) / 1000);
  const resultat = (await panneau.locator('.assistant-resultat, .erreurs').first().innerText()).replace(/\s+/g, ' ');
  console.log(`   réponse en ${secondes} s : ${resultat}`);
  verifier(resultat.startsWith('✅'), 'l’assistant a réussi');
  verifier((await canevas.getByText(ATTENDU).count()) > 0, `« ${ATTENDU} » apparaît dans le canevas`);
  await page.screenshot({ path: resolve(CAPTURES, 'phase22-assistant.png') });
  console.log(`   capture : ${resolve(CAPTURES, 'phase22-assistant.png')}`);

  // Ctrl+Z hors d'un champ de saisie : un seul retour en arrière défait TOUTE la proposition.
  await canevas.click({ position: { x: 5, y: 5 } });
  await page.keyboard.press('Control+z');
  verifier((await canevas.getByText(ATTENDU).count()) === 0, 'un seul Ctrl+Z défait toute la proposition');
  verifier(erreursConsole.length === 0, `aucune erreur dans la console${erreursConsole.length > 0 ? ` : ${erreursConsole.join(' | ')}` : ''}`);
} finally {
  await navigateur.close();
  serveur.httpServer.close();
}
process.exit(echec ? 1 : 0);
