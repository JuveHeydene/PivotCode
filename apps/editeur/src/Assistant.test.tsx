// Phase 22 (étape 6) : le panneau « Assistant » branché sur le VRAI noyau,
// avec une doublure du service IA (aucun modèle ne tourne pendant les tests).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, within } from '@testing-library/react';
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
function monter(recupererIa: Recuperer) {
  const service = new EditeurApplicatif(new Catalogue(composantsDeBase), { nouveau: () => `n${++n}` }, new DepotMemoire(JSON.parse(JSON.stringify(documentExemple))));
  render(<Editeur service={service} recupererIa={recupererIa} serviceIa="http://ia" />);
  const utilisateur = userEvent.setup();
  // Phase 24 : la conversation est l'onglet par défaut ; ces tests portent sur « une seule demande ».
  act(() => screen.getByRole('tab', { name: 'Une seule demande' }).click());
  return { service, utilisateur };
}

/** La réponse du service : le document de départ, avec le premier texte changé. */
function reponseAvecTexte(texte: string) {
  const d = versImbrique(documentExemple as DocumentPivot, { ids: false });
  const enfants = d.racine.enfants!;
  return { succes: true, resume: `Texte changé en « ${texte} ».`, tours: 2, dureeMs: 31_000, reparations: [{}], avertissements: [], document: { ...d, racine: { ...d.racine, enfants: [{ ...enfants[0]!, proprietes: { contenu: texte, taille: 'moyen' } }, enfants[1]!] } } };
}

const panneau = () => within(document.querySelector('.panneau-demande') as HTMLElement);

describe('Panneau Assistant', () => {
  it('envoie la demande, applique le document en UNE commande, et Ctrl+Z défait tout', async () => {
    const recupererIa = vi.fn<Recuperer>(async () => new Response(JSON.stringify(reponseAvecTexte('Bonjour'))));
    const { service, utilisateur } = monter(recupererIa);
    const envoyer = panneau().getByRole('button', { name: 'Envoyer' });
    expect((envoyer as HTMLButtonElement).disabled).toBe(true); // rien à envoyer
    await utilisateur.type(panneau().getByLabelText('Demande à l’assistant'), 'Écris Bonjour');
    await utilisateur.click(envoyer);

    expect(await panneau().findByText(/Texte changé en « Bonjour »/)).toBeTruthy();
    expect(panneau().getByText(/2 tours, 31 s, 1 réparation automatique/)).toBeTruthy();
    const doc = service.lireDocument();
    expect(Object.values(doc.noeuds).some((x) => x.proprietes['contenu'] === 'Bonjour')).toBe(true);
    expect(recupererIa).toHaveBeenCalledTimes(1);
    expect(recupererIa.mock.calls[0]![0]).toBe('http://ia/agent');

    service.annuler();
    expect(Object.values(service.lireDocument().noeuds).some((x) => x.proprietes['contenu'] === 'Bienvenue')).toBe(true);
  });

  it('pendant l’attente : chronomètre, champ et bouton désactivés, « Arrêter » abandonne', async () => {
    let signal: AbortSignal | undefined;
    const recupererIa = vi.fn<Recuperer>(
      (_adresse, options) =>
        new Promise((_ok, echec) => {
          signal = options?.signal ?? undefined;
          signal?.addEventListener('abort', () => echec(new DOMException('stop', 'AbortError')));
        }),
    );
    const { utilisateur } = monter(recupererIa);
    await utilisateur.type(panneau().getByLabelText('Demande à l’assistant'), 'Ajoute un bouton');
    await utilisateur.click(panneau().getByRole('button', { name: 'Envoyer' }));

    expect(panneau().getByRole('status').textContent).toMatch(/L’assistant travaille… 0 s/);
    expect((panneau().getByLabelText('Demande à l’assistant') as HTMLTextAreaElement).disabled).toBe(true);
    expect((panneau().getByRole('button', { name: 'Envoyer' }) as HTMLButtonElement).disabled).toBe(true);

    await utilisateur.click(panneau().getByRole('button', { name: 'Arrêter' }));
    expect(signal?.aborted).toBe(true);
    expect(panneau().getByRole('alert').textContent).toContain('Demande arrêtée.');
  });

  it('le document a changé pendant l’attente : rien n’est écrasé sans accord', async () => {
    let livrer: (r: Response) => void = () => {};
    const recupererIa = vi.fn<Recuperer>(() => new Promise((ok) => (livrer = ok)));
    const { service, utilisateur } = monter(recupererIa);
    await utilisateur.type(panneau().getByLabelText('Demande à l’assistant'), 'Écris Bonjour');
    await utilisateur.click(panneau().getByRole('button', { name: 'Envoyer' }));

    // L'auteur modifie le document pendant que l'IA travaille.
    act(() => {
      service.executer({ type: 'modifier-propriete', id: 'b1', nom: 'libelle', valeur: 'OK' });
    });
    await act(async () => livrer(new Response(JSON.stringify(reponseAvecTexte('Bonjour')))));

    expect(await panneau().findByText(/Le document a changé pendant que l’assistant travaillait/)).toBeTruthy();
    expect(service.lireDocument().noeuds['b1']?.proprietes['libelle']).toBe('OK');
    await utilisateur.click(panneau().getByRole('button', { name: 'Appliquer quand même' }));
    expect(Object.values(service.lireDocument().noeuds).some((x) => x.proprietes['contenu'] === 'Bonjour')).toBe(true);
  });

  it('service éteint : un message clair, le document ne bouge pas', async () => {
    const { service, utilisateur } = monter(async () => Promise.reject(new TypeError('Failed to fetch')));
    const avant = service.lireDocument();
    await utilisateur.type(panneau().getByLabelText('Demande à l’assistant'), 'x');
    await utilisateur.click(panneau().getByRole('button', { name: 'Envoyer' }));
    expect((await panneau().findByRole('alert')).textContent).toMatch(/injoignable \(http:\/\/ia\)/);
    expect(service.lireDocument()).toBe(avant);
  });

  it('rappelle l’élément sélectionné, dont le chemin part avec la demande', async () => {
    const recupererIa = vi.fn<Recuperer>(async () => new Response(JSON.stringify(reponseAvecTexte('Salut'))));
    const { utilisateur } = monter(recupererIa);
    const arbre = within(document.querySelector('.colonne.gauche') as HTMLElement);
    await utilisateur.click(arbre.getByText('Texte', { selector: '.arbre-composant' }));
    expect(panneau().getByText(/La demande portera sur l’élément sélectionné : Texte/)).toBeTruthy();
    await utilisateur.type(panneau().getByLabelText('Demande à l’assistant'), 'Écris Salut{Control>}{Enter}{/Control}');
    await screen.findByText(/Texte changé en « Salut »/);
    expect(JSON.parse(recupererIa.mock.calls[0]![1]!.body as string)).toMatchObject({ selection: 'racine.enfants[0]' });
  });
});
