// Générateur Vue : modèle pivot (PIM) → projet Vite + Vue 3 complet.
// Transformation DÉTERMINISTE : même document ⇒ exactement les mêmes fichiers.
import { pagesDuDocument, requetesDuDocument, valeursInitiales, variablesDuDocument } from '@plateforme/noyau';
import type { Catalogue, DocumentPivot } from '@plateforme/noyau';
import {
  AIDES_LOGIQUE_JS,
  actionsJs,
  APPELS_JS,
  requetesJs,
  arbreWeb,
  arbreWebPage,
  CSS_DE_BASE,
  DUREE_NOTIFICATION,
  echapperHtml,
  etatDeDepartJs,
  extraireImages,
  nomDePaquet,
  nomsDeComposantsPages,
  STYLE_NOTIFICATION,
  STYLE_ZONE_NOTIFICATIONS,
  styleEnLigne,
  utiliseLogique,
  utiliseNavigation,
} from '@plateforme/rendu-web';
import type { ImageExtraite, RegistreImages } from '@plateforme/rendu-web';
import { lignesTemplate } from './template';

/** Un fichier du projet : du texte, ou des octets (une image, phase 13). */
export type FichierGenere = { readonly chemin: string; readonly contenu: string | Uint8Array };

export type OptionsGeneration = {
  /** Nom affiché de l'application (titre de la page, nom du paquet). */
  readonly nom?: string;
};

/** Versions des dépendances des projets générés (fixées : le résultat ne dépend pas du jour). */
export const VERSIONS_VUE = {
  vue: '^3.5.44',
  vite: '^8.3.4',
  '@vitejs/plugin-vue': '^6.0.10',
} as const;

/**
 * Phase 13 : le bloc <script setup> d'un fichier : ses imports (navigation, images).
 * Aucun bloc s'il n'y a rien à importer.
 */
function scriptSetup(imports: readonly string[]): string[] {
  return imports.length === 0 ? [] : ['<script setup>', ...imports, '</script>', ''];
}
const importsImages = (images: readonly ImageExtraite[], dossier: string) => images.map((i) => `import ${i.variable} from '${dossier}/${i.fichier}';`);

/** Phase 13 : les images extraites, à ranger dans `src/assets/` (dans l'ordre du registre). */
function fichiersImages(registre: RegistreImages): FichierGenere[] {
  return [...registre.values()].map((i) => ({ chemin: `src/assets/${i.fichier}`, contenu: i.octets }));
}

/**
 * Le composant App.vue, qui affiche la page (ou les pages, phase 8). `registre` reçoit
 * les images intégrées (phase 13) : `genererProjetVue` en fait des fichiers.
 */
export function genererApp(document: DocumentPivot, catalogue: Catalogue, registre: RegistreImages = new Map()): string {
  const pages = pagesDuDocument(document);
  if (pages.length > 0) return genererAppPages(document, documentALogique(document, catalogue));
  const { arbre, images } = extraireImages(arbreWeb(document, catalogue, { inconnu: 'erreur' }), registre);
  return [
    '<!--',
    '  Fichier généré par la plateforme low-code à partir du modèle pivot.',
    '  Ne pas le modifier à la main : le régénérer depuis l’éditeur.',
    '-->',
    ...scriptSetup(importsImages(images, './assets')),
    '<template>',
    ...lignesTemplate(arbre, 1),
    '</template>',
    '',
  ].join('\n');
}

/** Les pages d'un document, avec leur nom de composant et leur chemin (phase 11). */
function pagesNommees(document: DocumentPivot): { id: string; nom: string; chemin: string; titre: string }[] {
  const pages = pagesDuDocument(document);
  const noms = nomsDeComposantsPages(pages.map((p) => String(p.proprietes['titre'] ?? '')));
  return pages.map((p, i) => ({ id: p.id, nom: noms[i] ?? `Page${i + 1}`, chemin: String(p.proprietes['chemin'] ?? '/'), titre: String(p.proprietes['titre'] ?? '') }));
}

const ENTETE_VUE = [
  '<!--',
  '  Fichier généré par la plateforme low-code à partir du modèle pivot.',
  '  Ne pas le modifier à la main : le régénérer depuis l’éditeur.',
  '-->',
];

