import { describe, expect, it } from 'vitest';
import { depuisImbrique } from '@plateforme/format-imbrique';
import type { DocumentImbrique, NoeudImbrique } from '@plateforme/format-imbrique';
import { Catalogue, composantsDeBase, IMAGE_PAR_DEFAUT } from '@plateforme/noyau';
import { examinerReponse } from '../src/agent';
import { creerApp } from '../src/app';
import { lireConfig } from '../src/config';
import { lireImage } from '../src/image';
import type { ImageLue } from '../src/image';
import type { EntreeJournal } from '../src/journal';
import { Modele } from '../src/modele';
import { MANUEL_VISION, REGLES_VISION, SCHEMA_VISION, completerImages, executerVision, messageVision } from '../src/vision';
import { fauxOllama } from './outils';

const catalogue = new Catalogue(composantsDeBase);
/** Une vraie image PNG de 37 × 23 px (voir image.test.ts). */
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAACUAAAAXAQMAAAC24hTmAAAAIGNIUk0AAHomAACAhAAA+gAAAIDoAAB1MAAA6mAAADqYAAAXcJy6UTwAAAAGUExURTNmzP///w3eOY0AAAABYktHRAH/Ai3eAAAAB3RJTUUH6gwECSUVu2bnkQAAAAxJREFUCNdjYBgsAAAAigABMIGEqAAAAABJRU5ErkJggg==';
const image = (lireImage(PNG) as { succes: true; image: ImageLue }).image;

const doc = (enfants: NoeudImbrique[]): DocumentImbrique => ({
  format: 'pivot-imbrique',
  versionMetamodele: 3,
  racine: {
    composant: 'Application',
    proprietes: { nom: 'Vitrine' },
    enfants: [{ composant: 'Page', proprietes: { titre: 'Accueil', chemin: '/' }, enfants: [{ composant: 'Conteneur', proprietes: { direction: 'colonne', x: 0, y: 0 }, enfants }] }],
  },
});
const reponse = (document: unknown, resume = 'Un titre et une photo.') => JSON.stringify({ resume, document });
const reproduction = doc([
  { composant: 'Titre', proprietes: { contenu: 'Vitrine des composants', niveau: 1 } },
  { composant: 'Image', proprietes: { source: 'IMAGE', description: 'un paysage' } },
]);

const vision = (suite: string[]) => {
  const { client, requetes } = fauxOllama({ suite });
  return { resultat: executerVision(image, undefined, { modele: new Modele(client, 'm', 32768), catalogue }), requetes };
};

describe('le manuel vision', () => {
  it('le catalogue et les règles de la vision, SANS la partie logique (règle 10 : on reproduit l’apparence)', () => {
    expect(MANUEL_VISION).toContain('=== CATALOGUE DES COMPOSANTS ===');
    expect(MANUEL_VISION).toContain(REGLES_VISION);
    expect(MANUEL_VISION).not.toContain('=== LOGIQUE');
    expect(MANUEL_VISION).toContain('=== EXEMPLE ===');
  });

  it('chaque composant cité dans les règles existe dans le catalogue (écrit exactement)', () => {
    const cites = new Set([...REGLES_VISION.matchAll(/\b([A-Z][A-Za-z]+)\b/g)].map((m) => m[1] as string));
    const mots = new Set(['Réponds', 'Un', 'Aucun', 'Plusieurs', 'Des', 'La', 'Le', 'Choisis', 'Recopie', 'Une', 'Couleurs', 'Exception', 'Aucune', 'On', 'Les', 'Découpe', 'Recopie', 'Omets', 'Jamais']);
    // Les mots en capitales (UNIQUEMENT, IMAGE…) sont de l'insistance, pas des composants.
    const composants = [...cites].filter((m) => !mots.has(m) && m !== m.toUpperCase());
    expect(composants).toContain('CaseACocher'); // un nom avec deux majuscules de suite
    expect(composants.length).toBeGreaterThan(20);
    for (const c of composants) expect(catalogue.trouver(c), c).toBeDefined();
  });

  it('le message dit la taille de l’image, et la précision de l’utilisateur s’il y en a une', () => {
    expect(messageVision({ largeur: 814, hauteur: 1024 }, undefined)).toBe("Reproduis l'interface de cette image (814 × 1024 px).");
    expect(messageVision({ largeur: 814, hauteur: 1024 }, '  fond sombre ')).toContain('Précision de l\'utilisateur : « fond sombre »');
  });
});

