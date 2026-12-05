// Phase 24, étape 4 : PLANIFIER puis CONSTRUIRE une application de plusieurs pages.
//
//   auteur ─► modèle : proposer_plan(pages)        le plan est VÉRIFIÉ par le code, gardé dans le fil,
//                                                   montré à l'auteur, qui l'accepte ou le change
//   auteur ─► modèle : construire_application()    la BOUCLE est dans le code (pas dans le modèle) :
//        pour chaque page du plan :
//          un petit document (l'application, cette page vide, les autres pages vides pour les liens)
//          ─► la boucle de /agent (phase 22 : modèle, réparations, NOYAU, corrections)
//          ─► la page construite est REMISE dans la vraie application (le code)
//          ─► le NOYAU juge l'application entière ; sinon la page est refusée, le reste est gardé
//
// Pourquoi le code fait la boucle : à l'étape 3, le petit modèle enchaînait mal les appels d'outils
// (il s'arrêtait après le premier). Pourquoi une page à la fois : la boucle de /agent fait réécrire
// le document ENTIER au modèle ; avec 4 pages, chaque appel réécrirait les 4.
import { depuisImbrique } from '@plateforme/format-imbrique';
import type { DocumentImbrique, NoeudImbrique } from '@plateforme/format-imbrique';
import { IMAGE_PAR_DEFAUT } from '@plateforme/noyau';
import type { Catalogue } from '@plateforme/noyau';
import { z } from 'zod';
import type { Demande, ResultatAgent } from './agent';
import { changements } from './outils-graphe';
import type { Action, ContexteOutil, OutilPivot } from './outils-graphe';

export const NOM_PROPOSER_PLAN = 'proposer_plan';
export const NOM_CONSTRUIRE = 'construire_application';
/** Pages d'un plan, au plus : chacune coûte 1 à 3 minutes (GPU bridé). */
export const PAGES_PLAN_MAX = 8;

export type PagePlan = { readonly titre: string; readonly chemin: string; readonly contenu: string };

/** Où en est la construction d'un fil (montré par l'éditeur pendant l'attente). */
export type Progression = { readonly page: number; readonly total: number; readonly titre: string; readonly faites: number };

const schemaPage = z.object({
  titre: z.string().trim().min(1).max(60).describe('Le titre de la page, par exemple « Catalogue ».'),
  chemin: z.string().trim().describe('Son adresse : « / » pour l’accueil, puis « /catalogue », « /contact »…'),
  contenu: z
    .string()
    .trim()
    .min(1)
    .max(1500)
    .describe('Ce que la page contient, élément par élément, avec les textes EXACTS du cahier des charges (titres, boutons, champs, listes).'),
});
export const schemaPlan = z.object({ pages: z.array(schemaPage).min(1).max(PAGES_PLAN_MAX).describe('Les pages de l’application, l’accueil en premier.') });

/** Les erreurs d'un plan, en français, pour le modèle (il le corrige) ; vide s'il est bon. */
export function verifierPlan(pages: readonly PagePlan[]): string[] {
  // Recette réelle (recette:conversation) : « Crée la page d'accueil… » → un « plan » d'UNE page, qui
  // attendait un accord au lieu de créer la page. Un plan, c'est pour PLUSIEURS pages.
  if (pages.length < 2) return ['un plan sert à construire PLUSIEURS pages ; pour une seule page, appelle modifier_document (sans plan, sans attendre d’accord)'];
  const erreurs: string[] = [];
  for (const p of pages) if (!/^\/[a-z0-9-]*$/.test(p.chemin)) erreurs.push(`le chemin « ${p.chemin} » de la page « ${p.titre} » doit commencer par « / », en minuscules sans accents ni espaces (« /catalogue »)`);
  const doublons = (cle: (p: PagePlan) => string) => [...new Set(pages.map(cle).filter((c, i, t) => t.indexOf(c) !== i))];
  for (const c of doublons((p) => p.chemin)) erreurs.push(`deux pages ont le chemin « ${c} »`);
  for (const t of doublons((p) => p.titre.toLowerCase())) erreurs.push(`deux pages ont le titre « ${t} »`);
  if (!pages.some((p) => p.chemin === '/')) erreurs.push('aucune page n’a le chemin « / » (la page d’accueil)');
  return erreurs;
}

