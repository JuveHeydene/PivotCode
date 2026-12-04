// Phase 24 bis : le client HTTP du serveur (adresses, méthodes, corps, erreurs), avec une doublure de fetch.
import { describe, expect, it } from 'vitest';
import { creerClient } from './client-serveur';
import type { Recuperer } from './client-serveur';

function doublure(statut: number, corps: unknown) {
  const appels: { adresse: string; options: RequestInit | undefined }[] = [];
  const recuperer: Recuperer = async (adresse, options) => {
    appels.push({ adresse, options });
    return new Response(typeof corps === 'string' ? corps : JSON.stringify(corps), { status: statut });
  };
  return { appels, recuperer };
}

describe('client du serveur', () => {
  it('passe par /api sur la même origine, avec les cookies du site, et du JSON', async () => {
    const { appels, recuperer } = doublure(200, { succes: true, utilisateur: { id: 'u1', nom: 'Awa' } });
    const r = await creerClient(undefined, recuperer).connecter('awa@exemple.sn', 'secret-123');
    expect(r).toEqual({ ok: true, valeur: { id: 'u1', nom: 'Awa' } });
    expect(appels[0]!.adresse).toBe('/api/comptes/connexion');
    expect(appels[0]!.options).toMatchObject({ method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' } });
    expect(JSON.parse(appels[0]!.options!.body as string)).toEqual({ courriel: 'awa@exemple.sn', motDePasse: 'secret-123' });
  });

  it('les messages d’erreur du serveur sont rendus tels quels', async () => {
    const { recuperer } = doublure(401, { succes: false, erreurs: ['Courriel ou mot de passe incorrect.'] });
    expect(await creerClient('/api', recuperer).connecter('a@b.sn', 'x')).toEqual({ ok: false, statut: 401, erreurs: ['Courriel ou mot de passe incorrect.'] });
  });

  it('moi : null si non connecté', async () => {
    expect(await creerClient('/api', doublure(401, { succes: false }).recuperer).moi()).toBeNull();
  });

  it('serveur arrêté (le proxy répond 502 sans JSON) ou réseau coupé : un message clair', async () => {
    expect(await creerClient('/api', doublure(502, 'Bad Gateway').recuperer).lister()).toEqual({ ok: false, statut: 502, erreurs: ['Le serveur ne répond pas. Est-il lancé (pnpm serveur) ?'] });
    const coupe: Recuperer = async () => {
      throw new TypeError('Failed to fetch');
    };
    expect(await creerClient('/api', coupe).lister()).toEqual({ ok: false, statut: 0, erreurs: ['Le serveur ne répond pas. Est-il lancé (pnpm serveur) ?'] });
  });

  it('enregistrer : PUT avec la version ; 409 devient un conflit avec la version actuelle', async () => {
    const ok = doublure(200, { succes: true, application: { id: 'a', nom: 'Wax', version: 4 } });
    expect(await creerClient('/api', ok.recuperer).enregistrer('a', { d: 1 }, 3)).toEqual({ ok: true, version: 4, nom: 'Wax' });
    expect(ok.appels[0]).toMatchObject({ adresse: '/api/applications/a', options: { method: 'PUT' } });
    expect(JSON.parse(ok.appels[0]!.options!.body as string)).toEqual({ document: { d: 1 }, version: 3 });
    const conflit = doublure(409, { succes: false, erreurs: ['…'], versionActuelle: 7 });
    expect(await creerClient('/api', conflit.recuperer).enregistrer('a', {}, 3)).toEqual({ ok: false, conflit: true, versionActuelle: 7 });
  });

  it('les identifiants sont encodés dans l’adresse ; DELETE part sans corps', async () => {
    const { appels, recuperer } = doublure(200, { succes: true });
    await creerClient('/api', recuperer).supprimer('a/../b');
    expect(appels[0]!.adresse).toBe('/api/applications/a%2F..%2Fb');
    expect(appels[0]!.options).toMatchObject({ method: 'DELETE', headers: {} });
    expect(appels[0]!.options!.body).toBeUndefined();
  });
});
