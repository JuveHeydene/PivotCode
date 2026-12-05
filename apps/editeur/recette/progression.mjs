// Phase 24, étape 4 : la ligne « construction : page X sur N » doit être VISIBLE (pas seulement dans le
// DOM). Recette rapide, sans modèle : le service IA est doublé par Playwright (la réponse se fait
// attendre, la progression répond « page 2 sur 4 »). Vrai Chrome, vraie mise en page.
//   pnpm recette:progression
// Défaut trouvé par la recette avec le vrai modèle : la bulle d'attente grandit quand la progression
// arrive, mais la liste ne défilait pas : « — construction : » coupé en bas de la liste.
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { preview } from 'vite';
import { chromium } from 'playwright-core';

const CHROME = process.env.CHROME ?? '/usr/bin/google-chrome';
const CAPTURES = resolve(import.meta.dirname, '../../../docs/24-phase-24-conversation-et-cahier-des-charges/captures');
mkdirSync(CAPTURES, { recursive: true });

const serveur = await preview({ preview: { port: 4174, strictPort: true }, logLevel: 'silent' });
const url = serveur.resolvedUrls.local[0];
const navigateur = await chromium.launch({ executablePath: CHROME, headless: true });
const resultats = [];

for (const [largeur, hauteur] of [
  [1440, 900],
  [1280, 720],
]) {
  const page = await navigateur.newPage({ viewport: { width: largeur, height: hauteur } });
  const json = (corps) => ({ status: 200, contentType: 'application/json', body: JSON.stringify(corps) });
  await page.route('**/conversations/*/progression', (r) => r.fulfill(json({ succes: true, progression: { page: 2, total: 4, titre: 'Catalogue', faites: 1 } })));
  await page.route('**/conversations?*', (r) => r.fulfill(json({ succes: true, fils: [] })));
  await page.route('**/conversation', (r) => {
    const corps = r.request().postDataJSON();
    // Le premier message : un plan (le fil existe) ; le second : la construction, qui ne répond jamais.
    if (corps.fil === undefined)
      return r.fulfill(json({ succes: true, fil: 'fil-1', reponse: 'Je propose 4 pages : Accueil, Catalogue, Commande, Contact. Je les construis ?', document: null, modifie: false, actions: [{ outil: 'proposer_plan', succes: true, resume: 'plan de 4 page(s) : Accueil, Catalogue, Commande, Contact.' }], dureeMs: 40_000 }));
    return new Promise(() => {});
  });
  await page.goto(url);
  const panneau = page.locator('.panneau-conversation');
  await panneau.getByLabel('Message à l’assistant').fill('Propose le plan des pages du site de ma boutique.');
  await panneau.getByRole('button', { name: 'Envoyer' }).click();
  await panneau.getByText('✓ Plan : plan de 4 page(s) : Accueil, Catalogue, Commande, Contact.').waitFor();
  await panneau.getByLabel('Message à l’assistant').fill('C’est bon, construis-la.');
  await panneau.getByRole('button', { name: 'Envoyer' }).click();
  const statut = panneau.getByRole('status').filter({ hasText: 'construction : page 2 sur 4' });
  await statut.waitFor({ timeout: 10_000 });
  await page.waitForTimeout(300);
  const boite = await statut.evaluate((e) => {
    const r = e.getBoundingClientRect();
    const l = e.closest('ol').getBoundingClientRect();
    return { haut: r.top, bas: r.bottom, listeHaut: l.top, listeBas: l.bottom };
  });
  const visible = boite.haut >= boite.listeHaut - 0.5 && boite.bas <= boite.listeBas + 0.5;
  resultats.push([visible ? '✅' : '❌', `${largeur} × ${hauteur} : la ligne de progression est ${visible ? 'visible en entier' : `COUPÉE (bulle ${Math.round(boite.haut)}–${Math.round(boite.bas)} px, liste ${Math.round(boite.listeHaut)}–${Math.round(boite.listeBas)} px)`}`]);
  console.log(resultats.at(-1).join(' '));
  if (largeur === 1440) await page.screenshot({ path: `${CAPTURES}/07-construction-progression.png` });
  await page.close();
}

await navigateur.close();
await serveur.close();
console.log(`\n${resultats.filter(([s]) => s === '✅').length}/${resultats.length} tailles d’écran`);
process.exit(resultats.every(([s]) => s === '✅') ? 0 : 1);
