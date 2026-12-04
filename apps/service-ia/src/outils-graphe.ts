// Phase 24 : les OUTILS que le graphe LangGraph donne au modèle.
//
// Chaque outil a un nom, une description et un schéma zod : c'est exactement la forme d'un outil
// MCP, pour que la phase 25 puisse les exposer à d'autres IA sans les réécrire.
// Les outils n'apportent aucune règle nouvelle : ils APPELLENT le code existant (le noyau, puis
// les boucles des phases 22 et 23). Le noyau reste le seul juge d'un document.
import { tool } from '@langchain/core/tools';
import { depuisImbrique } from '@plateforme/format-imbrique';
import type { DocumentImbrique, NoeudImbrique } from '@plateforme/format-imbrique';
import type { Catalogue } from '@plateforme/noyau';
import { z } from 'zod';
import type { Demande, ResultatAgent } from './agent';

export const NOM_VALIDER = 'valider_document';
export const NOM_MODIFIER = 'modifier_document';

/** Le noyau, comme outil : « VALIDE. », ou la liste de ses erreurs (ses propres messages). */
export function outilValiderDocument(catalogue: Catalogue) {
  return tool(
    ({ document }) => {
      let lu: unknown;
      try {
        lu = JSON.parse(document);
      } catch {
        return 'ERREUR : le paramètre « document » n’est pas du JSON.';
      }
      const r = depuisImbrique(lu, catalogue);
      return r.succes ? 'VALIDE.' : `INVALIDE :\n${r.erreurs.map((e) => `- ${e.message}`).join('\n')}`;
    },
    {
      name: NOM_VALIDER,
      description: 'Vérifie un document pivot avec le noyau de PivotCode. Rend « VALIDE. » ou la liste des erreurs.',
      schema: z.object({ document: z.string().describe('Le document pivot complet, en JSON (format pivot-imbrique).') }),
    },
  );
}

// --- Les outils qui agissent sur le document de la conversation ----------------------------
//
// Le document n'est JAMAIS un paramètre donné par le modèle (D24-0d) : il vit dans l'état du
// graphe, et l'outil le reçoit dans son contexte. Le modèle ne transmet que des instructions.

// --- Décrire un nœud et les changements d'un document (pour le modèle et pour l'auteur) ----------

const TEXTES = ['contenu', 'texte', 'libelle', 'titre', 'nom'] as const;
/** Le texte qui désigne un nœud (son contenu, son libellé…), s'il en a un. */
export const texteNoeud = (n: NoeudImbrique): string | undefined =>
  TEXTES.map((k) => n.proprietes?.[k]).find((v): v is string => typeof v === 'string' && v.length > 0);
const court = (t: string) => (t.length > 60 ? `${t.slice(0, 57)}…` : t);
/** « Bouton « Commander » (couleur danger) » : un nœud en une ligne. */
export function resumeNoeud(n: NoeudImbrique): string {
  const t = texteNoeud(n);
  const c = n.proprietes?.['couleur'];
  // Un NOM de la palette est une couleur du thème : l'écrire « couleur primaire » faisait croire
  // au modèle que « primaire » était une teinte (essai réel de l'étape 1, 3e série).
  const couleur = typeof c === 'string' ? (c.startsWith('#') ? ` (couleur ${c})` : ` (couleur du thème « ${c} »)`) : '';
  return `${n.composant}${t === undefined ? '' : ` « ${court(t)} »`}${couleur}`;
}

/**
 * Ce qui a changé entre deux documents, en lignes lisibles : « Bouton « Commander » : couleur
 * succes → danger », « ajouté : ChampTexte « Téléphone » », « retiré : … ». Les nœuds sont
 * appariés par composant et texte (dans l'ordre pour les doublons), pas par position : une
 * insertion ne fait pas croire que tous les éléments suivants ont été remplacés.
 */