// --- Le document : les pages, leurs identifiants, la fusion -----------------------------------

const tous = (n: NoeudImbrique): NoeudImbrique[] => [n, ...(n.enfants ?? []).flatMap(tous)];
const pagesDe = (d: DocumentImbrique): NoeudImbrique[] => (d.racine.enfants ?? []).filter((n) => n.composant === 'Page');
const idsDe = (n: NoeudImbrique): string[] => [...(n.id === undefined ? [] : [n.id]), ...(n.enfants ?? []).flatMap(idsDe)];

/**
 * Chaque page du plan, son identifiant : celui de la page EXISTANTE de même chemin (elle sera
 * reconstruite), sinon « page-catalogue » (libre dans le document). Les boutons « Voir le
 * catalogue » s'en servent (versPage), même si la page cible n'est pas encore construite.
 */
export function identifiantsDesPages(document: DocumentImbrique, plan: readonly PagePlan[]): string[] {
  const pris = new Set(idsDe(document.racine));
  const existantes = pagesDe(document);
  return plan.map((p) => {
    const existante = existantes.find((e) => e.proprietes?.['chemin'] === p.chemin);
    if (existante?.id !== undefined) return existante.id;
    const base = `page-${p.chemin === '/' ? 'accueil' : p.chemin.slice(1)}`;
    let id = base;
    for (let i = 2; pris.has(id); i++) id = `${base}-${i}`;
    pris.add(id);
    return id;
  });
}

const pageVide = (p: PagePlan, id: string): NoeudImbrique => ({ id, composant: 'Page', proprietes: { titre: p.titre, chemin: p.chemin }, enfants: [] });

/**
 * L'application avec TOUTES les pages du plan : les pages existantes de même chemin gardent leur
 * place (et leur contenu, jusqu'à leur construction) ; les nouvelles sont ajoutées, vides, à la
 * fin. Les autres pages de l'auteur ne bougent pas.
 */
export function preparerPages(document: DocumentImbrique, plan: readonly PagePlan[], ids: readonly string[]): DocumentImbrique {
  const enfants = [...(document.racine.enfants ?? [])];
  plan.forEach((p, i) => {
    const id = ids[i] as string;
    const ici = enfants.findIndex((e) => e.composant === 'Page' && e.id === id);
    if (ici >= 0) enfants[ici] = { ...(enfants[ici] as NoeudImbrique), proprietes: { ...(enfants[ici] as NoeudImbrique).proprietes, titre: p.titre, chemin: p.chemin } };
    else enfants.push(pageVide(p, id));
  });
  return { ...document, racine: { ...document.racine, enfants } };
}

/**
 * Le petit document envoyé à la boucle de /agent pour UNE page : l'application (son nom, son
 * thème, ses variables et requêtes), la page à construire, VIDE, et les autres pages du plan,
 * vides aussi (le modèle n'a pas à les recopier, mais un bouton peut mener vers elles).
 */
export function documentPourUnePage(document: DocumentImbrique, plan: readonly PagePlan[], ids: readonly string[], numero: number): DocumentImbrique {
  const autres = (document.racine.enfants ?? []).filter((n) => n.composant !== 'Page');
  const pages = plan.map((p, i) => pageVide(p, ids[i] as string));
  // La page à construire d'abord : le modèle la voit en premier.
  const [cible] = pages.splice(numero, 1);
  return { ...document, racine: { ...document.racine, enfants: [...autres, cible as NoeudImbrique, ...pages] } };
}

/**
 * Remettre la page construite dans la vraie application : elle remplace la page de même
 * identifiant (sinon de même chemin) ; les variables et requêtes NOUVELLES (nom inconnu) sont
 * ajoutées à l'application. Rend null si la page est introuvable dans la réponse.
 */
