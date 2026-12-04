// Le MANUEL du modèle : le texte fixe (prompt système) qui lui apprend le document pivot.
//
// Le schéma JSON imbriqué publié fait 373 Ko : bien trop gros et trop bavard pour un
// modèle local de 8 milliards de paramètres. Le manuel est un résumé COMPACT, en trois parties :
// 1. le catalogue des composants, GÉNÉRÉ depuis `composantsDeBase` : si un composant est
//    ajouté au noyau, le manuel suit tout seul (même idée que le schéma JSON, D58) ;
// 2. les règles (réponse, document, logique), écrites à la main mais courtes, et dont
//    chaque exemple de code est VÉRIFIÉ par le vrai analyseur du noyau dans les tests ;
// 3. des exemples complets (src/exemples.ts), eux aussi validés par le noyau.
import { composantsDeBase, COULEURS, FONCTIONS, PALETTE_PAR_DEFAUT } from '@plateforme/noyau';
import type { DefinitionComposant, DefinitionPropriete } from '@plateforme/noyau';
import { EXEMPLES } from './exemples';
import type { Exemple } from './exemples';

/** Les propriétés communes à (presque) tous les composants visuels : décrites UNE fois. */
const GROUPE_COMMUNES = 'Taille et fond';
const GROUPE_TEXTE = 'Mise en forme du texte';
const VISIBLE_SI = 'visibleSi';

const estCommune = (p: DefinitionPropriete) => p.groupe === GROUPE_COMMUNES || p.nom === VISIBLE_SI;

/**
 * Ce que chaque nom de la palette veut dire, en mots : sans cela, le modèle écrit
 * « rouge » (refusé) au lieu de « danger » (essai réel de l'étape 3). Un test vérifie
 * que cette table suit la palette du noyau.
 */
export const SENS_COULEURS: Readonly<Record<(typeof COULEURS)[number], string>> = {
  primaire: 'bleu',
  secondaire: 'violet',
  succes: 'vert',
  danger: 'rouge',
  neutre: 'presque noir, le texte',
  gris: 'gris',
  clair: 'gris très clair, les fonds',
  blanc: 'blanc',
};

export const decrireCouleurs = (): string =>
  `Couleur : un nom de la palette (il suit le thème de l'application) : ${COULEURS.map((c) => `${c} = ${SENS_COULEURS[c]} ${PALETTE_PAR_DEFAUT[c]}`).join(' ; ')}. Toute autre couleur : "#rrggbb" (noir "#000000", rouge "#e03131", jaune "#fcc419", orange "#f08c00"…).`;

/** Le type d'une propriété, en quelques mots. */
export function decrireType(p: DefinitionPropriete): string {
  switch (p.type) {
    case 'nombre': {
      const bornes = p.min !== undefined || p.max !== undefined ? ` ${p.min ?? ''}..${p.max ?? ''}` : '';
      return `nombre${bornes}`;
    }
    case 'booleen':
      return 'booléen';
    case 'choix':
      return p.choix.map((c) => (/^[\p{L}\p{N}_-]+$/u.test(c) ? c : `"${c}"`)).join('|');
    case 'couleur':
      return p.aucunPermis === true ? 'couleur|aucun' : 'couleur';
    case 'reference':
      return `id d'un nœud ${p.cible} ou ""`;
    case 'texte':
      switch (p.presentation) {
        case 'expression':
          return 'expression';
        case 'variable':
          return 'nom de variable';
        case 'actions':
          return 'actions';
        case 'liste':
          return 'texte, une valeur par ligne';
        case 'option':
          return `une des lignes de ${p.source ?? 'options'}`;
        case 'tableau':
          return 'texte, une ligne par rangée, cellules séparées par ;';
        case 'image':
          return 'adresse d’image';
        case 'couleur':
          return '#rrggbb';
        default: {
          const precisions = [p.liaison === true ? '{{ }} permis' : '', p.motif !== undefined ? `forme ${p.motif}` : '', p.unique === true ? 'unique' : '']
            .filter((x) => x !== '')
            .join(', ');
          return precisions === '' ? 'texte' : `texte (${precisions})`;
        }
      }
  }
}

