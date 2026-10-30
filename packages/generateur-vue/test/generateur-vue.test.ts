import { describe, it, expect } from 'vitest';
import { Catalogue, composantsDeBase } from '@plateforme/noyau';
import type { DocumentPivot } from '@plateforme/noyau';
import { CSS_DE_BASE, documentDemonstration, documentSite, documentVitrine, ErreurRendu } from '@plateforme/rendu-web';
import { genererApp, genererProjetVue, texteVue } from '../src/index';

const catalogue = new Catalogue(composantsDeBase);

const minimal: DocumentPivot = {
  versionMetamodele: 2,
  racineId: 'r',
  noeuds: {
    r: { id: 'r', composant: 'Conteneur', proprietes: {}, parentId: null, enfants: ['t'] },
    t: { id: 't', composant: 'Texte', proprietes: { contenu: 'Bonjour' }, parentId: 'r', enfants: [] },
  },
};

describe('genererApp (Vue)', () => {
  it('produit exactement le code attendu pour un petit document', () => {
    expect(genererApp(minimal, catalogue)).toBe(`<!--
  Fichier généré par la plateforme low-code à partir du modèle pivot.
  Ne pas le modifier à la main : le régénérer depuis l’éditeur.
-->
<template>
  <div
    style="display: flex; flex-direction: column; gap: 8px; align-items: flex-start; justify-content: flex-start; padding: 8px; margin: 0px"
  >
    <p
      style="margin: 0px; font-size: 1rem; font-weight: 400; color: #1d2129; text-align: left"
    >Bonjour</p>
  </div>
</template>
`);
  });

  it('est déterministe : même document ⇒ même code, au caractère près', () => {
    const a = genererProjetVue(documentDemonstration, catalogue);
    const b = genererProjetVue(JSON.parse(JSON.stringify(documentDemonstration)) as DocumentPivot, catalogue);
    expect(b).toEqual(a);
  });

  it('le texte reste collé aux balises (pas d’espaces ajoutés par Vue)', () => {
    expect(genererApp(documentDemonstration, catalogue)).toContain('>Créer un compte</p>');
  });

  it('un bouton désactivé reçoit l’attribut disabled', () => {
    expect(genererApp(documentDemonstration, catalogue)).toMatch(/type="button"\n\s+disabled\n/);
  });

  it('refuse un composant sans règle', () => {
    const inconnu: DocumentPivot = {
      ...minimal,
      noeuds: { ...minimal.noeuds, t: { id: 't', composant: 'Carrousel', proprietes: {}, parentId: 'r', enfants: [] } },
    };
    expect(() => genererApp(inconnu, catalogue)).toThrow(ErreurRendu);
  });
});

describe('échappement (Vue)', () => {
  it.each([
    ['Bonjour', 'Bonjour'],
    ['a < b', 'a &lt; b'],
    ['{{ x }}', '&#123;&#123; x &#125;&#125;'],
    ['Tom & Jerry', 'Tom &amp; Jerry'],
    ['dit "oui"', 'dit &quot;oui&quot;'],
  ])('texte %j → %s', (texte, attendu) => {
    expect(texteVue(texte)).toBe(attendu);
  });

  it('aucune interpolation Vue ne subsiste dans le code généré', () => {
    expect(genererApp(documentDemonstration, catalogue)).not.toContain('{{');
  });
});

describe('genererProjetVue', () => {
  const fichiers = genererProjetVue(documentDemonstration, catalogue, { nom: 'Démo Inscription' });

  it('produit un projet Vite + Vue complet', () => {
    expect(fichiers.map((f) => f.chemin)).toEqual([
      'package.json',
      'index.html',
      'vite.config.js',
      'src/main.js',
      'src/App.vue',
      'src/index.css',
      'README.md',
    ]);
  });

  it('package.json : dépendance Vue', () => {
    const paquet = JSON.parse(fichiers[0]!.contenu) as { name: string; dependencies: Record<string, string> };
    expect(paquet.name).toBe('demo-inscription');
    expect(Object.keys(paquet.dependencies)).toEqual(['vue']);
  });

  it('le CSS de base vient de rendu-web, comme pour React (parité)', () => {
    expect(fichiers.find((f) => f.chemin === 'src/index.css')?.contenu).toBe(CSS_DE_BASE);
  });
});

describe('phase 5 : les 23 composants (document vitrine)', () => {
  const code = genererApp(documentVitrine, catalogue);

  it('est déterministe', () => {
    expect(genererApp(documentVitrine, catalogue)).toBe(code);
  });

  it('attributs HTML écrits tels quels : value, checked, selected', () => {
    expect(code).toContain('value="awa@example.com"');
    expect(code).toMatch(/<option value="Cameroun" selected>Cameroun<\/option>/);
    expect(code).toMatch(/<input type="checkbox" checked style=/);
    expect(code).toContain('stroke-width="2"');
  });

  it('le texte d’un <textarea> est son contenu ; les éléments vides sont auto-fermants', () => {
    expect(code).toMatch(/<textarea[^>]*>Bonjour,\nje vous écris…<\/textarea>/);
    expect(code).toMatch(/<input\s[^>]*\/>/);
    expect(code).not.toContain('</input>');
  });

  it('<li> autour des enfants d’une Liste ; placement absolu dans la Zone libre', () => {
    expect(code).toMatch(/<ol[^>]*>\n\s+<li style="margin-bottom: 4px">\n\s+<p\b/);
    expect(code).toContain('position: absolute; left: 320px; top: 120px');
  });

  it('un attribut contenant des guillemets est échappé', () => {
    const doc: DocumentPivot = {
      versionMetamodele: 2,
      racineId: 'r',
      noeuds: {
        r: { id: 'r', composant: 'Conteneur', proprietes: {}, parentId: null, enfants: ['l'] },
        l: { id: 'l', composant: 'Lien', proprietes: { texte: 'a', adresse: 'x"><script>' }, parentId: 'r', enfants: [] },
      },
    };
    expect(genererApp(doc, catalogue)).toContain('href="x&quot;&gt;&lt;script&gt;"');
  });
});

describe('phase 8 : plusieurs pages (document site)', () => {
  const code = genererApp(documentSite, catalogue);

  it('<script setup> : le chemin suit l’adresse (hashchange)', () => {
    expect(code).toContain('<script setup>');
    expect(code).toContain("window.addEventListener('hashchange', suivre)");
  });

  it('une chaîne v-if / v-else-if / v-else : l’accueil en dernier, par défaut', () => {
    expect(code).toMatch(/<div\s+v-if="chemin === '\/services'"/);
    expect(code).toMatch(/<div\s+v-else-if="chemin === '\/contact'"/);
    expect(code).toMatch(/<div v-else /);
    expect(code.indexOf('v-else ')).toBeGreaterThan(code.indexOf('v-else-if'));
  });

  it('un bouton mène à une page ; un lien a une adresse interne', () => {
    expect(code).toContain(`@click="naviguer('/services')"`);
    expect(code).toContain('href="#/contact"');
  });

  it('est déterministe', () => {
    expect(genererApp(documentSite, catalogue)).toBe(code);
  });

  it('phase 9 : les couleurs du THÈME sont écrites dans le template', () => {
    expect(code).toContain('background-color: #9d174d');
  });
});
