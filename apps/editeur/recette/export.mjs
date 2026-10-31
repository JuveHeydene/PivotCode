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
import { createServer } from 'node:http';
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
  // Phase 13 : le cadrage d'une image (point visible, zoom) et le cadre qui coupe.
  // (transformOrigin est exclu : le navigateur le calcule en pixels, il dépend de la largeur.)
  'objectPosition', 'transform', 'overflowX', 'overflowY',
  // Phase 15 : la mise en forme du texte.
  'fontStyle', 'letterSpacing', 'textTransform', 'whiteSpace',
  // Phase 16 : les formes (découpe, dégradés, contour et ombre).
  'clipPath', 'backgroundImage', 'filter',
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
    // Phase 13 : une image doit être CHARGÉE, et la même : on compare ses dimensions réelles
    // (l'adresse, elle, diffère : data: dans l'éditeur, fichier de src/assets dans le projet).
    const etat = el.tagName === 'IMG' ? `${el.naturalWidth}×${el.naturalHeight}` : !champ ? '' : el.type === 'checkbox' || el.type === 'radio' ? String(el.checked) : el.value;
    return {
      balise: el.tagName.toLowerCase(),
      texte,
      // Phase 16 : les retours à la ligne AFFICHÉS (innerText suit le rendu, white-space compris).
      // Le texte ci-dessus est normalisé : sans ce critère, un retour perdu passait inaperçu.
      lignes: texte === '' ? 0 : el.innerText.split('\n').length,
      etat,
      desactive: el.hasAttribute('disabled'),
      styles: Object.fromEntries(proprietes.map((p) => [p, style[p]])),
      enfants: [...el.children].map(lire),
    };
  };
  return lire(racine);
}

/**
 * Phases 18-19 : joue un scénario (clics, saisies, cases) dans `zone` (le canevas, ou la page
 * de l'application) ; appelle `comparer(nom)` à chaque point de comparaison. Renvoie les échecs.
 */
async function jouer(zone, notifications, etapes, comparer) {
  const echecs = [];
  for (const e of etapes) {
    if (e.clic !== undefined) await zone.getByRole(e.role ?? 'button', { name: e.clic, exact: typeof e.clic === 'string' }).first().click();
    if (e.saisir !== undefined) await zone.getByLabel(e.saisir, { exact: true }).fill(e.valeur);
    if (e.cocher !== undefined) await zone.getByLabel(e.cocher, { exact: true }).check();
    if (e.attendre !== undefined) await zone.getByText(e.attendre, { exact: false }).first().waitFor({ timeout: 5000 }).catch(() => echecs.push(`« ${e.attendre} » n'apparaît pas`));
    if (e.notification !== undefined && (await notifications.filter({ hasText: e.notification }).count()) === 0) echecs.push(`notification « ${e.notification} » absente`);
    if (e.comparer !== undefined) {
      await zone.page().evaluate(() => new Promise((fin) => requestAnimationFrame(() => requestAnimationFrame(fin))));
      await comparer(e.comparer);
    }
  }
  return echecs;
}

/** Phase 13 : attendre que toutes les images de la page soient chargées (ou en échec). */
const imagesChargees = (p) => p.waitForFunction(() => [...document.images].every((i) => i.complete));

/**
 * Phase 13 : une « photo » de 2 400 × 1 200 px, dessinée dans le navigateur (JPEG).
 * Assez grande pour être RÉDUITE au téléversement (1 600 px au plus).
 */
async function photo(page) {
  const adresse = await page.evaluate(() => {
    const toile = Object.assign(document.createElement('canvas'), { width: 2400, height: 1200 });
    const c = toile.getContext('2d');
    const degrade = c.createLinearGradient(0, 0, 2400, 1200);
    degrade.addColorStop(0, '#1d4ed8');
    degrade.addColorStop(1, '#f59e0b');
    c.fillStyle = degrade;
    c.fillRect(0, 0, 2400, 1200);
    c.fillStyle = '#ffffff';
    c.beginPath();
    c.arc(600, 400, 220, 0, Math.PI * 2);
    c.fill();
    return toile.toDataURL('image/jpeg', 0.9);
  });
  return Buffer.from(adresse.split(',')[1], 'base64');
}

