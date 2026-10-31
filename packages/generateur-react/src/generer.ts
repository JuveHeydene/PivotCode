// Générateur React : modèle pivot (PIM) → projet Vite + React complet.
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
  utiliseLogique,
  utiliseNavigation,
} from '@plateforme/rendu-web';
import type { ElementWeb, ImageExtraite, NoeudWeb, RegistreImages } from '@plateforme/rendu-web';
import { chaineJs, lignesJsx } from './jsx';

/** Un fichier du projet : du texte, ou des octets (une image, phase 13). */
export type FichierGenere = { readonly chemin: string; readonly contenu: string | Uint8Array };

export type OptionsGeneration = {
  /** Nom affiché de l'application (titre de la page, nom du paquet). */
  readonly nom?: string;
};

/** Versions des dépendances des projets générés (fixées : le résultat ne dépend pas du jour). */
export const VERSIONS_REACT = {
  react: '^19.3.1',
  'react-dom': '^19.3.1',
  vite: '^8.3.4',
  '@vitejs/plugin-react': '^6.1.2',
} as const;

const ENTETE = `// Fichier généré par la plateforme low-code à partir du modèle pivot.
// Ne pas le modifier à la main : le régénérer depuis l'éditeur.`;

/** Phase 13 : les lignes `import image1 from '../assets/image-1.png';` d'un fichier. */
function importsImages(images: readonly ImageExtraite[], dossier: string): string[] {
  return images.length === 0 ? [] : [...images.map((i) => `import ${i.variable} from '${dossier}/${i.fichier}';`), ''];
}

/** Phase 13 : les images extraites, à ranger dans `src/assets/` (dans l'ordre du registre). */
function fichiersImages(registre: RegistreImages): FichierGenere[] {
  return [...registre.values()].map((i) => ({ chemin: `src/assets/${i.fichier}`, contenu: i.octets }));
}

/**
 * Le composant App.jsx, qui affiche la page (ou les pages, phase 8). `registre` reçoit
 * les images intégrées (phase 13) : `genererProjetReact` en fait des fichiers.
 */
export function genererApp(document: DocumentPivot, catalogue: Catalogue, registre: RegistreImages = new Map()): string {
  const pages = pagesDuDocument(document);
  if (pages.length > 0) return genererAppPages(document, documentALogique(document, catalogue));
  const { arbre, images } = extraireImages(arbreWeb(document, catalogue, { inconnu: 'erreur' }), registre);
  return [
    ENTETE,
    ...importsImages(images, './assets'),
    'export default function App() {',
    '  return (',
    ...lignesJsx(arbre, 2),
    '  );',
    '}',
    '',
  ].join('\n');
}

/** Les pages d'un document, avec leur nom de composant et leur chemin (phase 11). */
function pagesNommees(document: DocumentPivot): { id: string; nom: string; chemin: string; titre: string }[] {
  const pages = pagesDuDocument(document);
  const noms = nomsDeComposantsPages(pages.map((p) => String(p.proprietes['titre'] ?? '')));
  return pages.map((p, i) => ({ id: p.id, nom: noms[i] ?? `Page${i + 1}`, chemin: String(p.proprietes['chemin'] ?? '/'), titre: String(p.proprietes['titre'] ?? '') }));
}

/**
 * Phase 11 (D127) : l'APPLICATION n'est plus qu'une TABLE DES ROUTES. Chaque page
 * est dans son propre fichier (`src/pages/Accueil.jsx`), et la navigation dans un
 * petit module (`src/navigation.js`). La première page est l'accueil (et la page par défaut).
 */
function genererAppPages(document: DocumentPivot, logique = false): string {
  const pages = pagesNommees(document);
  const accueil = pages[0]?.nom ?? 'Page1';
  return [
    ENTETE,
    "import { useChemin } from './navigation.js';",
    ...(logique ? ["import Notifications from './Notifications.jsx';"] : []),
    ...pages.map((p) => `import ${p.nom} from './pages/${p.nom}.jsx';`),
    '',
    '/** Les routes : le chemin de chaque page (« #/contact » dans l’adresse). */',
    'const routes = {',
    ...pages.map((p) => `  ${chaineJs(p.chemin)}: ${p.nom},`),
    '};',
    '',
    'export default function App() {',
    '  const chemin = useChemin();',
    `  const Page = routes[chemin] ?? ${accueil};`,
    // Phase 18 : les notifications s'affichent par-dessus toutes les pages.
    ...(logique ? ['  return (', '    <>', '      <Page />', '      <Notifications />', '    </>', '  );'] : ['  return <Page />;']),
    '}',
    '',
  ].join('\n');
}

