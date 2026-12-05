// Phase 24, étape 4 : essai RÉEL « cahier des charges → application de plusieurs pages » (vrai
// modèle, vrai Ollama), par les routes du service : POST /cahier, puis POST /conversation.
//   pnpm essai:construction            (PAUSE=15 TEMP_MAX=80 par défaut : la machine chauffe)
// 1. Le cahier wax-awa.pdf est lu ; « Propose-moi le plan… » → proposer_plan (4 pages attendues).
// 2. « C'est bon, construis-la. » → construire_application ; l'application rendue est jugée par le
//    NOYAU, puis chaque page est comparée à ce que le cahier demande (éléments et textes exacts).
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Ollama } from 'ollama';
import { depuisImbrique } from '@plateforme/format-imbrique';
import type { DocumentImbrique, NoeudImbrique } from '@plateforme/format-imbrique';
import { Catalogue, composantsDeBase } from '@plateforme/noyau';
import { creerApp } from './app';
import { lireConfig } from './config';
import { creerJournal } from './journal';
import type { ResultatConversation } from './conversation';
import { Modele } from './modele';

const adresses = new Map<string, number>();
const fetchOrigine = globalThis.fetch;
globalThis.fetch = (entree: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) => {
  const url = new URL(typeof entree === 'string' ? entree : entree instanceof URL ? entree.href : entree.url);
  adresses.set(`${url.origin}${url.pathname}`, (adresses.get(`${url.origin}${url.pathname}`) ?? 0) + 1);
  return fetchOrigine(entree, init);
};

const config = lireConfig();
const catalogue = new Catalogue(composantsDeBase);
const PAUSE = Number(process.env['PAUSE'] ?? 15);
const TEMP_MAX = Number(process.env['TEMP_MAX'] ?? 80);
const deux = (x: number) => String(x).padStart(2, '0');
const d = new Date();
const DOSSIER = `eval/resultats-construction/${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}-${deux(d.getHours())}h${deux(d.getMinutes())}`;
mkdirSync(DOSSIER, { recursive: true });
// Chaque page construite est journalisée (consigne envoyée, réponses brutes du modèle) dans DOSSIER/pages :
// un défaut se lit dans ce que le modèle a VRAIMENT rendu.
const app = creerApp(config, new Modele(new Ollama({ host: config.ollama }), config.modele, config.numCtx), { journal: creerJournal(`${DOSSIER}/pages`) });

const temperature = (): number | null => {
  try {
    return Number(execFileSync('nvidia-smi', ['--query-gpu=temperature.gpu', '--format=csv,noheader'], { encoding: 'utf8' }).trim());
  } catch {
    return null;
  }
};
const attendre = (s: number) => new Promise((ok) => setTimeout(ok, s * 1000));
async function garde() {
  await attendre(PAUSE);
  for (let t = temperature(); t !== null && t > TEMP_MAX; t = temperature()) {
    console.log(`   (GPU à ${t} °C > ${TEMP_MAX} °C : pause de 30 s)`);
    await attendre(30);
  }
  console.log(`   (GPU ${temperature() ?? '?'} °C)`);
}

let numero = 0;
async function dire(document: DocumentImbrique, message: string, cahier?: { nom: string; texte: string }): Promise<ResultatConversation> {
  await garde();
  const r = await app.request('/conversation', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fil: 'essai-construction', message, document, ...(cahier === undefined ? {} : { cahier }) }) });
  const corps = (await r.json()) as ResultatConversation;
  writeFileSync(`${DOSSIER}/${deux(++numero)}.json`, JSON.stringify(corps, null, 2));
  console.log(`   « ${message} » → ${Math.round(corps.dureeMs / 1000)} s\n   ← ${corps.reponse.replace(/\s+/g, ' ')}`);
  for (const a of corps.actions) console.log(`   ${a.succes ? '✓' : '✗'} ${a.outil} (${a.instruction}) ${Math.round(a.dureeMs / 1000)} s ${a.resume ?? ''} ${a.erreurs.join(' ; ')}`);
  return corps;
}