/** Liste des différences entre deux signatures (chemin → attendu / obtenu). */
function comparer(a, b, chemin = 'racine') {
  const ecarts = [];
  for (const champ of ['balise', 'texte', 'lignes', 'etat', 'desactive']) {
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

// Phase 21 : une FAUSSE API locale (CORS ouvert), pour éprouver les requêtes dans le canevas
// et dans les applications générées, sans dépendre d'Internet.
const PRODUITS = [{ nom: 'pain', prix: 1 }, { nom: 'lait', prix: 2 }];
const api = createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  if (req.method === 'OPTIONS') return res.end();
  const url = new URL(req.url, 'http://127.0.0.1');
  res.setHeader('Content-Type', 'application/json');
  if (req.method === 'GET' && url.pathname === '/produits') {
    const q = url.searchParams.get('q') ?? '';
    // Un petit délai : le texte « Chargement… » existe vraiment pendant la requête.
    return setTimeout(() => res.end(JSON.stringify({ produits: PRODUITS.filter((p) => p.nom.includes(q)) })), 150);
  }
  if (req.method === 'POST' && url.pathname === '/commandes') {
    let corps = '';
    req.on('data', (morceau) => (corps += morceau));
    return req.on('end', () => res.end(JSON.stringify({ message: `Commande reçue : ${JSON.parse(corps || '{}').nom ?? '?'}` })));
  }
  res.statusCode = 404;
  res.end('{}');
});
await new Promise((pret) => api.listen(4190, '127.0.0.1', pret));