/** Chaîne JavaScript entre apostrophes (les chemins n'ont que a-z, 0-9, - et /). */
const chaine = (v: string) => `'${v.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;

/**
 * Phase 11 (D127) : App.vue n'est plus qu'une TABLE DES ROUTES. Chaque page est dans
 * son propre fichier (`src/pages/Accueil.vue`), la navigation dans `src/navigation.js`.
 */
function genererAppPages(document: DocumentPivot, logique = false): string {
  const pages = pagesNommees(document);
  const accueil = pages[0]?.nom ?? 'Page1';
  return [
    ...ENTETE_VUE,
    '<script setup>',
    "import { computed } from 'vue';",
    "import { chemin } from './navigation.js';",
    ...(logique ? ["import Notifications from './Notifications.vue';"] : []),
    ...pages.map((p) => `import ${p.nom} from './pages/${p.nom}.vue';`),
    '',
    '// Les routes : le chemin de chaque page (« #/contact » dans l’adresse).',
    'const routes = {',
    ...pages.map((p) => `  ${chaine(p.chemin)}: ${p.nom},`),
    '};',
    `const Page = computed(() => routes[chemin.value] ?? ${accueil});`,
    '</script>',
    '',
    '<template>',
    '  <component :is="Page" />',
    // Phase 18 : les notifications s'affichent par-dessus toutes les pages.
    ...(logique ? ['  <Notifications />'] : []),
    '</template>',
    '',
  ].join('\n');
}

/** Le module de navigation : un état partagé qui suit l'adresse (#/chemin) ; aucune bibliothèque. */
const NAVIGATION_VUE = `// Fichier généré par la plateforme low-code à partir du modèle pivot.
// Ne pas le modifier à la main : le régénérer depuis l'éditeur.
import { ref } from 'vue';

const lire = () => window.location.hash.slice(1) || '/';

/** Le chemin de la page affichée, lu dans l’adresse (#/contact) ; suit aussi « précédent ». */
export const chemin = ref(lire());
window.addEventListener('hashchange', () => {
  chemin.value = lire();
});

/** Aller à une page : l’adresse change, et l’application affiche la page de ce chemin. */
export function naviguer(vers) {
  window.location.hash = vers;
}
`;

/** Phase 18 : le document a-t-il de la logique (des variables, ou des liaisons et actions dans ses pages) ? */
function documentALogique(document: DocumentPivot, catalogue: Catalogue): boolean {
  if (variablesDuDocument(document).size > 0 || requetesDuDocument(document).size > 0) return true;
  return pagesDuDocument(document).some((p) => utiliseLogique(arbreWebPage(document, catalogue, p.id, { inconnu: 'erreur' })));
}

/**
 * Phase 18 : le module de la LOGIQUE : l'état de l'application (un objet RÉACTIF de Vue :
 * les templates qui le lisent se mettent à jour seuls), les notifications et les aides.
 */
function moduleLogique(document: DocumentPivot): string {
  return `// Fichier généré par la plateforme low-code à partir du modèle pivot.
// Ne pas le modifier à la main : le régénérer depuis l'éditeur.
import { reactive } from 'vue';

// ----- L'état de l'application : une variable du modèle = une clé -----
export const etat = reactive(${etatDeDepartJs(valeursInitiales(document))});

/** L'état le plus récent (le même objet : il est réactif). */
export function etatActuel() {
  return etat;
}

/** Changer une variable : les templates qui l'affichent se mettent à jour. */
export function definir(nom, valeur) {
  etat[nom] = valeur;
}

// ----- Les notifications : des messages éphémères -----
export const notifications = reactive([]);
let suivante = 1;

/** Afficher un message pendant ${DUREE_NOTIFICATION / 1000} secondes. */
export function notifier(message) {
  const id = suivante++;
  notifications.push({ id, message: afficher(message) });
  setTimeout(() => {
    const i = notifications.findIndex((n) => n.id === id);
    if (i >= 0) notifications.splice(i, 1);
  }, ${DUREE_NOTIFICATION});
}

// ----- Les requêtes (phase 21) : les API de l'application -----
${requetesJs([...requetesDuDocument(document).values()].map((r) => r.proprietes))}

${APPELS_JS}
// ----- Les aides du langage d'expressions (même sens que dans l'éditeur) -----
${AIDES_LOGIQUE_JS}`;
}

const NOTIFICATIONS_VUE = `${ENTETE_VUE.join('\n')}
<script setup>
import { notifications } from './logique.js';
</script>

