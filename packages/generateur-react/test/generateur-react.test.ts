import { describe, it, expect } from 'vitest';
import { Catalogue, composantsDeBase } from '@plateforme/noyau';
import type { DocumentPivot } from '@plateforme/noyau';
import { CSS_DE_BASE, documentDemonstration, documentSite, documentVitrine, ErreurRendu } from '@plateforme/rendu-web';
import { attributsReact, chaineJs, genererApp, genererProjetReact, texteJsx } from '../src/index';

const catalogue = new Catalogue(composantsDeBase);

const minimal: DocumentPivot = {
  versionMetamodele: 2,
  racineId: 'r',
  noeuds: {
    r: { id: 'r', composant: 'Conteneur', proprietes: {}, parentId: null, enfants: ['t'] },
    t: { id: 't', composant: 'Texte', proprietes: { contenu: 'Bonjour' }, parentId: 'r', enfants: [] },
  },
};

describe('genererApp', () => {
  it('produit exactement le code attendu pour un petit document', () => {
    expect(genererApp(minimal, catalogue)).toBe(`// Fichier généré par la plateforme low-code à partir du modèle pivot.
// Ne pas le modifier à la main : le régénérer depuis l'éditeur.
export default function App() {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '8px',
        alignItems: 'flex-start',
        justifyContent: 'flex-start',
        padding: '8px',
        margin: '0px',
      }}
    >
      <p
        style={{
          margin: '0px',
          fontSize: '1rem',
          fontWeight: '400',
          color: '#1d2129',
          textAlign: 'left',
        }}
      >
        Bonjour
      </p>
    </div>
  );
}
`);
  });

  it('est déterministe : même document ⇒ même code, au caractère près', () => {
    const a = genererProjetReact(documentDemonstration, catalogue);
    const b = genererProjetReact(JSON.parse(JSON.stringify(documentDemonstration)) as DocumentPivot, catalogue);
    expect(b).toEqual(a);
  });

  it('respecte l’ordre des enfants', () => {
    const code = genererApp(documentDemonstration, catalogue);
    expect(code.indexOf('Plus tard')).toBeLessThan(code.indexOf('Créer mon compte'));
    expect(code.indexOf('Créer mon compte')).toBeLessThan(code.indexOf('Indisponible'));
  });

  it('un bouton désactivé reçoit l’attribut disabled', () => {
    expect(genererApp(documentDemonstration, catalogue)).toMatch(/type="button"\n\s+disabled\n/);
  });

  it('refuse un composant sans règle plutôt que de produire du code faux', () => {
    const inconnu: DocumentPivot = {
      ...minimal,
      noeuds: { ...minimal.noeuds, t: { id: 't', composant: 'Carrousel', proprietes: {}, parentId: 'r', enfants: [] } },
    };
    expect(() => genererApp(inconnu, catalogue)).toThrow(ErreurRendu);
  });
});

describe('échappement', () => {
  it.each([
    ['Bonjour', 'Bonjour'],
    ['Prix : 5 €', 'Prix : 5 €'],
    ['a < b', '{"a < b"}'],
    ['{{ x }}', '{"{{ x }}"}'],
    ['Tom & Jerry', '{"Tom & Jerry"}'],
    ['  espaces  ', '{"  espaces  "}'],
    ['dit "oui"', 'dit "oui"'],
  ])('texte %j → %s', (texte, attendu) => {
    expect(texteJsx(texte)).toBe(attendu);
  });

  it('chaîne JavaScript avec apostrophe et barre oblique inverse', () => {
    expect(chaineJs("l'a\\b")).toBe("'l\\'a\\\\b'");
  });

  it('le texte piège du document de démonstration est écrit comme une expression', () => {
    expect(genererApp(documentDemonstration, catalogue)).toContain('{"Texte <b>piège</b> {{ x }} {y} & \\"guillemets\\""}');
  });
});

describe('genererProjetReact', () => {
  const fichiers = genererProjetReact(documentDemonstration, catalogue, { nom: 'Démo Inscription' });
  const contenu = (chemin: string) => fichiers.find((f) => f.chemin === chemin)?.contenu ?? '';

  it('produit un projet Vite + React complet', () => {
    expect(fichiers.map((f) => f.chemin)).toEqual([
      'package.json',
      'index.html',
      'vite.config.js',
      'src/main.jsx',
      'src/App.jsx',
      'src/index.css',
      'README.md',
    ]);
  });

  it('package.json : nom valide et dépendances React', () => {
    const paquet = JSON.parse(contenu('package.json')) as { name: string; dependencies: Record<string, string> };
    expect(paquet.name).toBe('demo-inscription');
    expect(Object.keys(paquet.dependencies)).toEqual(['react', 'react-dom']);
  });

  it('le CSS de base vient de rendu-web (parité avec Vue et le canevas)', () => {
    expect(contenu('src/index.css')).toBe(CSS_DE_BASE);
  });

  it('index.html : titre échappé', () => {
    const avecChevrons = genererProjetReact(minimal, catalogue, { nom: 'A <b> B' });
    expect(avecChevrons.find((f) => f.chemin === 'index.html')?.contenu).toContain('<title>A &lt;b&gt; B</title>');
  });
});