export function changements(avant: DocumentImbrique, apres: DocumentImbrique, catalogue?: Catalogue, max = 10): string[] {
  const noeuds = (n: NoeudImbrique): NoeudImbrique[] => [n, ...(n.enfants ?? []).flatMap(noeuds)];
  const cle = (n: NoeudImbrique) => `${n.composant}|${texteNoeud(n) ?? ''}`;
  const restants = new Map<string, NoeudImbrique[]>();
  for (const n of noeuds(avant.racine)) restants.set(cle(n), [...(restants.get(cle(n)) ?? []), n]);
  const valeur = (v: unknown) => (v === undefined ? '(par défaut)' : typeof v === 'string' ? court(v) : JSON.stringify(v));
  const lignes: string[] = [];
  for (const b of noeuds(apres.racine)) {
    const a = restants.get(cle(b))?.shift();
    if (a === undefined) {
      lignes.push(`ajouté : ${resumeNoeud(b)}`);
      continue;
    }
    const pa = a.proprietes ?? {};
    const pb = b.proprietes ?? {};
    for (const k of new Set([...Object.keys(pa), ...Object.keys(pb)])) {
      // Une valeur absente vaut la valeur par défaut du catalogue : écrire le défaut ne change rien à l'écran.
      const defaut = catalogue?.trouverPropriete(b.composant, k)?.defaut;
      const va = pa[k] ?? defaut;
      const vb = pb[k] ?? defaut;
      if (JSON.stringify(va) !== JSON.stringify(vb)) lignes.push(`${b.composant}${texteNoeud(b) === undefined ? '' : ` « ${court(texteNoeud(b) as string)} »`} : ${k} ${valeur(pa[k])} → ${valeur(pb[k])}`);
    }
  }
  for (const reste of restants.values()) for (const a of reste) lignes.push(`retiré : ${resumeNoeud(a)}`);
  return lignes.length <= max ? lignes : [...lignes.slice(0, max), `… et ${lignes.length - max} autres changements`];
}

/** Une modification faite dans un fil : de quoi l'annuler. */
export type Modification = { readonly avant: DocumentImbrique; readonly apres: DocumentImbrique; readonly instruction: string };

/** Ce que le graphe donne à un outil, en plus des paramètres écrits par le modèle. */
export type ContexteOutil = {
  readonly document: DocumentImbrique;
  readonly fil: string;
  /** Les modifications de ce fil, la plus récente en dernier. */
  readonly historique: readonly Modification[];
};

/** Ce qui a été fait, pour la réponse HTTP et le journal (jamais le document lui-même). */
export type Action = {
  readonly outil: string;
  readonly instruction: string;
  readonly succes: boolean;
  readonly resume: string | null;
  readonly erreurs: readonly string[];
  readonly tours: number;
  readonly dureeMs: number;
  readonly api: string | null;
  /** Les changements réels du document (calculés, pas déclarés par le modèle). */
  readonly changements: readonly string[];
};

export type ResultatOutil = {
  /** Ce que le modèle lira (message « tool »). */
  readonly texte: string;
  /** Le nouveau document, s'il a changé (toujours VALIDE : il sort du noyau). */
  readonly document?: DocumentImbrique;
  readonly action: Action;
  /** Vrai si l'outil a ANNULÉ la dernière modification (le graphe la retire de l'historique). */
  readonly annule?: boolean;
};

/** Un outil du graphe : sa description (la forme MCP) et ce qu'il fait. */
export type OutilPivot = {
  readonly nom: string;
  readonly description: string;
  readonly schema: z.ZodObject;
  executer(parametres: unknown, contexte: ContexteOutil): Promise<ResultatOutil>;
};

/**
 * Modifier l'application : une instruction autonome, exécutée par la boucle de la phase 22
 * (choix d'API, document, réparations, NOYAU, correction en 3 tours au plus).
 * `apres` reçoit chaque demande et son résultat (le journal).
 */