<!-- Les notifications en cours, en bas à droite de l'écran. -->
<template>
  <div role="status" aria-live="polite" style="${styleEnLigne(STYLE_ZONE_NOTIFICATIONS)}">
    <div v-for="n in notifications" :key="n.id" class="notification" style="${styleEnLigne(STYLE_NOTIFICATION)}">{{ n.message }}</div>
  </div>
</template>
`;

/** Phase 11 : les fichiers des pages (un par page) et le module de navigation. Aucun pour un document d'une page. */
export function genererFichiersPages(document: DocumentPivot, catalogue: Catalogue, registre: RegistreImages = new Map()): FichierGenere[] {
  const pages = pagesNommees(document);
  if (pages.length === 0) return [];
  return [
    { chemin: 'src/navigation.js', contenu: NAVIGATION_VUE },
    ...(documentALogique(document, catalogue)
      ? [
          { chemin: 'src/logique.js', contenu: moduleLogique(document) },
          { chemin: 'src/Notifications.vue', contenu: NOTIFICATIONS_VUE },
        ]
      : []),
    ...pages.map((p) => {
      const { arbre, images } = extraireImages(arbreWebPage(document, catalogue, p.id, { inconnu: 'erreur' }), registre);
      return {
        chemin: `src/pages/${p.nom}.vue`,
        contenu: [
          ...ENTETE_VUE,
          ...scriptSetup([
            ...(utiliseNavigation(arbre) ? ["import { naviguer } from '../navigation.js';"] : []),
            ...(arbre.auChargement === undefined ? [] : ["import { onMounted } from 'vue';"]),
            ...(utiliseLogique(arbre) ? ["import * as L from '../logique.js';"] : []),
            ...importsImages(images, '../assets'),
            // Phase 21 : « au chargement » : une fois, quand la page s'affiche.
            ...(arbre.auChargement === undefined ? [] : ['', 'onMounted(() => {', ...actionsJs(arbre.auChargement, 'L.etat').map((i) => `  ${i}`), '});']),
          ]),
          `<!-- Page « ${p.titre} » (${p.chemin}). -->`,
          '<template>',
          ...lignesTemplate(arbre, 1),
          '</template>',
          '',
        ].join('\n'),
      };
    }),
  ];
}

/** Le projet complet, prêt à installer (`npm install`) et lancer (`npm run dev`). */
export function genererProjetVue(
  document: DocumentPivot,
  catalogue: Catalogue,
  options: OptionsGeneration = {},
): FichierGenere[] {
  const nom = options.nom ?? 'Application générée';
  const registre: RegistreImages = new Map(); // phase 13 : les images de TOUTES les pages
  const app = genererApp(document, catalogue, registre);
  const pages = genererFichiersPages(document, catalogue, registre);
  const paquet = {
    name: nomDePaquet(nom),
    private: true,
    version: '0.0.0',
    type: 'module',
    scripts: { dev: 'vite', build: 'vite build', preview: 'vite preview' },
    dependencies: { vue: VERSIONS_VUE.vue },
    devDependencies: { vite: VERSIONS_VUE.vite, '@vitejs/plugin-vue': VERSIONS_VUE['@vitejs/plugin-vue'] },
  };
  return [
    { chemin: 'package.json', contenu: `${JSON.stringify(paquet, null, 2)}\n` },
    {
      chemin: 'index.html',
      contenu: `<!doctype html>
<html lang="fr">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <!-- Icône vide : évite que le navigateur réclame /favicon.ico (erreur 404). -->
    <link rel="icon" href="data:," />
    <title>${echapperHtml(nom)}</title>
  </head>
  <body>
    <div id="app"></div>
    <script type="module" src="/src/main.js"></script>
  </body>
</html>
`,
    },
    {
      chemin: 'vite.config.js',
      contenu: `import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [vue()],
});
`,
    },
    {
      chemin: 'src/main.js',
      contenu: `import { createApp } from 'vue';
import App from './App.vue';
import './index.css';

createApp(App).mount('#app');
`,
    },
    { chemin: 'src/App.vue', contenu: app },
    ...pages,
    ...fichiersImages(registre),
    { chemin: 'src/index.css', contenu: CSS_DE_BASE },
    {
      chemin: 'README.md',
      contenu: `# ${nom}

Application Vue générée par la plateforme low-code à partir du modèle pivot.

\`\`\`bash
npm install
npm run dev
\`\`\`
`,
    },
  ];
}
