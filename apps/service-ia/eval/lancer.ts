// L'ÉVALUATION (étape 7) : les 30 cas de eval/cas.json, avec le VRAI modèle (Ollama).
//
//   pnpm eval                                   (configuration « complet », les 30 cas)
//   pnpm eval --config complet,sans-exemples    (plusieurs configurations, l'une après l'autre)
//   pnpm eval --cas 1-5,21 --repetitions 2
//   pnpm eval --pause 20 --temp-max 80          (protection thermique, voir plus bas)
//
// Configurations (ce que le chapitre du mémoire compare) :
//   complet            tout (manuel avec exemples, catalogue d'API, réparations)
//   sans-exemples      le manuel SANS ses 3 exemples complets
//   sans-api           aucun catalogue d'API (le modèle doit inventer adresses et chemins)
//   sans-reparations   pas de réparations déterministes : le noyau juge la réponse brute
//
// Protection thermique : le portable s'est déjà ÉTEINT en surchauffe pendant les essais.
// Avant chaque cas, la température du GPU est lue (nvidia-smi) ; au-delà de --temp-max,
// on attend qu'elle redescende de 15 °C. Une pause fixe (--pause) sépare aussi les cas.
//
// Chaque cas est écrit AUSSITÔT dans eval/resultats/ : un arrêt (Ctrl+C) ne perd rien.
import { execFile } from 'node:child_process';
import { mkdir, appendFile, readFile, writeFile } from 'node:fs/promises';
import { promisify } from 'node:util';
import { Ollama } from 'ollama';
import { Catalogue, composantsDeBase } from '@plateforme/noyau';
import type { NoeudImbrique } from '@plateforme/format-imbrique';
import { executerAgent } from '../src/agent';
import type { Dependances, ResultatAgent } from '../src/agent';
import { lireConfig } from '../src/config';
import { schemaFichierCas, tableauResultats, verifier } from '../src/evaluation';
import type { Cas } from '../src/evaluation';
import { genererManuel } from '../src/manuel';
import { Modele } from '../src/modele';

const CONFIGURATIONS = ['complet', 'sans-exemples', 'sans-api', 'sans-reparations'] as const;
type Configuration = (typeof CONFIGURATIONS)[number];

// --- Les arguments -------------------------------------------------------------------------

function argument(nom: string): string | undefined {
  const i = process.argv.indexOf(`--${nom}`);
  return i === -1 ? undefined : process.argv[i + 1];
}
function listeDeNombres(texte: string): Set<number> {
  const sortie = new Set<number>();
  for (const morceau of texte.split(',')) {
    const [a, b] = morceau.split('-').map(Number);
    if (a === undefined || Number.isNaN(a)) continue;
    for (let n = a; n <= (b ?? a); n++) sortie.add(n);
  }
  return sortie;
}
const configurations = (argument('config') ?? 'complet').split(',') as Configuration[];
for (const c of configurations) if (!CONFIGURATIONS.includes(c)) throw new Error(`configuration inconnue : ${c} (${CONFIGURATIONS.join(', ')})`);
const filtre = argument('cas') === undefined ? null : listeDeNombres(argument('cas') as string);
const repetitions = Number(argument('repetitions') ?? 1);
const pauseS = Number(argument('pause') ?? 5);
const tempMax = Number(argument('temp-max') ?? 83);

// --- La température ------------------------------------------------------------------------

const executer = promisify(execFile);
async function temperatureGpu(): Promise<number | null> {
  try {
    const { stdout } = await executer('nvidia-smi', ['--query-gpu=temperature.gpu', '--format=csv,noheader,nounits']);
    const t = Number(stdout.trim().split('\n')[0]);
    return Number.isFinite(t) ? t : null;
  } catch {
    return null; // pas de GPU NVIDIA : pas de surveillance (la pause fixe reste)
  }
}
const dormir = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
async function laisserRefroidir(): Promise<void> {
  let t = await temperatureGpu();
  if (t === null || t < tempMax) return;
  process.stdout.write(`   🌡  GPU à ${t} °C (≥ ${tempMax}) : pause jusqu'à ${tempMax - 15} °C`);
  while (t !== null && t > tempMax - 15) {
    await dormir(10_000);
    t = await temperatureGpu();
    process.stdout.write('.');
  }
  process.stdout.write(` ${t} °C\n`);
}

// --- Le lancement --------------------------------------------------------------------------

const fichier = schemaFichierCas.parse(JSON.parse(await readFile(new URL('./cas.json', import.meta.url), 'utf8')));
const tousLesCas = fichier.cas.filter((c) => filtre === null || filtre.has(c.id));
const config = lireConfig();
const modele = new Modele(new Ollama({ host: config.ollama }), config.modele, config.numCtx);
const catalogue = new Catalogue(composantsDeBase);
const MANUEL_SANS_EXEMPLES = genererManuel({ exemples: [] });

function dependances(c: Configuration): Dependances {
  switch (c) {
    case 'complet':
      return { modele, catalogue };
    case 'sans-exemples':
      return { modele, catalogue, manuel: MANUEL_SANS_EXEMPLES };
    case 'sans-api':
      return { modele, catalogue, apis: [] };
    case 'sans-reparations':
      return { modele, catalogue, reparations: false };
  }
}