describe('phase 5 : les 23 composants (document vitrine)', () => {
  const code = genererApp(documentVitrine, catalogue);

  it('est déterministe', () => {
    expect(genererApp(documentVitrine, catalogue)).toBe(code);
  });

  it('champs non contrôlés : defaultValue / defaultChecked, jamais value / checked / selected', () => {
    expect(code).toContain('defaultValue="awa@example.com"');
    expect(code).toMatch(/<select[^>]*defaultValue="Cameroun"/);
    expect(code).toContain('defaultChecked');
    expect(code).not.toMatch(/\s(checked|selected)[=\s/>]/);
    // value= n'apparaît que sur des <option> (leur valeur, pas un état contrôlé).
    expect(code.match(/<(\w+)[^<]*?\svalue=/g)?.every((m) => m.startsWith('<option'))).toBe(true);
    // Le texte d'un <textarea> devient defaultValue (avec son retour à la ligne échappé).
    expect(code).toContain("defaultValue={'Bonjour,\\nje vous écris…'}");
  });

  it('attributs SVG en camelCase, aria-* inchangés', () => {
    expect(code).toContain('strokeWidth={2}');
    expect(code).toContain('strokeLinecap="round"');
    expect(code).toContain('aria-hidden="true"');
    expect(code).toContain('aria-label="Notifications"');
  });

  it('éléments vides auto-fermants, <li> autour des enfants d’une Liste, placement absolu', () => {
    expect(code).toMatch(/<input\s[^>]*\/>/);
    expect(code).toMatch(/<ol[^>]*>\n\s+<li style=\{\{ marginBottom: '4px' \}\}>\n\s+<p\b/);
    expect(code).toMatch(/position: 'absolute',\s+left: '320px',\s+top: '120px'/);
    expect(code).toMatch(/target="_blank"\s+rel="noopener noreferrer"/);
  });

  it('attributsReact : la traduction partagée avec le canevas', () => {
    expect(attributsReact({ balise: 'input', style: {}, attributs: { type: 'text', value: 'a', 'aria-label': 'b' }, desactive: true })).toEqual([
      ['disabled', true],
      ['type', 'text'],
      ['defaultValue', 'a'],
      ['aria-label', 'b'],
    ]);
    expect(attributsReact({ balise: 'a', style: {}, attributs: { href: 'x"y' } })).toEqual([['href', 'x"y']]);
  });
});

describe('phase 8 : plusieurs pages (document site)', () => {
  const code = genererApp(documentSite, catalogue);

  it('une fonction par page ; l’accueil est la page par défaut', () => {
    expect(code).toContain('function Page1({ naviguer }) {');
    expect(code).toContain('function Page3({ naviguer }) {');
    expect(code).toMatch(/case '\/services':\n\s+return <Page2 naviguer=\{naviguer\} \/>;/);
    expect(code).toMatch(/default:\n\s+return <Page1 naviguer=\{naviguer\} \/>;/);
  });

  it('navigation par l’adresse : hashchange, sans bibliothèque', () => {
    expect(code).toContain("import { useEffect, useState } from 'react';");
    expect(code).toContain("window.addEventListener('hashchange', suivre)");
    expect(code).not.toMatch(/react-router/);
  });

  it('un bouton mène à une page ; un lien a une adresse interne', () => {
    expect(code).toContain("onClick={() => naviguer('/services')}");
    expect(code).toContain('href="#/contact"');
    expect(code).not.toMatch(/<a[^>]*onClick/); // un lien n'a pas besoin de onClick
  });

  it('est déterministe', () => {
    expect(genererApp(documentSite, catalogue)).toBe(code);
  });

  it('phase 9 : les couleurs du THÈME sont écrites dans le code', () => {
    expect(code).toContain("backgroundColor: '#9d174d'");
    expect(code).not.toContain("backgroundColor: '#2f6fde'"); // le bleu par défaut a disparu
  });
});
