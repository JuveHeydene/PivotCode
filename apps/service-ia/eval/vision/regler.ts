// Phase 23, étape 2 : régler les consignes vision en MESURANT, sur le jeu de mise au point.
//   pnpm eval:vision-regler --variante v1,v2 [--cas connexion,profil] [--pause 15] [--temp-max 80]
//   pnpm eval:vision-regler --jeu test --variante v1,v5      (étape 5 : la campagne, sur le jeu de TEST)
// Pour chaque variante du manuel et chaque cas : l'image VRAIE (rendue depuis le document vrai)
// part au pipeline vision ; le document produit est mesuré (mesures-vision.ts) et rendu en image.
// Sortie : eval/resultats-vision/<date-heure>/ (une ligne JSON par essai, les rendus, un résumé).
import { appendFile, mkdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { Ollama } from 'ollama';
import { depuisImbrique } from '@plateforme/format-imbrique';
import type { NoeudImbrique } from '@plateforme/format-imbrique';
import { Catalogue, composantsDeBase } from '@plateforme/noyau';
import { lireConfig } from '../../src/config';
import { lireImage } from '../../src/image';
import { mesurer } from '../../src/mesures-vision';
import type { MesuresVision } from '../../src/mesures-vision';
import { Modele } from '../../src/modele';
import { executerVision } from '../../src/vision';
import type { ResultatVision } from '../../src/vision';
import { dormir, laisserRefroidir, temperatureGpu } from '../gpu';
import { JEU_DE_TEST } from './jeu-de-test';
import { MISE_AU_POINT } from './mise-au-point';
import { capturer, htmlStatique, ouvrirNavigateur } from './rendu';
import { tableauVision } from './tableau';
import { FORMATS, VARIANTES } from './variantes';

const argument = (nom: string): string | undefined => {
  const i = process.argv.indexOf(`--${nom}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const variantes = (argument('variante') ?? 'v1').split(',');
for (const v of variantes) if (VARIANTES[v] === undefined || FORMATS[v] === undefined) throw new Error(`variante inconnue : ${v} (connues : ${Object.keys(VARIANTES).join(', ')})`);
const filtre = argument('cas')?.split(',') ?? null;
const pauseS = Number(argument('pause') ?? 15);
const tempMax = Number(argument('temp-max') ?? 80);
const jeu = argument('jeu') ?? 'mise-au-point';
if (jeu !== 'mise-au-point' && jeu !== 'test') throw new Error(`jeu inconnu : ${jeu} (mise-au-point ou test)`);
const cas = (jeu === 'test' ? JEU_DE_TEST : MISE_AU_POINT).filter((c) => filtre === null || filtre.includes(c.id));

const catalogue = new Catalogue(composantsDeBase);
const config = lireConfig(process.env);
const vrai = new Modele(new Ollama({ host: config.ollama }), config.modele, config.numCtx);
let reponsesBrutes: string[] = [];
const modele = {
  nom: vrai.nom,
  discuter: async (appel: Parameters<Modele['discuter']>[0]) => {
    try {
      const r = await vrai.discuter(appel);
      reponsesBrutes.push(r.texte);
      return r;
    } catch (e) {
      // Une génération coupée par Ollama n'a pas de texte : on garde au moins le fait (étape 2, « accueil » v3).
      reponsesBrutes.push(`<<échec de l'appel : ${e instanceof Error ? e.message : String(e)}>>`);
      throw e;
    }
  },
} as unknown as Modele;

// --- Les images vraies (rendues une fois, gardées dans le dépôt : elles sont l'entrée) -------
const navigateur = await ouvrirNavigateur();
const dossierImages = new URL(jeu === 'test' ? './images-test/' : './images/', import.meta.url);
await mkdir(dossierImages, { recursive: true });
for (const c of cas) {
  const chemin = new URL(`${c.id}.png`, dossierImages).pathname;
  if (existsSync(chemin)) continue;
  const r = depuisImbrique(c.document, catalogue);
  if (!r.succes) throw new Error(`${c.id} : document vrai invalide`);
  await capturer(navigateur, htmlStatique(r.document), c.largeur, chemin);
}