const lignes: string[] = [];
const noter = (ok: boolean, texte: string) => {
  lignes.push(`${ok ? '✅' : '❌'} ${texte}`);
  console.log(lignes.at(-1));
};

const tous = (x: NoeudImbrique): NoeudImbrique[] => [x, ...(x.enfants ?? []).flatMap(tous)];
const textesDe = (x: NoeudImbrique) => tous(x).flatMap((y) => Object.values(y.proprietes).filter((v): v is string => typeof v === 'string'));
/** Ce que le cahier demande, page par page : un élément (composant) avec un texte (ou sans). */
const ATTENDU: Record<string, { composant: string; texte?: RegExp; propriete?: [string, unknown] }[]> = {
  '/': [
    { composant: 'Image' },
    { composant: 'Bouton', texte: /voir le catalogue/i },
    { composant: 'Texte|Titre', texte: /le wax de qualité, cousu à dakar/i },
  ],
  catalogue: [{ composant: 'Grille', propriete: ['colonnes', 3] }, { composant: 'Bouton', texte: /commander/i }, { composant: 'Image' }, { composant: 'Texte|Titre|Badge', texte: /fcfa|cfa/i }],
  commande: [
    { composant: 'ChampTexte', texte: /nom/i },
    { composant: 'ChampTexte', texte: /téléphone/i, propriete: ['requis', true] },
    { composant: 'ListeDeroulante', texte: /pagne/i },
    { composant: 'ChampTexte', texte: /quantit/i },
    { composant: 'CaseACocher', texte: /livraison à domicile/i },
    { composant: 'Bouton', texte: /envoyer la commande/i },
  ],
  contact: [
    { composant: 'Texte|Titre', texte: /marché hlm/i },
    { composant: 'Texte|Titre', texte: /lundi au samedi/i },
    { composant: 'ChampTexte', texte: /nom/i },
    { composant: 'ChampTexte', texte: /courriel|e-mail/i },
    { composant: 'ZoneTexte|ChampTexte', texte: /message/i },
  ],
};
function verifierPage(page: NoeudImbrique, cle: string): { ok: number; total: number; manque: string[] } {
  const attendus = ATTENDU[cle] ?? [];
  const noeuds = tous(page);
  const manque = attendus
    .filter((a) => !noeuds.some((x) => new RegExp(`^(${a.composant})$`).test(x.composant) && (a.texte === undefined || textesDe({ ...x, enfants: [] }).some((t) => a.texte?.test(t))) && (a.propriete === undefined || String(x.proprietes[a.propriete[0]]) === String(a.propriete[1]))))
    .map((a) => `${a.composant}${a.texte === undefined ? '' : ` ${a.texte.source}`}${a.propriete === undefined ? '' : ` ${a.propriete[0]}=${String(a.propriete[1])}`}`);
  return { ok: attendus.length - manque.length, total: attendus.length, manque };
}

// --- L'essai ---------------------------------------------------------------------------------------
const CAHIERS = resolve(import.meta.dirname, '../test/cahiers');
const lu = (await (await app.request('/cahier', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ nom: 'wax-awa.pdf', contenu: readFileSync(`${CAHIERS}/wax-awa.pdf`).toString('base64') }) })).json()) as {
  cahier: { nom: string; texte: string };
};
const depart: DocumentImbrique = { format: 'pivot-imbrique', versionMetamodele: 3, racine: { composant: 'Application', proprietes: { nom: 'Wax Awa' }, enfants: [{ id: 'n2', composant: 'Page', proprietes: { titre: 'Accueil', chemin: '/' }, enfants: [] }] } };

console.log('1. LE PLAN');
const r1 = await dire(depart, 'Propose-moi le plan de l’application d’après ce cahier des charges.', { nom: lu.cahier.nom, texte: lu.cahier.texte });
const plan = r1.actions.find((a) => a.outil === 'proposer_plan' && a.succes);
noter(plan !== undefined && !r1.modifie, `plan proposé (${plan?.resume ?? 'aucun'}) ; application inchangée : ${!r1.modifie}`);

