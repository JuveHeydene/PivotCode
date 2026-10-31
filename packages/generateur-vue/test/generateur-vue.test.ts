import { describe, it, expect } from 'vitest';
import { Catalogue, composantsDeBase } from '@plateforme/noyau';
import type { DocumentPivot } from '@plateforme/noyau';
import { CSS_DE_BASE, documentDemonstration, documentSite, documentVitrine, ErreurRendu } from '@plateforme/rendu-web';
import { genererApp, genererProjetVue, texteVue } from '../src/index';

const catalogue = new Catalogue(composantsDeBase);

const minimal: DocumentPivot = {
  versionMetamodele: 3,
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
      style="margin: 0px; font-size: 1rem; font-weight: 400; color: #1d2129; text-align: left; white-space: pre-line"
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
    const paquet = JSON.parse(String(fichiers[0]!.contenu)) as { name: string; dependencies: Record<string, string> };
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
      versionMetamodele: 3,
      racineId: 'r',
      noeuds: {
        r: { id: 'r', composant: 'Conteneur', proprietes: {}, parentId: null, enfants: ['l'] },
        l: { id: 'l', composant: 'Lien', proprietes: { texte: 'a', adresse: 'x"><script>' }, parentId: 'r', enfants: [] },
      },
    };
    expect(genererApp(doc, catalogue)).toContain('href="x&quot;&gt;&lt;script&gt;"');
  });
});

describe('phases 8 et 11 : plusieurs pages, UN FICHIER PAR PAGE (document site)', () => {
  const fichiers = genererProjetVue(documentSite, catalogue);
  const contenu = (chemin: string) => String(fichiers.find((f) => f.chemin === chemin)?.contenu ?? '');
  const app = contenu('src/App.vue');

  it('un fichier .vue par page et un module de navigation', () => {
    expect(fichiers.map((f) => f.chemin)).toEqual(expect.arrayContaining(['src/navigation.js', 'src/pages/Accueil.vue', 'src/pages/Services.vue', 'src/pages/Contact.vue']));
  });

  it('App.vue : la table des routes et <component :is>', () => {
    expect(app).toContain("import Services from './pages/Services.vue';");
    expect(app).toContain("const Page = computed(() => routes[chemin.value] ?? Accueil);");
    expect(app).toContain('<component :is="Page" />');
  });

  it('navigation.js : un état partagé qui suit l’adresse', () => {
    expect(contenu('src/navigation.js')).toContain('export const chemin = ref(lire());');
    expect(contenu('src/navigation.js')).toContain('export function naviguer(vers)');
  });

  it('une page avec un bouton vers une page importe naviguer ; un lien a une adresse interne ; le thème est appliqué', () => {
    const accueil = contenu('src/pages/Accueil.vue');
    expect(accueil).toContain("import { naviguer } from '../navigation.js';");
    expect(accueil).toContain(`@click="naviguer('/services')"`);
    expect(contenu('src/pages/Contact.vue')).toContain('href="#/contact"');
    expect(accueil).toContain('background-color: #9d174d');
  });

  it('est déterministe', () => {
    expect(genererProjetVue(documentSite, catalogue)).toEqual(fichiers);
  });
});

describe('phase 13 : les images intégrées deviennent des fichiers du projet', () => {
  const PNG =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

  it('une page : <script setup> importe l’image, :src="image1", plus aucune adresse data: dans le code', () => {
    const document: DocumentPivot = {
      versionMetamodele: 3,
      racineId: 'r',
      noeuds: {
        r: { id: 'r', composant: 'Conteneur', proprietes: {}, parentId: null, enfants: ['a'] },
        a: { id: 'a', composant: 'Image', proprietes: { source: PNG, description: 'Photo' }, parentId: 'r', enfants: [] },
      },
    };
    const fichiers = genererProjetVue(document, catalogue);
    const app = String(fichiers.find((f) => f.chemin === 'src/App.vue')?.contenu);
    expect(app).toContain("<script setup>\nimport image1 from './assets/image-1.png';\n</script>");
    expect(app).toContain(':src="image1"');
    expect(app).not.toContain('data:image');
    expect((fichiers.find((f) => f.chemin === 'src/assets/image-1.png')?.contenu as Uint8Array).length).toBe(70);
  });

  it('une page avec navigation ET image : un seul <script setup> avec les deux imports', () => {
    const site = JSON.parse(JSON.stringify(documentSite)) as { noeuds: Record<string, unknown> } & DocumentPivot;
    const accueil = site.noeuds['p-accueil'] as unknown as { enfants: string[] };
    accueil.enfants = [...accueil.enfants, 'i1'];
    site.noeuds['i1'] = { id: 'i1', composant: 'Image', proprietes: { source: PNG, description: 'Photo', x: 16, y: 600 }, parentId: 'p-accueil', enfants: [] };
    const page = String(genererProjetVue(site, catalogue).find((f) => f.chemin === 'src/pages/Accueil.vue')?.contenu);
    expect(page).toContain(
      "<script setup>\nimport { naviguer } from '../navigation.js';\nimport * as L from '../logique.js';\nimport image1 from '../assets/image-1.png';\n</script>",
    ); // phase 18 : l'accueil du site a aussi de la logique
    expect(page.match(/<script setup>/g)).toHaveLength(1);
  });
});

