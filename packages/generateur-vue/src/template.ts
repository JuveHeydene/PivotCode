// Écriture du <template> Vue à partir de l'arbre web (transformation modèle → texte, M2T).
//
// Phase 5 : attributs HTML (écrits tels quels : Vue et le HTML les comprennent),
// sous-éléments internes et enveloppe des enfants (<li>).
import { actionsJs, BALISES_VIDES, echapperHtml, expressionJs, partieJs, styleEnLigne } from '@plateforme/rendu-web';
import type { ElementWeb, NoeudWeb } from '@plateforme/rendu-web';

const INDENTATION = '  ';
const LARGEUR_MAX = 100;

/**
 * Texte d'un élément Vue : échappement HTML (& < > ") et des accolades, pour qu'un
 * texte comme « {{ x }} » ne soit jamais lu comme une interpolation Vue.
 * Phase 16 : un RETOUR À LA LIGNE (texte sur plusieurs lignes, phase 15) est écrit
 * `{{ '\n' }}` : le compilateur de Vue fond les blancs du template en une espace
 * (option `whitespace: 'condense'`), mais garde le texte d'une interpolation.
 * Le contenu d'un <textarea>, lui, n'est pas condensé : il garde ses retours tels quels.
 */
export function texteVue(texte: string, balise?: string): string {
  const lignes = balise === 'textarea' ? [texte] : texte.split('\n');
  return lignes
    .map((ligne) => echapperHtml(ligne).replace(/\{/g, '&#123;').replace(/\}/g, '&#125;'))
    .join("{{ '\\n' }}");
}

function attributs(e: ElementWeb, enPlus: readonly string[] = []): string[] {
  // `enPlus` : directives propres à cet élément (le v-if d'une page, phase 8).
  const liste: string[] = [...enPlus];
  if (e.balise === 'button') liste.push('type="button"');
  if (e.desactive === true) liste.push('disabled');
  // Phase 13 : une image du projet, importée sous ce nom dans <script setup>.
  for (const [nom, variable] of Object.entries(e.ressources ?? {})) liste.push(`:${nom}="${variable}"`);
  // Les attributs gardent leur nom HTML. Un attribut n'est jamais interpolé par Vue
  // (seules les directives v-bind le sont) : l'échappement HTML suffit.
  for (const [nom, valeur] of Object.entries(e.attributs ?? {})) {
    liste.push(valeur === true ? nom : `${nom}="${echapperHtml(String(valeur))}"`);
  }
  // Phase 8 : au clic, aller à une autre page (un lien a déjà son adresse « #/… »).
  // Phase 18 : les ACTIONS d'abord (L.etat est réactif : chacune voit l'effet de la précédente), puis la page.
  const instructions = [
    ...actionsJs(e.actions ?? [], 'L.etat').map((i) => i.slice(0, -1)),
    ...(e.navigation !== undefined && e.balise !== 'a' ? [`naviguer('${e.navigation.replace(/'/g, "\\'")}')`] : []),
  ];
  if (instructions.length > 0) liste.push(`@click="${echapperHtml(instructions.join('; '))}"`);
  // Phase 19 : affichage conditionnel, champ relié (v-model sur l'état réactif), style conditionnel.
  if (e.visibleSi !== undefined) liste.unshift(`v-if="${echapperHtml(expressionJs(e.visibleSi, 'L.etat'))}"`);
  if (e.champLie !== undefined) {
    const modele = e.champLie.sorte === 'nombre' ? 'v-model.number' : 'v-model';
    liste.push(`${modele}="${echapperHtml(expressionJs(e.champLie.variable, 'L.etat'))}"`);
  }

  if (Object.keys(e.style).length > 0) liste.push(`style="${echapperHtml(styleEnLigne(e.style))}"`);
  // Phase 19 : le style CONDITIONNEL vient APRÈS le style fixe : Vue les fusionne dans l'ordre
  // des attributs, et le dernier l'emporte (P19-03).
  if (e.styleSi !== undefined && e.styleSi.length > 0) {
    const parties = e.styleSi.map((s) => `${expressionJs(s.condition, 'L.etat')} ? ${JSON.stringify(s.style)} : {}`);
    liste.push(`:style="${echapperHtml(parties.length === 1 ? (parties[0] ?? '') : `[${parties.join(', ')}]`)}"`);
  }
  return liste;
}

/**
 * Les lignes du template pour un nœud et ses descendants.
 * Le texte reste TOUJOURS collé aux balises (>texte</p>) : avec des retours à la ligne
 * autour, Vue garderait des espaces en début et en fin de texte.
 */
export function lignesTemplate(n: NoeudWeb, niveau: number, enPlus: readonly string[] = []): string[] {
  return lignesElement(n, n.enfants, niveau, enPlus);
}

function lignesElement(e: ElementWeb, enfantsModele: readonly NoeudWeb[], niveau: number, enPlus: readonly string[] = []): string[] {
  const ind = INDENTATION.repeat(niveau);
  const liste = attributs(e, enPlus);
  const ouvrante = `<${e.balise}${liste.map((a) => ` ${a}`).join('')}`;
  const ouvranteLongue = [`${ind}<${e.balise}`, ...liste.map((a) => `${ind}${INDENTATION}${a}`)];

  // Élément vide (input, img, hr, path) : balise auto-fermante.
  if (BALISES_VIDES.has(e.balise)) {
    const ligne = `${ind}${ouvrante} />`;
    return ligne.length <= LARGEUR_MAX ? [ligne] : [...ouvranteLongue, `${ind}/>`];
  }

  // Phase 18 : un texte LIÉ : le texte fixe échappé, et {{ L.afficher(L.etat.nom) }} pour chaque expression.
  const texte =
    e.texteLie !== undefined
      ? e.texteLie.map((p) => ('expression' in p ? `{{ ${partieJs(p, 'L.etat')} }}` : texteVue(p.texte, e.balise))).join('')
      : e.texte === undefined
        ? ''
        : texteVue(e.texte, e.balise);
  const fermeture = `</${e.balise}>`;
  // Phase 20 : un contenu RÉPÉTÉ est un niveau plus loin, dans un <template v-for>.
  const n = e.repeter === undefined ? niveau + 1 : niveau + 2;
  const internes = (e.interne ?? []).map((i) => lignesElement(i, [], n));
  const modele = enfantsModele.map((enfant) =>
    e.enveloppe === undefined
      ? lignesElement(enfant, enfant.enfants, n)
      : lignesElement({ balise: e.enveloppe.balise, style: e.enveloppe.style }, [enfant], n),
  );
  const contenus = [...internes, ...modele];
  const sousElements =
    e.repeter === undefined || contenus.length === 0
      ? contenus
      : [
          [`${ind}${INDENTATION}<template v-for="(element, index) in ${echapperHtml(`L.liste(${expressionJs(e.repeter, 'L.etat')})`)}" :key="index">`],
          ...contenus,
          [`${ind}${INDENTATION}</template>`],
        ];
  const surUneLigne = `${ind}${ouvrante}>`;

  if (sousElements.length === 0) {
    const ligne = `${surUneLigne}${texte}${fermeture}`;
    if (ligne.length <= LARGEUR_MAX) return [ligne];
    return [...ouvranteLongue, `${ind}>${texte}${fermeture}`];
  }

  const lignes = surUneLigne.length <= LARGEUR_MAX ? [surUneLigne] : [...ouvranteLongue, `${ind}>`];
  if (texte !== '') lignes.push(`${ind}${INDENTATION}${texte}`);
  for (const sous of sousElements) lignes.push(...sous);
  lignes.push(`${ind}${fermeture}`);
  return lignes;
}