export function fusionnerPage(document: DocumentImbrique, construit: DocumentImbrique, id: string, chemin: string): DocumentImbrique | null {
  const pagesRendues = pagesDe(construit);
  const page = pagesRendues.find((p) => p.id === id) ?? pagesRendues.find((p) => p.proprietes?.['chemin'] === chemin);
  if (page === undefined) return null;
  const nom = (n: NoeudImbrique) => `${n.composant}|${String(n.proprietes?.['nom'] ?? '')}`;
  const connus = new Set((document.racine.enfants ?? []).filter((n) => n.composant !== 'Page').map(nom));
  const nouveaux = (construit.racine.enfants ?? []).filter((n) => n.composant !== 'Page' && !connus.has(nom(n)));
  const enfants = (document.racine.enfants ?? []).map((n) => (n.composant === 'Page' && n.id === id ? { ...page, id } : n));
  // Les variables et requêtes avant les pages (comme le manuel les décrit).
  const premierePage = enfants.findIndex((n) => n.composant === 'Page');
  enfants.splice(premierePage < 0 ? enfants.length : premierePage, 0, ...nouveaux);
  return { ...document, racine: { ...document.racine, enfants } };
}

/**
 * Une photo dont la source n'a été donnée par personne (ni le plan, ni le cahier) : une adresse Internet,
 * le jeton « IMAGE », un nom de fichier… est
 * remplacée par l'image d'exemple de l'éditeur. Essai réel : « https://example.com/wax-awa.jpg »,
 * « https://via.placeholder.com/150 » : des images qui n'existent pas, et une application qui
 * appellerait des serveurs extérieurs à chaque affichage (critère O5). L'auteur mettra ses photos.
 */
export function remplacerImagesInventees(page: NoeudImbrique, sources: readonly string[]): { page: NoeudImbrique; remplacees: number } {
  let remplacees = 0;
  const parcourir = (n: NoeudImbrique): NoeudImbrique => {
    const source = n.proprietes['source'];
    // Une image intégrée (data:) est gardée ; toute autre source doit venir du plan ou du cahier.
    const inventee = n.composant === 'Image' && typeof source === 'string' && !source.startsWith('data:') && !sources.some((s) => s.includes(source));
    if (inventee) remplacees++;
    const proprietes = inventee ? { ...n.proprietes, source: IMAGE_PAR_DEFAUT } : n.proprietes;
    return { ...n, proprietes, ...(n.enfants === undefined ? {} : { enfants: n.enfants.map(parcourir) }) };
  };
  return { page: parcourir(page), remplacees };
}

/**
 * Une Carte posée JUSTE APRÈS une Grille qui contient déjà des Cartes rejoint cette Grille. Essai
 * réel : la première fiche dans la Grille de 3 colonnes, les deux suivantes à côté, sous la Grille.
 * Comme un déplacement dans l'éditeur, la Carte PERD les propriétés que la Grille ne fournit pas (x, y
 * d'une Zone libre) : sans cela, le noyau refuse la page.
 */
export function rangerCartes(page: NoeudImbrique, catalogue: Catalogue): { page: NoeudImbrique; rangees: number } {
  let rangees = 0;
  const parcourir = (n: NoeudImbrique): NoeudImbrique => {
    if (n.enfants === undefined) return n;
    const enfants: NoeudImbrique[] = [];
    for (const e of n.enfants.map(parcourir)) {
      const avant = enfants.at(-1);
      if (e.composant === 'Carte' && avant?.composant === 'Grille' && (avant.enfants ?? []).some((x) => x.composant === 'Carte')) {
        const proprietes = Object.fromEntries(Object.entries(e.proprietes).filter(([nom]) => catalogue.proprieteDuNoeud(e.composant, 'Grille', nom) !== undefined));
        enfants[enfants.length - 1] = { ...avant, enfants: [...(avant.enfants ?? []), { ...e, proprietes }] };
        rangees++;
      } else enfants.push(e);
    }
    return { ...n, enfants };
  };
  return { page: parcourir(page), rangees };
}

const motsDe = (texte: string) =>
  texte
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((m) => m.length >= 4);
/** Deux mots se répondent s'ils sont égaux, ou s'ils partagent un début d'au moins 6 lettres (« commander » / « commande »). */
const serepondent = (a: string, b: string) => {
  let k = 0;
  while (k < a.length && k < b.length && a[k] === b[k]) k++;
  return a === b || k >= 6;
};

/**
 * Un « versPage » VIDE : le modèle voulait un lien, sans savoir vers où (essais réels : trois boutons
 * « Commander » avec "versPage": "", deux fois sur quatre). Si le libellé répond au titre d'UNE SEULE
 * autre page du plan (« Commander » → « Commande »), le lien est fait, et le résultat le dit ; sinon, la
 * valeur vide est retirée et le bouton est nommé. Un bouton SANS versPage (un « Envoyer ») n'est pas touché.
 */