console.log('\n2. CONSTRUIRE');
const r2 = await dire(r1.document, 'C’est bon, construis-la.');
const construction = r2.actions.find((a) => a.outil === 'construire_application');
noter(construction?.succes === true, `construction : ${construction?.resume ?? 'non appelée'} en ${Math.round((construction?.dureeMs ?? 0) / 1000)} s`);
const juge = depuisImbrique(r2.document, catalogue);
noter(juge.succes, `l’application rendue est VALIDE pour le noyau${juge.succes ? '' : ` : ${juge.erreurs[0]?.message}`}`);
const pages = (r2.document.racine.enfants ?? []).filter((x) => x.composant === 'Page');
noter(pages.length >= 4, `${pages.length} pages : ${pages.map((p) => `${String(p.proprietes['titre'])} (${String(p.proprietes['chemin'])})`).join(', ')}`);
let ok = 0;
let total = 0;
for (const p of pages) {
  const chemin = String(p.proprietes['chemin']);
  const cle = chemin === '/' ? '/' : (Object.keys(ATTENDU).find((k) => k !== '/' && chemin.includes(k)) ?? chemin);
  const v = verifierPage(p, cle);
  ok += v.ok;
  total += v.total;
  noter(v.manque.length === 0, `page ${String(p.proprietes['titre'])} : ${v.ok}/${v.total} éléments demandés${v.manque.length > 0 ? ` ; manque : ${v.manque.join(' ; ')}` : ''}`);
}
const ids = new Set(pages.map((p) => p.id));
const liens = tous(r2.document.racine).filter((x) => typeof x.proprietes['versPage'] === 'string');
noter(liens.length > 0 && liens.every((l) => ids.has(String(l.proprietes['versPage']))), `liens entre pages : ${liens.map((l) => `« ${String(l.proprietes['libelle'] ?? '')} » → ${String(l.proprietes['versPage'])}`).join(', ') || 'aucun'}`);
const commande = pages.find((p) => String(p.proprietes['chemin']).includes('commande'));
const commander = tous(r2.document.racine).filter((x) => x.composant === 'Bouton' && /^commander$/i.test(String(x.proprietes['libelle'] ?? '')));
noter(commander.length > 0 && commander.every((b) => b.proprietes['versPage'] === commande?.id), `les ${commander.length} bouton(s) « Commander » mènent à la page Commande`);
// Une fiche hors de la Grille : une Carte posée directement sur une page qui a AUSSI une Grille de Cartes.
const aGrilleDeCartes = (p: NoeudImbrique) => tous(p).some((x) => x.composant === 'Grille' && (x.enfants ?? []).some((y) => y.composant === 'Carte'));
const grillesDeCartes = pages.filter(aGrilleDeCartes).map((p) => String(p.proprietes['titre']));
const cartesHorsGrille = pages.filter(aGrilleDeCartes).flatMap((p) => (p.enfants ?? []).filter((x) => x.composant === 'Carte'));
noter(cartesHorsGrille.length === 0, `fiches (Cartes) hors de leur Grille : ${cartesHorsGrille.length} ; pages avec une Grille de Cartes : ${grillesDeCartes.join(', ') || 'aucune'}`);
const externes = tous(r2.document.racine).filter((x) => x.composant === 'Image' && /^https?:/.test(String(x.proprietes['source'])));
noter(externes.length === 0, `images à une adresse inventée : ${externes.length}`);
writeFileSync(`${DOSSIER}/application.json`, JSON.stringify(r2.document, null, 2));

console.log(`\nBILAN (${ok}/${total} éléments du cahier)`);
for (const l of lignes) console.log(l);
console.log(`\nAdresses appelées : ${[...adresses].map(([a, x]) => `${a} (${x})`).join(', ')}`);
console.log(`Réponses brutes : ${DOSSIER}`);
writeFileSync(`${DOSSIER}/bilan.txt`, `${lignes.join('\n')}\n\nÉléments du cahier : ${ok}/${total}\nAdresses : ${[...adresses.keys()].join(', ')}\n`);
