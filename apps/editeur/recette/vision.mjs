// Phase 23, étape 3 : essai RÉEL de « Depuis une image… » dans un vrai navigateur, avec le vrai
// service IA et le vrai modèle (rien n'est simulé, pas même la préparation de l'image : <canvas>).
//   1. pnpm --filter @plateforme/service-ia start      (Ollama doit tourner)
//   2. pnpm --filter @plateforme/editeur recette:vision
// Vérifie : l'image part, une page est AJOUTÉE et affichée, les autres pages restent, Ctrl+Z la retire.
// Capture : docs/reference/captures/phase23-etape3-depuis-une-image.png
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { preview } from 'vite';
import { chromium } from 'playwright-core';

const CHROME = process.env.CHROME ?? '/usr/bin/google-chrome';
const CAPTURES = resolve(import.meta.dirname, '../../../docs/reference/captures');
const IMAGE = process.env.IMAGE ?? resolve(import.meta.dirname, '../../service-ia/eval/vision/images/offres.png');
const ATTENDU = process.env.ATTENDU ?? 'Nos formules';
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
/** Les pages, lues dans le modèle pivot (panneau JSON de l'éditeur). */
const lirePages = async () => {
  const json = JSON.parse((await page.getByLabel('Modèle pivot (JSON)', { exact: true }).textContent()) ?? '{}');
  return Object.values(json.noeuds).filter((n) => n.composant === 'Page').map((n) => `${n.proprietes.titre} (${n.proprietes.chemin})`);
};

try {
  await page.goto(url);
  await page.getByRole('button', { name: 'Charger le site' }).click();
  const avant = await lirePages();
  console.log(`   pages au départ : ${avant.join(', ')}`);

  const panneau = page.locator('.vision');
  const debut = Date.now();
  await panneau.getByLabel('Capture à reproduire').setInputFiles(IMAGE);
  // (l'image est d'abord redessinée dans un <canvas> : on ATTEND le chronomètre, quelques ms)
  const chrono = await panneau.getByText(/Reproduction de « .+ »…/).waitFor({ timeout: 5_000 }).then(() => true, () => false);
  verifier(chrono, 'le chronomètre s’affiche pendant l’attente');

  await panneau.locator('.assistant-resultat, .erreurs').first().waitFor({ timeout: 600_000 });
  const secondes = Math.round((Date.now() - debut) / 1000);
  const resultat = (await panneau.locator('.assistant-resultat, .erreurs').first().innerText()).replace(/\s+/g, ' ');
  console.log(`   réponse en ${secondes} s : ${resultat}`);
  verifier(resultat.startsWith('✅'), 'la reproduction a réussi');

  const apres = await lirePages();
  console.log(`   pages après : ${apres.join(', ')}`);
  verifier(apres.length === avant.length + 1, 'une page de plus');
  verifier(avant.every((p) => apres.includes(p)), 'les pages existantes sont toutes là, inchangées (titre, chemin)');
  verifier((await page.locator('.canevas').getByText(ATTENDU).count()) > 0, `la page affichée est la reproduction (« ${ATTENDU} » dans le canevas)`);
  const dansLaSection = await panneau.locator('.assistant-resultat').evaluate((e) => {
    const r = e.getBoundingClientRect();
    const s = e.closest('.section-assistant').getBoundingClientRect();
    return r.top >= s.top && r.top < s.bottom;
  });
  verifier(dansLaSection, 'le message de résultat est sous les yeux (dans la partie visible de la section)');
  await page.screenshot({ path: resolve(CAPTURES, 'phase23-etape3-depuis-une-image.png') });
  console.log(`   capture : ${resolve(CAPTURES, 'phase23-etape3-depuis-une-image.png')}`);

  await page.locator('.canevas').click({ position: { x: 5, y: 5 } });
  await page.keyboard.press('Control+z');
  verifier((await lirePages()).length === avant.length, 'un seul Ctrl+Z retire la page reproduite');
  verifier(erreursConsole.length === 0, `aucune erreur dans la console${erreursConsole.length > 0 ? ` : ${erreursConsole.join(' | ')}` : ''}`);
} finally {
  await navigateur.close();
  serveur.httpServer.close();
}
process.exit(echec ? 1 : 0);