export function retirerDestinationsVides(
  page: NoeudImbrique,
  autres: readonly { readonly id: string; readonly titre: string }[] = [],
): { page: NoeudImbrique; sansDestination: string[]; deduites: string[] } {
  const sansDestination: string[] = [];
  const deduites: string[] = [];
  const parcourir = (n: NoeudImbrique): NoeudImbrique => {
    let proprietes = n.proprietes;
    if (n.proprietes['versPage'] === '') {
      const libelle = String(n.proprietes['libelle'] ?? n.proprietes['contenu'] ?? n.composant);
      const mots = motsDe(libelle);
      const cibles = autres.filter((p) => motsDe(p.titre).some((t) => mots.some((m) => serepondent(m, t))));
      if (cibles.length === 1) {
        const cible = cibles[0] as { id: string; titre: string };
        proprietes = { ...n.proprietes, versPage: cible.id };
        deduites.push(`« ${libelle} » → ${cible.titre}`);
      } else {
        proprietes = Object.fromEntries(Object.entries(n.proprietes).filter(([k]) => k !== 'versPage'));
        sansDestination.push(libelle);
      }
    }
    return { ...n, proprietes, ...(n.enfants === undefined ? {} : { enfants: n.enfants.map(parcourir) }) };
  };
  return { page: parcourir(page), sansDestination, deduites };
}

/** Les retouches du code sur une page construite, avant le jugement du noyau. */
function retoucherPage(page: NoeudImbrique, sources: readonly string[], catalogue: Catalogue, autres: readonly { id: string; titre: string }[]) {
  const a = remplacerImagesInventees(page, sources);
  const b = rangerCartes(a.page, catalogue);
  const c = retirerDestinationsVides(b.page, autres);
  return { page: c.page, sansDestination: c.sansDestination, deduites: c.deduites };
}

const elementsVisibles = (n: NoeudImbrique): number => (n.enfants ?? []).reduce((t, e) => t + (['Conteneur', 'Section', 'Grille', 'ZoneLibre', 'Espace'].includes(e.composant) ? 0 : 1) + elementsVisibles(e), 0);

// --- Les deux outils -----------------------------------------------------------------------------

const actionDe = (outil: string, instruction: string, succes: boolean, resume: string | null, erreurs: readonly string[], extra: Partial<Action> = {}): Action => ({
  outil,
  instruction,
  succes,
  resume,
  erreurs,
  tours: 0,
  dureeMs: 0,
  api: null,
  changements: [],
  ...extra,
});

/** Proposer le plan : VÉRIFIÉ par le code, gardé dans le fil. Ne change pas encore l'application. */
export function outilProposerPlan(): OutilPivot {
  return {
    nom: NOM_PROPOSER_PLAN,
    description:
      'Propose le PLAN d’une application de plusieurs pages (d’après le cahier des charges ou la demande de l’auteur) : pour chaque page, son titre, son chemin et son contenu. Ne construit rien : montre le plan à l’auteur et attends son accord.',
    schema: schemaPlan,
    async executer(parametres, contexte) {
      const { pages } = schemaPlan.parse(parametres);
      const erreurs = verifierPlan(pages);
      const instruction = `plan de ${pages.length} page(s)`;
      if (erreurs.length > 0) return { texte: `ERREUR : plan refusé :\n${erreurs.map((e) => `- ${e}`).join('\n')}${pages.length < 2 ? '' : `\nCorrige-le et appelle de nouveau ${NOM_PROPOSER_PLAN}.`}`, action: actionDe(NOM_PROPOSER_PLAN, instruction, false, null, erreurs) };
      // Les pages EXISTANTES de même chemin seront reconstruites : l'auteur doit le savoir.
      const existantes = pagesDe(contexte.document).filter((e) => pages.some((p) => p.chemin === e.proprietes?.['chemin']) && (e.enfants ?? []).length > 0);
      const remplacees = existantes.length === 0 ? '' : `\nAttention : ${existantes.map((e) => `la page « ${String(e.proprietes?.['titre'] ?? '')} »`).join(', ')} existe déjà avec du contenu, qui sera REMPLACÉ.`;
      const liste = pages.map((p, i) => `${i + 1}. ${p.titre} (${p.chemin}) : ${p.contenu}`).join('\n');
      const resume = `plan de ${pages.length} page(s) : ${pages.map((p) => p.titre).join(', ')}.`;
      return {
        texte: `FAIT : ${resume}\n${liste}${remplacees}\nPrésente ce plan à l'auteur, en peu de mots, et demande-lui s'il veut le construire tel quel. N'appelle PAS ${NOM_CONSTRUIRE} avant son accord.`,
        action: actionDe(NOM_PROPOSER_PLAN, instruction, true, resume, []),
        plan: pages,
      };
    },
  };
}

