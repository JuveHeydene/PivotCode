import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { depuisImbrique } from '@plateforme/format-imbrique';
import type { NoeudImbrique } from '@plateforme/format-imbrique';
import { Catalogue, composantsDeBase } from '@plateforme/noyau';
import { correspond, estDeCouleur, mediane, noeudAuChemin, schemaFichierCas, tableauResultats, verifier } from '../src/evaluation';
import type { Verification } from '../src/evaluation';

const doc = (enfants: NoeudImbrique[], autres: NoeudImbrique[] = []) => ({
  racine: { composant: 'Application', proprietes: { nom: 'A' }, enfants: [{ composant: 'Page', proprietes: { titre: 'Accueil', chemin: '/' }, enfants }, ...autres] },
});

describe('correspond', () => {
  it('égalité en texte, motif sans casse, couleur', () => {
    expect(correspond(2, '2')).toBe(true);
    expect(correspond(true, 'true')).toBe(true);
    expect(correspond('Envoyer le message', '~envoyer')).toBe(true);
    expect(correspond(undefined, '~')).toBe(false);
    expect(correspond('#e03131', 'couleur:rouge')).toBe(true);
  });

  it('les couleurs : hexadécimal ou rôle du thème', () => {
    expect(estDeCouleur('danger', 'rouge')).toBe(true);
    expect(estDeCouleur('#ff0000', 'rouge')).toBe(true);
    expect(estDeCouleur('#2f6fde', 'rouge')).toBe(false);
    expect(estDeCouleur('succes', 'vert')).toBe(true);
    expect(estDeCouleur('#000000', 'noir')).toBe(true);
    expect(estDeCouleur('neutre', 'noir')).toBe(true); // #1d2129 : le « presque noir » du thème
    expect(estDeCouleur('gris', 'noir')).toBe(false);
    expect(estDeCouleur('#d3d3d3', 'gris')).toBe(true);
    expect(estDeCouleur('clair', 'gris')).toBe(true);
    // Le rôle « gris » du thème (#6b7280) est gris (cas 9, 2e passe : refusé à tort avec c < 0,08).
    expect(estDeCouleur('gris', 'gris')).toBe(true);
    expect(estDeCouleur('#3b82f6', 'gris')).toBe(false);
    expect(estDeCouleur('pas une couleur', 'rouge')).toBe(false);
    expect(estDeCouleur('#ff0000', 'violet')).toBe(false); // teinte inconnue : jamais vrai
  });
});

describe('verifier', () => {
  const d = doc(
    [
      { composant: 'Titre', proprietes: { contenu: 'Bonjour', couleur: 'danger', alignementTexte: 'centre' } },
      { composant: 'Carte', proprietes: { titre: 'Profil' }, enfants: [{ composant: 'Bouton', proprietes: { libelle: 'Modifier' } }] },
    ],
    [{ composant: 'Requete', proprietes: { nom: 'meteo', adresse: 'https://api.open-meteo.com/v1/forecast?x=1' } }],
  );

  it('tout passe', () => {
    expect(
      verifier(d, 'meteo-actuelle', [
        { noeud: 'racine.enfants[0].enfants[0]', proprietes: { couleur: 'couleur:rouge', alignementTexte: 'centre' } },
        { composant: 'Bouton', proprietes: { libelle: '~modif' }, dans: 'Carte' },
        { composant: 'Image', auPlus: 0 },
        { composant: '*', auMoins: 5 },
        { requeteVers: 'open-meteo' },
        { api: 'meteo-actuelle' },
      ]),
    ).toEqual([]);
  });

  it('chaque échec est expliqué', () => {
    expect(
      verifier(d, null, [
        { noeud: 'racine.enfants[0].enfants[0]', proprietes: { couleur: 'couleur:vert' } },
        { noeud: 'racine.enfants[9]', proprietes: {} },
        { composant: 'Bouton', dans: 'Conteneur' },
        { composant: 'Titre', auPlus: 0 },
        { requeteVers: 'worldbank' },
        { api: 'meteo-actuelle' },
      ]),
    ).toEqual([
      'racine.enfants[0].enfants[0] (Titre) : couleur = "danger", attendu couleur:vert',
      'racine.enfants[9] : nœud absent',
      'Bouton dans Conteneur : 0 trouvé(s), attendu ≥ 1',
      'Titre : 1 trouvé(s), attendu 0 à 0',
      'aucune Requete vers worldbank',
      'API choisie : aucune, attendu meteo-actuelle',
    ]);
  });

  it('unParmi : une seule façon correcte suffit ; sinon, toutes les raisons', () => {
    const grand: Verification = { unParmi: [{ noeud: 'racine.enfants[0].enfants[0]', proprietes: { taille: 'grand' } }, { composant: 'Titre', proprietes: { tailleTexte: '~^([2-9]\\d|\\d{3})$' } }] };
    expect(verifier(d, null, [grand])).toEqual(['aucune des 2 façons : racine.enfants[0].enfants[0] (Titre) : taille = undefined, attendu grand / Titre {tailleTexte: ~^([2-9]\\d|\\d{3})$} : 0 trouvé(s), attendu ≥ 1']);
    const titreGrand = doc([{ composant: 'Titre', proprietes: { contenu: 'x', tailleTexte: 48 } }]);
    expect(verifier(titreGrand, null, [grand])).toEqual([]);
  });

  it('une Variable placée AVANT la Page ne décale pas les chemins ; « A|B » accepte l’un ou l’autre', () => {
    const decale = { racine: { composant: 'Application', proprietes: { nom: 'A' }, enfants: [{ composant: 'Variable', proprietes: { nom: 'v' } }, ...d.racine.enfants] } };
    expect(verifier(decale, null, [{ noeud: 'racine.enfants[0].enfants[0]', proprietes: { contenu: 'Bonjour' } }])).toEqual([]);
    expect(verifier(d, null, [{ composant: 'Bouton|Titre', auMoins: 2 }])).toEqual([]);
  });

  it('noeudAuChemin refuse un chemin mal écrit', () => {
    expect(noeudAuChemin(d.racine, 'racine.enfants[0]')?.composant).toBe('Page');
    expect(noeudAuChemin(d.racine, 'racine/0')).toBeNull();
  });
});

