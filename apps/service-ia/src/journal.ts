// Le JOURNAL (étape 6) : une ligne JSON par demande à /agent, dans journal/AAAA-MM-JJ.jsonl.
// Ce sont les données brutes du chapitre d'évaluation du mémoire.
//
// Règles :
//  - on ajoute (appendFile), on ne réécrit jamais : une ligne = une demande, lisible par jq ;
//  - on ne stocke PAS les documents (gros, et ils peuvent contenir les textes de l'auteur) :
//    seulement leur taille, et tout le déroulé (étapes, réparations, erreurs, mesures) ;
//  - un journal en panne (disque plein, droits) ne doit JAMAIS faire échouer la demande.
import { appendFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import type { Demande, ResultatAgent } from './agent';
import type { ResultatVision } from './vision';

export type EntreeJournal = {
  readonly date: string;
  readonly modele: string;
  readonly instruction: string;
  readonly selection: string | null;
  readonly tailleDocumentEntree: number;
  readonly statut: number;
  readonly succes: boolean;
  readonly tours: number;
  readonly dureeMs: number;
  readonly api: string | null;
  readonly jetonsEntree: number;
  readonly jetonsSortie: number;
  readonly sortesReparations: readonly string[];
  readonly erreurs: readonly string[];
  readonly avertissements: readonly string[];
  readonly tailleDocumentSortie: number | null;
  readonly etapes: ResultatAgent['etapes'];
  /** Phase 23 : « vision » pour POST /vision ; phase 24 : « conversation » (absent pour /agent, comme avant). */
  readonly route?: 'vision' | 'conversation';
  /** Phase 24 : le fil de conversation d'où vient la demande (l'instruction est celle écrite par le modèle). */
  readonly fil?: string;
  /** Phase 23 : ce que l'on sait de l'image, SANS l'image (elle peut contenir des données personnelles). */
  readonly image?: { readonly type: string; readonly largeur: number; readonly hauteur: number; readonly octets: number };
};

export type Journal = {
  /** Ajoute une entrée. Ne lève jamais : une erreur est seulement signalée sur la console. */
  ecrire(entree: EntreeJournal): Promise<void>;
};

/** Le nom du fichier du jour, en heure LOCALE (une session du soir reste dans le même fichier). */
export function nomFichier(date: Date): string {
  const deux = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${deux(date.getMonth() + 1)}-${deux(date.getDate())}.jsonl`;
}

export function creerJournal(dossier: string, maintenant: () => Date = () => new Date()): Journal {
  return {
    async ecrire(entree) {
      try {
        await mkdir(dossier, { recursive: true });
        await appendFile(join(dossier, nomFichier(maintenant())), `${JSON.stringify(entree)}\n`, 'utf8');
      } catch (e) {
        console.error(`journal : écriture impossible (${e instanceof Error ? e.message : String(e)})`);
      }
    },
  };
}

/** Un journal qui ne garde rien (tests, ou JOURNAL=non). */
export const JOURNAL_MUET: Journal = { ecrire: async () => {} };

/** Construit l'entrée à partir de la demande et du résultat (ou de la panne du modèle). */
export function entreeJournal(
  demande: Demande,
  resultat: ResultatAgent | { readonly panne: string },
  contexte: { readonly modele: string; readonly statut: number; readonly date: Date },
): EntreeJournal {
  const taille = (x: unknown) => (x === undefined ? 0 : JSON.stringify(x).length);
  const base = {
    date: contexte.date.toISOString(),
    modele: contexte.modele,
    instruction: demande.instruction,
    selection: demande.selection ?? null,
    tailleDocumentEntree: taille(demande.document),
    statut: contexte.statut,
  };
  if ('panne' in resultat) {
    return {
      ...base,
      succes: false,
      tours: 0,
      dureeMs: 0,
      api: null,
      jetonsEntree: 0,
      jetonsSortie: 0,
      sortesReparations: [],
      erreurs: [resultat.panne],
      avertissements: [],
      tailleDocumentSortie: null,
      etapes: [],
    };
  }
  let jetonsEntree = 0;
  let jetonsSortie = 0;
  for (const e of resultat.etapes) {
    if ('mesures' in e) {
      jetonsEntree += e.mesures.jetonsEntree;
      jetonsSortie += e.mesures.jetonsSortie;
    }
  }
  const reparations = resultat.etapes.flatMap((e) => (e.etape === 'document' ? e.reparations.map((r) => r.sorte) : []));
  return {
    ...base,
    succes: resultat.succes,
    tours: resultat.tours,
    dureeMs: resultat.dureeMs,
    api: resultat.succes ? (resultat.api?.id ?? null) : (resultat.etapes.flatMap((e) => (e.etape === 'essai-api' ? [e.api] : []))[0] ?? null),
    jetonsEntree,
    jetonsSortie,
    sortesReparations: [...new Set(reparations)],
    erreurs: resultat.succes ? [] : resultat.erreurs,
    avertissements: resultat.succes ? resultat.avertissements : [],
    tailleDocumentSortie: resultat.succes ? taille(resultat.document) : null,
    etapes: resultat.etapes,
  };
}

/**
 * L'entrée d'une demande à POST /vision (phase 23). L'image n'est PAS gardée, seulement son
 * type, sa taille et son poids ; la « consigne » de l'utilisateur prend la place de l'instruction.
 */
export function entreeJournalVision(
  image: { readonly type: string; readonly largeur: number; readonly hauteur: number; readonly octets: number },
  consigne: string | undefined,
  resultat: ResultatVision | { readonly panne: string },
  contexte: { readonly modele: string; readonly statut: number; readonly date: Date },
): EntreeJournal {
  const demande: Demande = { instruction: consigne ?? '', document: undefined, selection: null };
  const commun = { route: 'vision' as const, image: { type: image.type, largeur: image.largeur, hauteur: image.hauteur, octets: image.octets } };
  if ('panne' in resultat) return { ...entreeJournal(demande, resultat, contexte), ...commun };
  const commeAgent: ResultatAgent = resultat.succes
    ? { succes: true, document: resultat.document, resume: resultat.resume, reparations: resultat.reparations, avertissements: resultat.avertissements, api: null, tours: resultat.tours, etapes: resultat.etapes, dureeMs: resultat.dureeMs }
    : { succes: false, erreurs: resultat.erreurs, tours: resultat.tours, etapes: resultat.etapes, dureeMs: resultat.dureeMs };
  return { ...entreeJournal(demande, commeAgent, contexte), ...commun };
}
