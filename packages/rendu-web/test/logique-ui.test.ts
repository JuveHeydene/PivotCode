// Phase 19 : affichage conditionnel, champs reliés, modale, onglets, dans la représentation intermédiaire.
import { describe, expect, it } from 'vitest';
import { Catalogue, composantsDeBase } from '@plateforme/noyau';
import type { Noeud, NoeudId, ValeurPropriete } from '@plateforme/noyau';
import { arbreWebPage, documentSite } from '../src';
import { decrireNoeud } from '../src/regles';
import type { ElementWeb, NoeudWeb } from '../src';

const catalogue = new Catalogue(composantsDeBase);
const decrire = (composant: string, proprietes: Record<string, ValeurPropriete> = {}, parent?: string): ElementWeb =>
  decrireNoeud({ id: 'n' as NoeudId, composant, proprietes, parentId: null, enfants: [] } as Noeud, catalogue, parent)!;
const trouver = (n: NoeudWeb, id: string): NoeudWeb | undefined => (n.id === id ? n : n.enfants.map((e) => trouver(e, id)).find((x) => x !== undefined));

describe('phase 19 : la logique dans l’interface', () => {
  it('« visible si » : commun, recopié dans l’élément ; vide = aucune condition', () => {
    expect(decrire('Bouton', { visibleSi: 'visites >= 3' }).visibleSi).toBe('visites >= 3');
    expect(decrire('Bouton').visibleSi).toBeUndefined();
  });

  it('un champ relié : la liaison est sur le CONTRÔLE, sans valeur de départ', () => {
    const champ = decrire('ChampTexte', { libelle: 'Nom', lieA: 'prenom', valeur: 'ignorée' });
    const input = champ.interne?.find((e) => e.balise === 'input');
    expect(input?.champLie).toEqual({ variable: 'prenom', sorte: 'texte' });
    expect(input?.attributs?.['value']).toBeUndefined();
    expect(decrire('ChampTexte', { lieA: 'age', genre: 'nombre' }).interne?.find((e) => e.balise === 'input')?.champLie?.sorte).toBe('nombre');
    const radios = decrire('GroupeRadio', { options: 'A\nB', lieA: 'choix' }).interne?.slice(1).map((l) => l.interne?.[0]?.champLie);
    expect(radios).toEqual([{ variable: 'choix', sorte: 'radio', valeur: 'A' }, { variable: 'choix', sorte: 'radio', valeur: 'B' }]);
  });

  it('la modale : fixe, centrée, visible quand sa variable est vraie, « ✕ » la remet à faux ; pas placée par la page', () => {
    const m = decrire('Modale', { titre: 'Bonjour', ouverture: 'rdv', x: 40, y: 40 } as Record<string, ValeurPropriete>, 'Page');
    expect(m.visibleSi).toBe('rdv');
    expect(m.style).toMatchObject({ position: 'fixed', top: '50%', left: '50%' });
    expect(m.style['left']).toBe('50%'); // et non 40px : un élément fixe n'est pas placé par son parent
    const fermer = m.interne?.[0]?.interne?.[1];
    expect(fermer?.actions).toEqual([{ type: 'definir', variable: 'rdv', expression: 'faux' }]);
    // Une condition commune s'AJOUTE à celle de la modale.
    expect(decrire('Modale', { ouverture: 'rdv', visibleSi: 'visites > 0' }).visibleSi).toBe('(rdv) && (visites > 0)');
  });

  it('les onglets : un clic change la variable, l’onglet actif a son style, chaque enfant n’est visible que sur son onglet', () => {
    const page = arbreWebPage(documentSite, catalogue, 'p-accueil' as NoeudId, { inconnu: 'erreur' });
    const onglets = trouver(page, 'a-onglets')!;
    const boutons = onglets.interne?.[0]?.interne ?? [];
    expect(boutons.map((b) => b.actions?.[0])).toEqual([
      { type: 'definir', variable: 'onglet', expression: '"Couture"' },
      { type: 'definir', variable: 'onglet', expression: '"Retouches"' },
    ]);
    expect(boutons[1]?.styleSi?.[0]?.condition).toBe('onglet == "Retouches"');
    expect(onglets.enfants.map((e) => e.visibleSi)).toEqual(['onglet == "Couture"', 'onglet == "Retouches"']);
  });
});

describe('phase 20 : répétitions', () => {
  it('« répéter pour » d’un conteneur ; un tableau avec des données : une ligne modèle, cellules liées, rayures par l’index', () => {
    expect(decrire('Conteneur', { repeterPour: 'clients' }).repeter).toBe('clients');
    expect(decrire('Conteneur').repeter).toBeUndefined();
    const t = decrire('Tableau', { entetes: 'nom;prix', lignes: '', donnees: 'tarifs' });
    const corps = t.interne?.[1];
    expect(corps?.repeter).toBe('tarifs');
    expect(corps?.interne?.[0]?.interne?.map((td) => td.texteLie)).toEqual([[{ expression: 'element["nom"]' }], [{ expression: 'element["prix"]' }]]);
    expect(corps?.interne?.[0]?.styleSi?.[0]?.condition).toBe('index % 2 == 1');
  });
});