describe('eval/cas.json', () => {
  const fichier = schemaFichierCas.parse(JSON.parse(readFileSync(new URL('../eval/cas.json', import.meta.url), 'utf8')));
  const catalogue = new Catalogue(composantsDeBase);

  it('30 cas, 10 par niveau, identifiants uniques', () => {
    expect(fichier.cas).toHaveLength(30);
    for (const niveau of ['facile', 'moyen', 'difficile']) expect(fichier.cas.filter((c) => c.niveau === niveau)).toHaveLength(10);
    expect(new Set(fichier.cas.map((c) => c.id)).size).toBe(30);
  });

  it('chaque document de départ est VALIDE pour le noyau', () => {
    for (const [nom, depart] of Object.entries(fichier.departs)) expect(depuisImbrique(depart, catalogue).succes, nom).toBe(true);
  });

  it('chaque cas cite un départ existant, et sa sélection y existe', () => {
    for (const c of fichier.cas) {
      const depart = fichier.departs[c.depart] as { racine: NoeudImbrique } | undefined;
      expect(depart, `cas ${c.id}`).toBeDefined();
      if (c.selection !== null) expect(noeudAuChemin(depart!.racine, c.selection), `cas ${c.id}`).not.toBeNull();
    }
  });

  it('le départ seul ne réussit AUCUN cas (sinon le cas ne mesure rien)', () => {
    for (const c of fichier.cas) {
      const depart = fichier.departs[c.depart] as { racine: NoeudImbrique };
      expect(verifier(depart, null, c.verifications).length, `cas ${c.id}`).toBeGreaterThan(0);
    }
  });
});

describe('tableauResultats', () => {
  const l = (configuration: string, niveau: 'facile' | 'moyen' | 'difficile', valide: boolean, reussi: boolean, dureeMs: number) =>
    ({ configuration, niveau, valide, reussi, tours: 1, reparations: 0, dureeMs, jetonsEntree: 5000, jetonsSortie: 200 });

  it('médiane, pourcentages, une rangée par niveau puis « tous »', () => {
    expect(mediane([3, 1, 2])).toBe(2);
    expect(mediane([4, 1, 2, 3])).toBe(2.5);
    const t = tableauResultats([l('complet', 'facile', true, true, 10_000), l('complet', 'facile', true, false, 20_000), l('complet', 'difficile', false, false, 60_000)]);
    expect(t).toContain('| complet | facile | 2 | 100 % | 50 % | 1.00 | 0.00 | 15 s | 5000 | 200 |');
    expect(t).toContain('| complet | difficile | 1 | 0 % | 0 % |');
    expect(t).toContain('| complet | tous | 3 | 67 % | 33 % |');
    expect(t).not.toContain('| moyen |');
  });
});
