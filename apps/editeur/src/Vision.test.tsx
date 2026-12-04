// Phase 23 (étape 3) : « Depuis une image… » branché sur le VRAI noyau, avec une doublure du
// service IA et de la préparation de l'image (pas de <canvas> ni de modèle pendant les tests).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Catalogue, EditeurApplicatif, composantsDeBase } from '@plateforme/noyau';
import type { DepotDocument, DocumentPivot } from '@plateforme/noyau';
import { documentSite } from '@plateforme/rendu-web';
import { Editeur } from './Editeur';
import type { Recuperer } from './outils-assistant';

afterEach(cleanup);

class DepotMemoire implements DepotDocument {
  contenu: unknown;
  constructor(contenu: unknown) {
    this.contenu = contenu;
  }
  charger() {
    return this.contenu;
  }
  enregistrer(document: DocumentPivot) {
    this.contenu = JSON.parse(JSON.stringify(document));
  }
}

const reponse = {
  succes: true,
  resume: 'Une page de connexion.',
  tours: 1,
  dureeMs: 52_000,
  reparations: [],
  imagesRemplacees: 0,
  document: {
    format: 'pivot-imbrique',
    versionMetamodele: 3,
    racine: {
      composant: 'Application',
      proprietes: { nom: 'Connexion' },
      enfants: [
        {
          composant: 'Page',
          proprietes: { titre: 'Connexion', chemin: '/' },
          enfants: [{ composant: 'Conteneur', proprietes: { direction: 'colonne', x: 0, y: 0 }, enfants: [{ composant: 'Titre', proprietes: { contenu: 'Bon retour !', niveau: '2' } }] }],
        },
      ],
    },
  },
};

let n = 0;
function monter(recupererIa: Recuperer) {
  const service = new EditeurApplicatif(new Catalogue(composantsDeBase), { nouveau: () => `n${++n}` }, new DepotMemoire(JSON.parse(JSON.stringify(documentSite))));
  const preparer = vi.fn(async (f: File) => ({ image: `data:image/png;base64,${f.name}`, largeur: 480, hauteur: 300 }));
  render(<Editeur service={service} recupererIa={recupererIa} serviceIa="http://ia" preparerImageVision={preparer} />);
  return { service, preparer, utilisateur: userEvent.setup() };
}

const panneau = () => within(document.querySelector('.vision') as HTMLElement);
const capture = () => new File(['png'], 'connexion.png', { type: 'image/png' });
const pages = (d: DocumentPivot) => Object.values(d.noeuds).filter((x) => x.composant === 'Page');

describe('Depuis une image…', () => {
  it('l’image part à /vision ; la page reproduite est AJOUTÉE, affichée, et Ctrl+Z la retire', async () => {
    const recupererIa = vi.fn<Recuperer>(async () => new Response(JSON.stringify(reponse)));
    const { service, preparer, utilisateur } = monter(recupererIa);
    const avant = pages(service.lireDocument()).length;
    await utilisateur.type(panneau().getByLabelText('Précision pour l’image'), 'une page de connexion');
    await utilisateur.upload(panneau().getByLabelText('Capture à reproduire'), capture());

    expect(await panneau().findByText(/Page « Connexion » ajoutée\. Une page de connexion\./)).toBeTruthy();
    expect(panneau().getByText(/1 tour, 52 s\. Ctrl\+Z pour tout défaire\./)).toBeTruthy();
    expect(preparer).toHaveBeenCalledTimes(1);
    expect(recupererIa.mock.calls[0]?.[0]).toBe('http://ia/vision');
    expect(JSON.parse(String(recupererIa.mock.calls[0]?.[1]?.body))).toEqual({ image: 'data:image/png;base64,connexion.png', consigne: 'une page de connexion' });

    const apres = service.lireDocument();
    expect(pages(apres)).toHaveLength(avant + 1);
    expect(pages(apres).find((p) => p.proprietes['titre'] === 'Connexion')?.proprietes['chemin']).toBe('/connexion');
    // la page ajoutée est celle qu'on voit (le canevas l'affiche)
    expect(within(document.querySelector('.canevas') as HTMLElement).getByText('Bon retour !')).toBeTruthy();

    service.annuler();
    expect(pages(service.lireDocument())).toHaveLength(avant);
  });

  it('pendant l’attente, l’auteur continue : son travail est GARDÉ, la page est ajoutée à côté', async () => {
    let repondre: (r: Response) => void = () => undefined;
    const recupererIa = vi.fn<Recuperer>(() => new Promise<Response>((ok) => (repondre = ok)));
    const { service, utilisateur } = monter(recupererIa);
    await utilisateur.upload(panneau().getByLabelText('Capture à reproduire'), capture());
    expect(panneau().getByRole('status').textContent).toMatch(/Reproduction de « connexion\.png »… 0 s/);
    expect((panneau().getByRole('button', { name: 'Depuis une image…' }) as HTMLButtonElement).disabled).toBe(true);

    // un changement PENDANT l'attente
    const racine = service.lireDocument().racineId;
    expect(service.executer({ type: 'modifier-propriete', id: racine, nom: 'nom', valeur: 'Mon site' }).succes).toBe(true);
    repondre(new Response(JSON.stringify(reponse)));

    expect(await panneau().findByText(/Page « Connexion » ajoutée/)).toBeTruthy();
    expect(service.lireDocument().noeuds[racine]?.proprietes['nom']).toBe('Mon site');
  });

  it('« Arrêter » abandonne la demande ; une panne devient un message', async () => {
    const recupererIa = vi.fn<Recuperer>(
      (_a, options) => new Promise((_ok, echec) => options?.signal?.addEventListener('abort', () => echec(new DOMException('stop', 'AbortError')))),
    );
    const { service, utilisateur } = monter(recupererIa);
    const avant = service.lireDocument();
    await utilisateur.upload(panneau().getByLabelText('Capture à reproduire'), capture());
    await utilisateur.click(panneau().getByRole('button', { name: 'Arrêter' }));
    expect(panneau().getByRole('alert').textContent).toMatch(/Demande arrêtée/);
    expect(service.lireDocument()).toEqual(avant);
  });

  it('une image refusée par la préparation : le message, aucun appel au service', async () => {
    const recupererIa = vi.fn<Recuperer>();
    const service = new EditeurApplicatif(new Catalogue(composantsDeBase), { nouveau: () => `m${++n}` }, new DepotMemoire(JSON.parse(JSON.stringify(documentSite))));
    render(<Editeur service={service} recupererIa={recupererIa} serviceIa="http://ia" preparerImageVision={async () => ({ erreur: '« x.png » est trop petite (8 × 8 px) pour être lue.' })} />);
    await userEvent.setup().upload(panneau().getByLabelText('Capture à reproduire'), capture());
    expect((await panneau().findByRole('alert')).textContent).toMatch(/trop petite/);
    expect(recupererIa).not.toHaveBeenCalled();
  });
});
