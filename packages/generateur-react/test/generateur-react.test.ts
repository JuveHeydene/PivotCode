import { describe, it, expect } from 'vitest';
import { Catalogue, composantsDeBase } from '@plateforme/noyau';
import type { DocumentPivot } from '@plateforme/noyau';
import { CSS_DE_BASE, documentDemonstration, documentSite, documentVitrine, ErreurRendu } from '@plateforme/rendu-web';
import { attributsReact, chaineJs, genererApp, genererProjetReact, texteJsx } from '../src/index';

const catalogue = new Catalogue(composantsDeBase);

const minimal: DocumentPivot = {
  versionMetamodele: 3,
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
          whiteSpace: 'pre-line',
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
  const contenu = (chemin: string) => String(fichiers.find((f) => f.chemin === chemin)?.contenu ?? '');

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

describe('phases 8 et 11 : plusieurs pages, UN FICHIER PAR PAGE (document site)', () => {
  const fichiers = genererProjetReact(documentSite, catalogue);
  const contenu = (chemin: string) => String(fichiers.find((f) => f.chemin === chemin)?.contenu ?? '');
  const app = contenu('src/App.jsx');

  it('un fichier par page, nommé d’après son titre, et un module de navigation', () => {
    expect(fichiers.map((f) => f.chemin)).toEqual(expect.arrayContaining(['src/navigation.js', 'src/pages/Accueil.jsx', 'src/pages/Services.jsx', 'src/pages/Contact.jsx']));
    expect(contenu('src/pages/Services.jsx')).toContain('export default function Services() {');
  });

  it('App.jsx n’est qu’une TABLE DES ROUTES ; l’accueil est la page par défaut', () => {
    expect(app).toContain("import Accueil from './pages/Accueil.jsx';");
    expect(app).toMatch(/const routes = \{\n  '\/': Accueil,\n  '\/services': Services,\n  '\/contact': Contact,\n\};/);
    expect(app).toContain('const Page = routes[chemin] ?? Accueil;');
    expect(app).not.toContain('<button'); // aucune page DANS App
  });

  it('navigation par l’adresse, sans bibliothèque : naviguer() et useChemin() dans navigation.js', () => {
    const navigation = contenu('src/navigation.js');
    expect(navigation).toContain('export function naviguer(vers)');
    expect(navigation).toContain("window.addEventListener('hashchange', suivre)");
    expect(fichiers.map((f) => f.contenu).join('')).not.toMatch(/react-router/);
  });

  it('une page qui a un bouton vers une page importe naviguer ; un lien a une adresse interne', () => {
    expect(contenu('src/pages/Accueil.jsx')).toContain("import { naviguer } from '../navigation.js';");
    expect(contenu('src/pages/Accueil.jsx')).toContain("onClick={() => naviguer('/services')}");
    expect(contenu('src/pages/Contact.jsx')).toContain('href="#/contact"');
  });

  it('les couleurs du THÈME sont écrites dans les pages (phase 9)', () => {
    expect(contenu('src/pages/Accueil.jsx')).toContain("backgroundColor: '#9d174d'");
  });

  it('est déterministe ; un document d’une seule page n’a pas de dossier pages', () => {
    expect(genererProjetReact(documentSite, catalogue)).toEqual(fichiers);
    expect(genererProjetReact(documentDemonstration, catalogue).some((f) => f.chemin.startsWith('src/pages/'))).toBe(false);
  });
});

describe('phase 13 : les images intégrées deviennent des fichiers du projet', () => {
  const PNG =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const img = (id: string, parentId: string, source: string) => ({ id, composant: 'Image', proprietes: { source, description: 'Photo' }, parentId, enfants: [] });

  it('une page : import depuis ./assets, src={image1}, plus aucune adresse data: dans le code', () => {
    const document: DocumentPivot = {
      versionMetamodele: 3,
      racineId: 'r',
      noeuds: {
        r: { id: 'r', composant: 'Conteneur', proprietes: {}, parentId: null, enfants: ['a', 'b', 'c'] },
        a: img('a', 'r', PNG),
        b: img('b', 'r', 'https://exemple.org/photo.jpg'),
        c: img('c', 'r', PNG),
      },
    };
    const fichiers = genererProjetReact(document, catalogue);
    const app = String(fichiers.find((f) => f.chemin === 'src/App.jsx')?.contenu);
    expect(app).toContain("import image1 from './assets/image-1.png';");
    expect(app.match(/src=\{image1\}/g)).toHaveLength(2); // deux fois la même image : un seul fichier
    expect(app).toContain('src="https://exemple.org/photo.jpg"'); // une adresse web reste une adresse
    expect(app).not.toContain('data:image');
    const png = fichiers.find((f) => f.chemin === 'src/assets/image-1.png')?.contenu;
    expect(png).toBeInstanceOf(Uint8Array);
    expect((png as Uint8Array).length).toBe(70);
  });

  it('plusieurs pages : chaque page importe SES images depuis ../assets ; un fichier par image', () => {
    const site = JSON.parse(JSON.stringify(documentSite)) as { noeuds: Record<string, unknown> } & DocumentPivot;
    const ajouter = (id: string, page: string) => {
      const p = site.noeuds[page] as unknown as { enfants: string[] };
      p.enfants = [...p.enfants, id];
      site.noeuds[id] = { ...img(id, page, PNG), proprietes: { source: PNG, description: 'Photo', x: 16, y: 600 } };
    };
    ajouter('i1', 'p-accueil');
    ajouter('i2', 'p-contact');
    const fichiers = genererProjetReact(site, catalogue);
    const contenu = (chemin: string) => String(fichiers.find((f) => f.chemin === chemin)?.contenu ?? '');
    expect(contenu('src/pages/Accueil.jsx')).toContain("import image1 from '../assets/image-1.png';");
    expect(contenu('src/pages/Contact.jsx')).toContain("import image1 from '../assets/image-1.png';");
    expect(contenu('src/pages/Services.jsx')).not.toContain('import image');
    expect(fichiers.filter((f) => f.chemin.startsWith('src/assets/')).map((f) => f.chemin)).toEqual(['src/assets/image-1.png']);
  });
});

describe('phase 15 : texte riche et mise en forme', () => {
  it('les passages deviennent <strong>, <em>… ; la police est écrite dans le style', () => {
    const document: DocumentPivot = {
      versionMetamodele: 3,
      racineId: 'r',
      noeuds: {
        r: { id: 'r', composant: 'Conteneur', proprietes: {}, parentId: null, enfants: ['t'] },
        t: { id: 't', composant: 'Texte', proprietes: { contenu: 'Un **mot** *penché*', police: 'Georgia' }, parentId: 'r', enfants: [] },
      },
    };
    const app = genererApp(document, catalogue);
    expect(app).toMatch(/<strong\s+style=\{\{ fontWeight: '700' \}\}\s*>\s*mot\s*<\/strong>/);
    expect(app).toMatch(/<em\s+style=\{\{ fontStyle: 'italic' \}\}\s*>\s*penché\s*<\/em>/);
    expect(app).toContain(`fontFamily: 'Georgia, \\'Times New Roman\\', serif'`); // apostrophes échappées
    expect(app).not.toContain('**');
  });
});

describe('phase 18 : la logique en React', () => {
  const fichiers = genererProjetReact(documentSite, catalogue);
  const contenu = (c: string) => String(fichiers.find((f) => f.chemin === c)?.contenu ?? '');

  it('un module logique.js (magasin sans bibliothèque, useSyncExternalStore) et Notifications.jsx', () => {
    expect(contenu('src/logique.js')).toContain('let etat = {\n  prenom: "Awa",\n  visites: 0,\n  rdv: false,');
    expect(contenu('src/logique.js')).toContain('return useSyncExternalStore(abonner, etatActuel);');
    expect(contenu('src/Notifications.jsx')).toContain('const notifications = useNotifications();');
    expect(contenu('src/App.jsx')).toContain('<Notifications />');
  });

  it('la page lit l’état ; liaisons {L.afficher(etat…)} ; clic : actions avec l’état le plus récent', () => {
    const accueil = contenu('src/pages/Accueil.jsx');
    expect(accueil).toContain('const etat = L.useEtat();');
    expect(accueil).toContain('Compter ({L.afficher(etat.visites)})');
    expect(accueil).toContain('onClick={() => { L.definir("visites", L.plus(L.etatActuel().visites, 1)); L.notifier(');
    // Une page SANS logique ne l'importe pas.
    expect(contenu('src/pages/Services.jsx')).not.toContain('logique.js');
  });

  it('un document sans logique n’a ni logique.js ni Notifications (code inchangé)', () => {
    expect(genererProjetReact(documentVitrine, catalogue).some((f) => f.chemin.includes('logique'))).toBe(false);
  });
});


describe('phase 19 : conditions, champs reliés, onglets en React', () => {
  const accueil = String(genererProjetReact(documentSite, catalogue).find((f) => f.chemin === 'src/pages/Accueil.jsx')?.contenu);
  it('« visible si » : cond ? (…) : null', () => {
    expect(accueil).toContain('{(etat.visites >= 3) ? (');
    expect(accueil).toContain(') : null}');
  });
  it('un champ relié est contrôlé par l’état', () => {
    expect(accueil).toContain('value={L.afficher(etat.prenom)}');
    expect(accueil).toContain('onChange={(ev) => L.definir("prenom", ev.target.value)}');
    expect(accueil).toContain('checked={Boolean(etat.rappel)}');
  });
  it('l’onglet actif : un style conditionnel étalé dans l’objet style', () => {
    expect(accueil).toMatch(/\.\.\.\(\(etat\.onglet === "Retouches"\) \? \{ color: '#9d174d'/);
  });
});

describe('phase 20 : répétitions en React', () => {
  const accueil = String(genererProjetReact(documentSite, catalogue).find((f) => f.chemin === 'src/pages/Accueil.jsx')?.contenu);
  it('.map((element, index) => <Fragment key={index}>…) ; Fragment importé', () => {
    expect(accueil).toContain("import { Fragment } from 'react';");
    expect(accueil).toContain('{L.liste(etat.prestations).map((element, index) => (');
    expect(accueil).toContain('<Fragment key={index}>');
    expect(accueil).toContain('onClick={() => L.definir("prestations", L.fn.sans(L.etatActuel().prestations, index))}');
  });
});

describe('phase 21 : requêtes (react)', () => {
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
  const fichiers = genererProjetReact(document, catalogue);
  const contenu = (c: string) => String(fichiers.find((f) => f.chemin === c)?.contenu ?? '');
  it('logique.js : la table des requêtes et appeler()', () => {
    expect(contenu('src/logique.js')).toContain('preparer: () => ({ adresse: "https://api/" + afficher(etat.temps), corps: undefined }),');
    expect(contenu('src/logique.js')).toContain('export async function appeler(nom) {');
  });
  it('« au chargement » : la page appelle la requête quand elle s’affiche', () => {
    const page = contenu('src/pages/Accueil.jsx');
    expect(page).toContain("import { useEffect } from 'react';");
    expect(page).toContain('  useEffect(() => {\n    L.appeler("meteo");\n  }, []);');
  });
});

