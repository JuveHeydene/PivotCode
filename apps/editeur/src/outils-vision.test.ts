import { describe, expect, it, vi } from 'vitest';
import { versImbrique } from '@plateforme/format-imbrique';
import type { DocumentImbrique, NoeudImbrique } from '@plateforme/format-imbrique';
import { Catalogue, composantsDeBase } from '@plateforme/noyau';
import { documentSite } from '@plateforme/rendu-web';
import type { DocumentPivot } from '@plateforme/noyau';
import type { Recuperer } from './outils-assistant';
import { documentExemple, documentVide, indexerCatalogue } from './outils-editeur';
import { cheminDepuisTitre, demanderVision, dimensionsVision, integrerReproduction } from './outils-vision';

const catalogue = new Catalogue(composantsDeBase);
const n = (composant: string, proprietes: NoeudImbrique['proprietes'], enfants?: NoeudImbrique[]): NoeudImbrique => ({ composant, proprietes, ...(enfants === undefined ? {} : { enfants }) });

/** Ce que renvoie /vision : une Application d'une Page, sans identifiants. */
const reproduit: DocumentImbrique = {
  format: 'pivot-imbrique',
  versionMetamodele: 3,
  racine: n('Application', { nom: 'Formules', couleurPrimaire: '#ff0000' }, [
    n('Page', { titre: 'Nos formules', chemin: '/' }, [n('Conteneur', { direction: 'colonne', x: 0, y: 0 }, [n('Titre', { contenu: 'Nos formules', niveau: '2' }), n('Bouton', { libelle: 'Choisir' })])]),
  ]),
};

const pages = (d: DocumentPivot) => Object.values(d.noeuds).filter((x) => x.composant === 'Page');

describe('dimensionsVision / cheminDepuisTitre', () => {
  it('le côté le plus long ramené à 1 024 px, jamais agrandi', () => {
    expect(dimensionsVision(2048, 1024)).toEqual({ largeur: 1024, hauteur: 512 });
    expect(dimensionsVision(900, 3000)).toEqual({ largeur: 307, hauteur: 1024 });
    expect(dimensionsVision(800, 600)).toEqual({ largeur: 800, hauteur: 600 });
  });

  it('un chemin lisible, sans accents', () => {
    expect(cheminDepuisTitre('Nos formules')).toBe('/nos-formules');
    expect(cheminDepuisTitre('Réservez — dès maintenant !')).toBe('/reservez-des-maintenant');
    expect(cheminDepuisTitre('***')).toBe('/page');
  });
});

