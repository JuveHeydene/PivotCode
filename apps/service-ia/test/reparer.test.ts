import { describe, expect, it } from 'vitest';
import { Catalogue, composantsDeBase } from '@plateforme/noyau';
import { depuisImbrique } from '@plateforme/format-imbrique';
import { COULEURS_NOMMEES, nomValide, remplacerChemins, renommerDansExpression, reparer, retirerLogique, traduireActions, traduireCouleur } from '../src/reparer';

const catalogue = new Catalogue(composantsDeBase);

const docAvec = (bouton: Record<string, unknown>, theme: Record<string, unknown> = {}) => ({
  format: 'pivot-imbrique',
  versionMetamodele: 3,
  racine: {
    composant: 'Application',
    proprietes: { nom: 'A', ...theme },
    enfants: [{ composant: 'Page', proprietes: { titre: 'Accueil', chemin: '/', fond: 'grise' }, enfants: [{ composant: 'Bouton', proprietes: { libelle: 'Valider', ...bouton } }] }],
  },
});

describe('traduireCouleur', () => {
  it.each([
    ['noir', '#000000'],
    ['noire', '#000000'],
    ['Rouge', '#e03131'],
    ['  bleu   marine ', '#1c2a5a'],
    ['vertes', '#2f9e44'],
    ['grise', 'gris'],
    ['blanche', 'blanc'],
    ['Danger', 'danger'],
    ['#ABCDEF', '#abcdef'],
    ['#000', '#000000'],
  ])('%s → %s', (avant, apres) => expect(traduireCouleur(avant)).toBe(apres));

  it('ne touche pas une couleur déjà correcte, ni un mot inconnu (le noyau jugera)', () => {
    for (const v of ['danger', 'gris', '#123456', 'aucun', 'fuchsia-fluo']) expect(traduireCouleur(v)).toBeNull();
  });

  it('chaque couleur nommée donne une forme acceptée par le noyau', () => {
    for (const v of Object.values(COULEURS_NOMMEES)) expect(v).toMatch(/^(#[0-9a-f]{6}|gris|blanc)$/);
  });
});

describe('traduireActions', () => {
  it('le cas réel : des actions séparées par « ; » → une par ligne', () => {
    expect(traduireActions('définir nom = "" ; définir prenom = ""')).toBe('définir nom = ""\ndéfinir prenom = ""');
  });

  it('un « ; » DANS un texte n’est pas un séparateur', () => {
    expect(traduireActions('notifier "a ; b" ; appeler envoyer')).toBe('notifier "a ; b"\nappeler envoyer');
    expect(traduireActions('notifier "a ; b"')).toBeNull(); // déjà correct
  });

  it('ne « répare » pas ce qu’il faudrait deviner : le noyau jugera', () => {
    expect(traduireActions('faire quelque chose ; puis autre chose')).toBeNull();
  });
});

describe('noms de variables', () => {
  it.each([
    ['prénom', 'prenom'],
    ['âge', 'age'],
    ['date de naissance', 'dateDeNaissance'],
    ['niveau-étude', 'niveauEtude'],
    ['2e choix', '_2eChoix'],
  ])('%s → %s', (avant, apres) => expect(nomValide(avant)).toBe(apres));

  it('un nom déjà valide, ou irréparable, n’est pas touché', () => {
    expect(nomValide('prenom')).toBeNull();
    expect(nomValide('???')).toBeNull();
  });

  it('renomme les variables, jamais un texte entre guillemets ni un champ d’objet', () => {
    const noms = new Map([['prénom', 'prenom']]);
    expect(renommerDansExpression('"Bonjour prénom " + prénom + personne.prénom', noms)).toBe('"Bonjour prénom " + prenom + personne.prénom');
  });
});

describe('remplacerChemins', () => {
  const chemins = new Map([['reponse[1][0].value', 'population']]);
  it('remplace le chemin EXACT, et lui seul', () => {
    expect(remplacerChemins('charge ? "…" : reponse[1][0].value', chemins)).toBe('charge ? "…" : population');
    expect(remplacerChemins('reponse[1][0].value + reponse[1][0].value', chemins)).toBe('population + population');
  });
  it('ne touche pas un chemin plus long ou différent (il faudrait deviner)', () => {
    expect(remplacerChemins('reponse[1][0].valueMax', chemins)).toBe('reponse[1][0].valueMax');
    expect(remplacerChemins('reponse[1][0].value.x', chemins)).toBe('reponse[1][0].value.x');
    expect(remplacerChemins('reponse[1][0].date', chemins)).toBe('reponse[1][0].date');
  });
});

describe('reparer', () => {
  it('le cas réel de l’étape 3 : « noir » et « grise » deviennent valides, et chaque réparation est signalée', () => {
    const entree = docAvec({ couleur: 'noir' });
    expect(depuisImbrique(entree, catalogue).succes).toBe(false);
    const { document, reparations } = reparer(entree, catalogue);
    expect(depuisImbrique(document, catalogue).succes).toBe(true);
    expect(reparations).toEqual([
      { sorte: 'couleur', chemin: 'racine.enfants[0]', propriete: 'Page.fond', avant: 'grise', apres: 'gris' },
      { sorte: 'couleur', chemin: 'racine.enfants[0].enfants[0]', propriete: 'Bouton.couleur', avant: 'noir', apres: '#000000' },
    ]);
  });

  it('ne modifie jamais le document reçu (copie)', () => {
    const entree = docAvec({ couleur: 'noir' });
    const avant = JSON.stringify(entree);
    reparer(entree, catalogue);
    expect(JSON.stringify(entree)).toBe(avant);
  });

  it('ne touche que les propriétés de type couleur : un libellé « rouge » reste « rouge »', () => {
    const { document } = reparer(docAvec({ libelle: 'rouge', couleur: 'rouge' }), catalogue);
    expect(JSON.stringify(document)).toContain('"libelle":"rouge"');
    expect(JSON.stringify(document)).toContain('"couleur":"#e03131"');
  });

  it('thème de l’Application : un nom devient #rrggbb, jamais un rôle (« grise » n’est pas traduit)', () => {
    const { reparations } = reparer(docAvec({}, { couleurPrimaire: 'vert', couleurGris: 'grise' }), catalogue);
    expect(reparations.map((r) => [r.propriete, r.apres])).toContainEqual(['Application.couleurPrimaire', '#2f9e44']);
    expect(reparations.map((r) => r.propriete)).not.toContain('Application.couleurGris');
  });

  it('retire x / y d’un enfant de Conteneur (aucun effet), mais les garde sur un enfant de Page', () => {
    const entree = {
      format: 'pivot-imbrique',
      versionMetamodele: 3,
      racine: {
        composant: 'Application',
        proprietes: { nom: 'A' },
        enfants: [
          {
            composant: 'Page',
            proprietes: { titre: 'Accueil', chemin: '/' },
            enfants: [{ composant: 'Conteneur', proprietes: { x: 24, y: 96 }, enfants: [{ composant: 'Texte', proprietes: { contenu: 'Bonjour', x: 0, y: 40 } }] }],
          },
        ],
      },
    };
    expect(depuisImbrique(entree, catalogue).succes).toBe(false);
    const { document, reparations } = reparer(entree, catalogue);
    expect(depuisImbrique(document, catalogue).succes).toBe(true);
    expect(reparations.map((r) => `${r.sorte} ${r.chemin} ${r.propriete}`).sort()).toEqual([
      'position racine.enfants[0].enfants[0].enfants[0] Texte.x',
      'position racine.enfants[0].enfants[0].enfants[0] Texte.y',
    ]);
  });

  it('le cas réel de l’étape 4 : « reponse » dans un texte → la variable résultat de la requête', () => {
    const entree = {
      format: 'pivot-imbrique',
      versionMetamodele: 3,
      racine: {
        composant: 'Application',
        proprietes: { nom: 'A' },
        enfants: [
          {
            composant: 'Page',
            proprietes: { titre: 'Accueil', chemin: '/', auChargement: 'appeler chargerPopulation' },
            enfants: [{ composant: 'Texte', proprietes: { contenu: 'Population : {{ charge ? "…" : reponse[1][0].value }}', x: 24, y: 96 } }],
          },
          { composant: 'Variable', proprietes: { nom: 'populationCameroun', type: 'nombre', valeur: '0' } },
          { composant: 'Variable', proprietes: { nom: 'charge', type: 'booléen', valeur: 'faux' } },
          {
            composant: 'Requete',
            proprietes: { nom: 'chargerPopulation', adresse: 'https://x.test', extraire: 'reponse[1][0].value', resultat: 'populationCameroun', chargement: 'charge' },
          },
        ],
      },
    };
    expect(depuisImbrique(entree, catalogue).succes).toBe(false);
    const { document, reparations } = reparer(entree, catalogue);
    expect(depuisImbrique(document, catalogue).succes).toBe(true);
    expect(reparations).toEqual([
      {
        sorte: 'reponse',
        chemin: 'racine.enfants[0].enfants[0]',
        propriete: 'Texte.contenu',
        avant: 'Population : {{ charge ? "…" : reponse[1][0].value }}',
        apres: 'Population : {{ charge ? "…" : populationCameroun }}',
      },
    ]);
    // « extraire » lui-même n'est JAMAIS touché.
    expect(JSON.stringify(document)).toContain('"extraire":"reponse[1][0].value"');
  });

  it('le cas réel : variables accentuées renommées PARTOUT (lieA, liaison, actions), avec cohérence', () => {
    const entree = {
      format: 'pivot-imbrique',
      versionMetamodele: 3,
      racine: {
        composant: 'Application',
        proprietes: { nom: 'A' },
        enfants: [
          {
            composant: 'Page',
            proprietes: { titre: 'Accueil', chemin: '/' },
            enfants: [
              { composant: 'ChampTexte', proprietes: { libelle: 'Prénom', lieA: 'prénom', x: 24, y: 24 } },
              { composant: 'Texte', proprietes: { contenu: 'Votre prénom : {{ prénom }} ({{ âge }} ans)', x: 24, y: 100 } },
              { composant: 'Bouton', proprietes: { libelle: 'Valider', actions: 'définir âge = âge + 1\nnotifier "Merci " + prénom', x: 24, y: 150 } },
            ],
          },
          { composant: 'Variable', proprietes: { nom: 'prénom', type: 'texte', valeur: '' } },
          { composant: 'Variable', proprietes: { nom: 'âge', type: 'nombre', valeur: '0' } },
        ],
      },
    };
    expect(depuisImbrique(entree, catalogue).succes).toBe(false);
    const { document, reparations } = reparer(entree, catalogue);
    expect(depuisImbrique(document, catalogue)).toMatchObject({ succes: true });
    const texte = JSON.stringify(document);
    expect(texte).toContain('"lieA":"prenom"');
    expect(texte).toContain('"contenu":"Votre prénom : {{ prenom }} ({{ age }} ans)"');
    expect(texte).toContain('"actions":"définir age = age + 1\\nnotifier \\"Merci \\" + prenom"');
    expect(texte).toContain('"libelle":"Prénom"');
    expect(reparations.filter((r) => r.sorte === 'nom')).toHaveLength(5);
  });

  it('le cas réel : « requis » sur une ListeDeroulante est retiré (elle n’a pas cette propriété)', () => {
    const entree = docAvec({});
    const page = (entree.racine.enfants[0] as { enfants: unknown[] }).enfants;
    page.push({ composant: 'ListeDeroulante', proprietes: { libelle: 'Niveau', options: 'Licence\nMaster', requis: true, x: 24, y: 80 } });
    const { document, reparations } = reparer(entree, catalogue);
    expect(depuisImbrique(document, catalogue).succes).toBe(true);
    expect(reparations).toContainEqual({ sorte: 'inconnue', chemin: 'racine.enfants[0].enfants[1]', propriete: 'ListeDeroulante.requis', avant: 'true', apres: null });
  });

  it('le cas réel de l’étape 5 : un Tableau relié à des données reçoit lignes = ""', () => {
    const entree = docAvec({});
    (entree.racine.enfants[0] as { enfants: unknown[] }).enfants.push({ composant: 'Tableau', proprietes: { entetes: 'name', donnees: 'liste', x: 24, y: 80 } });
    (entree.racine.enfants as unknown[]).push({ composant: 'Variable', proprietes: { nom: 'liste', type: 'liste', valeur: '[]' } });
    const { document, reparations } = reparer(entree, catalogue);
    expect(depuisImbrique(document, catalogue).succes).toBe(true);
    expect(reparations).toContainEqual({ sorte: 'tableau', chemin: 'racine.enfants[0].enfants[1]', propriete: 'Tableau.lignes', avant: '(absente)', apres: '' });
  });

  it('un composant INCONNU n’est pas « réparé » : le noyau le refusera', () => {
    const entree = docAvec({});
    (entree.racine.enfants[0] as { enfants: unknown[] }).enfants.push({ composant: 'Calendrier', proprietes: { mois: 3 } });
    expect(reparer(entree, catalogue).reparations.filter((r) => r.sorte === 'inconnue')).toEqual([]);
  });

  it('accepte n’importe quoi sans lever d’exception (la réponse du modèle n’est pas fiable)', () => {
    for (const x of [null, 42, 'texte', [], {}, { racine: 'x' }, { racine: { composant: 3, proprietes: [], enfants: {} } }]) {
      expect(() => reparer(x, catalogue)).not.toThrow();
    }
  });
});

describe('reparer : versPage (évaluation, cas 16)', () => {
  const catalogueVP = new Catalogue(composantsDeBase);
  const page = (titre: string, chemin: string, enfants: unknown[] = [], id?: string) => ({ ...(id === undefined ? {} : { id }), composant: 'Page', proprietes: { titre, chemin }, enfants });
  const bouton = (versPage: string) => ({ composant: 'Bouton', proprietes: { libelle: 'Aller', versPage } });
  const docVP = (pages: unknown[]) => ({ format: 'pivot-imbrique', versionMetamodele: 3, racine: { composant: 'Application', proprietes: { nom: 'A' }, enfants: pages } });

  it('un CHEMIN ou un TITRE de page devient l’id de cette page (créé au besoin), et le document est valide', () => {
    const { document, reparations } = reparer(docVP([page('Accueil', '/', [bouton('/produits'), bouton('Accueil')]), page('Produits', '/produits')]), catalogueVP);
    const d = document as { racine: { enfants: { id?: string; proprietes: Record<string, unknown>; enfants: { proprietes: Record<string, unknown> }[] }[] } };
    expect(d.racine.enfants[1]?.id).toBe('page-produits');
    expect(d.racine.enfants[0]?.id).toBe('page-1');
    expect(d.racine.enfants[0]?.enfants.map((b) => b.proprietes['versPage'])).toEqual(['page-produits', 'page-1']);
    expect(reparations.filter((r) => r.sorte === 'page').map((r) => [r.avant, r.apres])).toEqual([
      ['/produits', 'page-produits'],
      ['Accueil', 'page-1'],
    ]);
    expect(depuisImbrique(document, catalogueVP).succes).toBe(true);
  });

  it('aucune page ne correspond : la navigation est retirée (""), signalée', () => {
    const { document, reparations } = reparer(docVP([page('Accueil', '/', [bouton('/contact')])]), catalogueVP);
    expect(reparations).toEqual([{ sorte: 'page', chemin: 'racine.enfants[0].enfants[0]', propriete: 'Bouton.versPage', avant: '/contact', apres: '' }]);
    expect(depuisImbrique(document, catalogueVP).succes).toBe(true);
  });

  it('un id de page existant n’est pas touché', () => {
    const { reparations } = reparer(docVP([page('Accueil', '/', [bouton('p2')]), page('Deux', '/deux', [], 'p2')]), catalogueVP);
    expect(reparations.filter((r) => r.sorte === 'page')).toEqual([]);
  });
});

describe('reparer : un choix écrit en nombre (phase 23)', () => {
  const docTitre = (proprietes: Record<string, unknown>) => ({
    format: 'pivot-imbrique',
    versionMetamodele: 3,
    racine: { composant: 'Application', proprietes: { nom: 'A' }, enfants: [{ composant: 'Page', proprietes: { titre: 'Accueil', chemin: '/' }, enfants: [{ composant: 'Titre', proprietes: { contenu: 'Bonjour', x: 0, y: 0, ...proprietes } }] }] },
  });

  it('« niveau »: 2 devient "2" (les choix sont des textes) : le document devient valide', () => {
    expect(depuisImbrique(docTitre({ niveau: 2 }), catalogue).succes).toBe(false);
    const { document, reparations } = reparer(docTitre({ niveau: 2 }), catalogue);
    expect(reparations).toEqual([{ sorte: 'choix', chemin: 'racine.enfants[0].enfants[0]', propriete: 'Titre.niveau', avant: '2', apres: '2' }]);
    expect(depuisImbrique(document, catalogue).succes).toBe(true);
  });

  it('un nombre qui n’est PAS un des choix n’est pas touché (le noyau le refusera)', () => {
    const { reparations } = reparer(docTitre({ niveau: 9 }), catalogue);
    expect(reparations).toEqual([]);
  });
});

describe('reparer : propriétés mal rangées, listes en tableau JSON (phase 23, essai réel de /vision)', () => {
  const docAvecPage = (page: Record<string, unknown>, application: Record<string, unknown> = { composant: 'Application', proprietes: { nom: 'A' } }) => ({
    format: 'pivot-imbrique',
    versionMetamodele: 3,
    racine: { ...application, enfants: [page] },
  });

  it.each([
    ['propriete (la forme vue à l’étape 2)', (p: Record<string, unknown>) => ({ composant: 'Page', propriete: p })],
    ['properties', (p: Record<string, unknown>) => ({ composant: 'Page', properties: p })],
    ['props', (p: Record<string, unknown>) => ({ composant: 'Page', props: p })],
    ['à plat', (p: Record<string, unknown>) => ({ composant: 'Page', ...p })],
  ])('« %s » : les propriétés reviennent dans « proprietes », et le document devient valide', (_, ranger) => {
    const bouton = ranger({ libelle: 'Envoyer', x: 0, y: 0 });
    const document = docAvecPage({ ...ranger({ titre: 'Accueil', chemin: '/' }), enfants: [{ ...bouton, composant: 'Bouton' }] });
    // Sans la réparation, le noyau dit seulement « propriété obligatoire absente » : c'est l'échec observé.
    const avant = depuisImbrique(document, catalogue);
    expect(avant.succes === false && avant.erreurs.every((e) => /obligatoire .* absente/.test(e.message))).toBe(true);
    const r = reparer(document, catalogue);
    expect(r.reparations.length).toBeGreaterThan(0);
    expect(r.reparations.every((x) => x.sorte === 'proprietes')).toBe(true);
    expect(depuisImbrique(r.document, catalogue).succes).toBe(true);
  });

  it('ce qui est déjà dans « proprietes » garde la priorité ; une clé qui n’est pas une propriété reste où elle est', () => {
    const document = docAvecPage({ composant: 'Page', proprietes: { titre: 'Accueil', chemin: '/' }, titre: 'Autre', commentaire: 'à garder' });
    const page = (reparer(document, catalogue).document as { racine: { enfants: Record<string, unknown>[] } }).racine.enfants[0];
    expect(page?.['proprietes']).toEqual({ titre: 'Accueil', chemin: '/' });
    expect(page?.['commentaire']).toBe('à garder');
  });

  it('options en tableau JSON → une valeur par ligne ; lignes d’un Tableau en rangées → « a;b » par ligne', () => {
    const document = docAvecPage({
      composant: 'Page',
      proprietes: { titre: 'Accueil', chemin: '/' },
      enfants: [
        // les valeurs EXACTES de la réponse brute du modèle (formulaire de la vitrine)
        { composant: 'GroupeRadio', proprietes: { libelle: 'Formule', options: ['Gratuite', 'Pro'], selection: 'Pro', x: 0, y: 0 } },
        { composant: 'ListeDeroulante', proprietes: { libelle: 'Pays', options: ['Cameroun'], selection: 'Cameroun', x: 0, y: 80 } },
        { composant: 'Tableau', proprietes: { entetes: 'Nom;Ville', lignes: [['Awa', 'Dakar'], ['Koffi', 'Abidjan']], x: 0, y: 160 } },
      ],
    });
    const { document: repare, reparations } = reparer(document, catalogue);
    // (l'ordre de parcours n'a pas d'importance ici : on compare triés)
    expect(reparations.map((x) => [x.sorte, x.propriete, x.apres]).sort()).toEqual([
      ['liste', 'GroupeRadio.options', 'Gratuite\nPro'],
      ['liste', 'ListeDeroulante.options', 'Cameroun'],
      ['liste', 'Tableau.lignes', 'Awa;Dakar\nKoffi;Abidjan'],
    ]);
    expect(depuisImbrique(repare, catalogue).succes).toBe(true);
  });
});

describe('reparer : numéros recopiés dans une Liste (phase 23, étape 2, cas « taches »)', () => {
  const catalogue = new Catalogue(composantsDeBase);
  const t = (contenu: string) => ({ composant: 'Texte', proprietes: { contenu } });
  const doc = (liste: Record<string, unknown>) => ({
    format: 'pivot-imbrique',
    versionMetamodele: 3,
    racine: { composant: 'Application', proprietes: { nom: 'A' }, enfants: [{ composant: 'Page', proprietes: { titre: 'P', chemin: '/' }, enfants: [liste] }] },
  });
  const contenus = (d: unknown) =>
    ((d as { racine: { enfants: { enfants: { enfants: { proprietes: { contenu: string } }[] }[] }[] } }).racine.enfants[0]?.enfants[0]?.enfants ?? []).map((e) => e.proprietes.contenu);

  it('liste numérotée dont CHAQUE texte commence par son numéro, dans l’ordre → numéros retirés (la réponse brute réelle)', () => {
    const { document, reparations } = reparer(doc({ composant: 'Liste', proprietes: { numerotee: true }, enfants: [t('1. Choisir le sujet'), t("2. Écrire l'état de l'art"), t('3) Évaluer')] }), catalogue);
    expect(contenus(document)).toEqual(['Choisir le sujet', "Écrire l'état de l'art", 'Évaluer']);
    expect(reparations.map((r) => [r.sorte, r.avant, r.apres])).toEqual([
      ['numero', '1. Choisir le sujet', 'Choisir le sujet'],
      ['numero', "2. Écrire l'état de l'art", "Écrire l'état de l'art"],
      ['numero', '3) Évaluer', 'Évaluer'],
    ]);
  });

  it('liste à puces dont chaque texte commence par la même puce → puces retirées', () => {
    const { document } = reparer(doc({ composant: 'Liste', proprietes: {}, enfants: [t('• Lait'), t('• Pain')] }), catalogue);
    expect(contenus(document)).toEqual(['Lait', 'Pain']);
  });

  it('ambigu → rien n’est touché : numéros hors d’ordre, un seul texte sans numéro, liste non numérotée avec des numéros, une année', () => {
    for (const [proprietes, textes] of [
      [{ numerotee: true }, ['2. B', '1. A']],
      [{ numerotee: true }, ['1. A', 'B']],
      [{}, ['1. A', '2. B']],
      [{ numerotee: true }, ['2024 en bref']],
      [{}, ['• A', '- B']],
    ] as const) {
      const { document, reparations } = reparer(doc({ composant: 'Liste', proprietes, enfants: textes.map(t) }), catalogue);
      expect(contenus(document)).toEqual(textes);
      expect(reparations.filter((r) => r.sorte === 'numero')).toEqual([]);
    }
  });
});

it('numéros : les Texte dont les propriétés sont sous « propriete » (réponse réelle v2) sont aussi corrigés', () => {
  const catalogue = new Catalogue(composantsDeBase);
  const t = (contenu: string) => ({ composant: 'Texte', propriete: { contenu }, proprietes: {} });
  const document = {
    format: 'pivot-imbrique',
    versionMetamodele: 3,
    racine: { composant: 'Application', proprietes: { nom: 'A' }, enfants: [{ composant: 'Page', proprietes: { titre: 'P', chemin: '/' }, enfants: [{ composant: 'Liste', propriete: { numerotee: true }, enfants: [t('1. A'), t('2. B')] }] }] },
  };
  const { document: repare, reparations } = reparer(document, catalogue);
  expect(reparations.filter((r) => r.sorte === 'numero').map((r) => r.apres)).toEqual(['A', 'B']);
  expect(reparations.filter((r) => r.sorte === 'proprietes')).toHaveLength(3); // une fois chacun, pas deux
  expect(depuisImbrique(repare, catalogue).succes).toBe(true);
});

describe('reparer : la suite de l’interface sortie du Conteneur principal (phase 23, étape 2, « accueil » v5)', () => {
  const catalogue = new Catalogue(composantsDeBase);
  const doc = (enfantsPage: unknown[]) => ({
    format: 'pivot-imbrique',
    versionMetamodele: 3,
    racine: { composant: 'Application', proprietes: { nom: 'A' }, enfants: [{ composant: 'Page', proprietes: { titre: 'P', chemin: '/' }, enfants: enfantsPage }] },
  });
  const page = (d: unknown) => (d as { racine: { enfants: { enfants: { composant: string; enfants?: { composant: string }[] }[] }[] } }).racine.enfants[0];
  const principal = (enfants: unknown[]) => ({ composant: 'Conteneur', proprietes: { direction: 'colonne', x: 0, y: 0 }, enfants });

  it('la forme réelle : en-tête dans le Conteneur, le reste à côté, sans position → tout dans le Conteneur, dans l’ordre', () => {
    const { document, reparations } = reparer(
      doc([
        principal([{ composant: 'Conteneur', proprietes: { direction: 'ligne' }, enfants: [{ composant: 'Texte', proprietes: { contenu: 'Saveurs du Sahel' } }] }]),
        { composant: 'Separateur', proprietes: {} },
        { composant: 'Titre', proprietes: { contenu: 'Une cuisine de chez nous', niveau: '2' } },
      ]),
      catalogue,
    );
    expect(page(document)?.enfants).toHaveLength(1);
    expect(page(document)?.enfants[0]?.enfants?.map((e) => e.composant)).toEqual(['Conteneur', 'Separateur', 'Titre']);
    expect(reparations.filter((r) => r.sorte === 'regroupement')).toHaveLength(1);
    expect(depuisImbrique(document, catalogue).succes).toBe(true);
  });

  it('rien n’est touché : un enfant placé (l’agent de la phase 22), un premier enfant ailleurs qu’en (0, 0), un seul enfant', () => {
    for (const enfants of [
      [principal([]), { composant: 'Texte', proprietes: { contenu: 'Population', x: 24, y: 24 } }],
      [{ composant: 'Conteneur', proprietes: { direction: 'colonne', x: 40, y: 0 }, enfants: [] }, { composant: 'Texte', proprietes: { contenu: 'a' } }],
      [{ composant: 'Texte', proprietes: { contenu: 'a' } }, { composant: 'Texte', proprietes: { contenu: 'b' } }],
      [principal([])],
    ]) {
      const { document, reparations } = reparer(doc(enfants), catalogue);
      expect(page(document)?.enfants).toHaveLength(enfants.length);
      expect(reparations.filter((r) => r.sorte === 'regroupement')).toEqual([]);
    }
  });
});

describe('reparer : l’« escalier » (phase 23, étape 5, cas « article »)', () => {
  const catalogue = new Catalogue(composantsDeBase);
  const t = (contenu: string) => ({ composant: 'Texte', proprietes: { contenu } });
  const doc = (enfantsApp: unknown[]) => ({ format: 'pivot-imbrique', versionMetamodele: 3, racine: { composant: 'Application', proprietes: { nom: 'A' }, enfants: enfantsApp } });

  it('la forme réelle : Conteneur, puis Page, puis Application fermés trop tôt → tout revient dans le Conteneur, dans l’ordre', () => {
    const { document, reparations } = reparer(
      doc([
        { composant: 'Page', proprietes: { titre: 'P', chemin: '/' }, enfants: [{ composant: 'Conteneur', proprietes: { direction: 'colonne', x: 0, y: 0 }, enfants: [t('a')] }, t('b')] },
        { composant: 'Lien', proprietes: { texte: 'Lire la suite', adresse: '#' } },
      ]),
      catalogue,
    );
    const app = (document as { racine: { enfants: { composant: string; enfants: { enfants: { proprietes: Record<string, unknown> }[] }[] }[] } }).racine;
    expect(app.enfants.map((e) => e.composant)).toEqual(['Page']);
    expect(app.enfants[0]?.enfants).toHaveLength(1);
    expect(app.enfants[0]?.enfants[0]?.enfants.map((e) => e.proprietes['contenu'] ?? e.proprietes['texte'])).toEqual(['a', 'b', 'Lire la suite']);
    expect(reparations.map((r) => r.sorte).filter((s) => s === 'escalier' || s === 'regroupement').sort()).toEqual(['escalier', 'regroupement']);
    expect(depuisImbrique(document, catalogue).succes).toBe(true);
  });

  it('rien n’est touché : une Variable (permise dans l’Application), un élément AVANT toute Page', () => {
    for (const enfants of [
      [{ composant: 'Page', proprietes: { titre: 'P', chemin: '/' } }, { composant: 'Variable', proprietes: { nom: 'v', type: 'texte', valeur: '' } }],
      [t('orphelin'), { composant: 'Page', proprietes: { titre: 'P', chemin: '/' } }],
    ]) {
      const { reparations } = reparer(doc(enfants), catalogue);
      expect(reparations.filter((r) => r.sorte === 'escalier')).toEqual([]);
    }
  });
});

describe('retirerLogique (vision seulement, phase 23, étape 5, cas « aide »)', () => {
  const catalogue = new Catalogue(composantsDeBase);
  // Le 1er tour réel du cas « aide » : des Onglets liés à une variable qui n'existe pas.
  const aide = {
    format: 'pivot-imbrique',
    versionMetamodele: 3,
    racine: {
      composant: 'Application',
      proprietes: { nom: 'Centre d’aide' },
      enfants: [
        { composant: 'Variable', proprietes: { nom: 'ongletSelectionne', type: 'texte', valeur: 'Compte' } },
        {
          composant: 'Page',
          proprietes: { titre: 'Centre d’aide', chemin: '/' },
          enfants: [
            { composant: 'Titre', proprietes: { contenu: 'Centre d’aide', niveau: '1' } },
            { composant: 'Onglets', proprietes: { onglets: 'Compte\nPaiement\nLivraison', variable: 'ongletSelectionne' } },
            { composant: 'Bouton', proprietes: { libelle: 'Envoyer', actions: 'naviguer:/' } },
          ],
        },
        { composant: 'Requete', proprietes: { nom: 'r', methode: 'GET', adresse: 'https://api.example.com' } },
      ],
    },
  };

  it('retire la liaison des Onglets, les actions du Bouton, la Variable et la Requete ; garde tout le visible', () => {
    const { document, reparations } = retirerLogique(aide, catalogue);
    const app = (document as typeof aide).racine;
    expect(app.enfants.map((e) => e.composant)).toEqual(['Page']);
    const page = app.enfants[0] as { enfants: { composant: string; proprietes: Record<string, unknown> }[] };
    expect(page.enfants.map((e) => e.composant)).toEqual(['Titre', 'Onglets', 'Bouton']);
    expect(page.enfants[1]?.proprietes).toEqual({ onglets: 'Compte\nPaiement\nLivraison' });
    expect(page.enfants[2]?.proprietes).toEqual({ libelle: 'Envoyer' });
    expect(reparations.every((r) => r.sorte === 'logique')).toBe(true);
    expect(reparations.map((r) => r.propriete).sort()).toEqual(['Bouton.actions', 'Onglets.variable', 'Requete', 'Variable']);
    expect(depuisImbrique(reparer(document, catalogue).document, catalogue).succes).toBe(true);
  });

  it('ne modifie pas le document reçu, et ne touche pas un document sans logique', () => {
    const copie = structuredClone(aide);
    retirerLogique(aide, catalogue);
    expect(aide).toEqual(copie);
    const sans = { format: 'pivot-imbrique', versionMetamodele: 3, racine: { composant: 'Application', proprietes: { nom: 'A' }, enfants: [{ composant: 'Page', proprietes: { titre: 'P', chemin: '/' } }] } };
    expect(retirerLogique(sans, catalogue).reparations).toEqual([]);
  });
});
