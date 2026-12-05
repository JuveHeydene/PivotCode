// Phase 24, étape 4 : construire une application de plusieurs pages depuis le panneau
// « Conversation ». Le service IA est une doublure ; le noyau est le vrai.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Catalogue, EditeurApplicatif, composantsDeBase } from '@plateforme/noyau';
import type { DepotDocument, DocumentPivot } from '@plateforme/noyau';
import { Editeur } from './Editeur';
import type { Recuperer } from './outils-assistant';
import { documentExemple } from './outils-editeur';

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

let n = 0;
function monter(recupererIa: Recuperer) {
  const service = new EditeurApplicatif(new Catalogue(composantsDeBase), { nouveau: () => `n${++n}` }, new DepotMemoire(JSON.parse(JSON.stringify(documentExemple))));
  render(<Editeur service={service} recupererIa={recupererIa} serviceIa="http://ia" />);
  return { service, utilisateur: userEvent.setup() };
}
const panneau = () => within(document.querySelector('.panneau-conversation') as HTMLElement);
const json = (corps: unknown, status = 200) => new Response(JSON.stringify(corps), { status });
const page = (titre: string, chemin: string, id: string, texte: string) => ({ id, composant: 'Page', proprietes: { titre, chemin }, enfants: [{ composant: 'Titre', proprietes: { contenu: texte, niveau: '1', x: 0, y: 0 } }] });
const APPLICATION = {
  format: 'pivot-imbrique',
  versionMetamodele: 3,
  racine: { composant: 'Application', proprietes: { nom: 'Wax Awa' }, enfants: [page('Accueil', '/', 'p1', 'Bienvenue'), page('Catalogue', '/catalogue', 'page-catalogue', 'Nos pagnes'), page('Contact', '/contact', 'page-contact', 'Écrivez-nous')] },
};
const plan = { succes: true, fil: 'fil-1', reponse: 'Je propose 3 pages : Accueil, Catalogue, Contact. Je les construis ?', document: null, modifie: false, actions: [{ outil: 'proposer_plan', succes: true, resume: 'plan de 3 page(s) : Accueil, Catalogue, Contact.' }], dureeMs: 20_000 };
const construit = { succes: true, fil: 'fil-1', reponse: 'Les 3 pages sont construites.', document: APPLICATION, modifie: true, actions: [{ outil: 'construire_application', succes: true, resume: '3 page(s) construite(s) sur 3.' }], dureeMs: 400_000 };

describe('Construire une application de plusieurs pages', () => {
  it('le plan, puis la construction : la progression s’affiche pendant l’attente ; les 3 pages arrivent en UNE commande', async () => {
    let livrer: (r: Response) => void = () => {};
    const recupererIa = vi.fn<Recuperer>(async (adresse, options) => {
      const a = String(adresse);
      if (a.endsWith('/progression')) return json({ succes: true, progression: { page: 2, total: 3, titre: 'Catalogue', faites: 1 } });
      const corps = JSON.parse(String(options?.body)) as { fil?: string };
      if (corps.fil === undefined) return json(plan);
      return new Promise<Response>((ok) => {
        livrer = ok;
      });
    });
    const { service, utilisateur } = monter(recupererIa);
    const avant = service.lireDocument();
    await utilisateur.type(panneau().getByLabelText('Message à l’assistant'), 'Propose les pages.');
    await utilisateur.click(panneau().getByRole('button', { name: 'Envoyer' }));
    const fil = await panneau().findByRole('list', { name: 'Messages de la conversation' });
    expect(await within(fil).findByText('✓ Plan : plan de 3 page(s) : Accueil, Catalogue, Contact.')).toBeTruthy();

    await utilisateur.type(panneau().getByLabelText('Message à l’assistant'), 'Oui, construis.');
    await utilisateur.click(panneau().getByRole('button', { name: 'Envoyer' }));
    // Toutes les 3 s, l'éditeur demande où en est la construction.
    expect(await panneau().findByText(/construction : page 2 sur 3 \(« Catalogue »\)/, {}, { timeout: 5000 })).toBeTruthy();
    expect(recupererIa.mock.calls.some(([a]) => String(a) === 'http://ia/conversations/fil-1/progression')).toBe(true);

    await act(async () => livrer(json(construit)));
    expect(await within(fil).findByText('✓ Construction : 3 page(s) construite(s) sur 3.')).toBeTruthy();
    expect(panneau().queryByText(/construction : page/)).toBeNull();
    const pages = Object.values(service.lireDocument().noeuds).filter((x) => x.composant === 'Page');
    expect(pages.map((p) => p.proprietes['titre'])).toEqual(['Accueil', 'Catalogue', 'Contact']);
    // Une seule commande : un Ctrl+Z rend l'application d'avant.
    act(() => service.annuler());
    expect(service.lireDocument()).toEqual(avant);
  }, 15_000);
});