/** « nom* : type » ; l'étoile marque une propriété OBLIGATOIRE. */
export const decrirePropriete = (p: DefinitionPropriete): string => `${p.nom}${p.obligatoire ? '*' : ''}: ${decrireType(p)}`;

function decrireEnfants(c: DefinitionComposant): string {
  if (!c.accepteEnfants) return 'sans enfants';
  return c.enfantsPermis === undefined ? 'enfants : tout composant visuel' : `enfants : ${c.enfantsPermis.join(', ')} seulement`;
}

function decrireParent(c: DefinitionComposant): string {
  if (c.parentsPermis === undefined) return '';
  return c.parentsPermis.length === 0 ? ' ; RACINE du document' : ` ; parent : ${c.parentsPermis.join(', ')} seulement`;
}

/** Une ligne (ou deux) par composant. */
export function decrireComposant(c: DefinitionComposant, communes: readonly string[]): string {
  const propres = c.proprietes.filter((p) => !estCommune(p) && p.groupe !== GROUPE_TEXTE);
  const siennes = c.proprietes.filter(estCommune).map((p) => p.nom);
  const aToutesLesCommunes = communes.every((n) => siennes.includes(n));
  const morceaux = propres.map(decrirePropriete);
  if (c.proprietes.some((p) => p.groupe === GROUPE_TEXTE)) morceaux.push('+ mise en forme du texte');
  if (aToutesLesCommunes) morceaux.push('+ communes');
  else if (siennes.length > 0) morceaux.push(`+ ${siennes.join(', ')}`);
  let ligne = `- ${c.nom} (${decrireEnfants(c)}${decrireParent(c)}${c.nonVisuel === true ? ' ; non affiché' : ''}) : ${morceaux.join(' ; ')}`;
  if (c.proprietesEnfants !== undefined && c.proprietesEnfants.length > 0) {
    ligne += `\n    Chaque enfant direct a aussi : ${c.proprietesEnfants.map(decrirePropriete).join(' ; ')} (position en px).`;
  }
  return ligne;
}

/** Partie 1 : le catalogue, généré. `garder` restreint la liste (pour l'évaluation). */
export function genererCatalogue(composants: readonly DefinitionComposant[] = composantsDeBase, garder?: readonly string[]): string {
  const choisis = garder === undefined ? composants : composants.filter((c) => garder.includes(c.nom));
  // Les communes : celles du premier composant qui en a ; un test vérifie qu'elles sont bien partagées.
  const modele = composants.find((c) => c.proprietes.some(estCommune));
  const communes = (modele?.proprietes ?? []).filter(estCommune);
  const texte = composants.flatMap((c) => c.proprietes).filter((p) => p.groupe === GROUPE_TEXTE);
  const vus = new Set<string>();
  const texteUniques = texte.filter((p) => (vus.has(p.nom) ? false : (vus.add(p.nom), true)));
  return [
    'Notation : « nom* » = propriété obligatoire ; les autres sont facultatives (omets-les si la valeur par défaut convient).',
    `Communes (la plupart des composants visuels) : ${communes.map(decrirePropriete).join(' ; ')}.`,
    `Mise en forme du texte : ${texteUniques.map(decrirePropriete).join(' ; ')}.`,
    decrireCouleurs(),
    '',
    ...choisis.map((c) => decrireComposant(c, communes.map((p) => p.nom))),
  ].join('\n');
}

// --- Partie 2 : les règles, écrites à la main ---------------------------------------

