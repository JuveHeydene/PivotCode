// Phase 24, étape 3 : lire un cahier des charges. Sur de VRAIS fichiers (test/cahiers, fabriqués
// par pandoc, LibreOffice, ImageMagick, Ghostscript : voir fabriquer.sh). Le modèle de vision est
// une doublure ici : la lecture réelle d'un scan est mesurée par l'essai (voir le document de l'étape).
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { CARACTERES_PAR_JETON, PAGES_SCAN_MAX, TAILLE_MAX_CAHIER, decouper, estTitre, htmlEnTexte, lireCahier, sorteDe } from '../src/cahier';
import type { LireImageTexte } from '../src/cahier';
import { dimensions } from '../src/image';

const fichier = (nom: string) => ({ nom, octets: new Uint8Array(readFileSync(resolve(import.meta.dirname, 'cahiers', nom))) });
const doublure = () => vi.fn<LireImageTexte>(async () => 'Texte recopié par le modèle.');
const cotes = (base64: string) => {
  const d = dimensions(Buffer.from(base64, 'base64'));
  return d === null ? null : { type: d.type, max: Math.max(d.largeur, d.hauteur) };
};

describe('sorteDe : la sorte est lue dans les OCTETS', () => {
  it('PDF, Word (zip), image, texte ; ancien .doc ; binaire inconnu', () => {
    expect(sorteDe(fichier('wax-awa.pdf').octets)).toBe('pdf');
    expect(sorteDe(fichier('wax-awa.docx').octets)).toBe('zip');
    expect(sorteDe(fichier('wax-awa-scan.jpg').octets)).toBe('image');
    expect(sorteDe(fichier('wax-awa.md').octets)).toBe('texte');
    expect(sorteDe(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0, 0]))).toBe('doc');
    expect(sorteDe(new Uint8Array([0x00, 0x01, 0x02, 0xff]))).toBeNull();
    expect(sorteDe(new Uint8Array([0xc3, 0x28]))).toBeNull(); // UTF-8 invalide
  });
});

