// Phase 24, étape 3 : joindre un cahier des charges dans le panneau « Conversation ». Le service IA
// est une doublure : il « lit » le fichier et répond comme le vrai (voir apps/service-ia).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, within } from '@testing-library/react';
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
const corpsEnvoye = (appel: Parameters<Recuperer> | undefined) => JSON.parse(String(appel?.[1]?.body)) as Record<string, unknown>;
const TEXTE_LU = '# Cahier des charges\n\n## 3. Les pages demandées\n1. Accueil\n2. Catalogue';
const cahierLu = { nom: 'scan.pdf', sorte: 'pdf', pages: [{ numero: 1, lecture: 'modele', caracteres: 60, dureeMs: 68_000 }], texte: TEXTE_LU, caracteres: 1533, jetons: 511, parties: 1, avertissements: [], dureeMs: 69_000 };
const reponseQuestion = { succes: true, fil: 'fil-1', reponse: 'Il demande deux pages : Accueil et Catalogue.', document: null, modifie: false, actions: [], dureeMs: 20_000 };
const fichier = (nom = 'scan.pdf', octets: Uint8Array = new TextEncoder().encode('%PDF-1.7 contenu')) => new File([octets as BlobPart], nom, { type: 'application/pdf' });

/** Le service : /cahier rend `cahier` (ou l'échec donné), /conversation rend une réponse à une question. */
function serviceIa(cahier: unknown = { succes: true, cahier: cahierLu }, statutCahier = 200) {
  return vi.fn<Recuperer>(async (adresse) => (String(adresse).endsWith('/cahier') ? json(cahier, statutCahier) : json(reponseQuestion)));
}

