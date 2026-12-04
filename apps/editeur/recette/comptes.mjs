// Phase 24 bis, étape 3 : recette de la PLATEFORME dans un vrai Chrome — deux personnes, deux
// navigateurs séparés, le vrai serveur (apps/serveur) et le vrai PostgreSQL.
//
// Prérequis : le serveur tourne (par défaut http://127.0.0.1:4401, sur une base d'ESSAI vide).
//   PIVOT_SERVEUR=http://127.0.0.1:4401 pnpm recette:comptes
// L'éditeur est construit en mode plateforme puis servi par `vite preview` (port 4173), dont le
// proxy /api mène au serveur : exactement le chemin d'un vrai utilisateur.
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { preview } from 'vite';
import { chromium } from 'playwright-core';

const CHROME = process.env.CHROME ?? '/usr/bin/google-chrome';
process.env.PIVOT_SERVEUR ??= 'http://127.0.0.1:4401';
const CAPTURES = resolve(import.meta.dirname, '../../../docs/24b-phase-24-bis-comptes-et-base-de-donnees/captures');
mkdirSync(CAPTURES, { recursive: true });

const serveur = await preview({ preview: { port: 4173, strictPort: true }, logLevel: 'silent' });
const url = serveur.resolvedUrls.local[0];
const navigateur = await chromium.launch({ executablePath: CHROME, headless: true });

const erreursConsole = [];
async function personne() {
  const contexte = await navigateur.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await contexte.newPage();
  // 502 : cette recette ne lance PAS le service IA ; le panneau « Conversation » (phase 24) demande
  // quand même la liste des fils à l'ouverture d'une application, et le proxy /ia répond 502.
  // Le panneau le gère (pas de liste) ; seul le journal du navigateur note la requête échouée.
  page.on('console', (m) => m.type() === 'error' && !/status of (401|403|404|409|502)/.test(m.text()) && erreursConsole.push(m.text()));
  page.on('pageerror', (e) => erreursConsole.push(e.message));
  return { contexte, page };
}

const resultats = [];
async function scenario(nom, fn) {
  const debut = performance.now();
  try {
    await fn();
    resultats.push(['✅', `${nom} (${Math.round(performance.now() - debut)} ms)`]);
  } catch (e) {
    resultats.push(['❌', `${nom} — ${e.message.split('\n')[0]}`]);
    // Ce qu'on voyait au moment de l'échec, pour l'expliquer.
    for (const [qui, p] of [['admin', admin.page], ['awa', awa.page]]) await p.screenshot({ path: `${CAPTURES}/echec-${nom.slice(0, 2).replace('.', '')}-${qui}.png` }).catch(() => {});
  }
}
function verifier(condition, message) {
  if (!condition) throw new Error(message);
}
const capture = (page, nom) => page.screenshot({ path: `${CAPTURES}/${nom}.png` });
/** Ce que dit le SERVEUR (pas l'écran) : une requête faite depuis la page, avec son cookie. */
const api = (page, chemin) => page.evaluate(async (c) => (await fetch(`/api${c}`)).json(), chemin);

async function inscrire(page, courriel, nom) {
  await page.goto(url);
  await page.getByRole('button', { name: 'Pas encore de compte ? En créer un' }).click();
  await page.getByLabel('Courriel').fill(courriel);
  await page.getByLabel('Nom').fill(nom);
  await page.getByLabel('Mot de passe').fill('Mot-de-passe-2026');
  await page.getByRole('button', { name: 'Créer mon compte' }).click();
  await page.getByRole('heading', { name: 'Mes applications' }).waitFor();
}
async function connecter(page, courriel) {
  await page.getByLabel('Courriel').fill(courriel);
  await page.getByLabel('Mot de passe').fill('Mot-de-passe-2026');
  await page.getByRole('button', { name: 'Se connecter' }).click();
}
const etat = (page) => page.getByRole('status').textContent();
async function attendreEnregistre(page, versionAttendue, id) {
  for (let i = 0; i < 100; i++) {
    const a = (await api(page, `/applications/${id}`)).application;
    if (a?.version === versionAttendue && (await etat(page)) === 'Enregistré') return a;
    await page.waitForTimeout(100);
  }
  throw new Error(`version ${versionAttendue} jamais atteinte (état : ${await etat(page)})`);
}