describe('lireCahier : de vrais fichiers', () => {
  it('Word (.docx) : la STRUCTURE est gardée (titres, listes numérotées, tableau)', async () => {
    const lire = doublure();
    const r = await lireCahier(fichier('wax-awa.docx'), lire);
    expect(r.succes).toBe(true);
    if (!r.succes) return;
    expect(r.cahier.sorte).toBe('word');
    expect(r.cahier.texte).toContain('## 3. Les pages demandées');
    expect(r.cahier.texte).toContain('1. Accueil : le nom de la boutique');
    expect(r.cahier.texte).toContain('- Montrer le catalogue des pagnes avec leurs prix.');
    expect(r.cahier.texte).toContain('| Les prix sont affichés en FCFA | Haute |');
    expect(lire).not.toHaveBeenCalled();
  });

  it('PDF avec du texte : lu dans le fichier, SANS le modèle', async () => {
    const lire = doublure();
    const f = fichier('wax-awa.pdf');
    const taille = f.octets.length;
    const r = await lireCahier(f, lire);
    // pdf.js « détache » le tampon qu'on lui donne : sans copie, l'appelant le retrouverait VIDE.
    expect(f.octets.length).toBe(taille);
    expect(r).toMatchObject({ succes: true, cahier: { sorte: 'pdf', pages: [{ numero: 1, lecture: 'texte' }], avertissements: [] } });
    if (!r.succes) return;
    expect(r.cahier.texte).toContain('Marché HLM, Dakar');
    expect(r.cahier.jetons).toBe(Math.ceil(r.cahier.caracteres / CARACTERES_PAR_JETON));
    expect(lire).not.toHaveBeenCalled();
  });

  it('PDF scanné (aucun texte) : la page est RENDUE en image de 1024 px et lue par le modèle', async () => {
    const lire = doublure();
    const r = await lireCahier(fichier('wax-awa-scan.pdf'), lire);
    expect(r).toMatchObject({ succes: true, cahier: { sorte: 'pdf', texte: 'Texte recopié par le modèle.', pages: [{ numero: 1, lecture: 'modele' }] } });
    expect(lire).toHaveBeenCalledTimes(1);
    expect(cotes(lire.mock.calls[0]![0])).toEqual({ type: 'png', max: 1024 });
  });

  it('photo d’un scan (JPEG 1303 × 1672) : RÉDUITE à 1024 px avant le modèle', async () => {
    const lire = doublure();
    const r = await lireCahier(fichier('wax-awa-scan.jpg'), lire);
    expect(r).toMatchObject({ succes: true, cahier: { sorte: 'image', pages: [{ lecture: 'modele' }] } });
    expect(cotes(lire.mock.calls[0]![0])).toEqual({ type: 'jpeg', max: 1024 });
  });

  it(`PDF mélangé (texte, page vide, 9 scans) : la page vide est ignorée, ${PAGES_SCAN_MAX} scans au plus, et c’est DIT`, async () => {
    const lire = doublure();
    const r = await lireCahier(fichier('melange.pdf'), lire);
    expect(r.succes).toBe(true);
    if (!r.succes) return;
    expect(r.cahier.pages.map((p) => p.lecture)).toEqual(['texte', ...Array<string>(PAGES_SCAN_MAX).fill('modele')]);
    expect(lire).toHaveBeenCalledTimes(PAGES_SCAN_MAX);
    expect(r.cahier.avertissements).toEqual([
      'Page(s) sans texte ni image, ignorée(s) : 2.',
      `Page(s) scannée(s) non lue(s) (${PAGES_SCAN_MAX} au plus, environ une minute chacune) : 11.`,
    ]);
  });

  it('« Arrêter » pendant la lecture des scans : aucune page de plus n’est envoyée au modèle', async () => {
    const arret = new AbortController();
    const lire = vi.fn<LireImageTexte>(async () => {
      arret.abort();
      return 'page';
    });
    const r = await lireCahier(fichier('melange.pdf'), lire, arret.signal);
    expect(r).toEqual({ succes: false, erreur: 'Lecture arrêtée.' });
    expect(lire).toHaveBeenCalledTimes(1);
  });

  it('les fichiers refusés le sont avec un message clair', async () => {
    const lire = doublure();
    const erreur = async (f: { nom: string; octets: Uint8Array }) => {
      const r = await lireCahier(f, lire);
      return r.succes ? null : r.erreur;
    };
    expect(await erreur(fichier('protege.pdf'))).toMatch(/protégé par un mot de passe/);
    expect(await erreur(fichier('wax-awa.odt'))).toMatch(/pas un document Word.*OpenDocument/);
    expect(await erreur({ nom: 'vieux.doc', octets: new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0, 0]) })).toMatch(/Ancien format Word/);
    expect(await erreur({ nom: 'x.bin', octets: new Uint8Array([0, 1, 2, 3]) })).toMatch(/Format non reconnu/);
    expect(await erreur({ nom: 'abime.pdf', octets: new TextEncoder().encode('%PDF-1.7\nn’importe quoi') })).toMatch(/PDF est illisible/);
    expect(await erreur({ nom: 'vide.txt', octets: new Uint8Array() })).toBe('Le fichier est vide.');
    expect(await erreur({ nom: 'blancs.txt', octets: new TextEncoder().encode('  \n\n  ') })).toBe('Aucun texte trouvé dans ce fichier.');
    expect(await erreur({ nom: 'gros.pdf', octets: new Uint8Array(TAILLE_MAX_CAHIER + 1) })).toMatch(/trop lourd/);
    expect(lire).not.toHaveBeenCalled();
  });
});