export const REGLES_REPONSE = `1. Réponds UNIQUEMENT par un objet JSON : {"resume": "…", "document": {…}}.
2. "document" est le document COMPLET, au format {"format": "pivot-imbrique", "versionMetamodele": 3, "racine": {…}}. Un nœud = {"composant", "proprietes", "enfants"}.
3. Tout ce que l'instruction ne demande pas de changer reste IDENTIQUE : composants, propriétés, textes, ordre des enfants.
4. Si un nœud a un "id", recopie-le tel quel. Un nœud que tu ajoutes n'a pas d'"id", SAUF une Page vers laquelle un bouton ou un lien mène : donne-lui un "id" court ("page-contact") et écris CET id dans "versPage" (jamais le chemin "/contact").
5. N'utilise que les composants, propriétés et choix du catalogue, écrits exactement (accents compris).
6. Les nombres sont des nombres JSON (24), les booléens true ou false. Mais la "valeur" (de départ) d'une Variable est toujours un TEXTE, selon son type : texte "" (vide, sauf si une valeur est demandée), nombre "0", booléen "faux", liste "[]".
7. Mise en page : un enfant direct d'une Page reçoit "x" et "y" (en px), sans chevaucher les autres (compte environ 40 px de haut pour un texte, 70 px pour un champ avec son libellé). Pour EMPILER plusieurs éléments (un formulaire, une liste), mets-les dans un Conteneur "direction": "colonne" : il les place lui-même, ses enfants n'ont ni x ni y.
8. Si l'instruction est impossible avec ce catalogue, rends le document inchangé et explique pourquoi dans "resume".
9. "resume" : 1 à 3 phrases en français, pour un utilisateur qui n'est pas informaticien.`;

/** Des exemples de code CORRECTS, cités dans la partie logique (un test les analyse tous). */
export const EXEMPLES_EXPRESSIONS = [
  'prix * quantite',
  'age >= 18 && inscrit',
  'charge ? "Chargement…" : longueur(produits) + " produit(s)"',
  'element.nom',
  'reponse.current.temperature_2m',
  'reponse.results[0].name',
  '{nom: recherche, quantite: 2}',
] as const;

export const EXEMPLES_ACTIONS = ['définir compteur = compteur + 1', 'notifier "Merci " + prenom', 'appeler meteo'] as const;

export function genererLogique(): string {
  const fonctions = Object.entries(FONCTIONS)
    .map(([nom, [min, max]]) => `${nom}(${min === max ? min : `${min} à ${max}`})`)
    .join(', ');
  return `L'état de l'application : des nœuds Variable (nom, type texte|nombre|booléen|liste, valeur de départ en texte). Les API : des nœuds Requete. Les deux sont des enfants DIRECTS de l'Application, jamais d'une Page.
Noms de variables et de requêtes : lettres sans accents, chiffres et _, uniques et parlants. Une requête porte un nom d'action, différent de sa variable : requête chargerPays, variable listePays. Interdits : element, index, reponse, vrai, faux, nul, et les noms de fonctions.

Expressions : comme en JavaScript, mais seulement : nombres, "textes", vrai, faux, nul, variables, a.b, a[0], + - * / %, == != < <= > >=, && || !, test ? a : b, [listes], {objets}.
Fonctions (nombre d'arguments) : ${fonctions}.
Exemples : ${EXEMPLES_EXPRESSIONS.map((e) => `\`${e}\``).join(' ; ')}.

