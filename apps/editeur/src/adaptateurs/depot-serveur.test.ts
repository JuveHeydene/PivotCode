// Phase 24 bis : l'enregistrement sur le serveur, avec une doublure du client et des minuteurs simulés.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { versImbrique } from '@plateforme/format-imbrique';
import { Catalogue, EditeurApplicatif, composantsDeBase } from '@plateforme/noyau';
import type { DocumentPivot } from '@plateforme/noyau';
import { documentExemple } from '../outils-editeur';
import type { ClientServeur, ResultatEnregistrement } from './client-serveur';
import { DepotServeur } from './depot-serveur';
import type { EtatEnregistrement } from './depot-serveur';

const catalogue = new Catalogue(composantsDeBase);
const application = { id: 'app-1', nom: 'Wax Awa', version: 3, creeLe: '', modifieLe: '', document: versImbrique(documentExemple) };

/** Une doublure du client : chaque envoi attend qu'on lui donne sa réponse. */
function doublure() {
  const envois: { document: unknown; version: number; repondre: (r: ResultatEnregistrement) => void }[] = [];
  const client = {
    enregistrer: (_id: string, document: unknown, version: number) => new Promise<ResultatEnregistrement>((repondre) => envois.push({ document, version, repondre })),
  } as unknown as ClientServeur;
  return { client, envois };
}
const titre = (d: unknown) => JSON.stringify(d).match(/"contenu":"([^"]*)"/)?.[1];
const avecTexte = (texte: string): DocumentPivot => ({ ...documentExemple, noeuds: { ...documentExemple.noeuds, t1: { ...documentExemple.noeuds['t1']!, proprietes: { contenu: texte, taille: 'moyen' } } } });
const vider = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('DepotServeur', () => {
  it('charger : le document de l’application, lu par le noyau', () => {
    const { client } = doublure();
    const service = new EditeurApplicatif(catalogue, { nouveau: () => 'x' }, new DepotServeur(client, application, catalogue));
    expect(service.lireDocument()).toEqual(documentExemple);
  });

  it('charger : un document illisible donne null (le noyau repart d’un document neuf)', () => {
    const { client } = doublure();
    expect(new DepotServeur(client, { ...application, document: { format: 'autre' } }, catalogue).charger()).toBeNull();
  });

  it('les changements rapprochés partent en UN envoi, le plus récent, avec la version lue', async () => {
    const { client, envois } = doublure();
    const depot = new DepotServeur(client, application, catalogue);
    depot.enregistrer(avecTexte('a'));
    await vi.advanceTimersByTimeAsync(500);
    depot.enregistrer(avecTexte('ab'));
    await vi.advanceTimersByTimeAsync(500);
    depot.enregistrer(avecTexte('abc'));
    expect(envois).toHaveLength(0);
    expect(depot.etat.etat).toBe('en-attente');
    await vi.advanceTimersByTimeAsync(800);
    expect(envois).toHaveLength(1);
    expect(titre(envois[0]!.document)).toBe('abc');
    expect(envois[0]!.version).toBe(3);
    expect(envois[0]!.document).toMatchObject({ format: 'pivot-imbrique' });
    envois[0]!.repondre({ ok: true, version: 4, nom: 'Wax Awa' });
    await vider();
    expect(depot.etat).toEqual({ etat: 'enregistre' });
    expect(depot.version).toBe(4);
    expect(depot.nonEnregistre()).toBe(false);
  });

  it('un seul envoi à la fois ; ce qui change pendant l’envoi part après, avec la NOUVELLE version', async () => {
    const { client, envois } = doublure();
    const depot = new DepotServeur(client, application, catalogue);
    depot.enregistrer(avecTexte('premier'));
    await vi.advanceTimersByTimeAsync(800);
    depot.enregistrer(avecTexte('second'));
    await vi.advanceTimersByTimeAsync(5000);
    expect(envois).toHaveLength(1); // le premier n'a pas encore répondu
    envois[0]!.repondre({ ok: true, version: 4, nom: 'Wax Awa' });
    await vider();
    expect(envois).toHaveLength(2);
    expect(titre(envois[1]!.document)).toBe('second');
    expect(envois[1]!.version).toBe(4);
  });

  it('conflit (un autre onglet) : plus aucun envoi ; « écraser » renvoie le plus récent avec la version du serveur', async () => {
    const { client, envois } = doublure();
    const depot = new DepotServeur(client, application, catalogue);
    const etats: EtatEnregistrement[] = [];
    depot.surveiller((e) => etats.push(e));
    depot.enregistrer(avecTexte('mien'));
    await vi.advanceTimersByTimeAsync(800);
    envois[0]!.repondre({ ok: false, conflit: true, versionActuelle: 7 });
    await vider();
    expect(depot.etat).toEqual({ etat: 'conflit', versionActuelle: 7 });
    depot.enregistrer(avecTexte('mien, encore'));
    await vi.advanceTimersByTimeAsync(10_000);
    expect(envois).toHaveLength(1);
    expect(depot.nonEnregistre()).toBe(true);
    depot.ecraser();
    await vider();
    expect(envois).toHaveLength(2);
    expect(titre(envois[1]!.document)).toBe('mien, encore');
    expect(envois[1]!.version).toBe(7);
    envois[1]!.repondre({ ok: true, version: 8, nom: 'Wax Awa' });
    await vider();
    expect(etats.map((e) => e.etat)).toEqual(['enregistre', 'en-attente', 'envoi', 'conflit', 'en-attente', 'envoi', 'enregistre']);
  });

  it('réseau coupé : erreur, puis nouvel essai tout seul au bout de 5 s', async () => {
    const { client, envois } = doublure();
    const depot = new DepotServeur(client, application, catalogue);
    depot.enregistrer(avecTexte('x'));
    await vi.advanceTimersByTimeAsync(800);
    envois[0]!.repondre({ ok: false, conflit: false, statut: 0, erreurs: ['Le serveur ne répond pas.'] });
    await vider();
    expect(depot.etat).toEqual({ etat: 'erreur', erreurs: ['Le serveur ne répond pas.'], reessai: true });
    await vi.advanceTimersByTimeAsync(4999);
    expect(envois).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(envois).toHaveLength(2);
    expect(titre(envois[1]!.document)).toBe('x');
  });

  it('une demande refusée (413, trop lourde) : erreur SANS nouvel essai automatique', async () => {
    const { client, envois } = doublure();
    const depot = new DepotServeur(client, application, catalogue);
    depot.enregistrer(avecTexte('x'));
    await vi.advanceTimersByTimeAsync(800);
    envois[0]!.repondre({ ok: false, conflit: false, statut: 413, erreurs: ['Application trop lourde (20 Mo au plus).'] });
    await vider();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(envois).toHaveLength(1);
    expect(depot.etat).toMatchObject({ etat: 'erreur', reessai: false });
  });

  it('session expirée (401) : on s’arrête ; « reprendre » après reconnexion renvoie', async () => {
    const { client, envois } = doublure();
    const depot = new DepotServeur(client, application, catalogue);
    depot.enregistrer(avecTexte('x'));
    await vi.advanceTimersByTimeAsync(800);
    envois[0]!.repondre({ ok: false, conflit: false, statut: 401, erreurs: ['Non connecté.'] });
    await vider();
    expect(depot.etat).toEqual({ etat: 'session-expiree' });
    depot.reprendre();
    await vider();
    expect(envois).toHaveLength(2);
  });

  it('vider : envoie tout de suite et attend la fin (avant de quitter l’application)', async () => {
    const { client, envois } = doublure();
    const depot = new DepotServeur(client, application, catalogue);
    depot.enregistrer(avecTexte('vite'));
    const fini = depot.vider();
    await vider();
    expect(envois).toHaveLength(1);
    envois[0]!.repondre({ ok: true, version: 4, nom: 'Wax Awa' });
    expect(await fini).toBe(true);
    expect(depot.nonEnregistre()).toBe(false);
  });
});
