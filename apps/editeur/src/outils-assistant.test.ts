import { describe, expect, it, vi } from 'vitest';
import { depuisImbrique, versImbrique } from '@plateforme/format-imbrique';
import type { DocumentImbrique } from '@plateforme/format-imbrique';
import { Catalogue, composantsDeBase } from '@plateforme/noyau';
import type { DocumentPivot } from '@plateforme/noyau';
import { cheminDuNoeud, demanderAssistant, documentPourLeModele, masquerImages, noeudAuChemin, restaurerImages } from './outils-assistant';
import { documentExemple } from './outils-editeur';

const catalogue = new Catalogue(composantsDeBase);
const doc = documentExemple as DocumentPivot;

describe('cheminDuNoeud / noeudAuChemin', () => {
  it('le chemin lisible du format imbriqué, et le retour', () => {
    expect(cheminDuNoeud(doc, 'racine')).toBe('racine');
    expect(cheminDuNoeud(doc, 't1')).toBe('racine.enfants[0]');
    expect(cheminDuNoeud(doc, 'b2')).toBe('racine.enfants[1].enfants[1]');
    expect(cheminDuNoeud(doc, 'absent')).toBeNull();
    expect(noeudAuChemin(doc, 'racine.enfants[1].enfants[1]')).toBe('b2');
    expect(noeudAuChemin(doc, 'racine.enfants[9]')).toBeNull();
    expect(noeudAuChemin(doc, 'pas un chemin')).toBeNull();
  });

  it('pour chaque nœud, aller-retour exact', () => {
    for (const id of Object.keys(doc.noeuds)) expect(noeudAuChemin(doc, cheminDuNoeud(doc, id) as string)).toBe(id);
  });
});

describe('documentPourLeModele', () => {
  it('sans identifiants, SAUF ceux des Pages (versPage y renvoie) : le document reste valide', () => {
    const avecPages: DocumentPivot = {
      versionMetamodele: 3,
      racineId: 'app',
      noeuds: {
        app: { id: 'app', composant: 'Application', proprietes: { nom: 'A' }, parentId: null, enfants: ['p1', 'p2'] },
        p1: { id: 'p1', composant: 'Page', proprietes: { titre: 'Accueil', chemin: '/' }, parentId: 'app', enfants: ['b'] },
        b: { id: 'b', composant: 'Bouton', proprietes: { libelle: 'Suite', versPage: 'p2' }, parentId: 'p1', enfants: [] },
        p2: { id: 'p2', composant: 'Page', proprietes: { titre: 'Suite', chemin: '/suite' }, parentId: 'app', enfants: [] },
      },
    };
    const envoye = documentPourLeModele(avecPages);
    expect(envoye.racine.id).toBeUndefined();
    expect(envoye.racine.enfants?.map((p) => p.id)).toEqual(['p1', 'p2']);
    expect(envoye.racine.enfants?.[0]?.enfants?.[0]?.id).toBeUndefined();
    expect(depuisImbrique(envoye, catalogue).succes).toBe(true);
    // Avec ids: false partout (la première version), la référence versPage était cassée :
    expect(depuisImbrique(versImbrique(avecPages, { ids: false }), catalogue).succes).toBe(false);
  });
});

describe('masquerImages / restaurerImages', () => {
  const grande = `data:image/png;base64,${'A'.repeat(5000)}`;
  const petite = 'data:image/svg+xml,<svg/>';
  const imbrique: DocumentImbrique = {
    format: 'pivot-imbrique',
    versionMetamodele: 3,
    racine: {
      composant: 'Application',
      proprietes: { nom: 'A' },
      enfants: [
        { composant: 'Image', proprietes: { source: grande } },
        { composant: 'Image', proprietes: { source: grande } },
        { composant: 'Image', proprietes: { source: petite } },
      ],
    },
  };

  it('une grande image devient un jeton court (le même pour la même image) ; une petite reste', () => {
    const { document, images } = masquerImages(imbrique);
    const sources = document.racine.enfants?.map((e) => e.proprietes['source']);
    expect(sources).toEqual(['data:image/png;base64,IMAGE1', 'data:image/png;base64,IMAGE1', petite]);
    expect(images.get('data:image/png;base64,IMAGE1')).toBe(grande);
    expect(JSON.stringify(document).length).toBeLessThan(500);
  });

  it('le retour remet chaque image, où que le modèle ait mis le jeton', () => {
    const { document, images } = masquerImages(imbrique);
    expect(restaurerImages(document, images)).toEqual(imbrique);
  });
});

