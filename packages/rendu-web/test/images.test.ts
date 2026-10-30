// Phase 13 : les images intégrées (adresses data:) deviennent des fichiers à l'export.
import { describe, expect, it } from 'vitest';
import { IMAGE_PAR_DEFAUT } from '@plateforme/noyau';
import { decoderAdresseData, extraireImages } from '../src/images';
import type { NoeudWeb, RegistreImages } from '../src';

const PNG_1PX =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

const image = (id: string, src: string): NoeudWeb => ({
  id: id as NoeudWeb['id'],
  composant: 'Image',
  balise: 'div',
  style: {},
  interne: [{ balise: 'img', style: {}, attributs: { src, alt: 'A' } }],
  enfants: [],
});
const page = (...enfants: NoeudWeb[]): NoeudWeb => ({ id: 'p' as NoeudWeb['id'], composant: 'Page', balise: 'div', style: {}, enfants });

describe('phase 13 : décoder une adresse data:', () => {
  it('base64 : les octets exacts (signature PNG)', () => {
    const d = decoderAdresseData(PNG_1PX);
    expect(d?.type).toBe('image/png');
    expect([...(d?.octets.slice(0, 8) ?? [])]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    expect(d?.octets.length).toBe(70);
  });

  it('encodée pour une adresse (le SVG par défaut) : le texte du SVG, en UTF-8', () => {
    const d = decoderAdresseData(IMAGE_PAR_DEFAUT);
    expect(d?.type).toBe('image/svg+xml');
    const ascii = (o: Uint8Array | undefined) => String.fromCharCode(...(o ?? []));
    expect(ascii(d?.octets)).toMatch(/^<svg xmlns="http:\/\/www.w3.org\/2000\/svg"/);
    // « é » : %C3%A9 donne ses deux octets UTF-8, et un « é » écrit tel quel aussi.
    expect([...(decoderAdresseData('data:image/svg+xml,%3Cs%3E%C3%A9')?.octets ?? [])]).toEqual([0x3c, 0x73, 0x3e, 0xc3, 0xa9]);
    expect([...(decoderAdresseData('data:image/svg+xml,é')?.octets ?? [])]).toEqual([0xc3, 0xa9]);
  });

  it('refusées : autre chose qu’une image, base64 abîmé, simple adresse', () => {
    expect(decoderAdresseData('data:text/html,<b>x</b>')).toBeNull();
    expect(decoderAdresseData('data:image/png;base64,@@@')).toBeNull();
    expect(decoderAdresseData('https://exemple.org/a.png')).toBeNull();
  });
});

describe('phase 13 : extraire les images d’un arbre', () => {
  it('src → ressource ; un fichier par image DIFFÉRENTE, numéroté dans l’ordre ; les adresses web restent', () => {
    const registre: RegistreImages = new Map();
    const { arbre, images } = extraireImages(
      page(image('a', PNG_1PX), image('b', 'https://exemple.org/x.png'), image('c', PNG_1PX), image('d', IMAGE_PAR_DEFAUT)),
      registre,
    );
    expect(images.map((i) => i.fichier)).toEqual(['image-1.png', 'image-2.svg']);
    const [a, b, c] = arbre.enfants.map((n) => n.interne?.[0]);
    expect(a?.ressources).toEqual({ src: 'image1' });
    expect(a?.attributs).toEqual({ alt: 'A' }); // plus d'adresse data: dans le code
    expect(c?.ressources).toEqual({ src: 'image1' }); // la même image : le même fichier
    expect(b?.attributs?.['src']).toBe('https://exemple.org/x.png');
    expect(b?.ressources).toBeUndefined();
  });

  it('le registre est PARTAGÉ entre les pages : une image commune ne fait qu’un fichier', () => {
    const registre: RegistreImages = new Map();
    extraireImages(page(image('a', IMAGE_PAR_DEFAUT)), registre);
    const deuxieme = extraireImages(page(image('b', PNG_1PX), image('c', IMAGE_PAR_DEFAUT)), registre);
    expect(deuxieme.images.map((i) => i.variable)).toEqual(['image2', 'image1']); // l'ordre de la page
    expect(registre.size).toBe(2);
  });
});
