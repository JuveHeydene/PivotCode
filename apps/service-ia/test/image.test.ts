import { describe, expect, it } from 'vitest';
import { COTE_MAX, dimensions, lireImage } from '../src/image';

// De VRAIES images de 37 × 23 px, fabriquées par ImageMagick (convert -size 37x23 xc:'#3366cc' …).
// 37 et 23 sont différents : une largeur et une hauteur inversées se verraient.
const FICHIERS: Record<string, string> = {
  'a-vp8.webp': 'UklGRkoAAABXRUJQVlA4ID4AAABwAwCdASolABcAPpFGnkslo6KhpWgAsBIJZwDMDoAAMavkU0AA/ujXH/43jwK8l2V//dF9qKl6JVcObyzoAA==',
  'a-vp8l.webp': 'UklGRh4AAABXRUJQVlA4TBEAAAAvJIAFAAdQs86Uuf+BiOh/AAA=',
  'a-vp8x.webp': 'UklGRm4AAABXRUJQVlA4WAoAAAAQAAAAJAAAFgAAQUxQSAoAAAABB9C/iAhERP8DVlA4ID4AAABwAwCdASolABcAPpFGnkslo6KhpWgAsBIJZwDMDoAAK/fMhwAA/uns//8bx4FeS7K//iurUOmpeoD9Y+OAAA==',
  'a.gif': 'R0lGODlhJQAXAPAAADNmzAAAACH5BAAAAAAAIf8LSW1hZ2VNYWdpY2sOZ2FtbWE9MC40NTQ1NDUALAAAAAAlABcAAAIbhI+py+0Po5y02ouz3rz7D4biSJbmiabqyo4FADs=',
  'a.jpg': '/9j/4AAQSkZJRgABAQAAAAAAAAD/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAAXACUDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAb/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFgEBAQEAAAAAAAAAAAAAAAAAAAYH/8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAwDAQACEQMRAD8AlwGipgAAAAAAAAAB/9k=',
  'a.png': 'iVBORw0KGgoAAAANSUhEUgAAACUAAAAXAQMAAAC24hTmAAAAIGNIUk0AAHomAACAhAAA+gAAAIDoAAB1MAAA6mAAADqYAAAXcJy6UTwAAAAGUExURTNmzP///w3eOY0AAAABYktHRAH/Ai3eAAAAB3RJTUUH6gwECSUVu2bnkQAAAAxJREFUCNdjYBgsAAAAigABMIGEqAAAAABJRU5ErkJggg==',
  'b-progressif.jpg': '/9j/4AAQSkZJRgABAQAAAAAAAAD/2wBDAAMCAgICAgMCAgIDAwMDBAYEBAQEBAgGBgUGCQgKCgkICQkKDA8MCgsOCwkJDRENDg8QEBEQCgwSExIQEw8QEBD/2wBDAQMDAwQDBAgEBAgQCwkLEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBD/wgARCAAXACUDAREAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAb/xAAWAQEBAQAAAAAAAAAAAAAAAAAABgf/2gAMAwEAAhADEAAAAZfUJEAAAAAAD//EABQQAQAAAAAAAAAAAAAAAAAAADD/2gAIAQEAAQUCf//EABQRAQAAAAAAAAAAAAAAAAAAADD/2gAIAQMBAT8Bf//EABQRAQAAAAAAAAAAAAAAAAAAADD/2gAIAQIBAT8Bf//EABQQAQAAAAAAAAAAAAAAAAAAADD/2gAIAQEABj8Cf//EABQQAQAAAAAAAAAAAAAAAAAAADD/2gAIAQEAAT8hf//aAAwDAQACAAMAAAAQJJJJJJJP/8QAFBEBAAAAAAAAAAAAAAAAAAAAMP/aAAgBAwEBPxB//8QAFBEBAAAAAAAAAAAAAAAAAAAAMP/aAAgBAgEBPxB//8QAFBABAAAAAAAAAAAAAAAAAAAAMP/aAAgBAQABPxB//9k=',
};

/** Un en-tête PNG minimal de la taille voulue (seuls les 24 premiers octets sont lus). */
function entetePng(largeur: number, hauteur: number): string {
  const b = Buffer.alloc(33);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b, 0);
  b.writeUInt32BE(13, 8);
  b.write('IHDR', 12, 'ascii');
  b.writeUInt32BE(largeur, 16);
  b.writeUInt32BE(hauteur, 20);
  return b.toString('base64');
}

describe('dimensions : lues dans les octets', () => {
  it.each([
    ['a.png', 'png'],
    ['a.gif', 'gif'],
    ['a.jpg', 'jpeg'],
    ['b-progressif.jpg', 'jpeg'],
    ['a-vp8.webp', 'webp'],
    ['a-vp8l.webp', 'webp'],
    ['a-vp8x.webp', 'webp'],
  ])('%s : %s, 37 × 23', (nom, type) => {
    expect(dimensions(Buffer.from(FICHIERS[nom] as string, 'base64'))).toEqual({ type, largeur: 37, hauteur: 23 });
  });

  it('ni image ni en-tête complet : null', () => {
    expect(dimensions(Buffer.from('bonjour, je ne suis pas une image'))).toBeNull();
    expect(dimensions(Buffer.from([0x89, 0x50]))).toBeNull();
  });
});

describe('lireImage', () => {
  it('accepte le base64 nu ou une adresse data:, et rend le base64 nu pour Ollama', () => {
    const nu = FICHIERS['a.png'] as string;
    for (const texte of [nu, `data:image/png;base64,${nu}`]) {
      expect(lireImage(texte)).toMatchObject({ succes: true, image: { type: 'png', largeur: 37, hauteur: 23, base64: nu, octets: 163 } });
    }
  });

  it('le type vient des OCTETS : un JPEG annoncé comme PNG reste un JPEG', () => {
    expect(lireImage(`data:image/png;base64,${FICHIERS['a.jpg']}`)).toMatchObject({ succes: true, image: { type: 'jpeg' } });
  });

  it('refuse : pas du base64, pas une image, trop grande, trop petite, trop lourde', () => {
    const erreur = (texte: string) => {
      const r = lireImage(texte);
      return r.succes ? null : r.erreur;
    };
    expect(erreur('pas du base64 !')).toMatch(/base64/);
    expect(erreur(Buffer.from('<svg></svg>').toString('base64'))).toMatch(/PNG, JPEG, WebP ou GIF/);
    expect(erreur(entetePng(COTE_MAX + 1, 600))).toMatch(/1025 × 600 px.*1024 px/);
    expect(erreur(entetePng(COTE_MAX, COTE_MAX))).toBeNull();
    expect(erreur(entetePng(200, 10))).toMatch(/trop petite/);
    expect(erreur('A'.repeat(8 * 1024 * 1024))).toMatch(/trop lourde : 6\.0 Mo/);
  });
});