describe('executerVision', () => {
  it('l’image part dans le message, le document est réparé, VALIDÉ, et ses images s’affichent', async () => {
    const { resultat, requetes } = vision([reponse(reproduction)]);
    const r = await resultat;
    expect(r).toMatchObject({ succes: true, tours: 1, imagesRemplacees: 1, image: { type: 'png', largeur: 37, hauteur: 23 } });
    expect(requetes[0]?.messages?.[0]?.content).toBe(MANUEL_VISION);
    expect(requetes[0]?.format).toEqual(SCHEMA_VISION); // la forme imposée par défaut (v5)
    expect(requetes[0]?.messages?.[1]?.images).toEqual([image.base64]);
    if (!r.succes) return;
    // « niveau »: 1 (un nombre) réparé en "1" ; la source « IMAGE » devient l'image par défaut.
    expect(r.reparations).toEqual([expect.objectContaining({ sorte: 'choix', propriete: 'Titre.niveau' })]);
    const conteneur = r.document.racine.enfants?.[0]?.enfants?.[0];
    expect(conteneur?.enfants?.[1]?.proprietes['source']).toBe(IMAGE_PAR_DEFAUT);
    expect(depuisImbrique(r.document, catalogue).succes).toBe(true);
  });

  it('invalide puis valide : 2 tours, et l’image est TOUJOURS dans la conversation au 2e tour', async () => {
    const invalide = doc([{ composant: 'Titre', proprietes: { contenu: 'Vitrine', niveau: '9' } }]);
    const { resultat, requetes } = vision([reponse(invalide), reponse(reproduction)]);
    expect(await resultat).toMatchObject({ succes: true, tours: 2 });
    expect(requetes[1]?.messages?.[1]?.images).toEqual([image.base64]);
    expect(requetes[1]?.messages?.at(-1)?.content).toMatch(/^INVALIDE :\n- Titre.niveau/);
  });

  it('toujours invalide : un échec lisible après 3 tours', async () => {
    const r = await vision(['pas du JSON']).resultat;
    expect(r).toMatchObject({ succes: false, tours: 3, image: { largeur: 37 } });
  });
});

describe('la logique inventée est retirée (étape 5, cas « aide »)', () => {
  const onglets = (variable?: string): NoeudImbrique => ({ composant: 'Onglets', proprietes: { onglets: 'Compte\nPaiement', ...(variable === undefined ? {} : { variable }) } });

  it('vision : des Onglets liés à une variable inconnue → valide dès le 1er tour, la liaison retirée et signalée', async () => {
    const r = await vision([reponse(doc([onglets('ongletSelectionne')]))]).resultat;
    expect(r).toMatchObject({ succes: true, tours: 1 });
    if (!r.succes) return;
    expect(r.reparations).toEqual([expect.objectContaining({ sorte: 'logique', propriete: 'Onglets.variable' })]);
    expect(r.document.racine.enfants?.[0]?.enfants?.[0]?.enfants?.[0]?.proprietes).toEqual({ onglets: 'Compte\nPaiement' });
  });

  it('l’agent n’est PAS concerné : la même variable inconnue y reste une erreur', () => {
    const { verdict } = examinerReponse(reponse(doc([onglets('ongletSelectionne')])), { catalogue });
    expect(verdict.succes).toBe(false);
  });
});

