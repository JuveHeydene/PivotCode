// Recette de la phase 2 : EXPORT et PARITÉ, dans un vrai navigateur (Chrome).
//
// 1. L'éditeur (version construite) charge le document de démonstration, en mode aperçu.
// 2. On clique sur « Exporter React » puis « Exporter Vue » : on récupère les vrais .zip.
// 3. Chaque projet est décompressé, installé, construit (vite build) et lancé (vite preview).
// 4. On compare, élément par élément, le canevas, l'application React et l'application Vue :
//    balise, texte, attribut disabled et styles CALCULÉS par le navigateur.
// 5. On enregistre des captures.
//
// Usage : pnpm recette:export   (depuis la racine du monodépôt)
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { unzipSync } from 'fflate';
import { chromium } from 'playwright-core';
import { preview } from 'vite';

const CHROME = process.env.CHROME ?? '/usr/bin/google-chrome';
const CAPTURES = resolve(import.meta.dirname, '../../../docs/reference/captures');
mkdirSync(CAPTURES, { recursive: true });

/** Propriétés comparées. Les largeurs et hauteurs sont exclues : elles dépendent de la fenêtre. */
const PROPRIETES = [
  'display', 'flexDirection', 'rowGap', 'columnGap', 'alignItems', 'justifyContent',
  'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft',
  'marginTop', 'marginRight', 'marginBottom', 'marginLeft',
  'backgroundColor', 'borderTopWidth', 'borderTopStyle', 'borderTopColor', 'borderTopLeftRadius',
  'color', 'fontFamily', 'fontSize', 'fontWeight', 'lineHeight', 'textAlign', 'opacity', 'cursor',
  // Phase 5 : placement libre, liens, images, tableaux, listes, ombres.
  'position', 'left', 'top', 'textDecorationLine', 'objectFit', 'borderCollapse', 'boxShadow', 'listStyleType', 'flexBasis',
];

/** Signature d'un sous-arbre DOM : exécutée DANS la page. */
function signature(racine, proprietes) {
  const lire = (el) => {
    const style = getComputedStyle(el);
    const texte = [...el.childNodes]
      .filter((n) => n.nodeType === Node.TEXT_NODE)
      .map((n) => n.textContent)
      .join('')
      .replace(/\s+/g, ' ')
      .trim();
    // Phase 5 : l'ÉTAT d'un champ (valeur, case cochée) doit aussi être identique :
    // c'est ce qui vérifie la traduction defaultValue / defaultChecked de React.
    const champ = el.matches('input, textarea, select');
    const etat = !champ ? '' : el.type === 'checkbox' || el.type === 'radio' ? String(el.checked) : el.value;
    return {
      balise: el.tagName.toLowerCase(),
      texte,
      etat,
      desactive: el.hasAttribute('disabled'),
      styles: Object.fromEntries(proprietes.map((p) => [p, style[p]])),
      enfants: [...el.children].map(lire),
    };
  };
  return lire(racine);
}

/** Liste des différences entre deux signatures (chemin → attendu / obtenu). */
function comparer(a, b, chemin = 'racine') {
  const ecarts = [];
  for (const champ of ['balise', 'texte', 'etat', 'desactive']) {
    if (a[champ] !== b[champ]) ecarts.push(`${chemin}.${champ} : ${JSON.stringify(a[champ])} ≠ ${JSON.stringify(b[champ])}`);
  }
  for (const p of PROPRIETES) {
    if (a.styles[p] !== b.styles[p]) ecarts.push(`${chemin}.${p} : ${a.styles[p]} ≠ ${b.styles[p]}`);
  }
  if (a.enfants.length !== b.enfants.length) {
    ecarts.push(`${chemin} : ${a.enfants.length} enfant(s) ≠ ${b.enfants.length}`);
  } else {
    a.enfants.forEach((e, i) => ecarts.push(...comparer(e, b.enfants[i], `${chemin}>${e.balise}[${i}]`)));
  }
  return ecarts;
}

function compter(s) {
  return 1 + s.enfants.reduce((n, e) => n + compter(e), 0);
}

async function attendre(url) {
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(url)).ok) return;
    } catch {
      // le serveur démarre encore
    }
    await new Promise((ok) => setTimeout(ok, 500));
  }
  throw new Error(`Le serveur ${url} ne répond pas`);
}

const resultats = [];
const nettoyages = [];
const ok = (nom) => resultats.push(['✅', nom]);
const ko = (nom, detail) => resultats.push(['❌', `${nom} — ${detail}`]);