describe('demanderAssistant', () => {
  const imbriqueRendu = (texte: string) => {
    const d = versImbrique(doc, { ids: false });
    return { ...d, racine: { ...d.racine, enfants: [{ ...d.racine.enfants![0]!, proprietes: { contenu: texte, taille: 'moyen' } }, d.racine.enfants![1]!] } };
  };
  const repondre = (corps: unknown, status = 200) => vi.fn(async () => new Response(JSON.stringify(corps), { status }));

  it('envoie le document sans identifiants (pas de Page ici) et le chemin de la sélection', async () => {
    const recuperer = repondre({ succes: true, document: imbriqueRendu('Salut'), resume: 'ok', tours: 1, dureeMs: 1200, reparations: [{}], avertissements: [] });
    const r = await demanderAssistant('Change le texte', doc, 't1', catalogue, recuperer, 'http://ia');
    const [adresse, options] = recuperer.mock.calls[0] as unknown as [string, RequestInit];
    expect(adresse).toBe('http://ia/agent');
    const corps = JSON.parse(options.body as string);
    expect(corps).toMatchObject({ instruction: 'Change le texte', selection: 'racine.enfants[0]' });
    expect(JSON.stringify(corps.document)).not.toContain('"id"');
    expect(r).toMatchObject({ succes: true, resume: 'ok', tours: 1, reparations: 1 });
    if (r.succes) {
      // le document REVALIDÉ par l'éditeur, et la sélection retrouvée au même chemin
      expect(r.selection).not.toBeNull();
      expect(r.document.noeuds[r.selection!]?.proprietes['contenu']).toBe('Salut');
    }
  });

  it('un document invalide venu du réseau est refusé par l’éditeur', async () => {
    const r = await demanderAssistant('x', doc, null, catalogue, repondre({ succes: true, document: { format: 'pivot-imbrique', versionMetamodele: 3, racine: { composant: 'Inconnu', proprietes: {} } } }));
    expect(r.succes).toBe(false);
    if (!r.succes) expect(r.erreurs[0]).toMatch(/^Document refusé par l'éditeur/);
  });

  it('un échec de l’agent : ses erreurs ; un 503 : le message du service', async () => {
    expect(await demanderAssistant('x', doc, null, catalogue, repondre({ succes: false, erreurs: ['3 tours sans document valide'] }))).toEqual({
      succes: false,
      erreurs: ['3 tours sans document valide'],
    });
    expect(await demanderAssistant('x', doc, null, catalogue, repondre({ succes: false, erreurs: ['Le modèle ne répond pas'] }, 503))).toEqual({
      succes: false,
      erreurs: ['Le modèle ne répond pas'],
    });
  });

  it('service éteint, réponse illisible, arrêt : un message, jamais une exception', async () => {
    const eteint = await demanderAssistant('x', doc, null, catalogue, async () => Promise.reject(new TypeError('Failed to fetch')));
    expect(eteint.succes === false && eteint.erreurs[0]).toMatch(/injoignable/);
    const illisible = await demanderAssistant('x', doc, null, catalogue, async () => new Response('<html>', { status: 502 }));
    expect(illisible.succes === false && illisible.erreurs[0]).toMatch(/illisible.*502/);
    const arret = await demanderAssistant('x', doc, null, catalogue, async () => Promise.reject(new DOMException('stop', 'AbortError')));
    expect(arret).toEqual({ succes: false, erreurs: ['Demande arrêtée.'] });
  });
});