/** Le module de navigation : la page affichée suit l'adresse (#/chemin) ; aucune bibliothèque. */
const NAVIGATION_REACT = `${ENTETE}
import { useEffect, useState } from 'react';

/** Le chemin de la page affichée, lu dans l’adresse (#/contact). */
function cheminActuel() {
  return window.location.hash.slice(1) || '/';
}

/** Aller à une page : l’adresse change, et l’application affiche la page de ce chemin. */
export function naviguer(vers) {
  window.location.hash = vers;
}

/** Le chemin courant ; le composant se réaffiche quand l’adresse change (ou avec « précédent »). */
export function useChemin() {
  const [chemin, setChemin] = useState(cheminActuel);
  useEffect(() => {
    const suivre = () => setChemin(cheminActuel());
    window.addEventListener('hashchange', suivre);
    return () => window.removeEventListener('hashchange', suivre);
  }, []);
  return chemin;
}
`;

/**
 * Phase 18 : un élément de cet arbre LIT-il l'état en s'affichant (liaison {{ … }} ; phase 19 :
 * condition, style conditionnel, champ relié) ? La page déclare alors `const etat = L.useEtat()`.
 */
function aDesLiaisons(e: NoeudWeb | ElementWeb): boolean {
  if (e.texteLie !== undefined || e.visibleSi !== undefined || e.styleSi !== undefined || e.champLie !== undefined || e.repeter !== undefined) return true;
  return [...(e.interne ?? []), ...('enfants' in e ? e.enfants : [])].some(aDesLiaisons);
}

/** Phase 20 : un élément de cet arbre est-il RÉPÉTÉ (la page importe alors Fragment) ? */
function aDesRepetitions(e: NoeudWeb | ElementWeb): boolean {
  return e.repeter !== undefined || [...(e.interne ?? []), ...('enfants' in e ? e.enfants : [])].some(aDesRepetitions);
}

/** Les noms importés de React par une page. */
function importsReact(arbre: NoeudWeb): string[] {
  return [...(aDesRepetitions(arbre) ? ['Fragment'] : []), ...(arbre.auChargement === undefined ? [] : ['useEffect'])];
}

/** Phase 18 : le document a-t-il de la logique (des variables, ou des liaisons et actions dans ses pages) ? */
function documentALogique(document: DocumentPivot, catalogue: Catalogue): boolean {
  if (variablesDuDocument(document).size > 0 || requetesDuDocument(document).size > 0) return true;
  return pagesDuDocument(document).some((p) => utiliseLogique(arbreWebPage(document, catalogue, p.id, { inconnu: 'erreur' })));
}

const style = (s: Readonly<Record<string, string>>) => `{ ${Object.entries(s).map(([c, v]) => `${c}: ${JSON.stringify(v)}`).join(', ')} }`;

/**
 * Phase 18 : le module de la LOGIQUE : l'état de l'application (les variables), les
 * aides du langage d'expressions, et les notifications. Un petit « magasin » sans
 * bibliothèque : React s'y abonne avec useSyncExternalStore.
 */
function moduleLogique(document: DocumentPivot): string {
  return `${ENTETE}
import { useSyncExternalStore } from 'react';

// ----- L'état de l'application : une variable du modèle = une clé -----
let etat = ${etatDeDepartJs(valeursInitiales(document))};
const abonnes = new Set();
const abonner = (ecouteur) => {
  abonnes.add(ecouteur);
  return () => abonnes.delete(ecouteur);
};

/** L'état le plus récent (pour les actions d'un clic, qui s'enchaînent). */
export function etatActuel() {
  return etat;
}

/** Changer une variable : les composants qui l'affichent se réaffichent. */
export function definir(nom, valeur) {
  etat = { ...etat, [nom]: valeur };
  abonnes.forEach((ecouteur) => ecouteur());
}

/** L'état, dans un composant : il se réaffiche à chaque changement. */
export function useEtat() {
  return useSyncExternalStore(abonner, etatActuel);
}

// ----- Les notifications : des messages éphémères -----
let notifications = [];
let suivante = 1;
const abonnesNotifications = new Set();
const prevenir = () => abonnesNotifications.forEach((ecouteur) => ecouteur());

/** Afficher un message pendant ${DUREE_NOTIFICATION / 1000} secondes. */
export function notifier(message) {
  const id = suivante++;
  notifications = [...notifications, { id, message: afficher(message) }];
  prevenir();
  setTimeout(() => {
    notifications = notifications.filter((n) => n.id !== id);
    prevenir();
  }, ${DUREE_NOTIFICATION});
}

export function useNotifications() {
  return useSyncExternalStore((ecouteur) => {
    abonnesNotifications.add(ecouteur);
    return () => abonnesNotifications.delete(ecouteur);
  }, () => notifications);
}

// ----- Les requêtes (phase 21) : les API de l'application -----
${requetesJs([...requetesDuDocument(document).values()].map((r) => r.proprietes))}

${APPELS_JS}
// ----- Les aides du langage d'expressions (même sens que dans l'éditeur) -----
${AIDES_LOGIQUE_JS}`;
}