type Ligne = {
  readonly configuration: Configuration;
  readonly id: number;
  readonly niveau: Cas['niveau'];
  readonly repetition: number;
  readonly instruction: string;
  readonly valide: boolean;
  readonly reussi: boolean;
  readonly echecs: readonly string[];
  readonly erreurs: readonly string[];
  readonly api: string | null;
  readonly tours: number;
  readonly reparations: number;
  readonly dureeMs: number;
  readonly jetonsEntree: number;
  readonly jetonsSortie: number;
  readonly temperatureAvant: number | null;
};

const d = new Date();
const deux = (n: number) => String(n).padStart(2, '0');
const horodatage = `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}-${deux(d.getHours())}h${deux(d.getMinutes())}`; // heure LOCALE
const dossier = new URL('./resultats/', import.meta.url);
await mkdir(dossier, { recursive: true });
const sortie = new URL(`${horodatage}.jsonl`, dossier);
console.log(`Modèle ${config.modele} — ${tousLesCas.length} cas × ${repetitions} × [${configurations.join(', ')}] — pause ${pauseS} s, GPU ≤ ${tempMax} °C\n→ ${sortie.pathname}\n`);

// Les réponses BRUTES du modèle (avant réparation) : sans elles, un échec qui ne se reproduit
// pas reste inexpliqué (cas 12, 2e passe). Elles vont dans le .jsonl, pas dans le journal du service.
let reponsesBrutes: string[] = [];
const espion = (vrai: Modele): Modele =>
  ({
    nom: vrai.nom,
    discuter: async (appel: Parameters<Modele['discuter']>[0]) => {
      const r = await vrai.discuter(appel);
      reponsesBrutes.push(r.texte);
      return r;
    },
  }) as unknown as Modele;

const lignes: Ligne[] = [];
for (const configuration of configurations) {
  const deps = dependances(configuration);
  for (const cas of tousLesCas) {
    for (let r = 1; r <= repetitions; r++) {
      await laisserRefroidir();
      const temperatureAvant = await temperatureGpu();
      const depart = fichier.departs[cas.depart];
      reponsesBrutes = [];
      const debutCas = Date.now();
      // Une panne imprévue (Ollama arrêté…) compte comme un échec du cas ; la campagne continue.
      const resultat: ResultatAgent = await executerAgent({ instruction: cas.instruction, document: depart, selection: cas.selection }, { ...deps, modele: espion(deps.modele) }).catch(
        (e: unknown): ResultatAgent => ({ succes: false, erreurs: [`panne : ${e instanceof Error ? e.message : String(e)}`], tours: 0, etapes: [], dureeMs: Date.now() - debutCas }),
      );
      let jetonsEntree = 0;
      let jetonsSortie = 0;
      for (const e of resultat.etapes) {
        if ('mesures' in e) {
          jetonsEntree += e.mesures.jetonsEntree;
          jetonsSortie += e.mesures.jetonsSortie;
        }
      }
      const api = resultat.succes ? (resultat.api?.id ?? null) : null;
      const echecs = resultat.succes ? verifier(resultat.document as { racine: NoeudImbrique }, api, cas.verifications) : ['document invalide'];
      const ligne: Ligne = {
        configuration,
        id: cas.id,
        niveau: cas.niveau,
        repetition: r,
        instruction: cas.instruction,
        valide: resultat.succes,
        reussi: resultat.succes && echecs.length === 0,
        echecs,
        erreurs: resultat.succes ? [] : resultat.erreurs.slice(0, 5),
        api,
        tours: resultat.tours,
        reparations: resultat.succes ? resultat.reparations.length : 0,
        dureeMs: resultat.dureeMs,
        jetonsEntree,
        jetonsSortie,
        temperatureAvant,
      };
      lignes.push(ligne);
      await appendFile(sortie, `${JSON.stringify({ ...ligne, document: resultat.succes ? resultat.document : null, etapes: resultat.etapes, reponsesBrutes })}\n`);
      console.log(
        `${ligne.reussi ? '✅' : ligne.valide ? '🟡' : '❌'} [${configuration}] ${String(cas.id).padStart(2)} ${cas.niveau.padEnd(9)} tours ${ligne.tours}  ${(ligne.dureeMs / 1000).toFixed(0).padStart(4)} s  ${temperatureAvant ?? '?'} °C  ${cas.instruction.slice(0, 50)}`,
      );
      if (!ligne.reussi) console.log(`      ${(ligne.valide ? ligne.echecs : ligne.erreurs).slice(0, 3).join(' | ')}`);
      if (pauseS > 0) await dormir(pauseS * 1000);
    }
  }
}

// --- Le tableau ----------------------------------------------------------------------------

const tableau = tableauResultats(lignes);
await writeFile(new URL(`${horodatage}-resume.md`, dossier), `# Évaluation du ${horodatage} (${config.modele})\n\n${tableau}`);
console.log(`\n${tableau}`);