const d = new Date();
const deux = (x: number) => String(x).padStart(2, '0');
const horodatage = `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}-${deux(d.getHours())}h${deux(d.getMinutes())}`;
const sortie = new URL(`../resultats-vision/${jeu === 'test' ? 'campagne-' : ''}${horodatage}/`, import.meta.url);
await mkdir(sortie, { recursive: true });
console.log(`Modèle ${config.modele} — jeu « ${jeu} », ${cas.length} cas × [${variantes.join(', ')}] — pause ${pauseS} s, GPU ≤ ${tempMax} °C\n→ ${sortie.pathname}\n`);

type Ligne = {
  readonly variante: string;
  readonly cas: string;
  readonly valide: boolean;
  readonly tours: number;
  readonly dureeMs: number;
  readonly jetonsEntree: number;
  readonly jetonsSortie: number;
  readonly mesures: MesuresVision | null;
  readonly reparations: readonly string[];
  readonly erreurs: readonly string[];
  readonly temperatureAvant: number | null;
};
const lignes: Ligne[] = [];

for (const variante of variantes) {
  for (const c of cas) {
    await laisserRefroidir(tempMax);
    const temperatureAvant = await temperatureGpu();
    const lue = lireImage((await readFile(new URL(`${c.id}.png`, dossierImages))).toString('base64'));
    if (!lue.succes) throw new Error(`${c.id} : ${lue.erreur}`);
    reponsesBrutes = [];
    const debut = Date.now();
    const resultat: ResultatVision = await executerVision(lue.image, undefined, { modele, catalogue, manuel: VARIANTES[variante] as string, format: FORMATS[variante] ?? 'json' }).catch(
      (e: unknown): ResultatVision => ({ succes: false, erreurs: [`panne : ${e instanceof Error ? e.message : String(e)}`], tours: 0, etapes: [], dureeMs: Date.now() - debut, image: { type: 'png', largeur: 0, hauteur: 0 } }),
    );
    let jetonsEntree = 0;
    let jetonsSortie = 0;
    for (const e of resultat.etapes) {
      if ('mesures' in e) {
        jetonsEntree += e.mesures.jetonsEntree;
        jetonsSortie += e.mesures.jetonsSortie;
      }
    }
    let mesures: MesuresVision | null = null;
    if (resultat.succes) {
      mesures = mesurer(c.document.racine, resultat.document.racine as NoeudImbrique);
      const produit = depuisImbrique(resultat.document, catalogue);
      if (produit.succes) await capturer(navigateur, htmlStatique(produit.document), c.largeur, new URL(`${variante}-${c.id}.png`, sortie).pathname);
    }
    const ligne: Ligne = {
      variante,
      cas: c.id,
      valide: resultat.succes,
      tours: resultat.tours,
      dureeMs: resultat.dureeMs,
      jetonsEntree,
      jetonsSortie,
      mesures,
      reparations: resultat.succes ? resultat.reparations.map((r) => `${r.sorte} ${r.propriete}`) : [],
      erreurs: resultat.succes ? [] : resultat.erreurs.slice(0, 5),
      temperatureAvant,
    };
    lignes.push(ligne);
    await appendFile(new URL('resultats.jsonl', sortie), `${JSON.stringify({ ...ligne, document: resultat.succes ? resultat.document : null, reponsesBrutes })}\n`);
    const m = mesures;
    console.log(
      `${resultat.succes ? '✅' : '❌'} [${variante}] ${c.id.padEnd(10)} tours ${ligne.tours}  ${String(Math.round(ligne.dureeMs / 1000)).padStart(4)} s  ${temperatureAvant ?? '?'} °C` +
        (m === null ? `  ${ligne.erreurs[0] ?? ''}` : `  composants F1 ${m.composants.f1.toFixed(2)}  textes ${m.textes.rappel.toFixed(2)} (inventés ${m.textes.inventes.toFixed(2)})  x/y ${m.positionsAbsolues.toFixed(2)}  structure ${m.structure.toFixed(2)}`),
    );
    if (m !== null && m.textes.manquants.length > 0) console.log(`      textes manquants : ${m.textes.manquants.slice(0, 6).join(' | ')}`);
    if (pauseS > 0) await dormir(pauseS * 1000);
  }
}
await navigateur.close();

// --- Le résumé, par variante ---------------------------------------------------------------
const tableau = tableauVision(lignes);
await writeFile(new URL('resume.md', sortie), `# ${jeu === 'test' ? 'Campagne' : 'Réglage'} vision du ${horodatage} (${config.modele}, jeu « ${jeu} »)\n\n${tableau}\n`);
console.log(`\n${tableau}`);