describe('completerImages', () => {
  it('seules les sources qui ne sont pas de vraies adresses sont remplacées', () => {
    const d = doc([
      { composant: 'Image', proprietes: { source: 'IMAGE', description: 'a' } },
      { composant: 'Image', proprietes: { source: 'photo.jpg', description: 'b' } },
      { composant: 'Image', proprietes: { source: 'https://exemple.org/a.png', description: 'c' } },
    ]);
    const { document, remplacees } = completerImages(d);
    expect(remplacees).toBe(2);
    expect(document.racine.enfants?.[0]?.enfants?.[0]?.enfants?.map((n) => n.proprietes['source'])).toEqual([IMAGE_PAR_DEFAUT, IMAGE_PAR_DEFAUT, 'https://exemple.org/a.png']);
  });
});

describe('POST /vision', () => {
  const config = lireConfig({});
  const appAvec = (o: Parameters<typeof fauxOllama>[0], entrees: EntreeJournal[] = []) =>
    creerApp(config, new Modele(fauxOllama(o).client, 'm', 32768), { journal: { ecrire: async (e) => void entrees.push(e) } });
  const poster = (app: ReturnType<typeof appAvec>, corps: unknown) =>
    app.request('/vision', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: typeof corps === 'string' ? corps : JSON.stringify(corps) });

  it('200 et le document ; le journal garde la TAILLE de l’image, jamais l’image', async () => {
    const entrees: EntreeJournal[] = [];
    const r = await poster(appAvec({ suite: [reponse(reproduction)] }, entrees), { image: `data:image/png;base64,${PNG}`, consigne: 'garde les couleurs' });
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ succes: true, tours: 1 });
    expect(entrees).toHaveLength(1);
    expect(entrees[0]).toMatchObject({ route: 'vision', instruction: 'garde les couleurs', image: { type: 'png', largeur: 37, hauteur: 23, octets: 163 }, succes: true, statut: 200 });
    expect(JSON.stringify(entrees[0])).not.toContain(PNG.slice(0, 40));
  });

  it('400 : pas du JSON, image absente, pas une image (les autres refus : image.test.ts)', async () => {
    const app = appAvec({});
    expect((await poster(app, 'pas du json')).status).toBe(400);
    expect((await poster(app, {})).status).toBe(400);
    const pasImage = await poster(app, { image: Buffer.from('<svg/>').toString('base64') });
    expect(pasImage.status).toBe(400);
    expect(await pasImage.json()).toEqual({ succes: false, erreurs: ['Format non reconnu : PNG, JPEG, WebP ou GIF seulement.'] });
  });

  it('503 si le modèle ne répond pas, et la panne est journalisée', async () => {
    const entrees: EntreeJournal[] = [];
    const r = await poster(appAvec({ chatEnPanne: true }, entrees), { image: PNG });
    expect(r.status).toBe(503);
    expect(entrees[0]).toMatchObject({ route: 'vision', statut: 503, succes: false });
  });
});

describe('les variantes du manuel vision (étape 2)', () => {
  it('le défaut est EXACTEMENT la variante v5 retenue : le manuel v3 (règles v2 figées + l’exemple) et SCHEMA_VISION', async () => {
    const { REGLES_V2, VARIANTES } = await import('../eval/vision/variantes');
    expect(REGLES_VISION).toBe(REGLES_V2);
    expect(MANUEL_VISION).toBe(VARIANTES['v3']);
    const { FORMATS } = await import('../eval/vision/variantes');
    expect(VARIANTES['v5']).toBe(MANUEL_VISION);
    expect(FORMATS['v5']).toBe(SCHEMA_VISION);
    expect(Object.keys(FORMATS).sort()).toEqual(Object.keys(VARIANTES).sort());
    expect(VARIANTES['v1']).not.toContain('13. ');
  });

  it('l’exemple de la v3 est VALIDE pour le noyau, et n’est pas un cas de mise au point', async () => {
    const { EXEMPLE_VISION, VARIANTES } = await import('../eval/vision/variantes');
    const { MISE_AU_POINT } = await import('../eval/vision/mise-au-point');
    expect(depuisImbrique(EXEMPLE_VISION.document, catalogue).succes).toBe(true);
    const textesExemple = JSON.stringify(EXEMPLE_VISION.document);
    for (const c of MISE_AU_POINT) expect(textesExemple).not.toContain(JSON.stringify(c.document.racine.enfants?.[0]?.proprietes['titre']));
    expect(VARIANTES['v3']).toContain('=== EXEMPLE ===');
    expect(VARIANTES['v2']).not.toContain('=== EXEMPLE ===');
  });
});