describe('phase 15 : texte riche', () => {
  it('les passages deviennent <strong>, <em> dans le template', () => {
    const document: DocumentPivot = {
      versionMetamodele: 3,
      racineId: 'r',
      noeuds: {
        r: { id: 'r', composant: 'Conteneur', proprietes: {}, parentId: null, enfants: ['t'] },
        t: { id: 't', composant: 'Texte', proprietes: { contenu: 'Un **mot** *penché*' }, parentId: 'r', enfants: [] },
      },
    };
    const app = genererApp(document, catalogue);
    expect(app).toContain('<strong style="font-weight: 700">mot</strong>');
    expect(app).toContain('<em style="font-style: italic">penché</em>');
    expect(app).not.toContain('**');
  });
});

describe('phase 16 : un texte sur plusieurs lignes garde ses retours à la ligne en Vue', () => {
  it('« {{ \'\\n\' }} » entre les lignes (Vue condenserait le retour en espace) ; pas dans un textarea', () => {
    expect(texteVue('Ligne 1\nLigne 2')).toBe("Ligne 1{{ '\\n' }}Ligne 2");
    expect(texteVue('a\nb', 'textarea')).toBe('a\nb');
    expect(texteVue('{x}<y>')).toBe('&#123;x&#125;&lt;y&gt;');
  });
});

describe('phase 18 : la logique en Vue', () => {
  const fichiers = genererProjetVue(documentSite, catalogue);
  const contenu = (c: string) => String(fichiers.find((f) => f.chemin === c)?.contenu ?? '');

  it('un module logique.js (état réactif, définir, notifier, aides) et Notifications.vue', () => {
    expect(contenu('src/logique.js')).toContain('export const etat = reactive({\n  prenom: "Awa",\n  visites: 0,\n  rdv: false,');
    expect(contenu('src/logique.js')).toContain('export function plus(a, b)');
    expect(contenu('src/Notifications.vue')).toContain('v-for="n in notifications"');
    expect(contenu('src/App.vue')).toContain('<Notifications />');
  });

  it('liaisons {{ L.afficher(…) }} ; clic : actions puis navigation, attributs échappés', () => {
    const accueil = contenu('src/pages/Accueil.vue');
    expect(accueil).toContain('Compter ({{ L.afficher(L.etat.visites) }})');
    expect(accueil).toContain('@click="L.definir(&quot;visites&quot;, L.plus(L.etat.visites, 1)); L.notifier(L.plus(L.plus(&quot;Merci &quot;, L.etat.prenom), &quot; !&quot;))"');
  });

  it('un document sans logique n’a ni logique.js ni Notifications', () => {
    expect(genererProjetVue(documentVitrine, catalogue).some((f) => f.chemin.includes('logique'))).toBe(false);
  });
});


describe('phase 19 : conditions, champs reliés, onglets en Vue', () => {
  const accueil = String(genererProjetVue(documentSite, catalogue).find((f) => f.chemin === 'src/pages/Accueil.vue')?.contenu);
  it('v-if, v-model, :style', () => {
    expect(accueil).toContain('v-if="(L.etat.visites &gt;= 3)"');
    expect(accueil).toContain('v-model="L.etat.prenom"');
    expect(accueil).toContain('v-model="L.etat.rappel"');
    expect(accueil).toContain(':style="(L.etat.onglet === &quot;Retouches&quot;) ? {&quot;color&quot;:&quot;#9d174d&quot;');
  });
});

describe('phase 20 : répétitions en Vue', () => {
  const accueil = String(genererProjetVue(documentSite, catalogue).find((f) => f.chemin === 'src/pages/Accueil.vue')?.contenu);
  it('<template v-for="(element, index) in L.liste(…)" :key="index">', () => {
    expect(accueil).toContain('<template v-for="(element, index) in L.liste(L.etat.prestations)" :key="index">');
    expect(accueil).toContain('{{ L.afficher(L.lire(element, &quot;nom&quot;)) }}'.replaceAll('&quot;', '"'));
  });
});

describe('phase 21 : requêtes (vue)', () => {
  const document = {
    versionMetamodele: 3,
    racineId: 'app',
    noeuds: {
      app: { id: 'app', composant: 'Application', proprietes: { nom: 'Météo' }, parentId: null, enfants: ['p', 'v', 'r'] },
      v: { id: 'v', composant: 'Variable', proprietes: { nom: 'temps', type: 'nombre', valeur: '0' }, parentId: 'app', enfants: [] },
      r: { id: 'r', composant: 'Requete', proprietes: { nom: 'meteo', adresse: 'https://api/{{ temps }}', extraire: 'reponse.t', resultat: 'temps' }, parentId: 'app', enfants: [] },
      p: { id: 'p', composant: 'Page', proprietes: { titre: 'Accueil', chemin: '/', auChargement: 'appeler meteo' }, parentId: 'app', enfants: ['t'] },
      t: { id: 't', composant: 'Texte', proprietes: { contenu: '{{ temps }} °C' }, parentId: 'p', enfants: [] },
    },
  } as unknown as DocumentPivot;
  const fichiers = genererProjetVue(document, catalogue);
  const contenu = (c: string) => String(fichiers.find((f) => f.chemin === c)?.contenu ?? '');
  it('logique.js : la table des requêtes et appeler()', () => {
    expect(contenu('src/logique.js')).toContain('preparer: () => ({ adresse: "https://api/" + afficher(etat.temps), corps: undefined }),');
    expect(contenu('src/logique.js')).toContain('export async function appeler(nom) {');
  });
  it('« au chargement » : la page appelle la requête quand elle s’affiche', () => {
    const page = contenu('src/pages/Accueil.vue');
    expect(page).toContain("import { onMounted } from 'vue';");
    expect(page).toContain("onMounted(() => {\n  L.appeler(\"meteo\");\n});");
  });
});