export function outilModifierDocument(
  catalogue: Catalogue,
  executer: (demande: Demande) => Promise<ResultatAgent>,
  apres: (demande: Demande, resultat: ResultatAgent, contexte: ContexteOutil) => Promise<void> = async () => {},
): OutilPivot {
  const schema = z.object({
    instruction: z
      .string()
      .trim()
      .min(1)
      .max(2000)
      .describe('UNE modification, écrite de façon complète et autonome (sans « ça », « comme avant » : dis de quoi il s’agit).'),
  });
  return {
    nom: NOM_MODIFIER,
    description: 'Modifie l’application de l’auteur (ajouter, changer, retirer, déplacer des éléments ou des pages). Le système vérifie le résultat.',
    schema,
    async executer(parametres, contexte) {
      const { instruction } = schema.parse(parametres);
      const demande: Demande = { instruction, document: contexte.document };
      const r = await executer(demande);
      await apres(demande, r, contexte);
      const faits = r.succes ? changements(contexte.document, r.document, catalogue) : [];
      const action: Action = {
        outil: NOM_MODIFIER,
        instruction,
        succes: r.succes,
        resume: r.succes ? r.resume : null,
        erreurs: r.succes ? [] : r.erreurs,
        tours: r.tours,
        dureeMs: r.dureeMs,
        api: r.succes ? (r.api?.id ?? null) : null,
        changements: faits,
      };
      if (!r.succes) return { texte: `ÉCHEC (l’application n’a pas changé) :\n${r.erreurs.map((e) => `- ${e}`).join('\n')}`, action };
      const doutes = r.avertissements.length > 0 ? `\nÀ signaler : ${r.avertissements.join(' ; ')}` : '';
      // Les changements CALCULÉS sont donnés au modèle : « remets comme avant » se lit dans le
      // dernier échange (essai réel de l'étape 1 : le résumé du modèle ne disait pas la couleur quittée).
      const liste = faits.length === 0 ? '\nChangements : aucun.' : `\nChangements :\n${faits.map((f) => `- ${f}`).join('\n')}`;
      return { texte: `FAIT : ${r.resume}${liste}${doutes}`, document: r.document, action };
    },
  };
}

export const NOM_ANNULER = 'annuler_derniere_modification';

/**
 * Deux documents ont-ils le même CONTENU ? L'ordre des clés d'un objet ne compte pas (PostgreSQL
 * les réordonne en jsonb, l'éditeur les réécrit à sa façon) ; l'ordre d'une liste, si (l'ordre des
 * enfants est l'ordre à l'écran). Phase 24 bis, étape 4.
 */
export function memeContenu(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) || Array.isArray(b)) return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => memeContenu(x, b[i]));
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return false;
  const ka = Object.keys(a).filter((k) => (a as Record<string, unknown>)[k] !== undefined);
  const kb = Object.keys(b).filter((k) => (b as Record<string, unknown>)[k] !== undefined);
  return ka.length === kb.length && ka.every((k) => Object.hasOwn(b, k) && memeContenu((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
}

/**
 * Annuler la dernière modification du fil : le document d'AVANT est remis tel quel, sans modèle
 * ni boucle (instantané). Essai réel de l'étape 1 : demander au modèle de « refaire » l'ancien
 * état échouait (il remettait la couleur d'origine, pas celle d'avant), même avec la ligne
 * « couleur #008000 → #ff0000 » sous les yeux. Refusé si l'application a changé depuis
 * (modifiée dans l'éditeur) : l'annulation effacerait ce travail ; Ctrl+Z reste là pour ça.
 */
export function outilAnnuler(catalogue: Catalogue): OutilPivot {
  const action = (succes: boolean, resume: string | null, erreurs: string[], faits: string[] = []): Action => ({
    outil: NOM_ANNULER,
    instruction: 'annuler la dernière modification',
    succes,
    resume,
    erreurs,
    tours: 0,
    dureeMs: 0,
    api: null,
    changements: faits,
  });
  return {
    nom: NOM_ANNULER,
    description: 'Annule la dernière modification faite dans cette conversation : l’application redevient exactement comme juste avant. Pour « annule », « reviens en arrière », « défais ça ».',
    schema: z.object({}),
    async executer(_parametres, contexte) {
      const derniere = contexte.historique.at(-1);
      if (derniere === undefined) {
        const e = 'aucune modification à annuler dans cette conversation';
        return { texte: `RIEN À ANNULER : ${e}.`, action: action(false, null, [e]) };
      }
      if (!memeContenu(contexte.document, derniere.apres)) {
        const e = 'l’application a été modifiée depuis (dans l’éditeur) ; l’auteur peut utiliser Ctrl+Z dans l’éditeur';
        return { texte: `REFUSÉ : ${e}.`, action: action(false, null, [e]) };
      }
      const faits = changements(derniere.apres, derniere.avant, catalogue);
      const resume = `Annulé : « ${derniere.instruction} ».`;
      const liste = faits.length === 0 ? '' : `\nChangements :\n${faits.map((f) => `- ${f}`).join('\n')}`;
      return { texte: `FAIT : ${resume}${liste}`, document: derniere.avant, action: action(true, resume, [], faits), annule: true };
    },
  };
}