describe('des "enfants" en double dans la réponse (étape 2, cas « profil »)', () => {
  const texte =
    '{"resume": "Une carte.", "document": {"format": "pivot-imbrique", "versionMetamodele": 3, "racine": {"composant": "Application", "proprietes": {"nom": "P"}, "enfants": [' +
    '{"composant": "Page", "proprietes": {"titre": "P", "chemin": "/"}, "enfants": [{"composant": "Conteneur", "proprietes": {"direction": "colonne", "x": 0, "y": 0}, "enfants": [' +
    '{"composant": "Carte", "proprietes": {"titre": ""}, "enfants": [{"composant": "Titre", "proprietes": {"contenu": "Marie Ngo"}}], "enfants": [{"composant": "Bouton", "proprietes": {"libelle": "Contacter"}}]}' +
    ']}]}]}}}';
  const carte = (r: Awaited<ReturnType<typeof executerVision>>) => (r.succes ? r.document.racine.enfants?.[0]?.enfants?.[0]?.enfants?.[0] : undefined);

  it('tous les enfants sont gardés, et la fusion est signalée au chemin de la Carte', async () => {
    const r = await vision([texte]).resultat;
    expect(carte(r)?.enfants?.map((e) => e.composant)).toEqual(['Titre', 'Bouton']);
    expect(r.succes && r.reparations[0]).toEqual({ sorte: 'enfants', chemin: 'racine.enfants[0].enfants[0].enfants[0]', propriete: 'enfants', avant: '"enfants" en double', apres: 'listes mises bout à bout' });
  });

  it('sans réparations (mesure de leur apport) : JSON.parse, la dernière liste seulement', async () => {
    const { client } = fauxOllama({ suite: [texte] });
    const r = await executerVision(image, undefined, { modele: new Modele(client, 'm', 32768), catalogue, reparations: false });
    expect(carte(r)?.enfants?.map((e) => e.composant)).toEqual(['Bouton']);
  });
});

describe('SCHEMA_VISION : la forme imposée à la génération (étape 2, blocage 5)', () => {
  const valider = async () => {
    const { Ajv } = await import('ajv');
    const { SCHEMA_VISION } = await import('../src/vision');
    return new Ajv({ strict: false }).compile(SCHEMA_VISION);
  };
  const reponse = (document: unknown) => ({ resume: 'r', document });

  it('accepte tout document VALIDE de la vision : les 6 vérités du réglage et l’exemple du manuel', async () => {
    const v = await valider();
    const { MISE_AU_POINT } = await import('../eval/vision/mise-au-point');
    const { EXEMPLE_VISION } = await import('../src/vision');
    for (const d of [...MISE_AU_POINT.map((c) => c.document), EXEMPLE_VISION.document]) expect(v(reponse(d)), JSON.stringify(v.errors)).toBe(true);
  });

  it('refuse les trois formes vues dans les réponses réelles', async () => {
    const v = await valider();
    const doc = (racine: unknown) => reponse({ format: 'pivot-imbrique', versionMetamodele: 3, racine });
    // « propriete » au singulier (v2)
    expect(v(doc({ composant: 'Application', propriete: { nom: 'A' } }))).toBe(false);
    // des textes au lieu de nœuds dans « enfants » (v4 connexion, la boucle d'accueil)
    expect(v(doc({ composant: 'Application', proprietes: { nom: 'A' }, enfants: ['{', 'composant', 'Bouton'] }))).toBe(false);
    // (des « enfants » en double ne se testent pas ici : l'objet JS n'en garde qu'un. Leur
    //  absence est vérifiée sur les réponses brutes réelles de v5 : voir le mémoire de l'étape 2)
    expect(v(doc({ composant: 'Application', proprietes: { nom: 'A' } }))).toBe(true);
  });
});