const NOTIFICATIONS_REACT = `${ENTETE}
import { useNotifications } from './logique.js';

/** Les notifications en cours, en bas à droite de l'écran. */
export default function Notifications() {
  const notifications = useNotifications();
  return (
    <div role="status" aria-live="polite" style={${style(STYLE_ZONE_NOTIFICATIONS)}}>
      {notifications.map((n) => (
        <div key={n.id} className="notification" style={${style(STYLE_NOTIFICATION)}}>
          {n.message}
        </div>
      ))}
    </div>
  );
}
`;

/** Phase 11 : les fichiers des pages (un par page) et le module de navigation. Aucun pour un document d'une page. */
export function genererFichiersPages(document: DocumentPivot, catalogue: Catalogue, registre: RegistreImages = new Map()): FichierGenere[] {
  const pages = pagesNommees(document);
  if (pages.length === 0) return [];
  return [
    { chemin: 'src/navigation.js', contenu: NAVIGATION_REACT },
    ...(documentALogique(document, catalogue)
      ? [
          { chemin: 'src/logique.js', contenu: moduleLogique(document) },
          { chemin: 'src/Notifications.jsx', contenu: NOTIFICATIONS_REACT },
        ]
      : []),
    ...pages.map((p) => {
      const { arbre, images } = extraireImages(arbreWebPage(document, catalogue, p.id, { inconnu: 'erreur' }), registre);
      return {
        chemin: `src/pages/${p.nom}.jsx`,
        contenu: [
          ENTETE,
          ...(utiliseNavigation(arbre) ? ["import { naviguer } from '../navigation.js';", ...(images.length === 0 && !utiliseLogique(arbre) ? [''] : [])] : []),
          // Phase 20 : Fragment (répétitions) ; phase 21 : useEffect (« au chargement »).
          ...(importsReact(arbre).length > 0 ? [`import { ${importsReact(arbre).join(', ')} } from 'react';`] : []),
          ...(utiliseLogique(arbre) ? ["import * as L from '../logique.js';", ...(images.length === 0 ? [''] : [])] : []),
          ...importsImages(images, '../assets'),
          `/** Page « ${p.titre} » (${p.chemin}). */`,
          `export default function ${p.nom}() {`,
          // Phase 18 : la page se réaffiche quand une variable qu'elle montre change.
          ...(aDesLiaisons(arbre) ? ['  const etat = L.useEtat();'] : []),
          // Phase 21 : « au chargement » : une fois, quand la page s'affiche.
          ...(arbre.auChargement === undefined ? [] : ['  useEffect(() => {', ...actionsJs(arbre.auChargement, 'L.etatActuel()').map((i) => `    ${i}`), '  }, []);']),
          '  return (',
          ...lignesJsx(arbre, 2),
          '  );',
          '}',
          '',
        ].join('\n'),
      };
    }),
  ];
}

/** Le projet complet, prêt à installer (`npm install`) et lancer (`npm run dev`). */
export function genererProjetReact(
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
    dependencies: { react: VERSIONS_REACT.react, 'react-dom': VERSIONS_REACT['react-dom'] },
    devDependencies: { vite: VERSIONS_REACT.vite, '@vitejs/plugin-react': VERSIONS_REACT['@vitejs/plugin-react'] },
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
    <div id="root"></div>
    <script type="module" src="/src/main.jsx"></script>
  </body>
</html>
`,
    },
    {
      chemin: 'vite.config.js',
      contenu: `import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
});
`,
    },
    {
      chemin: 'src/main.jsx',
      contenu: `import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './index.css';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
`,
    },
    { chemin: 'src/App.jsx', contenu: app },
    ...pages,
    ...fichiersImages(registre),
    { chemin: 'src/index.css', contenu: CSS_DE_BASE },
    {
      chemin: 'README.md',
      contenu: `# ${nom}

Application React générée par la plateforme low-code à partir du modèle pivot.

\`\`\`bash
npm install
npm run dev
\`\`\`
`,
    },
  ];
}