describe('htmlEnTexte (le HTML de mammoth)', () => {
  it('listes imbriquées, en-têtes de tableau, entités, sauts de ligne', () => {
    const html = '<h1>Titre &amp; sous-titre</h1><p>Un&nbsp;texte<br />sur deux lignes</p><ol><li>Un<ul><li>a</li><li>b</li></ul></li><li>Deux</li></ol><table><tr><th>Col</th><th>Prix</th></tr><tr><td><p>Pagne</p></td><td>5&#160;000</td></tr></table>';
    expect(htmlEnTexte(html)).toBe('# Titre & sous-titre\nUn texte\nsur deux lignes\n\n1. Un\n  - a\n  - b\n2. Deux\n\n| Col | Prix |\n| Pagne | 5 000 |');
  });
});

describe('decouper : un texte trop long pour le contexte', () => {
  const section = (n: number, phrases: number) => `## ${n}. Section ${n}\n${Array.from({ length: phrases }, (_, i) => `Phrase ${i + 1} de la section ${n}, assez longue pour peser.`).join(' ')}`;
  const mots = (t: string) => t.split(/\s+/).filter((m) => m !== '');

  it('chaque partie tient dans la limite ; aucun mot n’est perdu ni ajouté', () => {
    const texte = Array.from({ length: 12 }, (_, i) => section(i + 1, 1 + ((i * 7) % 15))).join('\n\n');
    const parties = decouper(texte, 200);
    expect(parties.length).toBeGreaterThan(3);
    for (const p of parties) expect(p.texte.length).toBeLessThanOrEqual(200 * CARACTERES_PAR_JETON);
    expect(mots(parties.map((p) => p.texte).join(' '))).toEqual(mots(texte));
    expect(parties.map((p) => p.numero)).toEqual(parties.map((_, i) => i + 1));
  });

  it('une partie commence par un TITRE quand c’est possible, et garde ses titres pour le sommaire', () => {
    const parties = decouper([section(1, 8), section(2, 8), section(3, 8)].join('\n\n'), 250);
    expect(parties.map((p) => p.texte.split('\n')[0])).toEqual(['## 1. Section 1', '## 2. Section 2', '## 3. Section 3']);
    expect(parties.map((p) => p.titres)).toEqual([['1. Section 1'], ['2. Section 2'], ['3. Section 3']]);
  });

  it('un paragraphe trop long est coupé entre deux PHRASES ; une ligne sans fin, n’importe où', () => {
    const parties = decouper(section(1, 60), 100);
    expect(parties.length).toBeGreaterThan(2);
    for (const p of parties.slice(0, -1)) expect(p.texte).toMatch(/pour peser\.$/);
    const ligne = decouper('x'.repeat(1000), 100);
    expect(ligne.map((p) => p.texte.length)).toEqual([300, 300, 300, 100]);
  });

  it('un titre n’est JAMAIS séparé de ce qui le suit (essai réel : « Annexe A » finissait la partie 1, son tableau ouvrait la 2)', () => {
    const tableau = Array.from({ length: 150 }, (_, i) => `| Pagne n° ${i + 1} | ${5000 + i} FCFA |`).join('\n');
    const parties = decouper(`## 1. Contexte\n\nUn court début.\n\n## Annexe A Tarifs\n\n${tableau}`, 1000);
    for (const p of parties) expect(estTitre(p.texte.split('\n').at(-1) ?? '')).toBe(false);
    const avecAnnexe = parties.find((p) => p.titres.includes('Annexe A Tarifs'));
    expect(avecAnnexe?.texte).toMatch(/^## Annexe A Tarifs\n\n\| Pagne n° 1 \|/);
  });

  it('un texte court : une seule partie', () => {
    expect(decouper('Bonjour.', 100)).toEqual([{ numero: 1, titres: [], texte: 'Bonjour.' }]);
  });

  it('estTitre : titres Markdown et numérotés courts ; pas un élément de liste ni une phrase', () => {
    expect(['# Cahier', '2. Objectifs', '3.1 Accueil', 'Annexe B Tarifs', 'IV. Budget'].map(estTitre)).toEqual([true, true, true, true, true]);
    expect(['1. Accueil : le nom de la boutique', 'Bonjour à tous.', '2. Les prix.', '- une puce'].map(estTitre)).toEqual([false, false, false, false]);
  });
});