describe('integrerReproduction', () => {
  it('une application de plusieurs pages : la page est AJOUTÉE (chemin unique), rien n’est écrasé ; le thème courant est gardé', () => {
    const r = integrerReproduction(documentSite, reproduit, catalogue);
    if (!r.succes) throw new Error(r.erreurs.join());
    expect(r.mode).toBe('ajout');
    expect(pages(r.document)).toHaveLength(pages(documentSite).length + 1);
    expect(r.document.noeuds[r.pageId]?.proprietes).toMatchObject({ titre: 'Nos formules', chemin: '/nos-formules' });
    for (const p of pages(documentSite)) expect(r.document.noeuds[p.id]).toEqual(p); // les pages existantes, intactes
    expect(r.document.noeuds[r.document.racineId]?.proprietes).toEqual(documentSite.noeuds[documentSite.racineId]?.proprietes);
  });

  it('deux fois la même image : « /nos-formules » puis « /nos-formules-2 »', () => {
    const une = integrerReproduction(documentSite, reproduit, catalogue);
    if (!une.succes) throw new Error();
    const deux = integrerReproduction(une.document, reproduit, catalogue);
    if (!deux.succes) throw new Error();
    expect(deux.document.noeuds[deux.pageId]?.proprietes['chemin']).toBe('/nos-formules-2');
  });

  it('« Nouveau document » (une seule page, vide) : la page vide est REMPLACÉE, son identifiant et « / » gardés', () => {
    const vide = documentVide(indexerCatalogue(catalogue.lister()), 'app', 'accueil');
    const r = integrerReproduction(vide, reproduit, catalogue);
    if (!r.succes) throw new Error(r.erreurs.join());
    expect(r.mode).toBe('remplacement');
    expect(r.pageId).toBe('accueil');
    expect(pages(r.document)).toHaveLength(1);
    expect(r.document.noeuds['accueil']?.proprietes).toMatchObject({ titre: 'Nos formules', chemin: '/' });
    expect(r.document.noeuds['accueil']?.enfants).toHaveLength(1);
  });

  it('un document sans Application (racine Conteneur) : le document reproduit le remplace', () => {
    const r = integrerReproduction(documentExemple, reproduit, catalogue);
    if (!r.succes) throw new Error(r.erreurs.join());
    expect(r.mode).toBe('remplacement');
    expect(r.document.noeuds[r.document.racineId]?.composant).toBe('Application');
    expect(r.document.noeuds[r.pageId]?.composant).toBe('Page');
  });

  it('des identifiants écrits par le modèle ne heurtent pas ceux du document', () => {
    const avecIds = versImbrique(documentSite); // les MÊMES identifiants que le document courant
    const page = avecIds.racine.enfants?.find((e) => e.composant === 'Page') as NoeudImbrique;
    const r = integrerReproduction(documentSite, { ...reproduit, racine: n('Application', { nom: 'X' }, [page]) }, catalogue);
    expect(r.succes).toBe(true);
  });

  it('sans page dans la reproduction : un message, pas d’exception', () => {
    const r = integrerReproduction(documentSite, { ...reproduit, racine: n('Conteneur', {}) }, catalogue);
    expect(r).toEqual({ succes: false, erreurs: ['Le document reproduit ne contient pas de page.'] });
  });
});

describe('demanderVision', () => {
  const repondre = (corps: unknown, statut = 200) => vi.fn<Recuperer>(async () => new Response(JSON.stringify(corps), { status: statut }));

  it('envoie l’image et la précision à /vision ; le document est revérifié', async () => {
    const recuperer = repondre({ succes: true, document: reproduit, resume: 'Une grille.', tours: 1, dureeMs: 63_000, reparations: [{}, {}], imagesRemplacees: 0 });
    const r = await demanderVision('data:image/png;base64,AAAA', '  une page de prix ', catalogue, recuperer, 'http://ia');
    expect(r).toMatchObject({ succes: true, resume: 'Une grille.', tours: 1, reparations: 2 });
    expect(recuperer.mock.calls[0]?.[0]).toBe('http://ia/vision');
    expect(JSON.parse(String(recuperer.mock.calls[0]?.[1]?.body))).toEqual({ image: 'data:image/png;base64,AAAA', consigne: 'une page de prix' });
  });

  it('sans précision, pas de champ « consigne »', async () => {
    const recuperer = repondre({ succes: true, document: reproduit });
    await demanderVision('x', '', catalogue, recuperer, 'http://ia');
    expect(JSON.parse(String(recuperer.mock.calls[0]?.[1]?.body))).toEqual({ image: 'x' });
  });

  it('échec du service, document invalide, service injoignable : des messages', async () => {
    expect(await demanderVision('x', '', catalogue, repondre({ succes: false, erreurs: ['image trop grande'] }, 400), 'http://ia')).toEqual({ succes: false, erreurs: ['image trop grande'] });
    const invalide = await demanderVision('x', '', catalogue, repondre({ succes: true, document: { ...reproduit, racine: n('Fusee', {}) } }), 'http://ia');
    expect(invalide.succes ? [] : invalide.erreurs[0]).toMatch(/^Document refusé par l'éditeur/);
    const panne = await demanderVision('x', '', catalogue, vi.fn<Recuperer>(async () => Promise.reject(new TypeError('Failed to fetch'))), 'http://ia');
    expect(panne.succes ? [] : panne.erreurs[0]).toMatch(/injoignable \(http:\/\/ia\)/);
  });
});