Où les mettre :
- Un texte marqué « {{ }} permis » contient des liaisons : "Bonjour {{ prenom }} !". Pour écrire « {{ » littéralement : \\{{.
- visibleSi, repeterPour, donnees, corps, extraire : une expression ENTIÈRE, sans {{ }}.
- lieA, resultat, chargement, erreur, ouverture, variable (Onglets) : le NOM d'une variable existante, sans {{ }}, et jamais un champ d'objet : pas "etudiant.nom", mais une variable par champ (etudiantNom, etudiantEmail…).
- actions (Bouton) et auChargement (Page) : des actions, une par ligne : ${EXEMPLES_ACTIONS.map((a) => `\`${a}\``).join(' ; ')}. « appeler » attend la réponse avant la ligne suivante.

Répétition : un Conteneur, une Grille ou une Liste avec repeterPour = une liste répète ses enfants pour chaque élément. Dans ces enfants seulement, element (l'élément courant) et index (son rang, à partir de 0) existent.
Tableau relié : donnees = une liste d'objets ; chaque colonne lit le champ qui porte le NOM de son en-tête (entetes "nom;prix" lit element.nom et element.prix) ; lignes vaut alors "".

Requete : nom*, methode (GET par défaut), adresse* (liaisons permises : "…?q={{ recherche }}"), corps (expression, pour POST/PUT/PATCH), extraire (expression sur reponse, le JSON reçu ; vide = tout), resultat (variable qui reçoit la valeur extraite), chargement (variable booléen, vraie pendant l'appel), erreur (variable texte). Elle ne s'exécute que par « appeler nom » : dans auChargement de la Page pour charger à l'ouverture, ou dans les actions d'un Bouton.
Pour extraire, recopie EXACTEMENT un chemin de la forme de la réponse si elle t'est donnée. N'invente jamais un chemin.
« reponse » n'existe QUE dans extraire. Partout ailleurs (textes, visibleSi…), on utilise la variable resultat : extraire "reponse.current.temperature_2m", resultat temperatureDouala, puis le texte "{{ temperatureDouala }}".`;
}

// --- Partie 3 : les exemples ----------------------------------------------------------

/** Un exemple, sous la forme exacte d'un échange (le JSON est compact : moins de jetons). */
export function formaterExemple(e: Exemple, n: number): string {
  return [
    `=== EXEMPLE ${n} : ${e.titre} ===`,
    `Instruction : « ${e.instruction} »`,
    `Composant sélectionné : ${e.selection ?? 'aucun'}`,
    `Document actuel : ${JSON.stringify(e.avant)}`,
    `Réponse : ${JSON.stringify({ resume: e.resume, document: e.apres })}`,
  ].join('\n');
}

export type OptionsManuel = {
  readonly composants?: readonly DefinitionComposant[];
  /** Ne décrire que ces composants (par exemple les 15 plus courants). Défaut : tous. */
  readonly garder?: readonly string[];
  /** Les exemples à inclure. Défaut : tous. */
  readonly exemples?: readonly Exemple[];
  /** Phase 23 : la présentation de la tâche (défaut : celle de l'agent). */
  readonly intro?: string;
  /** Phase 23 : les règles de réponse (défaut : REGLES_REPONSE, celles de l'agent). */
  readonly regles?: string;
  /** Phase 23 : la partie logique (variables, actions, requêtes). Défaut : oui. */
  readonly logique?: boolean;
};

const INTRO_AGENT = `Tu es l'assistant d'un éditeur d'applications sans code. Tu modifies un « document pivot » : un arbre JSON qui décrit une application (pages, composants, variables, requêtes vers des API). Tu reçois une instruction, le composant sélectionné (son chemin, ou aucun) et le document actuel ; tu rends le document modifié.`;

export function genererManuel(options: OptionsManuel = {}): string {
  const exemples = options.exemples ?? EXEMPLES;
  return [
    options.intro ?? INTRO_AGENT,
    '',
    '=== RÈGLES DE RÉPONSE ===',
    options.regles ?? REGLES_REPONSE,
    '',
    '=== CATALOGUE DES COMPOSANTS ===',
    genererCatalogue(options.composants, options.garder),
    '',
    ...(options.logique === false ? [] : ['=== LOGIQUE : VARIABLES, EXPRESSIONS, ACTIONS, REQUÊTES ===', genererLogique(), '']),
    ...exemples.map((e, i) => formaterExemple(e, i + 1)),
  ].join('\n');
}

/** Le manuel complet, calculé une fois au chargement du module : il est FIXE. */
export const MANUEL = genererManuel();
