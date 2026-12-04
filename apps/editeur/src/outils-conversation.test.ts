// Phase 24, étape 2 : les règles pures du panneau « Conversation » (images, réponses du service).
import { describe, expect, it, vi } from 'vitest';
import { depuisImbrique } from '@plateforme/format-imbrique';
import type { DocumentImbrique } from '@plateforme/format-imbrique';
import { Catalogue, composantsDeBase } from '@plateforme/noyau';
import type { DocumentPivot } from '@plateforme/noyau';
import type { Recuperer } from './outils-assistant';
import { envoyerMessage, jetonImage, listerFils } from './outils-conversation';

const catalogue = new Catalogue(composantsDeBase);
const photo = (c: string) => `data:image/png;base64,${c.repeat(400)}`;
const avecImage = (source: string): DocumentImbrique => ({
  format: 'pivot-imbrique',
  versionMetamodele: 3,
  racine: { composant: 'Application', proprietes: { nom: 'Wax Awa' }, enfants: [{ composant: 'Page', proprietes: { titre: 'Accueil', chemin: '/' }, enfants: [{ composant: 'Image', proprietes: { source, description: 'Pagne' } }] }] },
});
const pivot = (d: DocumentImbrique): DocumentPivot => {
  const r = depuisImbrique(d, catalogue);
  if (!r.succes) throw new Error('document de test invalide');
  return r.document;
};
const sourceEnvoyee = (appel: Parameters<Recuperer> | undefined) => (JSON.parse(String(appel?.[1]?.body)) as { document: DocumentImbrique }).document.racine.enfants![0]!.enfants![0]!.proprietes['source'];
const sourceRecue = (d: DocumentPivot | null) => Object.values(d?.noeuds ?? {}).find((x) => x.composant === 'Image')?.proprietes['source'];

describe('jetonImage : un jeton court et STABLE par image', () => {
  it('la même image → le même jeton ; deux images → deux jetons ; court', () => {
    expect(jetonImage(photo('A'))).toBe(jetonImage(photo('A')));
    expect(jetonImage(photo('A'))).not.toBe(jetonImage(photo('B')));
    expect(jetonImage(photo('A'))).toMatch(/^data:image\/png;base64,IMG-[0-9a-f]{16}$/);
  });
});

describe('envoyerMessage : les images ne partent pas au modèle, et reviennent', () => {
  it('l’image part sous son jeton ; la réponse (même un message PLUS TARD : une annulation) la retrouve', async () => {
    const images = new Map<string, string>();
    const jetonA = jetonImage(photo('A'));
    // Message 1 avec l'image A ; le service rend un document sans changement d'image.
    let rendu: DocumentImbrique = avecImage(jetonA);
    const recuperer = vi.fn<Recuperer>(async () => new Response(JSON.stringify({ succes: true, fil: 'f', reponse: 'ok', modifie: true, document: rendu, actions: [], dureeMs: 1 })));
    await envoyerMessage({ message: 'm1', fil: null }, pivot(avecImage(photo('A'))), catalogue, recuperer, 'http://ia', images);
    expect(sourceEnvoyee(recuperer.mock.calls[0])).toBe(jetonA);

    // Message 2 : l'auteur a remplacé l'image par B ; « annule » rend le document d'AVANT (image A).
    rendu = avecImage(jetonA);
    const r = await envoyerMessage({ message: 'annule', fil: 'f' }, pivot(avecImage(photo('B'))), catalogue, recuperer, 'http://ia', images);
    expect(sourceEnvoyee(recuperer.mock.calls[1])).toBe(jetonImage(photo('B')));
    expect(r.succes && sourceRecue(r.document)).toBe(photo('A'));
  });

  it('un jeton que ce navigateur ne connaît pas (fil rouvert après un rechargement) : refusé, rien n’est appliqué', async () => {
    const recuperer = vi.fn<Recuperer>(async () => new Response(JSON.stringify({ succes: true, fil: 'f', reponse: 'ok', modifie: true, document: avecImage(jetonImage(photo('Z'))), actions: [], dureeMs: 1 })));
    const r = await envoyerMessage({ message: 'annule', fil: 'f' }, pivot(avecImage(photo('A'))), catalogue, recuperer, 'http://ia', new Map());
    expect(r).toMatchObject({ succes: false, erreurs: [expect.stringMatching(/image que ce navigateur ne connaît plus/)] });
  });
});

describe('listerFils', () => {
  it('404 (service sans comptes) → null : rien à lister ; panne → message', async () => {
    expect(await listerFils(async () => new Response('{"succes":false}', { status: 404 }), 'http://ia', 'app')).toEqual({ fils: null });
    expect(await listerFils(async () => Promise.reject(new TypeError('Failed to fetch')), 'http://ia', 'app')).toEqual({ erreurs: [expect.stringMatching(/injoignable/)] });
    // Le proxy /ia de l'éditeur répond 502 (sans JSON) quand le service est éteint.
    expect(await listerFils(async () => new Response('', { status: 502 }), '/ia', 'app')).toEqual({ erreurs: [expect.stringMatching(/injoignable/)] });
  });
});