/** Phase 21 : le document « api » : une requête au chargement, une recherche, une commande (POST). */
const DOCUMENT_API = {
  versionMetamodele: 3,
  racineId: 'app',
  noeuds: {
    app: { id: 'app', composant: 'Application', proprietes: { nom: 'Épicerie' }, parentId: null, enfants: ['p-api', 'v-produits', 'v-charge', 'v-erreur', 'v-recherche', 'v-confirmation', 'r-produits', 'r-commander'] },
    'v-produits': { id: 'v-produits', composant: 'Variable', proprietes: { nom: 'produits', type: 'liste', valeur: '' }, parentId: 'app', enfants: [] },
    'v-charge': { id: 'v-charge', composant: 'Variable', proprietes: { nom: 'charge', type: 'booléen', valeur: 'faux' }, parentId: 'app', enfants: [] },
    'v-erreur': { id: 'v-erreur', composant: 'Variable', proprietes: { nom: 'erreur', type: 'texte', valeur: '' }, parentId: 'app', enfants: [] },
    'v-recherche': { id: 'v-recherche', composant: 'Variable', proprietes: { nom: 'recherche', type: 'texte', valeur: '' }, parentId: 'app', enfants: [] },
    'v-confirmation': { id: 'v-confirmation', composant: 'Variable', proprietes: { nom: 'confirmation', type: 'texte', valeur: '' }, parentId: 'app', enfants: [] },
    'r-produits': {
      id: 'r-produits',
      composant: 'Requete',
      proprietes: { nom: 'catalogue', methode: 'GET', adresse: 'http://127.0.0.1:4190/produits?q={{ recherche }}', extraire: 'reponse.produits', resultat: 'produits', chargement: 'charge', erreur: 'erreur' },
      parentId: 'app',
      enfants: [],
    },
    'r-commander': {
      id: 'r-commander',
      composant: 'Requete',
      proprietes: { nom: 'commander', methode: 'POST', adresse: 'http://127.0.0.1:4190/commandes', corps: '{nom: recherche}', extraire: 'reponse.message', resultat: 'confirmation' },
      parentId: 'app',
      enfants: [],
    },
    'p-api': {
      id: 'p-api',
      composant: 'Page',
      proprietes: { titre: 'Épicerie', chemin: '/', auChargement: 'appeler catalogue', hauteur: 420 },
      parentId: 'app',
      enfants: ['t-etat', 't-tableau', 't-recherche', 't-chercher', 't-commander'],
    },
    't-etat': { id: 't-etat', composant: 'Texte', proprietes: { contenu: '{{ charge ? "Chargement…" : longueur(produits) + " produit(s)" }}', x: 24, y: 16 }, parentId: 'p-api', enfants: [] },
    't-tableau': { id: 't-tableau', composant: 'Tableau', proprietes: { entetes: 'nom;prix', lignes: '', donnees: 'produits', pleineLargeur: false, largeur: 320, x: 24, y: 56 }, parentId: 'p-api', enfants: [] },
    't-recherche': { id: 't-recherche', composant: 'ChampTexte', proprietes: { libelle: 'Recherche', lieA: 'recherche', pleineLargeur: false, x: 380, y: 56 }, parentId: 'p-api', enfants: [] },
    't-chercher': { id: 't-chercher', composant: 'Bouton', proprietes: { libelle: 'Chercher', actions: 'appeler catalogue', x: 380, y: 130 }, parentId: 'p-api', enfants: [] },
    't-commander': { id: 't-commander', composant: 'Bouton', proprietes: { libelle: 'Commander', variante: 'secondaire', actions: 'appeler commander\nnotifier confirmation', x: 480, y: 130 }, parentId: 'p-api', enfants: [] },
  },
};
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
      // Phases 18 et 19 : la LOGIQUE. Le même scénario est joué dans le canevas (aperçu) et
      // dans chaque application générée ; aux points « comparer », les pages doivent être
      // identiques, et les notifications attendues doivent s'afficher.
      scenario: [
        { clic: /^Compter/ },
        { clic: /^Compter/ },
        { attendre: 'Compter (2)', notification: 'Merci Awa !' },
        { comparer: 'après deux clics' },
        { clic: 'Prendre rendez-vous' },
        { saisir: 'Votre prénom', valeur: 'Fatou' },
        { cocher: 'Me rappeler la veille' },
        { attendre: 'Rappel : oui' },
        { comparer: 'modale ouverte, formulaire relié' },
        { clic: 'Valider', notification: 'Rendez-vous noté pour Fatou' },
        { clic: 'Retouches', role: 'tab' },
        { clic: /^Compter/ },
        { attendre: 'Cliente fidèle' },
        { comparer: 'modale fermée, onglet Retouches, badge à 3 visites' },
        // Phase 20 : des données : ajouter une prestation, retirer la première.
        { saisir: 'Nouvelle prestation', valeur: 'Broderie' },
        { clic: 'Ajouter' },
        { attendre: 'Broderie : 0 €' },
        { clic: 'Retirer' },
        { attendre: 'Nos tarifs (2)' },
        { comparer: 'données : un ajout, un retrait' },
      ],
      parcours: [
        { role: 'button', nom: 'Découvrir nos services', racine: 'p-services', chemin: '/services' },
        { role: 'link', nom: 'Contact', racine: 'p-contact', chemin: '/contact' },
      ],
    },
    // Phase 21 : des REQUÊTES vers une API (la fausse API locale) : au chargement de la page,
    // à la recherche, et en POST ; le document est collé dans le panneau JSON de l'éditeur.
    {
      nom: 'api',
      preparer: async () => {
        await page.getByRole('button', { name: '✎ Revenir à l’édition' }).click();
        await page.getByRole('button', { name: 'Modifier' }).click();
        await page.getByLabel('Modèle pivot (JSON) en édition').fill(JSON.stringify(DOCUMENT_API));
        await page.getByRole('button', { name: 'Appliquer' }).click();
        await page.getByRole('button', { name: '👁 Aperçu' }).click();
        await page.locator('.canevas').getByText('2 produit(s)').waitFor();
      },
      racine: 'p-api',
      captures: ['50-p21-api-canevas', null, '51-p21-api-react', '52-p21-api-vue'],
      ports: [4183, 4184],
      // « au chargement » a déjà rempli le tableau : on attend la réponse avant de comparer.
      attendreAvant: '2 produit(s)',
      scenario: [
        { saisir: 'Recherche', valeur: 'pain' },
        { clic: 'Chercher' },
        { attendre: '1 produit(s)' },
        { comparer: 'après une recherche (GET)' },
        { clic: 'Commander' },
        { attendre: 'Commande reçue : pain' },
        { comparer: 'après une commande (POST)' },
      ],
    },
    // Phase 13 : un document construit DANS l'éditeur : une photo téléversée (réduite),
    // cadrée (point visible, zoom), utilisée deux fois. À l'export, elle doit devenir
    // UN fichier de src/assets, chargé et affiché comme dans le canevas.
    {
      nom: 'images',
      preparer: async () => {
        await page.getByRole('button', { name: '✎ Revenir à l’édition' }).click();
        await page.getByRole('button', { name: 'Nouveau document' }).click();
        const fichier = { name: 'paysage.jpg', mimeType: 'image/jpeg', buffer: await photo(page) };
        // La même photo deux fois, côte à côte : cadrée sur le soleil et zoomée, puis sur la droite.
        for (const [x, zoom, gauche] of [[25, 180, 16], [80, 100, 280]]) {
          await page.getByRole('button', { name: '+ Image', exact: true }).click();
          await page.getByLabel(/^Image/).setInputFiles(fichier);
          await page.getByText(/Image téléversée/).waitFor();
          await page.getByLabel('Point visible, horizontal (%)').fill(String(x));
          await page.getByLabel('Zoom (%)').fill(String(zoom));
          await page.getByLabel('Position X (px)').fill(String(gauche));
          await page.getByLabel('Position Y (px)').fill('16');
        }
        await page.getByRole('button', { name: '👁 Aperçu' }).click();
        const largeur = await page.locator('.canevas img').first().evaluate((i) => i.naturalWidth);
        if (largeur === 1600) ok('[images] Éditeur : la photo de 2 400 px a été réduite à 1 600 px au téléversement');
        else ko('[images] Éditeur : réduction', `largeur ${largeur}`);
      },
      captures: ['37-p13-images-canevas', null, '38-p13-images-react', '39-p13-images-vue'],
      ports: [4181, 4182],
      assets: ['image-1.jpg'],
    },
  ]) {
  // 1. L'éditeur, le document, le mode aperçu
  if (doc.preparer !== undefined) await doc.preparer();
  else await page.getByRole('button', { name: doc.bouton }).click();
  const racineCanevas = doc.racine === undefined ? page.locator('.canevas > [data-noeud-id]').first() : page.locator(`.canevas [data-noeud-id="${doc.racine}"]`);
  await imagesChargees(page);
  const reference = await racineCanevas.evaluate(signature, PROPRIETES);
  await racineCanevas.screenshot({ path: `${CAPTURES}/${doc.captures[0]}.png` });
  if (doc.captures[1] !== null) await page.screenshot({ path: `${CAPTURES}/${doc.captures[1]}.png` });
  ok(`[${doc.nom}] Canevas en aperçu : ${compter(reference)} éléments relevés`);
  // Phases 18-19 : le scénario qui CHANGE L'ÉTAT, dans le canevas : les références à chaque point « comparer ».
  const referencesScenario = new Map();
  if (doc.scenario !== undefined) {
    const echecs = await jouer(page.locator('.canevas'), page.locator('.canevas .notification'), doc.scenario, async (nom) =>
      referencesScenario.set(nom, await racineCanevas.evaluate(signature, PROPRIETES)),
    );
    if (echecs.length === 0) ok(`[${doc.nom}] Canevas : scénario joué (${doc.scenario.length} étapes, notifications vues)`);
    else ko(`[${doc.nom}] Canevas : scénario`, echecs.join(' ; '));
  }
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
    // Phase 13 : les images intégrées sont devenues des fichiers (une seule fois chacune).
    if (doc.assets !== undefined) {
      const assets = Object.keys(zip).filter((c) => c.includes('/src/assets/')).map((c) => c.split('/').pop());
      const code = Object.entries(zip).filter(([c]) => /\.(jsx|vue)$/.test(c)).map(([, o]) => new TextDecoder().decode(o)).join('');
      if (JSON.stringify(assets) === JSON.stringify(doc.assets) && !code.includes('data:image')) ok(`[${doc.nom}] ${cible.nom} : src/assets/${assets.join(', ')} ; aucune adresse data: dans le code`);
      else ko(`[${doc.nom}] ${cible.nom} : fichiers d’images`, `${assets.join(', ')} ; data: dans le code : ${code.includes('data:image')}`);
    }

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
    // Phase 19 : la même fenêtre que l'éditeur : une modale FIXE se place par rapport à la fenêtre.
    const pageProjet = await navigateur.newPage({ viewport: { width: 1440, height: 900 } });
    const erreursProjet = [];
    pageProjet.on('pageerror', (e) => erreursProjet.push(e.message));
    pageProjet.on('console', (m) => m.type() === 'error' && erreursProjet.push(m.text()));
    await pageProjet.goto(url);
    const racine = pageProjet.locator(cible.racine).first();
    await racine.waitFor();
    if (doc.attendreAvant !== undefined) await pageProjet.getByText(doc.attendreAvant).first().waitFor(); // phase 21 : la réponse « au chargement »
    await imagesChargees(pageProjet);
    const obtenu = await racine.evaluate(signature, PROPRIETES);
    const ecarts = comparer(reference, obtenu);
    if (ecarts.length === 0) ok(`[${doc.nom}] ${cible.nom} : PARITÉ avec le canevas sur ${compter(obtenu)} éléments × ${PROPRIETES.length + 5} critères`);
    else ko(`[${doc.nom}] ${cible.nom} : parité`, `${ecarts.length} écart(s) :\n   ${ecarts.slice(0, 15).join('\n   ')}`);
    // Phases 18-19 : le MÊME scénario dans l'application générée ; à chaque point, la même page.
    if (doc.scenario !== undefined) {
      const ecartsScenario = [];
      const echecs = await jouer(pageProjet.locator('body'), pageProjet.locator('.notification'), doc.scenario, async (nom) => {
        const obtenuIci = await pageProjet.locator(cible.racine).first().evaluate(signature, PROPRIETES);
        const e = comparer(referencesScenario.get(nom), obtenuIci);
        if (e.length > 0) ecartsScenario.push(`« ${nom} » : ${e.length} écart(s) : ${e.slice(0, 6).join(' | ')}`);
      });
      const points = doc.scenario.filter((e) => e.comparer !== undefined).length;
      if (echecs.length === 0 && ecartsScenario.length === 0) ok(`[${doc.nom}] ${cible.nom} : scénario joué ; PARITÉ aux ${points} points de comparaison, notifications vues`);
      else ko(`[${doc.nom}] ${cible.nom} : scénario`, [...echecs, ...ecartsScenario].join('\n   '));
    }
    // Phase 8 : la même navigation dans l'application GÉNÉRÉE, page par page.
    for (const [i, etape] of parcours.entries()) {
      await pageProjet.getByRole(etape.role, { name: etape.nom, exact: true }).first().click();
      await pageProjet.waitForFunction((c) => window.location.hash === `#${c}`, etape.chemin);
      // L'adresse change AVANT que React ou Vue n'affiche la nouvelle page : on attend
      // deux images (requestAnimationFrame), sinon on mesurerait l'ancienne page détachée.
      await pageProjet.evaluate(() => new Promise((fin) => requestAnimationFrame(() => requestAnimationFrame(fin))));
      await imagesChargees(pageProjet);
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
  await new Promise((fin) => api.close(fin));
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