/**
 * Construire le plan, page après page (la boucle est ICI). Une seule modification pour tout :
 * un « annule » (ou un Ctrl+Z) défait la construction entière. Une page qui échoue n'empêche pas
 * les autres ; elle est signalée, et peut être reconstruite seule (paramètre « pages »).
 */
export function outilConstruireApplication(
  catalogue: Catalogue,
  executer: (demande: Demande) => Promise<ResultatAgent>,
  options: {
    /** Où en est chaque fil : l'éditeur l'affiche pendant l'attente (GET /conversations/:fil/progression). */
    readonly progression?: Map<string, Progression>;
    /** Après chaque page : la demande et son résultat (le journal). */
    readonly apres?: (demande: Demande, resultat: ResultatAgent, contexte: ContexteOutil) => Promise<void>;
  } = {},
): OutilPivot {
  const schema = z.object({
    pages: z.array(z.number().int().min(1)).optional().describe('Seulement ces pages du plan (leurs numéros), pour reconstruire une page ratée. Sans ce paramètre : tout le plan.'),
  });
  return {
    nom: NOM_CONSTRUIRE,
    description: `Construit l’application d’après le plan accepté par l’auteur (${NOM_PROPOSER_PLAN}), une page après l’autre ; chaque page est vérifiée par le système. Long : 1 à 3 minutes par page.`,
    schema,
    async executer(parametres, contexte) {
      const debut = performance.now();
      const { pages: choisies } = schema.parse(parametres);
      const plan = contexte.plan ?? [];
      if (plan.length === 0) {
        const e = `aucun plan : appelle d’abord ${NOM_PROPOSER_PLAN} et attends l’accord de l’auteur`;
        return { texte: `ERREUR : ${e}.`, action: actionDe(NOM_CONSTRUIRE, 'construire', false, null, [e]) };
      }
      const numeros = (choisies ?? plan.map((_, i) => i + 1)).filter((n, i, t) => t.indexOf(n) === i);
      const horsPlan = numeros.filter((n) => n > plan.length);
      if (horsPlan.length > 0) {
        const e = `page(s) ${horsPlan.join(', ')} absente(s) du plan (pages 1 à ${plan.length})`;
        return { texte: `ERREUR : ${e}.`, action: actionDe(NOM_CONSTRUIRE, 'construire', false, null, [e]) };
      }
      const ids = identifiantsDesPages(contexte.document, plan);
      let document = preparerPages(contexte.document, plan, ids);
      const faites: string[] = [];
      const ratees: string[] = [];
      let tours = 0;
      try {
        for (const [rang, n] of numeros.entries()) {
          if (contexte.signal?.aborted === true) throw contexte.signal.reason ?? new Error('Demande arrêtée.');
          const p = plan[n - 1] as PagePlan;
          const id = ids[n - 1] as string;
          options.progression?.set(contexte.fil, { page: rang + 1, total: numeros.length, titre: p.titre, faites: faites.length });
          const liens = plan
            .map((q, i) => ({ q, i }))
            .filter(({ i }) => i !== n - 1)
            .map(({ q, i }) => `« ${q.titre} » → "${ids[i]}"`)
            .join(', ');
          const instruction = [
            `Remplis la page « ${p.titre} » (id "${id}", chemin "${p.chemin}") : ${p.contenu}`,
            'Garde les textes EXACTS. Ne mets rien dans les AUTRES pages : elles sont construites à part.',
            // Essai réel : 3 produits mis À PLAT dans une Grille de 3 colonnes (image, nom, prix, bouton × 3) :
            // chaque rangée mélangeait les morceaux de plusieurs produits.
            // Essai suivant : une Grille de « Produit 1 » ajoutée à l'Accueil, qui n'en demandait pas : « Seulement si ».
            'Seulement si CETTE page montre des fiches répétées (des produits, des personnes…) : UNE Carte par fiche, avec ses éléments dedans ; TOUTES les Cartes dans la Grille.',
            'Une photo sans adresse donnée : "source": "IMAGE".',
            ...(liens === '' ? [] : [`Un bouton ou un lien vers une autre page écrit son id dans "versPage" : ${liens}.`]),
          ].join('\n');
          const demande: Demande = { instruction, document: documentPourUnePage(document, plan, ids, n - 1) };
          const r = await executer(demande);
          await options.apres?.(demande, r, contexte);
          tours += r.tours;
          if (!r.succes) {
            ratees.push(`${n}. ${p.titre} : ${r.erreurs.slice(0, 2).join(' ; ')}`);
            continue;
          }
          const sources = [...plan.map((q) => q.contenu), ...(contexte.cahier?.parties.map((x) => x.texte) ?? [])];
          const sansDestination: string[] = [];
          const deduites: string[] = [];
          const autres = plan.map((q, i) => ({ id: ids[i] as string, titre: q.titre })).filter((_, i) => i !== n - 1);
          const retouchees = (r.document.racine.enfants ?? []).map((x) => {
            if (x.composant !== 'Page') return x;
            const t = retoucherPage(x, sources, catalogue, autres);
            sansDestination.push(...t.sansDestination);
            deduites.push(...t.deduites);
            return t.page;
          });
          const rendu: DocumentImbrique = { ...r.document, racine: { ...r.document.racine, enfants: retouchees } };
          const fusion = fusionnerPage(document, rendu, id, p.chemin);
          const juge = fusion === null ? null : depuisImbrique(fusion, catalogue);
          if (fusion === null || juge === null || !juge.succes) {
            ratees.push(`${n}. ${p.titre} : ${fusion === null ? 'la page construite est introuvable dans la réponse' : `refusée par le noyau (${juge?.succes === false ? (juge.erreurs[0]?.message ?? '') : ''})`}`);
            continue;
          }
          document = fusion;
          const page = pagesDe(document).find((x) => x.id === id) as NoeudImbrique;
          const images = tous(page).filter((x) => x.composant === 'Image' && x.proprietes['source'] === IMAGE_PAR_DEFAUT).length;
          const libres = sansDestination.length === 0 ? '' : `, bouton(s) sans page de destination : ${[...new Set(sansDestination)].map((l) => `« ${l} »`).join(', ')}`;
          const deduitsTexte = deduites.length === 0 ? '' : `, lien(s) déduit(s) du libellé : ${[...new Set(deduites)].join(', ')}`;
          faites.push(`${n}. ${p.titre} (${elementsVisibles(page)} éléments${images > 0 ? `, ${images} image(s) d’exemple à remplacer par l’auteur` : ''}${deduitsTexte}${libres})`);
        }
      } finally {
        options.progression?.delete(contexte.fil);
      }
      const instruction = `construire ${numeros.length === plan.length ? `l’application (${plan.length} pages)` : `les pages ${numeros.join(', ')}`}`;
      const resume = `${faites.length} page(s) construite(s) sur ${numeros.length}${ratees.length > 0 ? `, ${ratees.length} ratée(s)` : ''}.`;
      const action = actionDe(NOM_CONSTRUIRE, instruction, faites.length > 0, faites.length > 0 ? resume : null, ratees, {
        tours,
        dureeMs: Math.round(performance.now() - debut),
        changements: faites.length > 0 ? changements(contexte.document, document, catalogue, 6) : [],
      });
      const details = [...(faites.length > 0 ? [`Construites :\n${faites.map((f) => `- ${f}`).join('\n')}`] : []), ...(ratees.length > 0 ? [`Ratées (l’auteur peut demander de les reconstruire) :\n${ratees.map((r) => `- ${r}`).join('\n')}`] : [])].join('\n');
      if (faites.length === 0) return { texte: `ÉCHEC (l’application n’a pas changé) : aucune page construite.\n${details}`, action };
      return { texte: `FAIT : ${resume}\n${details}`, document, action };
    },
  };
}
