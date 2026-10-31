// Recette de bout en bout dans un VRAI navigateur (Chrome), sur la version
// construite (`vite build`), servie par `vite preview`.
// Déroule les scénarios S1 à S7 de l'étape 13 et enregistre des captures.
// Usage : pnpm recette   (depuis la racine du monodépôt)
import { mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { preview } from 'vite';
import { chromium } from 'playwright-core';

const CHROME = process.env.CHROME ?? '/usr/bin/google-chrome';
// Les captures montrent l'ÉTAT ACTUEL : elles vont dans docs/reference/.
// Celles des phases terminées (docs/0N-phase-…/captures/) restent figées.
const CAPTURES = resolve(import.meta.dirname, '../../../docs/reference/captures');
mkdirSync(CAPTURES, { recursive: true });

const serveur = await preview({ preview: { port: 4173, strictPort: true }, logLevel: 'silent' });
const url = serveur.resolvedUrls.local[0];
const navigateur = await chromium.launch({ executablePath: CHROME, headless: true });
const page = await navigateur.newPage({ viewport: { width: 1440, height: 900 } });

const erreursConsole = [];
page.on('console', (m) => m.type() === 'error' && erreursConsole.push(m.text()));
page.on('pageerror', (e) => erreursConsole.push(e.message));

const resultats = [];
async function scenario(nom, fn) {
  try {
    await fn();
    resultats.push(['✅', nom]);
  } catch (e) {
    resultats.push(['❌', `${nom} — ${e.message.split('\n')[0]}`]);
  }
}
function verifier(condition, message) {
  if (!condition) throw new Error(message);
}
const json = async () => JSON.parse(await page.getByLabel('Modèle pivot (JSON)', { exact: true }).textContent());
// Chrome refuse parfois une capture prise juste après un rechargement
// (« Unable to capture screenshot », phase 2, problème P2-07) : on attend
// l'affichage, puis on retente une fois.
async function capture(nom) {
  await page.locator('.canevas').waitFor();
  try {
    await page.screenshot({ path: `${CAPTURES}/${nom}.png` });
  } catch {
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${CAPTURES}/${nom}.png` });
  }
}
const dansCanevas = (id) => page.locator(`.canevas [data-noeud-id="${id}"]`);
async function editerJson(transformer) {
  await page.getByRole('button', { name: 'Modifier' }).click();
  const zone = page.getByLabel('Modèle pivot (JSON) en édition');
  await zone.fill(transformer(await zone.inputValue()));
  await page.getByRole('button', { name: 'Appliquer' }).click();
}

try {
  await page.goto(url);
  await page.evaluate(() => localStorage.clear());
  await page.reload();

  await scenario('S0 Démarrage : une Application (identifiant UUID) et sa page d’accueil', async () => {
    const doc = await json();
    verifier(Object.keys(doc.noeuds).length === 2, 'deux nœuds attendus : l’application et sa page (phase 8)');
    verifier(/^[0-9a-f-]{36}$/.test(doc.racineId), `UUID attendu, reçu ${doc.racineId}`);
    verifier(doc.noeuds[doc.racineId].composant === 'Application', 'racine Application (phase 8)');
    await capture('01-document-initial');
  });

  await page.getByRole('button', { name: 'Charger l’exemple' }).click();
  await capture('02-exemple-charge');

  await scenario('S1 Ajouter un Bouton dans la racine', async () => {
    await page.locator('.canevas').click({ position: { x: 5, y: 5 } }); // désélectionner
    await page.getByRole('button', { name: '+ Bouton', exact: true }).click();
    const doc = await json();
    const ajoutes = doc.noeuds.racine.enfants.filter((id) => !['t1', 'c1'].includes(id));
    verifier(ajoutes.length === 1, 'un nouvel enfant attendu dans racine.enfants');
    const nouveau = doc.noeuds[ajoutes[0]];
    verifier(nouveau.composant === 'Bouton' && nouveau.parentId === 'racine', 'nœud Bouton avec parentId racine');
    await capture('03-s1-bouton-ajoute');
  });

  await scenario('S2 Modifier le libellé dans le panneau (JSON à chaque frappe)', async () => {
    await dansCanevas('b1').click();
    const champ = page.getByLabel('Libellé');
    await champ.fill('');
    await champ.pressSequentially('Confirmer', { delay: 10 });
    verifier((await json()).noeuds.b1.proprietes.libelle === 'Confirmer', 'libellé dans le JSON');
    verifier((await dansCanevas('b1').textContent()) === 'Confirmer', 'libellé dans le canevas');
    await capture('04-s2-proprietes');
  });

  await scenario('S3 Modifier un libellé dans le JSON puis Appliquer', async () => {
    await editerJson((t) => t.replace('"Confirmer"', '"Envoyer"'));
    verifier((await dansCanevas('b1').textContent()) === 'Envoyer', 'canevas mis à jour');
    verifier((await page.locator('.arbre').textContent()).includes('Envoyer'), 'arbre mis à jour');
  });

  await scenario('S4 Ajouter un Texte à la main dans le JSON', async () => {
    await editerJson((t) => {
      const doc = JSON.parse(t);
      doc.noeuds.c1.enfants.push('t2');
      doc.noeuds.t2 = { id: 't2', composant: 'Texte', proprietes: { contenu: 'Écrit dans le JSON', taille: 'grand' }, parentId: 'c1', enfants: [] };
      return JSON.stringify(doc, null, 2);
    });
    verifier((await dansCanevas('t2').textContent()) === 'Écrit dans le JSON', 'nouveau texte visible');
    await capture('05-s4-ajout-par-json');
  });

  await scenario('S5a JSON qui viole le métamodèle : erreurs, document inchangé', async () => {
    const avant = await page.evaluate(() => localStorage.getItem('plateforme.document'));
    await editerJson((t) => {
      const doc = JSON.parse(t);
      doc.noeuds.t1.enfants = ['b1'];
      doc.noeuds.b2.proprietes.variante = 'fluo';
      return JSON.stringify(doc, null, 2);
    });
    const alerte = await page.getByRole('alert').textContent();
    verifier(alerte.includes('ENFANTS_INTERDITS') && alerte.includes('PROPRIETE_CHOIX_INVALIDE'), 'codes affichés');
    await capture('06-s5-erreurs-metamodele');
    const apres = await page.evaluate(() => localStorage.getItem('plateforme.document'));
    verifier(avant === apres, 'document enregistré inchangé');
    await page.getByRole('button', { name: 'Abandonner' }).click();
  });

  await scenario('S5b JSON syntaxiquement faux : message, document inchangé', async () => {
    const avant = await json();
    await editerJson((t) => t.replace(/,\s*"racineId"/, ' "racineId"'));
    verifier((await page.getByRole('alert').textContent()).includes('JSON invalide'), 'message de syntaxe');
    await capture('07-s5-erreur-syntaxe');
    await page.getByRole('button', { name: 'Abandonner' }).click();
    verifier(JSON.stringify(await json()) === JSON.stringify(avant), 'document inchangé');
  });

  await scenario('S6 Recharger la page : document conservé', async () => {
    const avant = await json();
    await page.reload();
    verifier(JSON.stringify(await json()) === JSON.stringify(avant), 'même document après rechargement');
  });

  await scenario('S7 Supprimer un Conteneur et tous ses descendants', async () => {
    await dansCanevas('c1').click({ position: { x: 3, y: 3 } });
    await page.getByRole('button', { name: 'Supprimer' }).click();
    const ids = Object.keys((await json()).noeuds);
    verifier(!['c1', 'b1', 'b2', 't2'].some((id) => ids.includes(id)), `descendants encore présents : ${ids}`);
    await capture('08-s7-suppression');
  });

  await scenario('Bonus Ctrl+Z restaure le Conteneur supprimé, Ctrl+Y le resupprime', async () => {
    await page.locator('.barre h1').click();
    await page.keyboard.press('Control+z');
    verifier(Object.hasOwn((await json()).noeuds, 'c1'), 'c1 restauré');
    await page.keyboard.press('Control+y');
    verifier(!Object.hasOwn((await json()).noeuds, 'c1'), 'c1 supprimé à nouveau');
    await page.keyboard.press('Control+z');
  });

  await scenario('Démo : construire une interface uniquement à la souris', async () => {
    await page.getByRole('button', { name: 'Nouveau document' }).click();
    await page.getByRole('button', { name: '+ Texte', exact: true }).click();
    await page.getByLabel('Contenu').fill('Inscription');
    await page.getByLabel('Taille', { exact: true }).selectOption('grand');
    await page.locator('.canevas').click({ position: { x: 5, y: 5 } });
    await page.getByRole('button', { name: '+ Conteneur', exact: true }).click();
    await page.getByLabel('Direction').selectOption('ligne');
    await page.getByLabel('Espacement (px)').fill('16');
    await page.getByRole('button', { name: '+ Bouton', exact: true }).click();
    await page.getByLabel('Libellé').fill('Créer mon compte');
    await page.getByRole('button', { name: '+ Bouton', exact: true }).click();
    await page.getByLabel('Libellé').fill('Plus tard');
    await page.getByLabel('Variante').selectOption('secondaire');
    const doc = await json();
    verifier(Object.keys(doc.noeuds).length === 6, '6 nœuds attendus (application, page et 4 éléments)');
    await capture('09-demo-construction-souris');
  });

  // --- Phase 3 : glisser-déposer RÉEL (souris) et déplacements ---
  const ligneArbre = (id) => page.locator(`[data-arbre-id="${id}"]`);
  async function chargerExemple() {
    await page.getByRole('button', { name: 'Charger l’exemple' }).click();
    await page.locator('.canevas').click({ position: { x: 5, y: 5 } });
  }
  /** Glisse `source` et relâche au point (fx, fy) de `cible`, en fractions de sa taille. */
  async function glisser(source, cible, fx = 0.5, fy = 0.5) {
    const boite = await cible.boundingBox();
    await source.dragTo(cible, { targetPosition: { x: boite.width * fx, y: boite.height * fy } });
  }
  /** Relâche dans la MARGE INTÉRIEURE gauche d'un conteneur : seul le conteneur est sous la souris. */
  async function glisserDansLaMarge(source, conteneur) {
    const boite = await conteneur.boundingBox();
    await source.dragTo(conteneur, { targetPosition: { x: 3, y: boite.height / 2 } });
  }

  await scenario('P3-1 Glisser « + Bouton » de la palette DANS un conteneur (sur sa marge intérieure)', async () => {
    await chargerExemple();
    await glisserDansLaMarge(page.getByRole('button', { name: '+ Bouton', exact: true }), dansCanevas('c1'));
    const doc = await json();
    verifier(doc.noeuds.c1.enfants.length === 3, `c1.enfants = ${doc.noeuds.c1.enfants}`);
    verifier(doc.noeuds[doc.noeuds.c1.enfants[2]].composant === 'Bouton', 'un Bouton ajouté à la fin de c1');
  });

  await scenario('P3-2 Glisser un élément du canevas vers un autre conteneur', async () => {
    await chargerExemple();
    await glisserDansLaMarge(dansCanevas('t1'), dansCanevas('c1'));
    const doc = await json();
    verifier(doc.noeuds.t1.parentId === 'c1', `t1.parentId = ${doc.noeuds.t1.parentId}`);
    verifier(JSON.stringify(doc.noeuds.racine.enfants) === '["c1"]', `racine.enfants = ${doc.noeuds.racine.enfants}`);
  });

  await scenario('P3-3 Dans un conteneur EN LIGNE : déposer à GAUCHE d’un bouton le place avant lui', async () => {
    await chargerExemple();
    await glisser(dansCanevas('b2'), dansCanevas('b1'), 0.15, 0.5);
    verifier(JSON.stringify((await json()).noeuds.c1.enfants) === '["b2","b1"]', 'b2 avant b1');
  });

  await scenario('P3-4 Dans l’ARBRE : déposer en bas d’une ligne place après', async () => {
    await chargerExemple();
    await glisser(ligneArbre('t1'), ligneArbre('b2'), 0.5, 0.85);
    const doc = await json();
    verifier(JSON.stringify(doc.noeuds.c1.enfants) === '["b1","b2","t1"]', `c1.enfants = ${doc.noeuds.c1.enfants}`);
  });

  await scenario('P3-5 Dépôt INTERDIT (un conteneur dans lui-même) : rien ne change', async () => {
    await chargerExemple();
    const avant = JSON.stringify(await json());
    await glisser(ligneArbre('c1'), ligneArbre('c1'), 0.5, 0.5);
    verifier(JSON.stringify(await json()) === avant, 'document inchangé');
  });

  await scenario('P3-6 Retour visuel pendant le glissement, puis Ctrl+Z annule le déplacement', async () => {
    await chargerExemple();
    const source = page.getByRole('button', { name: '+ Texte', exact: true });
    const cible = dansCanevas('c1');
    await source.hover();
    await page.mouse.down();
    // Au CENTRE de c1 se trouve un bouton (c1 est ajusté à son contenu) : on vise sa marge intérieure.
    const boite = await cible.boundingBox();
    await page.mouse.move(boite.x + 3, boite.y + boite.height / 2, { steps: 5 });
    await page.mouse.move(boite.x + 4, boite.y + boite.height / 2, { steps: 2 });
    verifier((await cible.getAttribute('class')).includes('depot-dedans'), 'indication « dedans » affichée');
    await capture('14-p3-glisser-retour-visuel');
    await page.mouse.up();
    verifier((await json()).noeuds.c1.enfants.length === 3, 'Texte déposé dans c1');
    await page.locator('.barre h1').click();
    await page.keyboard.press('Control+z');
    verifier((await json()).noeuds.c1.enfants.length === 2, 'Ctrl+Z a annulé l’ajout');
  });

  await scenario('P3-7 « ↓ Descendre » puis « ↑ Monter »', async () => {
    await chargerExemple();
    await dansCanevas('t1').click();
    await page.getByRole('button', { name: '↓ Descendre' }).click();
    verifier(JSON.stringify((await json()).noeuds.racine.enfants) === '["c1","t1"]', 'descendu');
    await page.getByRole('button', { name: '↑ Monter' }).click();
    verifier(JSON.stringify((await json()).noeuds.racine.enfants) === '["t1","c1"]', 'remonté');
    await capture('15-p3-monter-descendre');
  });

  // --- Phase 5 : 23 composants et zone libre (glisser-déposer RÉEL à la souris) ---
  await scenario('P5-1 « Charger la vitrine » : les 25 composants (23 de la phase 5, la Forme, les Onglets), en édition puis en aperçu', async () => {
    await page.getByRole('button', { name: 'Charger la vitrine' }).click();
    const doc = await json();
    verifier(new Set(Object.values(doc.noeuds).map((n) => n.composant)).size === 25, '25 composants');
    verifier((await dansCanevas('v-tableau').locator('tbody tr').count()) === 3, 'tableau de 3 lignes');
    verifier((await dansCanevas('v-l-badge').evaluate((e) => getComputedStyle(e).position)) === 'absolute', 'badge posé en absolu');
    await capture('19-p5-vitrine-edition');
    await page.getByRole('button', { name: '👁 Aperçu' }).click();
    verifier((await dansCanevas('v-pays').locator('select').inputValue()) === 'Cameroun', 'liste déroulante : valeur de départ');
    await page.locator('.colonne.centre').screenshot({ path: `${CAPTURES}/20-p5-vitrine-apercu.png` });
    await page.getByRole('button', { name: '✎ Revenir à l’édition' }).click();
  });

  await scenario('P5-2 En édition, cliquer sur une case la SÉLECTIONNE sans la cocher', async () => {
    const caseACocher = dansCanevas('v-cgu').locator('input');
    const avant = await caseACocher.isChecked();
    await dansCanevas('v-cgu').click();
    verifier((await caseACocher.isChecked()) === avant, 'case inchangée');
    verifier((await page.locator('.proprietes-entete strong').textContent()) === 'CaseACocher', 'case sélectionnée');
  });

  /** La page affichée d'un document (phase 8 : la première page de l'application). */
  const pageDe = (doc) => (doc.noeuds[doc.racineId].composant === 'Application' ? doc.noeuds[doc.racineId].enfants[0] : doc.racineId);

  /** Nouveau document (une page qui place librement) avec un Bouton ajouté par un clic : en (16, 16). */
  async function zoneAvecBouton() {
    await page.getByRole('button', { name: 'Nouveau document' }).click();
    await page.getByRole('button', { name: '+ Bouton', exact: true }).click();
    const doc = await json();
    const id = doc.noeuds[pageDe(doc)].enfants[0];
    return { zone: dansCanevas(pageDe(doc)), bouton: dansCanevas(id), id };
  }

  await scenario('P5-3 Glisser un élément DÉJÀ posé : il reste là où on le lâche', async () => {
    const { zone, bouton, id } = await zoneAvecBouton();
    verifier(JSON.stringify(((await json()).noeuds[id].proprietes)).includes('"x":16,"y":16'), 'ajout en (16, 16)');
    const z = await zone.boundingBox();
    const b = await bouton.boundingBox();
    // On tient le bouton à 6 px de son coin, et on lâche à (326, 214) dans la zone : (320, 208).
    await page.mouse.move(b.x + 6, b.y + 6);
    await page.mouse.down();
    await page.mouse.move(z.x + 200, z.y + 150, { steps: 6 });
    await page.mouse.move(z.x + 326, z.y + 214, { steps: 6 });
    verifier((await zone.getAttribute('class')).includes('depot-libre'), 'la zone s’allume');
    verifier((await zone.locator('.marqueur-libre').textContent()) === '320, 208', 'repère à (320, 208)');
    await capture('21-p5-zone-libre-glissement');
    await page.mouse.up();
    const p = (await json()).noeuds[id].proprietes;
    verifier(p.x === 320 && p.y === 208, `position (320, 208) attendue, reçue (${p.x}, ${p.y})`);
    const apres = await bouton.boundingBox();
    verifier(Math.round(apres.x - z.x) === 320 && Math.round(apres.y - z.y) === 208, 'le bouton est vraiment à cet endroit');
  });

  await scenario('P5-4 Glisser depuis la palette vers un point précis de la zone libre', async () => {
    const doc = await json();
    const zone = dansCanevas(pageDe(doc));
    const z = await zone.boundingBox();
    await page.getByRole('button', { name: '+ Image', exact: true }).dragTo(zone, { targetPosition: { x: 96, y: 240 } });
    const apres = await json();
    const image = Object.values(apres.noeuds).find((n) => n.composant === 'Image');
    verifier(image?.proprietes.x === 96 && image?.proprietes.y === 240, `image en (96, 240), reçue (${image?.proprietes.x}, ${image?.proprietes.y})`);
    verifier(z !== null, 'zone visible');
  });

  await scenario('P5-5 Flèches du clavier : 1 px, Maj : 8 px (phase 6) ; le panneau montre la position', async () => {
    const doc = await json();
    const id = doc.noeuds[pageDe(doc)].enfants[0];
    await dansCanevas(id).click();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Shift+ArrowUp');
    const p = (await json()).noeuds[id].proprietes;
    verifier(p.x === 322 && p.y === 200, `(322, 200) attendu, reçu (${p.x}, ${p.y})`);
    verifier((await page.getByLabel('Position X (px)').inputValue()) === '322', 'panneau à jour');
    await capture('22-p5-panneau-position');
  });

  // --- Phase 6 : placement fin ---
  /** Glisse l'élément de (dx, dy) à la souris. On s'éloigne d'abord : le navigateur ne
   *  démarre un glissement qu'après quelques pixels, puis on revient au point voulu. */
  async function glisserDe(element, dx, dy) {
    const r = await element.boundingBox();
    await page.mouse.move(r.x + 10, r.y + 10);
    await page.mouse.down();
    await page.mouse.move(r.x + 40, r.y + 40, { steps: 4 });
    await page.mouse.move(r.x + 10 + dx, r.y + 10 + dy, { steps: 4 });
    await page.mouse.up();
  }

  await scenario('P6-1 Un tout petit glissement (3 px à droite, 2 px en bas) déplace EXACTEMENT de 3 et 2 px', async () => {
    const doc = await json();
    const id = doc.noeuds[pageDe(doc)].enfants[0];
    const avant = doc.noeuds[id].proprietes;
    const r1 = await dansCanevas(id).boundingBox();
    await glisserDe(dansCanevas(id), 3, 2);
    const p = (await json()).noeuds[id].proprietes;
    verifier(p.x === avant.x + 3 && p.y === avant.y + 2, `(${avant.x + 3}, ${avant.y + 2}) attendu, reçu (${p.x}, ${p.y})`);
    const r2 = await dansCanevas(id).boundingBox();
    verifier(Math.round(r2.x - r1.x) === 3 && Math.round(r2.y - r1.y) === 2, 'déplacé de 3 et 2 px à l’écran');
  });

  await scenario('P6-2 « Grille 8 px » : le même glissement s’aligne sur la grille ; Alt l’annule', async () => {
    const doc = await json();
    const id = doc.noeuds[pageDe(doc)].enfants[0];
    await page.getByRole('button', { name: '⌗ Grille 8 px' }).click();
    await glisserDe(dansCanevas(id), 3, 2);
    const p = (await json()).noeuds[id].proprietes;
    verifier(p.x % 8 === 0 && p.y % 8 === 0, `multiples de 8 attendus, reçu (${p.x}, ${p.y})`);
    await capture('26-p6-grille-active');
    await page.keyboard.down('Alt');
    await glisserDe(dansCanevas(id), 3, 2);
    await page.keyboard.up('Alt');
    const q = (await json()).noeuds[id].proprietes;
    verifier(q.x === p.x + 3 && q.y === p.y + 2, `Alt : (${p.x + 3}, ${p.y + 2}) attendu, reçu (${q.x}, ${q.y})`);
    await page.getByRole('button', { name: '⌗ Grille 8 px' }).click(); // on rend l'état initial
  });

  // --- Phase 7 : redimensionner en tirant une poignée (vraie souris) ---
  async function tirerPoignee(sens, dx, dy) {
    const p = await page.locator(`[data-poignee="${sens}"]`).boundingBox();
    const x = p.x + p.width / 2;
    const y = p.y + p.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx / 2, y + dy / 2, { steps: 4 });
    await page.mouse.move(x + dx, y + dy, { steps: 4 });
    await page.mouse.up();
  }

  await scenario('P7-1 Tirer le coin d’un bouton : +80 px en largeur, +30 px en hauteur, en un seul Ctrl+Z', async () => {
    const doc = await json();
    const id = doc.noeuds[pageDe(doc)].enfants[0];
    await dansCanevas(id).click();
    const avant = await dansCanevas(id).boundingBox();
    await tirerPoignee('se', 80, 30);
    const apres = await dansCanevas(id).boundingBox();
    verifier(Math.round(apres.width - avant.width) === 80 && Math.round(apres.height - avant.height) === 30, `taille à l’écran : +${Math.round(apres.width - avant.width)}, +${Math.round(apres.height - avant.height)}`);
    const p = (await json()).noeuds[id].proprietes;
    verifier(p.largeur === Math.round(avant.width) + 80 && p.hauteur === Math.round(avant.height) + 30, `modèle : ${p.largeur} × ${p.hauteur}`);
    await capture('27-p7-redimensionnement');
    await page.locator('.barre h1').click();
    await page.keyboard.press('Control+z');
    const q = (await json()).noeuds[id].proprietes;
    verifier(!q.largeur && !q.hauteur, 'un seul Ctrl+Z annule largeur ET hauteur');
  });

  await scenario('P7-2 Tirer le bord droit : seule la largeur change', async () => {
    const doc = await json();
    const id = doc.noeuds[pageDe(doc)].enfants[0];
    await dansCanevas(id).click();
    const avant = await dansCanevas(id).boundingBox();
    await tirerPoignee('e', 57, 40);
    const apres = await dansCanevas(id).boundingBox();
    verifier(Math.round(apres.width - avant.width) === 57 && Math.round(apres.height) === Math.round(avant.height), 'largeur +57, hauteur inchangée');
    const p = (await json()).noeuds[id].proprietes;
    verifier(!p.hauteur, 'aucune hauteur choisie (0 = automatique)');
  });

  await scenario('P14-1 Tirer le bord GAUCHE, puis le coin haut gauche : le bord opposé ne bouge pas à l’écran', async () => {
    const doc = await json();
    const id = doc.noeuds[pageDe(doc)].enfants[0];
    await dansCanevas(id).click();
    await page.getByLabel('Position X (px)').fill('120');
    await page.getByLabel('Position Y (px)').fill('80');
    const avant = await dansCanevas(id).boundingBox();
    const droite = (b) => Math.round(b.x + b.width);
    const bas = (b) => Math.round(b.y + b.height);
    await tirerPoignee('w', -40, 0);
    let apres = await dansCanevas(id).boundingBox();
    verifier(Math.round(apres.width - avant.width) === 40 && droite(apres) === droite(avant), `bord gauche : +${Math.round(apres.width - avant.width)} px, bord droit ${droite(avant)} → ${droite(apres)}`);
    let p = (await json()).noeuds[id].proprietes;
    verifier(p.x === 80 && p.largeur === Math.round(avant.width) + 40, `modèle : x ${p.x}, largeur ${p.largeur}`);
    await tirerPoignee('nw', 20, -30);
    apres = await dansCanevas(id).boundingBox();
    verifier(droite(apres) === droite(avant) && bas(apres) === bas(avant), 'coin haut gauche : bords droit et bas immobiles');
    p = (await json()).noeuds[id].proprietes;
    verifier(p.x === 100 && p.y === 50, `modèle : (${p.x}, ${p.y})`);
    await capture('40-p14-poignees');
    await page.locator('.barre h1').click();
    await page.keyboard.press('Control+z');
    p = (await json()).noeuds[id].proprietes;
    verifier(p.x === 80 && p.y === 80, 'un seul Ctrl+Z annule taille ET position');
  });

  await scenario('P17-1 Tourner un élément avec la poignée (Maj : 15°), puis l’agrandir dans SON axe', async () => {
    await page.getByRole('button', { name: 'Nouveau document' }).click();
    await page.getByRole('button', { name: '+ Bouton', exact: true }).click();
    const doc = await json();
    const id = doc.noeuds[pageDe(doc)].enfants[0];
    await page.getByLabel('Position X (px)').fill('200');
    await page.getByLabel('Position Y (px)').fill('150');
    const centre = async () => {
      const b = await dansCanevas(id).boundingBox();
      return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
    };
    const c = await centre();
    // La poignée ronde, au-dessus ; on l'amène à DROITE du centre, Maj enfoncée : 90°.
    const p = await page.locator('[data-poignee="rotation"]').boundingBox();
    await page.mouse.move(p.x + p.width / 2, p.y + p.height / 2);
    await page.keyboard.down('Shift');
    await page.mouse.down();
    await page.mouse.move(c.x + 60, c.y - 30, { steps: 5 });
    await page.mouse.move(c.x + 120, c.y + 3, { steps: 5 });
    await page.mouse.up();
    await page.keyboard.up('Shift');
    let q = (await json()).noeuds[id].proprietes;
    verifier(q.rotation === 90, `rotation ${q.rotation}`);
    verifier((await dansCanevas(id).evaluate((e) => getComputedStyle(e).transform)).startsWith('matrix(0, 1, -1, 0'), 'tourné de 90° à l’écran');
    await capture('44-p17-rotation');
    // Tourné de 90°, son bord droit est en BAS : on le tire vers le bas de 40 px.
    const largeur = await dansCanevas(id).evaluate((e) => e.offsetWidth);
    await tirerPoignee('e', 0, 40);
    q = (await json()).noeuds[id].proprietes;
    verifier(q.largeur === largeur + 40, `largeur ${largeur} → ${q.largeur}`);
    const apres = await centre();
    // Le bord du HAUT (son bord gauche, avant rotation) reste en place : le centre descend de 20.
    verifier(Math.abs(apres.x - c.x) < 2 && Math.abs(apres.y - c.y - 20) < 2, `centre (${Math.round(apres.x - c.x)}, ${Math.round(apres.y - c.y)}) : (0, 20) attendu`);
  });

  // --- Phase 8 : plusieurs pages et navigation ---
  // Les onglets des PAGES (le composant Onglets, phase 19, a aussi des role="tab").
  const barrePages = () => page.getByRole('tablist', { name: 'Pages de l’application' });
  const onglet = (nom) => barrePages().getByRole('tab', { name: nom });

  await scenario('P8-1 « Charger le site » : un onglet par page ; le canevas n’affiche que la page courante', async () => {
    await page.getByRole('button', { name: 'Charger le site' }).click();
    verifier((await barrePages().getByRole('tab').count()) === 3, '3 onglets');
    verifier((await onglet(/Accueil/).getAttribute('aria-selected')) === 'true', 'accueil affiché');
    verifier((await dansCanevas('c-champ').count()) === 0, 'la page Contact n’est pas affichée');
    await capture('28-p8-site-edition');
    await onglet(/Services/).click();
    verifier((await dansCanevas('s-titre').count()) === 1, 'page Services affichée');
    verifier((await page.getByLabel(/^Chemin \(adresse\)/).inputValue()) === '/services', 'la page est sélectionnée');
  });

  await scenario('P8-2 En aperçu, les boutons et les liens mènent aux pages', async () => {
    await onglet(/Accueil/).click();
    await page.getByRole('button', { name: '👁 Aperçu' }).click();
    await page.locator('.canevas').getByRole('button', { name: 'Découvrir nos services' }).click();
    verifier((await dansCanevas('s-titre').count()) === 1, 'bouton → Services');
    await page.locator('.canevas').getByRole('button', { name: 'Prendre rendez-vous' }).click();
    verifier((await dansCanevas('c-champ').count()) === 1, 'bouton → Contact');
    await page.locator('.canevas').getByRole('link', { name: 'Accueil' }).click();
    verifier((await dansCanevas('a-bouton').count()) === 1, 'lien → Accueil');
    verifier(page.url().indexOf('#') === -1, 'l’éditeur ne change pas d’adresse');
    await page.getByRole('button', { name: '✎ Revenir à l’édition' }).click();
  });

  await scenario('P8-3 « + Page », puis un élément posé dans la nouvelle page, et un bouton qui y mène', async () => {
    await page.getByRole('button', { name: '+ Page' }).click();
    verifier((await onglet(/Page 2/).getAttribute('aria-selected')) === 'true', 'nouvelle page affichée');
    await page.getByRole('button', { name: '+ Titre', exact: true }).click();
    const doc = await json();
    const nouvelle = Object.values(doc.noeuds).find((n) => n.proprietes.chemin === '/page-2');
    const titre = Object.values(doc.noeuds).find((n) => n.composant === 'Titre' && n.parentId === nouvelle.id);
    verifier(titre !== undefined, 'titre ajouté DANS la nouvelle page');
    await onglet(/Accueil/).click();
    await dansCanevas('a-bouton').click();
    await page.getByLabel('Aller à la page (au clic)').selectOption({ label: 'Page 2 (/page-2)' });
    verifier((await json()).noeuds['a-bouton'].proprietes.versPage === nouvelle.id, 'le bouton mène à la nouvelle page');
  });

  await scenario('P8-4 Taper un nouveau chemin (valeurs intermédiaires invalides) ; un chemin pris est refusé', async () => {
    await onglet(/Page 2/).click();
    const chemin = page.getByLabel(/^Chemin \(adresse\)/);
    await chemin.fill('');
    await chemin.pressSequentially('/equipe');
    verifier((await chemin.inputValue()) === '/equipe', 'le champ garde la saisie');
    const doc = await json();
    verifier(Object.values(doc.noeuds).some((n) => n.proprietes.chemin === '/equipe'), 'chemin enregistré');
    await chemin.fill('/contact');
    verifier((await page.getByRole('alert').textContent()).includes('VALEUR_EN_DOUBLE'), 'chemin pris : message');
    await capture('29-p8-chemin-en-double');
    await page.locator('.barre h1').click();
    verifier((await chemin.inputValue()) === '/equipe', 'en quittant : la valeur du modèle revient');
  });

  // --- Phase 9 : le thème de l'application ---
  await scenario('P9-1 « 🎨 Thème » : changer la couleur primaire recolore tous les boutons primaires', async () => {
    await page.getByRole('button', { name: 'Charger le site' }).click();
    const fondDu = (id) => dansCanevas(id).evaluate((e) => getComputedStyle(e).backgroundColor);
    verifier((await fondDu('a-bouton')) === 'rgb(157, 23, 77)', 'thème du site (prune)');
    await page.getByRole('button', { name: '🎨 Thème' }).click();
    verifier((await page.locator('.proprietes input[type="color"]').count()) === 8, '8 couleurs');
    await page.getByLabel('Couleur primaire').fill('#0f766e');
    verifier((await fondDu('a-bouton')) === 'rgb(15, 118, 110)', 'bouton recoloré');
    verifier((await dansCanevas('p-accueil-nav').evaluate((e) => getComputedStyle(e).backgroundColor)) === 'rgb(15, 118, 110)', 'bandeau recoloré aussi');
    await capture('33-p9-theme');
    await page.locator('.barre h1').click();
    await page.keyboard.press('Control+z');
    verifier((await fondDu('a-bouton')) === 'rgb(157, 23, 77)', 'Ctrl+Z rend le thème d’avant');
  });

  // --- Phase 10 : propriétés communes (taille, fond) pour TOUS les éléments ---
  await scenario('P10-1 Redimensionner un bouton EN FLUX (dans une ligne) à la souris, puis au clavier', async () => {
    await chargerExemple();
    await dansCanevas('b1').click();
    const avant = await dansCanevas('b1').boundingBox();
    await tirerPoignee('se', 60, 20);
    const apres = await dansCanevas('b1').boundingBox();
    verifier(Math.round(apres.width - avant.width) === 60 && Math.round(apres.height - avant.height) === 20, `+60 × +20 à l’écran, reçu +${Math.round(apres.width - avant.width)} × +${Math.round(apres.height - avant.height)}`);
    await page.getByLabel('Largeur (px)').fill('200');
    verifier(Math.round((await dansCanevas('b1').boundingBox()).width) === 200, 'largeur saisie : 200 px');
  });

  await scenario('P10-2 Une couleur de fond libre sur un texte', async () => {
    await dansCanevas('t1').click();
    await page.getByLabel('Couleur de fond').selectOption({ label: 'Personnalisée…' });
    await page.getByLabel('Couleur personnalisée').fill('#ffcc00');
    verifier((await dansCanevas('t1').evaluate((e) => getComputedStyle(e).backgroundColor)) === 'rgb(255, 204, 0)', 'fond jaune');
    await capture('34-p10-taille-et-fond');
  });

  // --- Phase 12 : ergonomie ---
  await scenario('P12-1 Tirer les séparateurs : la palette, les propriétés et le JSON s’agrandissent', async () => {
    const tirerSeparateur = async (nom, dx, dy) => {
      const b = await page.getByRole('separator', { name: nom }).boundingBox();
      await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
      await page.mouse.down();
      await page.mouse.move(b.x + b.width / 2 + dx, b.y + b.height / 2 + dy, { steps: 6 });
      await page.mouse.up();
    };
    const largeur = (sel) => page.locator(sel).evaluate((e) => Math.round(e.getBoundingClientRect().width));
    const g0 = await largeur('.gauche');
    await tirerSeparateur('Largeur de la palette et de l’arbre', 80, 0);
    verifier((await largeur('.gauche')) === g0 + 80, 'palette +80 px');
    const d0 = await largeur('.droite');
    await tirerSeparateur('Largeur du panneau des propriétés', -120, 0);
    verifier((await largeur('.droite')) === d0 + 120, 'propriétés +120 px');
    const h0 = await page.locator('.section-json').evaluate((e) => Math.round(e.getBoundingClientRect().height));
    await tirerSeparateur('Hauteur du modèle pivot (JSON)', 0, -100);
    const h1 = await page.locator('.section-json').evaluate((e) => Math.round(e.getBoundingClientRect().height));
    verifier(h1 === h0 + 100, `JSON +100 px (reçu ${h1 - h0})`);
  });

  await scenario('P12-2 Éditeur d’options et éditeur de tableau', async () => {
    await page.getByRole('button', { name: 'Nouveau document' }).click();
    await page.getByRole('button', { name: '+ Tableau', exact: true }).click();
    await page.getByRole('button', { name: '+ Ajouter une ligne' }).click();
    await page.getByRole('button', { name: '+ Ajouter une colonne' }).click();
    await page.getByLabel('Ligne 3, colonne 4').fill('Douala');
    const doc = await json();
    const tableau = Object.values(doc.noeuds).find((n) => n.composant === 'Tableau');
    verifier(tableau.proprietes.entetes === 'Nom;Rôle;Ville;Colonne 4', 'en-têtes');
    verifier(tableau.proprietes.lignes.split('\n')[2] === ';;;Douala', 'cellule saisie');
    verifier((await dansCanevas(tableau.id).locator('tbody tr').count()) === 3, '3 lignes dans le canevas');
    await capture('35-p12-editeur-tableau');
    await page.locator('.canevas').click({ position: { x: 5, y: 5 } });
    await page.getByRole('button', { name: '+ Liste déroulante', exact: true }).click();
    await page.getByRole('button', { name: '+ Ajouter une option' }).click();
    await page.getByLabel('Option 4', { exact: true }).fill('Côte d’Ivoire');
    const liste = Object.values((await json()).noeuds).find((n) => n.composant === 'ListeDeroulante');
    verifier(liste.proprietes.options.endsWith('Côte d’Ivoire'), 'option ajoutée');
  });

  // --- Phase 13 : images ---
  /** Une « photo » de 1 200 × 600 px dessinée dans le navigateur (PNG) : un disque blanc à gauche. */
  const photo = async () =>
    Buffer.from(
      (
        await page.evaluate(() => {
          const toile = Object.assign(document.createElement('canvas'), { width: 1200, height: 600 });
          const c = toile.getContext('2d');
          c.fillStyle = '#1d4ed8';
          c.fillRect(0, 0, 1200, 600);
          c.fillStyle = '#ffffff';
          c.beginPath();
          c.arc(300, 200, 110, 0, Math.PI * 2);
          c.fill();
          return toile.toDataURL('image/png');
        })
      ).split(',')[1],
      'base64',
    );
  const imageDuModele = async () => Object.values((await json()).noeuds).find((n) => n.composant === 'Image');

  await scenario('P13-1 Téléverser une photo, puis la cadrer à la souris (point visible, zoom)', async () => {
    await page.getByRole('button', { name: 'Nouveau document' }).click();
    await page.getByRole('button', { name: '+ Image', exact: true }).click();
    await page.getByLabel(/^Image/).setInputFiles({ name: 'photo.png', mimeType: 'image/png', buffer: await photo() });
    await page.getByText(/Image téléversée/).waitFor();
    let image = await imageDuModele();
    verifier(image.proprietes.source.startsWith('data:image/png;base64,'), 'image rangée dans le modèle');
    verifier((await page.getByText(/Images téléversées abrégées/).count()) === 1, 'JSON abrégé à l’affichage');
    // Un clic dans l'aperçu du cadrage, au quart gauche et au tiers haut : le point visible.
    const zone = page.getByRole('group', { name: /Point visible de l’image/ });
    await zone.scrollIntoViewIfNeeded(); // le panneau des propriétés défile (phase 12)
    const b = await zone.boundingBox();
    await page.mouse.click(b.x + b.width * 0.25, b.y + b.height * 0.33);
    image = await imageDuModele();
    verifier(Math.abs(image.proprietes.cadrageX - 25) <= 1 && Math.abs(image.proprietes.cadrageY - 33) <= 1, `point visible (${image.proprietes.cadrageX}, ${image.proprietes.cadrageY})`);
    // Le zoom : on tire le curseur jusqu'au bout ; UNE commande au lâcher.
    await page.getByRole('slider').scrollIntoViewIfNeeded();
    const curseur = await page.getByRole('slider').boundingBox();
    await page.mouse.move(curseur.x + 4, curseur.y + curseur.height / 2);
    await page.mouse.down();
    await page.mouse.move(curseur.x + curseur.width + 20, curseur.y + curseur.height / 2, { steps: 8 });
    await page.mouse.up();
    image = await imageDuModele();
    verifier(image.proprietes.zoom === 400, `zoom ${image.proprietes.zoom}`);
    const style = await dansCanevas(image.id).locator('img').evaluate((i) => [getComputedStyle(i).objectPosition, getComputedStyle(i).transform]);
    verifier(style[0] === '25% 33%' && style[1] === 'matrix(4, 0, 0, 4, 0, 0)', `rendu du cadrage ${style}`);
    await capture('36-p13-cadrage');
    // Un seul Ctrl+Z annule tout le geste du zoom.
    await page.keyboard.press('Control+z');
    verifier((await imageDuModele()).proprietes.zoom === 100, 'un Ctrl+Z pour le geste');
  });

  await scenario('P13-2 Lâcher un fichier sur l’image du canevas ; un fichier qui n’est pas une image est refusé', async () => {
    const image = await imageDuModele();
    const deposer = async (nom, type, octets) => {
      const transfert = await page.evaluateHandle(
        ([n, t, o]) => {
          const d = new DataTransfer();
          d.items.add(new File([new Uint8Array(o)], n, { type: t }));
          return d;
        },
        [nom, type, [...octets]],
      );
      await dansCanevas(image.id).dispatchEvent('dragover', { dataTransfer: transfert });
      await dansCanevas(image.id).dispatchEvent('drop', { dataTransfer: transfert });
    };
    const avant = (await imageDuModele()).proprietes.source;
    await deposer('notes.txt', 'text/plain', Buffer.from('bonjour'));
    await page.getByText(/n’est pas une image prise en charge/).waitFor();
    verifier((await imageDuModele()).proprietes.source === avant, 'refusé : image inchangée');
    // Une autre image (SVG), lâchée sur l'image : elle la remplace, sans quitter l'éditeur.
    await deposer('logo.svg', 'image/svg+xml', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="#c00"/></svg>'));
    await page.waitForFunction(() => document.querySelector('.canevas img')?.getAttribute('src')?.startsWith('data:image/svg+xml'));
    verifier(page.url().startsWith('http://localhost'), 'toujours dans l’éditeur');
  });

  // --- Phase 15 : mise en forme du texte ---
  await scenario('P15-1 Mettre en forme un passage (sélection + G, Ctrl+I) puis tout l’élément (barre, police)', async () => {
    await page.getByRole('button', { name: 'Nouveau document' }).click();
    await page.getByRole('button', { name: '+ Texte', exact: true }).click();
    const zone = page.getByLabel(/^Contenu/);
    await zone.fill('Un mot vraiment important');
    // Sélectionner « important » au clavier (Fin, puis Maj + Ctrl + ←), comme un utilisateur.
    await zone.press('End');
    await zone.press('Control+Shift+ArrowLeft');
    await page.getByRole('button', { name: 'Gras (sélection)' }).click();
    // « vraiment » sélectionné, puis Ctrl+I.
    await zone.evaluate((z) => z.setSelectionRange(7, 15));
    await zone.press('Control+i');
    const texte = Object.values((await json()).noeuds).find((n) => n.composant === 'Texte');
    verifier(texte.proprietes.contenu === 'Un mot *vraiment* **important**', `contenu : ${texte.proprietes.contenu}`);
    const p = dansCanevas(texte.id);
    verifier((await p.locator('strong').textContent()) === 'important', '<strong> dans le canevas');
    verifier((await p.locator('em').evaluate((e) => getComputedStyle(e).fontStyle)) === 'italic', '<em> en italique à l’écran');
    // Tout l'élément : souligné par la barre, police Georgia, majuscules.
    const barre = page.getByRole('toolbar', { name: 'Mise en forme du texte' });
    await barre.getByRole('button', { name: 'Souligné' }).click();
    await page.getByLabel('Police').selectOption('Georgia');
    await page.getByLabel('Casse').selectOption('majuscules');
    const style = await p.evaluate((e) => [getComputedStyle(e).textDecorationLine, getComputedStyle(e).fontFamily, getComputedStyle(e).textTransform]);
    verifier(style[0] === 'underline' && style[1].startsWith('Georgia') && style[2] === 'uppercase', `rendu : ${style}`);
    verifier((await barre.getByRole('button', { name: 'Souligné' }).getAttribute('aria-pressed')) === 'true', 'le bouton dit son état');
    await capture('41-p15-mise-en-forme');
  });

  // --- Phase 16 : les formes ---
  await scenario('P16-1 Une forme découpée pour de vrai : le coin d’un triangle n’est pas la forme, son centre si', async () => {
    await page.getByRole('button', { name: 'Nouveau document' }).click();
    await page.getByRole('button', { name: '+ Triangle', exact: true }).click();
    const forme = Object.values((await json()).noeuds).find((n) => n.composant === 'Forme');
    const b = await dansCanevas(forme.id).boundingBox();
    // Ce que le navigateur trouve SOUS un point : la découpe vaut aussi pour la souris.
    const sous = (x, y) => page.evaluate(([px, py]) => document.elementFromPoint(px, py)?.closest('[data-noeud-id]')?.getAttribute('data-noeud-id'), [x, y]);
    verifier((await sous(b.x + b.width / 2, b.y + b.height * 0.7)) === forme.id, 'le centre est la forme');
    verifier((await sous(b.x + 4, b.y + 4)) !== forme.id, 'le coin haut gauche n’est PAS la forme');
    // Changer de forme sur les aperçus, puis un dégradé conique et un contour.
    await page.getByRole('radio', { name: 'étoile', exact: true }).click();
    await page.getByLabel('Remplissage', { exact: true }).selectOption('dégradé conique');
    await page.getByLabel('Contour (px)').fill('3');
    const style = await dansCanevas(forme.id).evaluate((e) => [getComputedStyle(e.firstElementChild).clipPath.slice(0, 8), getComputedStyle(e.firstElementChild).backgroundImage.slice(0, 15), getComputedStyle(e).filter.slice(0, 11)]);
    verifier(style.join('|') === 'polygon(|conic-gradient(|drop-shadow', `rendu : ${style.join(' | ')}`);
    await page.getByRole('radiogroup', { name: 'Forme' }).scrollIntoViewIfNeeded();
    await capture('43-p16-choix-forme');
    await page.getByRole('button', { name: 'Charger la vitrine' }).click();
    await dansCanevas('v-formes').scrollIntoViewIfNeeded();
    await dansCanevas('v-formes').screenshot({ path: `${CAPTURES}/42-p16-formes.png` });
  });

  // --- Phase 18 : la logique ---
  await scenario('P18-1 Un compteur construit à la souris : variable, texte lié, bouton à actions, aperçu', async () => {
    await page.getByRole('button', { name: 'Nouveau document' }).click();
    await page.getByRole('button', { name: '+ Variable' }).click();
    await page.getByLabel(/^Nom/).fill('clics'); // libellé « Nom * » (obligatoire)
    await page.getByLabel('Type').selectOption('nombre');
    await page.getByLabel('Valeur de départ').fill('0');
    await page.getByRole('tab', { name: /Accueil/ }).click();
    await page.getByRole('button', { name: '+ Texte', exact: true }).click();
    await page.getByLabel(/^Contenu/).fill('Clics : ');
    await page.getByLabel('Insérer une variable').selectOption('clics');
    await page.getByRole('button', { name: '+ Bouton', exact: true }).click();
    await page.getByLabel(/^Libellé/).fill('Cliquer');
    await page.getByRole('button', { name: '+ Ajouter une action' }).click();
    await page.getByLabel('Nouvelle valeur de l’action 1').fill('clics + 1');
    await page.getByRole('button', { name: '+ Ajouter une action' }).click();
    await page.getByLabel('Action 2', { exact: true }).selectOption('notifier');
    await page.getByLabel('Message de l’action 2').fill('"Clic n° " + clics');
    const doc = await json();
    const bouton = Object.values(doc.noeuds).find((n) => n.composant === 'Bouton');
    verifier(bouton.proprietes.actions === 'définir clics = clics + 1\nnotifier "Clic n° " + clics', `actions : ${JSON.stringify(bouton.proprietes.actions)}`);
    const texte = Object.values(doc.noeuds).find((n) => n.composant === 'Texte');
    verifier(texte.proprietes.contenu === 'Clics : {{ clics }}', `texte : ${texte.proprietes.contenu}`);
    await capture('45-p18-actions');
    await page.getByRole('button', { name: '👁 Aperçu' }).click();
    for (let i = 0; i < 3; i++) await page.locator('.canevas').getByRole('button', { name: 'Cliquer' }).click();
    verifier((await dansCanevas(texte.id).textContent()) === 'Clics : 3', 'le texte suit la variable');
    await page.locator('.canevas .notification').filter({ hasText: 'Clic n° 3' }).waitFor();
    await capture('46-p18-apercu');
    await page.getByRole('button', { name: '✎ Revenir à l’édition' }).click();
  });

  // --- Phase 19 : formulaire relié, modale, onglets, affichage conditionnel ---
  await scenario('P19-1 Le site en aperçu : la modale, un champ relié qui change le prénom partout, les onglets, un badge conditionnel', async () => {
    await page.getByRole('button', { name: 'Charger le site' }).click();
    verifier((await dansCanevas('a-modale').count()) === 0, 'modale fermée : absente en édition');
    await page.getByRole('button', { name: '👁 Aperçu' }).click();
    await page.locator('.canevas').getByRole('button', { name: 'Prendre rendez-vous' }).click();
    const modale = dansCanevas('a-modale');
    verifier((await modale.evaluate((m) => getComputedStyle(m).position)) === 'fixed', 'modale fixe en aperçu');
    await page.getByLabel('Votre prénom', { exact: true }).fill('Fatou');
    verifier((await page.getByRole('heading', { name: 'Rendez-vous de Fatou' }).count()) === 1, 'le titre suit le champ');
    await capture('47-p19-modale');
    await page.locator('.canevas').getByRole('button', { name: 'Valider' }).click();
    verifier((await dansCanevas('a-modale').count()) === 0, 'Valider ferme la modale');
    verifier((await dansCanevas('a-compteur').textContent()).includes('Bonjour Fatou'), 'le prénom a changé partout');
    await page.locator('.canevas').getByRole('tab', { name: 'Retouches' }).click();
    verifier((await dansCanevas('a-o2').count()) === 1 && (await dansCanevas('a-o1').count()) === 0, 'onglet Retouches');
    for (let i = 0; i < 3; i++) await page.locator('.canevas').getByRole('button', { name: /^Compter/ }).click();
    verifier((await dansCanevas('a-fidele').count()) === 1, 'badge à 3 visites');
    await capture('48-p19-onglets-badge');
    await page.getByRole('button', { name: '✎ Revenir à l’édition' }).click();
  });

  // --- Phase 20 : listes répétées et données ---
  await scenario('P20-1 Une liste répétée construite à la souris : variable liste, « Répéter pour », element.nom ; ajout en aperçu', async () => {
    await page.getByRole('button', { name: 'Nouveau document' }).click();
    await page.getByRole('button', { name: '+ Variable' }).click();
    await page.getByLabel(/^Nom/).fill('courses');
    await page.getByLabel('Type').selectOption('liste');
    await page.getByLabel('Valeur de départ').fill('[{"nom": "Pain"}, {"nom": "Lait"}]');
    await page.getByRole('tab', { name: /Accueil/ }).click();
    await page.getByRole('button', { name: '+ Colonne', exact: true }).click();
    await page.getByLabel(/^Répéter pour/).fill('courses');
    await page.getByRole('button', { name: '+ Texte', exact: true }).click();
    await page.getByLabel(/^Contenu/).fill('{{ index + 1 }}. {{ element.nom }}');
    const doc = await json();
    const texte = Object.values(doc.noeuds).find((n) => n.composant === 'Texte');
    verifier((await page.locator(`.canevas [data-noeud-id="${texte.id}"]`).allTextContents()).join(' | ') === '1. Pain | 2. Lait', 'deux copies du modèle');
    await capture('49-p20-liste-repetee');
    await page.getByRole('button', { name: '👁 Aperçu' }).click();
    verifier((await page.locator(`.canevas [data-noeud-id="${texte.id}"]`).count()) === 2, 'en aperçu aussi');
    await page.getByRole('button', { name: '✎ Revenir à l’édition' }).click();
  });

  // --- Phase 21 : requêtes (API) ---
  await scenario('P21-1 Une requête construite à la souris (adresse data: JSON), appelée par un bouton : la réponse s’affiche', async () => {
    await page.getByRole('button', { name: 'Nouveau document' }).click();
    await page.getByRole('button', { name: '+ Variable' }).click();
    await page.getByLabel(/^Nom/).fill('temps');
    await page.getByRole('button', { name: '+ Requête' }).click();
    // Une adresse « data: » : une vraie réponse JSON, sans serveur (le navigateur la sert lui-même).
    await page.getByLabel(/^Adresse/).fill('data:application/json,{"meteo": {"temp": 31}}');
    await page.getByLabel('Ranger la réponse dans').selectOption('temps');
    await page.getByLabel(/^Extraire/).fill('reponse.meteo.temp');
    await page.getByRole('tab', { name: /Accueil/ }).click();
    await page.getByRole('button', { name: '+ Texte', exact: true }).click();
    await page.getByLabel(/^Contenu/).fill('Il fait {{ temps }} °C');
    await page.getByRole('button', { name: '+ Bouton', exact: true }).click();
    await page.getByLabel(/^Libellé/).fill('Météo');
    await page.getByRole('button', { name: '+ Ajouter une action' }).click();
    await page.getByLabel('Action 1', { exact: true }).selectOption('appeler');
    const doc = await json();
    const bouton = Object.values(doc.noeuds).find((n) => n.composant === 'Bouton');
    verifier(bouton.proprietes.actions === 'appeler requete1', `actions : ${bouton.proprietes.actions}`);
    await capture('53-p21-requete');
    await page.getByRole('button', { name: '👁 Aperçu' }).click();
    await page.locator('.canevas').getByRole('button', { name: 'Météo' }).click();
    await page.locator('.canevas').getByText('Il fait 31 °C').waitFor();
    await page.getByRole('button', { name: '✎ Revenir à l’édition' }).click();
  });

  // --- Phase 4 : format d'échange imbriqué ---
  const panneauJson = () => page.getByLabel('Modèle pivot (JSON)', { exact: true });

  await scenario('P4-1 « Imbriqué » : le même document en poupées russes, téléchargeable', async () => {
    await chargerExemple();
    await page.getByRole('button', { name: 'Imbriqué' }).click();
    const imbrique = JSON.parse(await panneauJson().textContent());
    verifier(imbrique.format === 'pivot-imbrique', 'champ format');
    verifier(JSON.stringify(imbrique.racine.enfants[1].enfants.map((e) => e.id)) === '["b1","b2"]', 'boutons DANS c1');
    verifier(!(await panneauJson().textContent()).includes('parentId'), 'aucun parentId');
    const [telechargement] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Télécharger interface.imbrique.json' }).click(),
    ]);
    verifier(telechargement.suggestedFilename() === 'interface.imbrique.json', 'nom du fichier');
    const contenu = JSON.parse(readFileSync(await telechargement.path(), 'utf8'));
    verifier(JSON.stringify(contenu) === JSON.stringify(imbrique), 'contenu téléchargé = contenu affiché');
    await capture('16-p4-vue-imbriquee');
  });

  await scenario('P4-2 Coller un document imbriqué SANS identifiants : il remplace l’interface', async () => {
    await page.getByRole('button', { name: 'Modifier' }).click();
    await page.getByLabel('Modèle pivot (JSON) en édition').fill(
      JSON.stringify(
        {
          format: 'pivot-imbrique',
          versionMetamodele: 3,
          racine: {
            composant: 'Conteneur',
            proprietes: { direction: 'colonne', espacement: 12 },
            enfants: [
              { composant: 'Texte', proprietes: { contenu: 'Écrit en poupées russes', taille: 'grand' } },
              {
                composant: 'Conteneur',
                proprietes: { direction: 'ligne', espacement: 8 },
                enfants: [
                  { composant: 'Bouton', proprietes: { libelle: 'Oui' } },
                  { composant: 'Bouton', proprietes: { libelle: 'Non', variante: 'secondaire' } },
                ],
              },
            ],
          },
        },
        null,
        2,
      ),
    );
    await page.getByRole('button', { name: 'Appliquer' }).click();
    verifier((await page.locator('.canevas').textContent()).includes('Écrit en poupées russes'), 'texte visible');
    verifier((await page.locator('.canevas').getByRole('button', { name: 'Non' }).count()) === 1, 'bouton visible');
    const imbrique = JSON.parse(await panneauJson().textContent());
    verifier(imbrique.racine.id === 'n1' && imbrique.racine.enfants[1].enfants[1].id === 'n5', 'identifiants fabriqués n1…n5');
    await capture('17-p4-import-imbrique');
  });

  await scenario('P4-3 Document imbriqué invalide : refusé, et l’erreur dit OÙ', async () => {
    const avant = await page.evaluate(() => localStorage.getItem('plateforme.document'));
    await editerJson((t) => t.replace('"Non"', '42'));
    const alerte = await page.getByRole('alert').textContent();
    verifier(alerte.includes('PROPRIETE_TYPE_INVALIDE') && alerte.includes('racine.enfants[1].enfants[1]'), 'code et chemin');
    await capture('18-p4-erreur-avec-chemin');
    await page.getByRole('button', { name: 'Abandonner' }).click();
    verifier((await page.evaluate(() => localStorage.getItem('plateforme.document'))) === avant, 'document inchangé');
    await page.getByRole('button', { name: 'À plat' }).click();
    verifier((await json()).racineId === 'n1', 'retour au format à plat');
  });

  verifier(erreursConsole.length === 0, `erreurs dans la console : ${erreursConsole.join(' | ')}`);
} catch (e) {
  resultats.push(['❌', `arrêt : ${e.message}`]);
} finally {
  await navigateur.close();
  await new Promise((ok) => serveur.httpServer.close(ok));
}

for (const [etat, nom] of resultats) console.log(`${etat} ${nom}`);
if (erreursConsole.length > 0) console.log('Console :', erreursConsole);
console.log(`Captures : ${CAPTURES}`);
process.exit(resultats.some(([etat]) => etat === '❌') ? 1 : 0);