const admin = await personne();
const awa = await personne();
let idAdmin;
/** Le nom de l'application : il SUIT le document (étape 2, D24b-2e). */
let nomApp = 'Boutique Wax Awa';

await scenario('1. Page de connexion ; créer le premier compte → administrateur, sur « Mes applications »', async () => {
  await admin.page.goto(url);
  await admin.page.getByRole('heading', { name: 'Se connecter' }).waitFor();
  await capture(admin.page, '01-connexion');
  await inscrire(admin.page, 'admin@essai.sn', 'Admin');
  verifier(await admin.page.getByText('Admin · administrateur').isVisible(), 'rôle administrateur non affiché');
  const cookies = await admin.contexte.cookies();
  const session = cookies.find((c) => c.name === 'pivot_session');
  verifier(session?.httpOnly === true && session.sameSite === 'Lax', `cookie inattendu : ${JSON.stringify(session)}`);
  verifier((await admin.page.evaluate(() => document.cookie)) === '', 'le cookie de session est lisible par le JavaScript de la page');
});

await scenario('2. Créer « Boutique Wax Awa » : l’éditeur s’ouvre ; charger le site → enregistré sur le serveur', async () => {
  await admin.page.getByLabel('Nouvelle application').fill('Boutique Wax Awa');
  await admin.page.getByRole('button', { name: 'Créer' }).click();
  await admin.page.getByRole('heading', { name: 'Boutique Wax Awa' }).waitFor();
  idAdmin = new URL(admin.page.url()).hash.replace('#/app/', '');
  await admin.page.getByRole('button', { name: 'Charger le site' }).click();
  const a = await attendreEnregistre(admin.page, 2, idAdmin);
  verifier(a.document.racine.enfants.filter((n) => n.composant === 'Page').length === 3, 'le site (3 pages) n’est pas sur le serveur');
  // Le site de démonstration porte son propre nom d'Application : l'application prend ce nom,
  // sur le serveur ET dans la barre de l'éditeur.
  nomApp = a.document.racine.proprietes.nom;
  verifier(a.nom === nomApp && nomApp !== 'Boutique Wax Awa', `nom sur le serveur : ${a.nom}, dans le document : ${nomApp}`);
  await admin.page.getByRole('heading', { name: nomApp }).waitFor();
  await capture(admin.page, '02-editeur-enregistre');
});

await scenario('3. Retour à la liste ; RECHARGER la page (F5) : toujours connecté, l’application est là', async () => {
  await admin.page.getByRole('button', { name: '← Mes applications' }).click();
  await admin.page.getByRole('list', { name: 'Mes applications' }).waitFor();
  await admin.page.reload();
  const liste = admin.page.getByRole('list', { name: 'Mes applications' });
  await liste.waitFor();
  verifier((await liste.getByRole('listitem').count()) === 1, 'une application attendue');
  await capture(admin.page, '03-mes-applications');
});

await scenario('4. Se déconnecter, se reconnecter : tout revient (3 pages)', async () => {
  await admin.page.getByRole('button', { name: 'Se déconnecter' }).click();
  await admin.page.getByRole('heading', { name: 'Se connecter' }).waitFor();
  verifier(!(await admin.contexte.cookies()).some((c) => c.name === 'pivot_session'), 'cookie toujours là après déconnexion');
  await connecter(admin.page, 'admin@essai.sn');
  await admin.page.getByRole('button', { name: new RegExp(`^${nomApp}`) }).click();
  await admin.page.getByRole('heading', { name: nomApp }).waitFor();
  const doc = (await api(admin.page, `/applications/${idAdmin}`)).application.document;
  verifier(doc.racine.enfants.filter((n) => n.composant === 'Page').length === 3, 'les 3 pages ne sont plus là');
});

