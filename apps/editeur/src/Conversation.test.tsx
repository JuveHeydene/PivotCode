// Phase 24, étape 2 : le panneau « Conversation », branché sur le VRAI noyau, avec une doublure
// du service IA (aucun modèle ne tourne pendant les tests).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { versImbrique } from '@plateforme/format-imbrique';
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
function monter(recupererIa: Recuperer, application?: string) {
  const service = new EditeurApplicatif(new Catalogue(composantsDeBase), { nouveau: () => `n${++n}` }, new DepotMemoire(JSON.parse(JSON.stringify(documentExemple))));
  render(<Editeur service={service} recupererIa={recupererIa} serviceIa="http://ia" {...(application === undefined ? {} : { application })} />);
  return { service, utilisateur: userEvent.setup() };
}
const panneau = () => within(document.querySelector('.panneau-conversation') as HTMLElement);
const json = (corps: unknown, status = 200) => new Response(JSON.stringify(corps), { status });
const contenus = (d: DocumentPivot) => Object.values(d.noeuds).map((x) => x.proprietes['contenu']);

/** La réponse de POST /conversation : le document de départ, avec le premier texte changé. */
function reponseConversation(texte: string, fil = 'fil-1') {
  const d = versImbrique(documentExemple as DocumentPivot, { ids: false });
  const enfants = d.racine.enfants!;
  const document = { ...d, racine: { ...d.racine, enfants: [{ ...enfants[0]!, proprietes: { contenu: texte, taille: 'moyen' } }, enfants[1]!] } };
  return { succes: true, fil, reponse: `C’est fait : le texte dit « ${texte} ».`, document, modifie: true, actions: [{ outil: 'modifier_document', succes: true, resume: `Texte changé en « ${texte} ».` }], dureeMs: 42_000 };
}
const corpsEnvoye = (appel: Parameters<Recuperer> | undefined) => JSON.parse(String(appel?.[1]?.body)) as Record<string, unknown>;