const serveur = await preview({ preview: { port: 4174, strictPort: true }, logLevel: 'silent' });
const navigateur = await chromium.launch({ executablePath: CHROME, headless: true });

try {
  const page = await navigateur.newPage({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const erreursConsole = [];
  page.on('pageerror', (e) => erreursConsole.push(e.message));

  await page.goto(serveur.resolvedUrls.local[0]);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.getByRole('button', { name: '👁 Aperçu' }).click();

  // Deux documents : la démonstration (phase 2) et la vitrine des 23 composants (phase 5).
  for (const doc of [
    { nom: 'démo', bouton: 'Charger la démo', racine: 'page', captures: ['10-apercu-canevas', '11-editeur-demo-apercu', '12-application-react-generee', '13-application-vue-generee'], ports: [4175, 4176] },
    { nom: 'vitrine', bouton: 'Charger la vitrine', racine: 'vitrine', captures: ['23-p5-vitrine-canevas', null, '24-p5-vitrine-react', '25-p5-vitrine-vue'], ports: [4177, 4178] },
    // Phase 8 : une application de trois pages. Après la page d'accueil, on CLIQUE
    // (bouton, puis lien) dans le canevas ET dans les applications générées, et
    // l'on compare chaque page atteinte.
    {
      nom: 'site',
      bouton: 'Charger le site',
      racine: 'p-accueil',
      captures: ['30-p8-site-canevas', null, '31-p8-site-react', '32-p8-site-vue'],
      ports: [4179, 4180],
      parcours: [
        { role: 'button', nom: 'Découvrir nos services', racine: 'p-services', chemin: '/services' },
        { role: 'link', nom: 'Contact', racine: 'p-contact', chemin: '/contact' },
      ],
    },
  ]) {
  // 1. L'éditeur, le document, le mode aperçu
  await page.getByRole('button', { name: doc.bouton }).click();
  const racineCanevas = page.locator(`.canevas [data-noeud-id="${doc.racine}"]`);
  const reference = await racineCanevas.evaluate(signature, PROPRIETES);
  await racineCanevas.screenshot({ path: `${CAPTURES}/${doc.captures[0]}.png` });
  if (doc.captures[1] !== null) await page.screenshot({ path: `${CAPTURES}/${doc.captures[1]}.png` });
  ok(`[${doc.nom}] Canevas en aperçu : ${compter(reference)} éléments relevés`);
  // Phase 8 : les pages atteintes en cliquant dans le CANEVAS (aperçu), puis retour à l'accueil.
  const parcours = doc.parcours ?? [];
  const references = [];
  for (const etape of parcours) {
    await page.locator('.canevas').getByRole(etape.role, { name: etape.nom, exact: true }).first().click();
    references.push(await page.locator(`.canevas [data-noeud-id="${etape.racine}"]`).evaluate(signature, PROPRIETES));
  }
  if (parcours.length > 0) {
    await page.locator('.canevas').getByRole('link', { name: 'Accueil', exact: true }).click();
    ok(`[${doc.nom}] Canevas : ${parcours.length} navigation(s) suivie(s) en aperçu`);
  }

  for (const cible of [
    { nom: 'React', bouton: '⤓ Exporter React', racine: '#root > *', port: doc.ports[0], capture: doc.captures[2] },
    { nom: 'Vue', bouton: '⤓ Exporter Vue', racine: '#app > *', port: doc.ports[1], capture: doc.captures[3] },
  ]) {
    // 2. Le vrai bouton d'export : on récupère le .zip téléchargé
    const [telechargement] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: cible.bouton }).click(),
    ]);
    const zip = unzipSync(readFileSync(await telechargement.path()));
    const dossier = mkdtempSync(join(tmpdir(), `export-${cible.nom.toLowerCase()}-`));
    nettoyages.push(dossier);
    for (const [chemin, octets] of Object.entries(zip)) {
      const destination = join(dossier, chemin);
      mkdirSync(dirname(destination), { recursive: true });
      writeFileSync(destination, octets);
    }
    const projet = join(dossier, Object.keys(zip)[0].split('/')[0]);
    ok(`[${doc.nom}] ${cible.nom} : ${telechargement.suggestedFilename()} téléchargé (${Object.keys(zip).length} fichiers)`);

    // 3. Installer, construire, lancer
    try {
      execFileSync('pnpm', ['install', '--ignore-workspace', '--prefer-offline'], { cwd: projet, stdio: 'pipe' });
      ok(`[${doc.nom}] ${cible.nom} : dépendances installées`);
      execFileSync('pnpm', ['exec', 'vite', 'build'], { cwd: projet, stdio: 'pipe' });
      ok(`[${doc.nom}] ${cible.nom} : le projet généré se construit (vite build)`);
    } catch (e) {
      ko(`[${doc.nom}] ${cible.nom} : installation ou construction`, String(e.stderr ?? e.message).slice(0, 800));
      continue;
    }
    const serveurProjet = spawn('pnpm', ['exec', 'vite', 'preview', '--port', String(cible.port), '--strictPort'], {
      cwd: projet,
      stdio: 'ignore',
      detached: true,
    });
    nettoyages.push(() => process.kill(-serveurProjet.pid));
    const url = `http://localhost:${cible.port}/`;
    await attendre(url);

    // 4. Comparer avec le canevas
    const pageProjet = await navigateur.newPage({ viewport: { width: 1000, height: 600 } });
    const erreursProjet = [];
    pageProjet.on('pageerror', (e) => erreursProjet.push(e.message));
    pageProjet.on('console', (m) => m.type() === 'error' && erreursProjet.push(m.text()));
    await pageProjet.goto(url);
    const racine = pageProjet.locator(cible.racine).first();
    await racine.waitFor();
    const obtenu = await racine.evaluate(signature, PROPRIETES);
    const ecarts = comparer(reference, obtenu);
    if (ecarts.length === 0) ok(`[${doc.nom}] ${cible.nom} : PARITÉ avec le canevas sur ${compter(obtenu)} éléments × ${PROPRIETES.length + 4} critères`);
    else ko(`[${doc.nom}] ${cible.nom} : parité`, `${ecarts.length} écart(s) :\n   ${ecarts.slice(0, 15).join('\n   ')}`);
    // Phase 8 : la même navigation dans l'application GÉNÉRÉE, page par page.
    for (const [i, etape] of parcours.entries()) {
      await pageProjet.getByRole(etape.role, { name: etape.nom, exact: true }).first().click();
      await pageProjet.waitForFunction((c) => window.location.hash === `#${c}`, etape.chemin);
      // L'adresse change AVANT que React ou Vue n'affiche la nouvelle page : on attend
      // deux images (requestAnimationFrame), sinon on mesurerait l'ancienne page détachée.
      await pageProjet.evaluate(() => new Promise((fin) => requestAnimationFrame(() => requestAnimationFrame(fin))));
      const page2 = await pageProjet.locator(cible.racine).first().evaluate(signature, PROPRIETES);
      const ecartsPage = comparer(references[i], page2);
      if (ecartsPage.length === 0) ok(`[${doc.nom}] ${cible.nom} : clic « ${etape.nom} » → ${etape.chemin} ; PARITÉ sur ${compter(page2)} éléments`);
      else ko(`[${doc.nom}] ${cible.nom} : navigation vers ${etape.chemin}`, `${ecartsPage.length} écart(s) :\n   ${ecartsPage.slice(0, 15).join('\n   ')}`);
    }
    if (parcours.length > 0) {
      // Le bouton « précédent » du navigateur ramène à la page d'avant (navigation par l'adresse).
      await pageProjet.goBack();
      await pageProjet.waitForFunction((c) => window.location.hash === `#${c}`, parcours[0].chemin);
      ok(`[${doc.nom}] ${cible.nom} : « précédent » ramène à ${parcours[0].chemin}`);
    }
    if (erreursProjet.length === 0) ok(`[${doc.nom}] ${cible.nom} : aucune erreur dans la console`);
    else ko(`[${doc.nom}] ${cible.nom} : console`, erreursProjet.join(' | '));
    await pageProjet.screenshot({ path: `${CAPTURES}/${cible.capture}.png`, fullPage: true });
    await pageProjet.close();
  }
  }

  if (erreursConsole.length === 0) ok('Éditeur : aucune erreur dans la console');
  else ko('Éditeur : console', erreursConsole.join(' | '));
} catch (e) {
  ko('arrêt', e.message);
} finally {
  await navigateur.close();
  await new Promise((fin) => serveur.httpServer.close(fin));
  for (const n of nettoyages.reverse()) {
    try {
      if (typeof n === 'function') n();
      else rmSync(n, { recursive: true, force: true });
    } catch {
      // déjà arrêté ou supprimé
    }
  }
}

for (const [etat, nom] of resultats) console.log(`${etat} ${nom}`);
console.log(`Captures : ${CAPTURES}`);
process.exit(resultats.some(([etat]) => etat === '❌') ? 1 : 0);
