// Générateur React : modèle pivot (PIM) → projet Vite + React complet.
// Transformation DÉTERMINISTE : même document ⇒ exactement les mêmes fichiers.
import { pagesDuDocument } from '@plateforme/noyau';
import type { Catalogue, DocumentPivot } from '@plateforme/noyau';
import { arbreWeb, arbreWebPage, CSS_DE_BASE, echapperHtml, extraireImages, nomDePaquet, nomsDeComposantsPages, utiliseNavigation } from '@plateforme/rendu-web';
import type { ImageExtraite, RegistreImages } from '@plateforme/rendu-web';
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
  if (pages.length > 0) return genererAppPages(document);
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
function genererAppPages(document: DocumentPivot): string {
  const pages = pagesNommees(document);
  const accueil = pages[0]?.nom ?? 'Page1';
  return [
    ENTETE,
    "import { useChemin } from './navigation.js';",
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
    '  return <Page />;',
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

/** Phase 11 : les fichiers des pages (un par page) et le module de navigation. Aucun pour un document d'une page. */
export function genererFichiersPages(document: DocumentPivot, catalogue: Catalogue, registre: RegistreImages = new Map()): FichierGenere[] {
  const pages = pagesNommees(document);
  if (pages.length === 0) return [];
  return [
    { chemin: 'src/navigation.js', contenu: NAVIGATION_REACT },
    ...pages.map((p) => {
      const { arbre, images } = extraireImages(arbreWebPage(document, catalogue, p.id, { inconnu: 'erreur' }), registre);
      return {
        chemin: `src/pages/${p.nom}.jsx`,
        contenu: [
          ENTETE,
          ...(utiliseNavigation(arbre) ? ["import { naviguer } from '../navigation.js';", ...(images.length === 0 ? [''] : [])] : []),
          ...importsImages(images, '../assets'),
          `/** Page « ${p.titre} » (${p.chemin}). */`,
          `export default function ${p.nom}() {`,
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
