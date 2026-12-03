import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DocumentImbrique } from '@plateforme/format-imbrique';
import { creerApp } from '../src/app';
import { lireConfig } from '../src/config';
import { creerJournal, entreeJournal, nomFichier } from '../src/journal';
import type { EntreeJournal, Journal } from '../src/journal';
import { Modele } from '../src/modele';
import { fauxOllama } from './outils';

const depart: DocumentImbrique = {
  format: 'pivot-imbrique',
  versionMetamodele: 3,
  racine: { composant: 'Application', proprietes: { nom: 'A' }, enfants: [{ composant: 'Page', proprietes: { titre: 'Accueil', chemin: '/' }, enfants: [] }] },
};
const reponse = (document: unknown, resume = 'Fait.') => JSON.stringify({ resume, document });

let dossier: string;
beforeEach(async () => {
  dossier = await mkdtemp(join(tmpdir(), 'journal-'));
});
afterEach(async () => {
  await rm(dossier, { recursive: true, force: true });
});

const lignes = async (fichier: string): Promise<EntreeJournal[]> =>
  (await readFile(join(dossier, fichier), 'utf8'))
    .trim()
    .split('\n')
    .map((l) => JSON.parse(l) as EntreeJournal);

describe('nomFichier', () => {
  it('AAAA-MM-JJ.jsonl, en heure locale', () => {
    expect(nomFichier(new Date(2026, 11, 3, 23, 59))).toBe('2026-12-03.jsonl');
    expect(nomFichier(new Date(2026, 0, 9, 0, 1))).toBe('2026-01-09.jsonl');
  });
});

describe('creerJournal', () => {
  it('ajoute une ligne par entrée, sans réécrire le fichier', async () => {
    const journal = creerJournal(join(dossier, 'sous', 'dossier'), () => new Date(2026, 11, 3));
    await journal.ecrire({ instruction: 'a' } as EntreeJournal);
    await journal.ecrire({ instruction: 'b' } as EntreeJournal);
    const texte = await readFile(join(dossier, 'sous', 'dossier', '2026-12-03.jsonl'), 'utf8');
    expect(texte.split('\n')).toEqual(['{"instruction":"a"}', '{"instruction":"b"}', '']);
  });

  it('ne lève jamais : une panne du disque est seulement signalée', async () => {
    const fichier = join(dossier, 'un-fichier');
    await writeFile(fichier, 'x'); // un FICHIER là où il faudrait un dossier
    const erreur = vi.spyOn(console, 'error').mockImplementation(() => {});
    await expect(creerJournal(join(fichier, 'journal')).ecrire({} as EntreeJournal)).resolves.toBeUndefined();
    expect(erreur).toHaveBeenCalledWith(expect.stringContaining('journal : écriture impossible'));
    erreur.mockRestore();
  });
});

describe('entreeJournal', () => {
  it('une panne du modèle : statut 503 et le message', () => {
    const e = entreeJournal({ instruction: 'x', document: depart }, { panne: 'Le modèle ne répond pas' }, { modele: 'm', statut: 503, date: new Date(0) });
    expect(e).toMatchObject({ succes: false, statut: 503, tours: 0, erreurs: ['Le modèle ne répond pas'], selection: null, tailleDocumentSortie: null });
  });
});

describe('POST /agent écrit le journal', () => {
  const config = lireConfig({});
  const poster = (journal: Journal, o: Parameters<typeof fauxOllama>[0], corps: unknown) =>
    creerApp(config, new Modele(fauxOllama(o).client, 'qwen-test', 32768), { journal, recuperer: async () => new Response('{}', { status: 404 }) }).request('/agent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(corps),
    });

  it('un succès : instruction, tours, jetons, tailles, étapes ; PAS le document', async () => {
    const journal = creerJournal(dossier, () => new Date(2026, 11, 3));
    const r = await poster(journal, { suite: [reponse(depart, 'Rien à changer.')] }, { instruction: 'Ne change rien.', document: depart, selection: 'racine' });
    expect(r.status).toBe(200);
    const [e] = await lignes('2026-12-03.jsonl');
    expect(e).toMatchObject({ modele: 'qwen-test', instruction: 'Ne change rien.', selection: 'racine', statut: 200, succes: true, tours: 1, api: null, erreurs: [] });
    expect(e!.tailleDocumentEntree).toBe(JSON.stringify(depart).length);
    expect(e!.tailleDocumentSortie).toBeGreaterThan(0);
    expect(e!.etapes).toHaveLength(1);
    expect(e!.jetonsSortie).toBe(e!.etapes.reduce((s, x) => s + ('mesures' in x ? x.mesures.jetonsSortie : 0), 0));
    expect(e).not.toHaveProperty('document');
  });

  it('un échec (3 tours invalides) : les erreurs et les sortes de réparations', async () => {
    const journal = creerJournal(dossier, () => new Date(2026, 11, 3));
    const mauvais = { ...depart, racine: { composant: 'Application', proprietes: { nom: 'A' }, enfants: [{ composant: 'Inconnu', proprietes: {} }] } };
    await poster(journal, { suite: [reponse(mauvais), reponse(mauvais), reponse(mauvais)] }, { instruction: 'Casse tout.', document: depart });
    const [e] = await lignes('2026-12-03.jsonl');
    expect(e).toMatchObject({ succes: false, tours: 3, tailleDocumentSortie: null });
    expect(e!.erreurs.length).toBeGreaterThan(0);
  });

  it('une panne du modèle est journalisée aussi (503)', async () => {
    const journal = creerJournal(dossier, () => new Date(2026, 11, 3));
    const r = await poster(journal, { chatEnPanne: true }, { instruction: 'x', document: depart });
    expect(r.status).toBe(503);
    expect(await lignes('2026-12-03.jsonl')).toEqual([expect.objectContaining({ statut: 503, succes: false })]);
  });

  it('une demande mal formée (400) ne l’est pas : elle n’a pas atteint l’agent', async () => {
    const journal = creerJournal(dossier, () => new Date(2026, 11, 3));
    await poster(journal, {}, { instruction: '  ', document: depart });
    await expect(readFile(join(dossier, '2026-12-03.jsonl'), 'utf8')).rejects.toThrow();
  });
});

describe('lireConfig : journal', () => {
  it('« journal » par défaut, désactivable par JOURNAL=non', () => {
    expect(lireConfig({}).journal).toBe('journal');
    expect(lireConfig({ JOURNAL: '/tmp/j' }).journal).toBe('/tmp/j');
    expect(lireConfig({ JOURNAL: 'non' }).journal).toBeNull();
  });
});