describe('Panneau Conversation (hors plateforme)', () => {
  it('par défaut ; le service n’est PAS appelé au chargement de l’éditeur', () => {
    const recupererIa = vi.fn<Recuperer>();
    monter(recupererIa);
    expect(panneau().getByLabelText('Message à l’assistant')).toBeTruthy();
    expect(recupererIa).not.toHaveBeenCalled();
  });

  it('un message : le fil s’affiche (toi, l’assistant, ce qui a été fait) ; le document change en UNE commande (Ctrl+Z) ; le 2e message garde le fil', async () => {
    const recupererIa = vi.fn<Recuperer>(async () => json(reponseConversation('Bonjour')));
    const { service, utilisateur } = monter(recupererIa);
    await utilisateur.type(panneau().getByLabelText('Message à l’assistant'), 'Écris Bonjour');
    await utilisateur.click(panneau().getByRole('button', { name: 'Envoyer' }));

    const fil = await panneau().findByRole('list', { name: 'Messages de la conversation' });
    expect(within(fil).getByText('Écris Bonjour')).toBeTruthy();
    expect(within(fil).getByText('C’est fait : le texte dit « Bonjour ».')).toBeTruthy();
    expect(within(fil).getByText('✓ Modification : Texte changé en « Bonjour ».')).toBeTruthy();
    expect(contenus(service.lireDocument())).toContain('Bonjour');
    expect(recupererIa.mock.calls[0]![0]).toBe('http://ia/conversation');
    expect(corpsEnvoye(recupererIa.mock.calls[0])).not.toHaveProperty('fil');
    // Le document part SANS identifiants (sauf ceux des pages), comme pour /agent.
    expect(JSON.stringify(corpsEnvoye(recupererIa.mock.calls[0])['document'])).not.toContain('"id":"t1"');

    await utilisateur.type(panneau().getByLabelText('Message à l’assistant'), 'Encore');
    await utilisateur.click(panneau().getByRole('button', { name: 'Envoyer' }));
    await within(fil).findByText('Encore');
    expect(corpsEnvoye(recupererIa.mock.calls[1])).toMatchObject({ fil: 'fil-1', message: 'Encore' });

    act(() => service.annuler());
    act(() => service.annuler());
    expect(contenus(service.lireDocument())).toContain('Bienvenue');
  });

  it('une réponse sans modification (une question) : le document ne bouge pas, aucune commande', async () => {
    const recupererIa = vi.fn<Recuperer>(async () => json({ ...reponseConversation('x'), reponse: 'Quelle couleur veux-tu ?', modifie: false, actions: [] }));
    const { service, utilisateur } = monter(recupererIa);
    const avant = service.lireDocument();
    await utilisateur.type(panneau().getByLabelText('Message à l’assistant'), 'Change la couleur');
    await utilisateur.click(panneau().getByRole('button', { name: 'Envoyer' }));
    expect(await panneau().findByText('Quelle couleur veux-tu ?')).toBeTruthy();
    expect(service.lireDocument()).toBe(avant);
  });

  it('échec du service : le message revient dans la zone de saisie, l’erreur est affichée, rien ne change', async () => {
    const { service, utilisateur } = monter(async () => json({ succes: false, erreurs: ['Le modèle ne répond pas : délai dépassé'] }, 503));
    const avant = service.lireDocument();
    await utilisateur.type(panneau().getByLabelText('Message à l’assistant'), 'Ajoute un bouton');
    await utilisateur.click(panneau().getByRole('button', { name: 'Envoyer' }));
    expect((await panneau().findByRole('alert')).textContent).toContain('Le modèle ne répond pas : délai dépassé');
    expect((panneau().getByLabelText('Message à l’assistant') as HTMLTextAreaElement).value).toBe('Ajoute un bouton');
    expect(panneau().queryByRole('list', { name: 'Messages de la conversation' })).toBeNull();
    expect(service.lireDocument()).toBe(avant);
  });

  it('session expirée (401) : le dire clairement', async () => {
    const { utilisateur } = monter(async () => json({ succes: false, erreurs: ['Non connecté.'] }, 401));
    await utilisateur.type(panneau().getByLabelText('Message à l’assistant'), 'x');
    await utilisateur.click(panneau().getByRole('button', { name: 'Envoyer' }));
    expect((await panneau().findByRole('alert')).textContent).toContain('Session expirée');
  });

  it('pendant l’attente : chronomètre, champ désactivé ; « Arrêter » coupe la requête (le service s’arrête aussi) et rend le message', async () => {
    let signal: AbortSignal | undefined;
    const recupererIa = vi.fn<Recuperer>(
      (_a, options) =>
        new Promise((_ok, echec) => {
          signal = options?.signal ?? undefined;
          signal?.addEventListener('abort', () => echec(new DOMException('stop', 'AbortError')));
        }),
    );
    const { utilisateur } = monter(recupererIa);
    await utilisateur.type(panneau().getByLabelText('Message à l’assistant'), 'Ajoute un bouton');
    await utilisateur.click(panneau().getByRole('button', { name: 'Envoyer' }));
    expect(panneau().getByRole('status').textContent).toMatch(/L’assistant travaille… 0 s/);
    expect((panneau().getByLabelText('Message à l’assistant') as HTMLTextAreaElement).disabled).toBe(true);
    await utilisateur.click(panneau().getByRole('button', { name: 'Arrêter' }));
    expect(signal?.aborted).toBe(true);
    expect(panneau().getByRole('alert').textContent).toContain('Demande arrêtée.');
    expect((panneau().getByLabelText('Message à l’assistant') as HTMLTextAreaElement).value).toBe('Ajoute un bouton');
  });

  it('l’application a changé pendant l’attente : rien n’est écrasé sans accord', async () => {
    let livrer: (r: Response) => void = () => {};
    const { service, utilisateur } = monter(vi.fn<Recuperer>(() => new Promise((ok) => (livrer = ok))));
    await utilisateur.type(panneau().getByLabelText('Message à l’assistant'), 'Écris Bonjour');
    await utilisateur.click(panneau().getByRole('button', { name: 'Envoyer' }));
    act(() => {
      service.executer({ type: 'modifier-propriete', id: 'b1', nom: 'libelle', valeur: 'OK' });
    });
    await act(async () => livrer(json(reponseConversation('Bonjour'))));
    expect((await panneau().findByRole('alert')).textContent).toContain('L’application a changé pendant que l’assistant travaillait');
    expect(service.lireDocument().noeuds['b1']?.proprietes['libelle']).toBe('OK');
    await utilisateur.click(panneau().getByRole('button', { name: 'Appliquer quand même' }));
    expect(contenus(service.lireDocument())).toContain('Bonjour');
  });

  it('un document refusé par le noyau n’est pas appliqué', async () => {
    const mauvais = { ...reponseConversation('x'), document: { format: 'pivot-imbrique', versionMetamodele: 3, racine: { composant: 'Inconnu', proprietes: {} } } };
    const { service, utilisateur } = monter(async () => json(mauvais));
    const avant = service.lireDocument();
    await utilisateur.type(panneau().getByLabelText('Message à l’assistant'), 'x');
    await utilisateur.click(panneau().getByRole('button', { name: 'Envoyer' }));
    expect((await panneau().findByRole('alert')).textContent).toMatch(/Document refusé par l'éditeur/);
    expect(service.lireDocument()).toBe(avant);
  });
});

describe('Panneau Conversation (plateforme : une application ouverte)', () => {
  /** Un faux service IA : deux fils pour l'application « app-1 ». */
  function fauxService() {
    const fils = [
      { id: 'f-vert', titre: 'Mets le bouton en vert', modifieLe: '2026-12-04T12:00:00.000Z' },
      { id: 'f-accueil', titre: 'Crée la page d’accueil', modifieLe: '2026-12-04T11:00:00.000Z' },
    ];
    return vi.fn<Recuperer>(async (adresse, options) => {
      const methode = options?.method ?? 'GET';
      if (methode === 'GET' && adresse === 'http://ia/conversations?application=app-1') return json({ succes: true, fils });
      if (methode === 'GET' && adresse === 'http://ia/conversations/f-vert')
        return json({ succes: true, fil: fils[0], messages: [{ role: 'auteur', texte: 'Mets le bouton en vert' }, { role: 'assistant', texte: 'Il est vert.', outils: [{ outil: 'modifier_document', succes: true, resume: 'Bouton en vert.' }] }] });
      if (methode === 'DELETE' && adresse === 'http://ia/conversations/f-vert') {
        fils.shift();
        return json({ succes: true });
      }
      if (methode === 'POST' && adresse === 'http://ia/conversation') return json({ ...reponseConversation('Salut', 'f-vert'), modifie: false, reponse: 'D’accord.' });
      return json({ succes: false, erreurs: [`inattendu : ${methode} ${adresse}`] }, 500);
    });
  }

  it('les fils de l’application ; en rouvrir un montre son historique ; y écrire garde le fil et l’application', async () => {
    const recupererIa = fauxService();
    const { utilisateur } = monter(recupererIa, 'app-1');
    const choix = panneau().getByLabelText('Conversation') as HTMLSelectElement;
    await within(choix).findByRole('option', { name: 'Mets le bouton en vert' });
    expect([...choix.options].map((o) => o.textContent)).toEqual(['Nouvelle conversation', 'Mets le bouton en vert', 'Crée la page d’accueil']);

    await utilisateur.selectOptions(choix, 'f-vert');
    const fil = await panneau().findByRole('list', { name: 'Messages de la conversation' });
    expect(within(fil).getByText('Il est vert.')).toBeTruthy();
    expect(within(fil).getByText('✓ Modification : Bouton en vert.')).toBeTruthy();

    await utilisateur.type(panneau().getByLabelText('Message à l’assistant'), 'Et le titre ?');
    await utilisateur.click(panneau().getByRole('button', { name: 'Envoyer' }));
    await within(fil).findByText('D’accord.');
    const post = recupererIa.mock.calls.find(([, o]) => o?.method === 'POST');
    expect(corpsEnvoye(post)).toMatchObject({ fil: 'f-vert', application: 'app-1', message: 'Et le titre ?' });
  });

  it('supprimer un fil : demande de confirmation, puis DELETE ; retour à une nouvelle conversation', async () => {
    const recupererIa = fauxService();
    const { utilisateur } = monter(recupererIa, 'app-1');
    const choix = panneau().getByLabelText('Conversation') as HTMLSelectElement;
    await within(choix).findByRole('option', { name: 'Mets le bouton en vert' });
    await utilisateur.selectOptions(choix, 'f-vert');
    await panneau().findByText('Il est vert.');
    await utilisateur.click(panneau().getByRole('button', { name: 'Supprimer' }));
    expect(panneau().getByText('Supprimer cette conversation ?')).toBeTruthy();
    await utilisateur.click(panneau().getByRole('button', { name: 'Oui, supprimer' }));
    await vi.waitFor(() => expect([...choix.options].map((o) => o.textContent)).toEqual(['Nouvelle conversation', 'Crée la page d’accueil']));
    expect(choix.value).toBe('');
    expect(recupererIa.mock.calls.some(([a, o]) => a === 'http://ia/conversations/f-vert' && o?.method === 'DELETE')).toBe(true);
  });
});