await scenario('5. ISOLATION : Awa (autre navigateur) ne voit rien ; l’adresse de l’application de l’admin → « introuvable »', async () => {
  await inscrire(awa.page, 'awa@essai.sn', 'Awa');
  verifier(await awa.page.getByText('Awa · utilisateur').isVisible(), 'Awa devrait être simple utilisateur');
  verifier(await awa.page.getByText('Aucune application pour l’instant').isVisible(), 'la liste d’Awa n’est pas vide');
  verifier(!(await awa.page.getByRole('link', { name: 'Administration' }).isVisible()), 'Awa voit le lien Administration');
  await awa.page.goto(`${url}#/app/${idAdmin}`);
  await awa.page.getByRole('alert').waitFor();
  verifier((await awa.page.getByRole('alert').textContent()).includes('Application introuvable.'), 'message attendu : introuvable');
  const admin403 = await api(awa.page, '/admin/utilisateurs');
  verifier(admin403.erreurs?.[0] === 'Réservé aux administrateurs.', JSON.stringify(admin403));
  await capture(awa.page, '04-isolation');
});

await scenario('6. DEUX ONGLETS : l’un enregistre, l’autre est arrêté par le conflit, puis « Garder les miennes »', async () => {
  const onglet2 = await admin.contexte.newPage();
  await onglet2.goto(`${url}#/app/${idAdmin}`);
  await onglet2.getByRole('heading', { name: nomApp }).waitFor();
  await admin.page.getByRole('button', { name: 'Charger l’exemple' }).click();
  await attendreEnregistre(admin.page, 3, idAdmin);
  await onglet2.getByRole('button', { name: 'Charger la vitrine' }).click();
  await onglet2.getByText('Cette application a été enregistrée depuis un autre onglet.').waitFor();
  verifier((await etat(onglet2)) === 'Modifiée ailleurs', `état : ${await etat(onglet2)}`);
  verifier((await api(onglet2, `/applications/${idAdmin}`)).application.version === 3, 'l’onglet 2 a écrasé sans prévenir');
  await capture(onglet2, '05-conflit');
  await onglet2.getByRole('button', { name: 'Garder les miennes (écraser)' }).click();
  const a = await attendreEnregistre(onglet2, 4, idAdmin);
  verifier(JSON.stringify(a.document).length > 5000, 'la vitrine n’a pas été enregistrée');
  await onglet2.close();
});

await scenario('7. ADMINISTRATION : l’admin désactive Awa → sa session tombe, la connexion est refusée', async () => {
  await admin.page.getByRole('button', { name: '← Mes applications' }).click();
  await admin.page.getByRole('link', { name: 'Administration' }).click();
  await admin.page.getByRole('heading', { name: 'Administration — les comptes' }).waitFor();
  await capture(admin.page, '06-administration');
  await admin.page.getByRole('row', { name: /awa@essai\.sn/ }).getByRole('button', { name: 'Désactiver' }).click();
  await admin.page.getByRole('row', { name: /awa@essai\.sn/ }).getByRole('button', { name: 'Réactiver' }).waitFor();
  await awa.page.goto(url);
  await awa.page.getByRole('heading', { name: 'Se connecter' }).waitFor();
  await connecter(awa.page, 'awa@essai.sn');
  await awa.page.getByRole('alert').waitFor();
  verifier((await awa.page.getByRole('alert').textContent()).includes('Ce compte est désactivé.'), 'message attendu : désactivé');
});

await scenario('8. Le dernier administrateur ne peut pas se retirer lui-même', async () => {
  await admin.page.getByLabel('Rôle de Admin').selectOption('utilisateur');
  await admin.page.getByRole('alert').waitFor();
  verifier((await admin.page.getByRole('alert').textContent()).includes('dernier administrateur'), 'refus attendu');
  verifier((await api(admin.page, '/comptes/moi')).utilisateur.role === 'administrateur', 'l’admin a perdu son rôle');
});

await navigateur.close();
await serveur.close();
for (const [s, n] of resultats) console.log(`${s} ${n}`);
console.log(erreursConsole.length === 0 ? '✅ aucune erreur dans la console' : `❌ console :\n${erreursConsole.join('\n')}`);
console.log(`\n${resultats.filter(([s]) => s === '✅').length}/${resultats.length} scénarios`);
process.exit(resultats.every(([s]) => s === '✅') && erreursConsole.length === 0 ? 0 : 1);