describe('Joindre un cahier des charges', () => {
  it('le fichier part en base64 ; le panneau MONTRE ce qui a été lu ; il part avec le message suivant (même sans texte), puis le fil le rappelle', async () => {
    const recupererIa = serviceIa();
    const { utilisateur } = monter(recupererIa);
    await utilisateur.upload(panneau().getByLabelText('Fichier du cahier des charges'), fichier());
    const piece = await panneau().findByLabelText('Cahier des charges joint');
    expect(recupererIa.mock.calls[0]![0]).toBe('http://ia/cahier');
    expect(corpsEnvoye(recupererIa.mock.calls[0])).toEqual({ nom: 'scan.pdf', contenu: btoa('%PDF-1.7 contenu') });
    expect(piece.textContent).toMatch(/scan\.pdf — PDF, 1 page scannée \(lue par l’IA\), 1\s533 caractères/);
    expect(within(piece).getByText(/Les pages demandées/).tagName).toBe('PRE');

    // Sans texte : un message par défaut ; le cahier part avec lui.
    await utilisateur.click(panneau().getByRole('button', { name: 'Envoyer' }));
    const fil = await panneau().findByRole('list', { name: 'Messages de la conversation' });
    await within(fil).findByText('Il demande deux pages : Accueil et Catalogue.');
    expect(corpsEnvoye(recupererIa.mock.calls[1])).toMatchObject({ message: 'Lis le cahier des charges « scan.pdf » et dis-moi ce qu’il demande.', cahier: { nom: 'scan.pdf', texte: TEXTE_LU } });
    expect(within(fil).getByText('📎 scan.pdf')).toBeTruthy();
    // Il est parti : le message suivant ne le renvoie pas.
    expect(panneau().queryByLabelText('Cahier des charges joint')).toBeNull();
    await utilisateur.type(panneau().getByLabelText('Message à l’assistant'), 'Et ensuite ?');
    await utilisateur.click(panneau().getByRole('button', { name: 'Envoyer' }));
    await within(fil).findByText('Et ensuite ?');
    expect(corpsEnvoye(recupererIa.mock.calls[2])).not.toHaveProperty('cahier');
  });

  it('les avertissements du service sont montrés ; « ✕ » retire le cahier', async () => {
    const { utilisateur } = monter(serviceIa({ succes: true, cahier: { ...cahierLu, avertissements: ['Page(s) scannée(s) non lue(s) (8 au plus, environ une minute chacune) : 11.'] } }));
    await utilisateur.upload(panneau().getByLabelText('Fichier du cahier des charges'), fichier());
    expect((await panneau().findByLabelText('Cahier des charges joint')).textContent).toContain('non lue(s)');
    await utilisateur.click(panneau().getByRole('button', { name: 'Retirer le cahier des charges' }));
    expect(panneau().queryByLabelText('Cahier des charges joint')).toBeNull();
    expect((panneau().getByRole('button', { name: 'Envoyer' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('un fichier refusé par le service : sa raison est affichée, rien n’est joint', async () => {
    const { utilisateur } = monter(serviceIa({ succes: false, erreurs: ['Ce PDF est protégé par un mot de passe : enregistre-le sans protection, puis dépose-le de nouveau.'] }, 400));
    await utilisateur.upload(panneau().getByLabelText('Fichier du cahier des charges'), fichier('protege.pdf'));
    expect((await panneau().findByRole('alert')).textContent).toContain('protégé par un mot de passe');
    expect(panneau().queryByLabelText('Cahier des charges joint')).toBeNull();
  });

  it('plus de 15 Mo : refusé dans le navigateur, sans rien envoyer', async () => {
    const recupererIa = serviceIa();
    const { utilisateur } = monter(recupererIa);
    await utilisateur.upload(panneau().getByLabelText('Fichier du cahier des charges'), fichier('gros.pdf', new Uint8Array(15 * 1024 * 1024 + 1)));
    expect((await panneau().findByRole('alert')).textContent).toContain('Fichier trop lourd : 15.0 Mo');
    expect(recupererIa).not.toHaveBeenCalled();
  });

  it('pendant la lecture (un scan est long) : chronomètre ; « Arrêter » coupe la lecture', async () => {
    let signal: AbortSignal | undefined;
    const recupererIa = vi.fn<Recuperer>(
      (_a, options) =>
        new Promise((_ok, echec) => {
          signal = options?.signal ?? undefined;
          signal?.addEventListener('abort', () => echec(new DOMException('stop', 'AbortError')));
        }),
    );
    const { utilisateur } = monter(recupererIa);
    await utilisateur.upload(panneau().getByLabelText('Fichier du cahier des charges'), fichier());
    expect((await panneau().findByRole('status')).textContent).toMatch(/Lecture de « scan\.pdf »… 0 s/);
    expect((panneau().getByRole('button', { name: 'Envoyer' }) as HTMLButtonElement).disabled).toBe(true);
    await utilisateur.click(panneau().getByRole('button', { name: 'Arrêter' }));
    expect(signal?.aborted).toBe(true);
    expect(panneau().getByRole('alert').textContent).toContain('Lecture du cahier arrêtée.');
  });

  it('« Arrêter » un message parti avec un cahier : le message ET le cahier reviennent', async () => {
    const recupererIa = vi.fn<Recuperer>((adresse, options) =>
      String(adresse).endsWith('/cahier')
        ? Promise.resolve(json({ succes: true, cahier: cahierLu }))
        : new Promise((_ok, echec) => options?.signal?.addEventListener('abort', () => echec(new DOMException('stop', 'AbortError')))),
    );
    const { utilisateur } = monter(recupererIa);
    await utilisateur.upload(panneau().getByLabelText('Fichier du cahier des charges'), fichier());
    await panneau().findByLabelText('Cahier des charges joint');
    await utilisateur.type(panneau().getByLabelText('Message à l’assistant'), 'Quelles pages ?');
    await utilisateur.click(panneau().getByRole('button', { name: 'Envoyer' }));
    expect(panneau().queryByLabelText('Cahier des charges joint')).toBeNull();
    await utilisateur.click(panneau().getByRole('button', { name: 'Arrêter' }));
    expect((panneau().getByLabelText('Message à l’assistant') as HTMLTextAreaElement).value).toBe('Quelles pages ?');
    expect(panneau().getByLabelText('Cahier des charges joint')).toBeTruthy();
  });
});
