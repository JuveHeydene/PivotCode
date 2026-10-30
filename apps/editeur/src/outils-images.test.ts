import { describe, it, expect } from 'vitest';
import { abregerAdressesData, dimensionsReduites, estImageIntegree, poidsAdresse, tailleLisible } from './outils-images';

describe('phase 13 : règles des images téléversées', () => {
  it('réduire : le plus grand côté tient dans 1 600 px, proportions gardées, jamais agrandie', () => {
    expect(dimensionsReduites(4000, 3000)).toEqual({ largeur: 1600, hauteur: 1200 });
    expect(dimensionsReduites(1080, 1920)).toEqual({ largeur: 900, hauteur: 1600 });
    expect(dimensionsReduites(640, 480)).toEqual({ largeur: 640, hauteur: 480 });
  });

  it('poids et taille lisible', () => {
    expect(tailleLisible(812)).toBe('812 o');
    expect(tailleLisible(320 * 1024)).toBe('320 Ko');
    expect(tailleLisible(1.44 * 1024 * 1024)).toBe('1,4 Mo');
    expect(poidsAdresse('data:image/png;base64,AAAA')).toBe(3);
    expect(poidsAdresse('data:image/png;base64,AAA=')).toBe(2); // le remplissage ne compte pas
    expect(estImageIntegree('data:image/png;base64,AAAA')).toBe(true);
    expect(estImageIntegree('https://exemple.org/a.png')).toBe(false);
  });

  it('afficher le JSON : seules les LONGUES adresses data: sont abrégées, le reste est intact', () => {
    const longue = `data:image/png;base64,${'A'.repeat(4000)}`;
    const courte = 'data:image/svg+xml,%3Csvg%3E%3C/svg%3E';
    const doc = { noeuds: { a: { proprietes: { source: longue, description: 'Photo' } }, b: { proprietes: { source: courte } } }, liste: [longue] };
    const abrege = abregerAdressesData(doc) as typeof doc;
    expect(abrege.noeuds.a.proprietes.source).toBe('data:image/png;base64,AAAAAAAAAAAA… (3 Ko)');
    expect(abrege.noeuds.a.proprietes.description).toBe('Photo');
    expect(abrege.noeuds.b.proprietes.source).toBe(courte);
    expect(abrege.liste[0]).toBe(abrege.noeuds.a.proprietes.source);
    expect(doc.noeuds.a.proprietes.source).toBe(longue); // l'original n'est pas touché
  });
});
