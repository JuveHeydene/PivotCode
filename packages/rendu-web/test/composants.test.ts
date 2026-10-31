// Phase 5 : les règles des 20 nouveaux composants, le placement libre et la vitrine.
import { describe, it, expect } from 'vitest';
import { Catalogue, composantsDeBase, ICONES, PALETTE_PAR_DEFAUT, validerDocument } from '@plateforme/noyau';
import type { Noeud, ValeurPropriete } from '@plateforme/noyau';
import { aUneRegle, arbreWeb, arbreWebPage, decrireNoeud, documentSite, documentVitrine, ICONES_SVG, nomsDeComposantsPages, PALETTE } from '../src/index';
import type { ElementWeb, NoeudWeb } from '../src/index';

const catalogue = new Catalogue(composantsDeBase);
const noeud = (composant: string, proprietes: Record<string, ValeurPropriete> = {}, id = 'n'): Noeud => ({
  id,
  composant,
  proprietes,
  parentId: null,
  enfants: [],
});
const decrire = (composant: string, proprietes: Record<string, ValeurPropriete> = {}, parent?: string): ElementWeb =>
  decrireNoeud(noeud(composant, proprietes), catalogue, parent)!;
/** Tous les éléments d'un sous-arbre (élément, sous-éléments internes), en profondeur. */
function aplatir(e: ElementWeb): ElementWeb[] {
  return [e, ...(e.interne ?? []).flatMap(aplatir)];
}

describe('chaque composant du catalogue a une règle de rendu', () => {
  // Phase 18 : un composant NON VISUEL (Variable) n'a pas de rendu, par définition.
  it.each(catalogue.lister().filter((d) => d.nonVisuel !== true).map((d) => d.nom))('%s', (nom) => {
    expect(aUneRegle(nom)).toBe(true);
    expect(decrire(nom)).not.toBeNull(); // avec les seules valeurs par défaut
  });

  it('chaque icône du catalogue a un dessin', () => {
    for (const icone of ICONES) expect(ICONES_SVG[icone], icone).toMatch(/^M/);
  });
});

describe('conteneurs', () => {
  it('Zone libre : position relative et hauteur minimale ; ses enfants sont placés en x / y', () => {
    expect(decrire('ZoneLibre', { hauteur: 300 }).style).toMatchObject({ position: 'relative', minHeight: '300px' });
    expect(decrire('Bouton', { libelle: 'OK', x: 40, y: 72 }, 'ZoneLibre').style).toMatchObject({ position: 'absolute', left: '40px', top: '72px' });
    // Sans x / y : la valeur par défaut ATTACHÉE (0), lue dans la définition du parent.
    expect(decrire('Bouton', {}, 'ZoneLibre').style).toMatchObject({ left: '0px', top: '0px' });
    // Hors d'une Zone libre : aucun placement.
    expect(decrire('Bouton', {}, 'Conteneur').style['position']).toBeUndefined();
  });

  it('phase 12 : placé à x, un élément « pleine largeur » s’arrête au bord droit', () => {
    expect(decrire('Tableau', { pleineLargeur: true, x: 16, y: 0 }, 'Page').style['width']).toBe('calc(100% - 16px)');
    expect(decrire('Tableau', { pleineLargeur: true, x: 0, y: 0 }, 'Page').style['width']).toBe('100%');
    // Une largeur choisie (phase 10) n'est pas touchée.
    expect(decrire('Tableau', { pleineLargeur: true, largeur: 300, x: 16, y: 0 }, 'ZoneLibre').style['width']).toBe('300px');
    // Hors d'un placement libre : 100 % reste 100 %.
    expect(decrire('Tableau', { pleineLargeur: true }, 'Conteneur').style['width']).toBe('100%');
  });

  it('phase 17 : la rotation est COMMUNE (sauf pour une page) ; 0 = aucune transformation', () => {
    expect(decrire('Bouton', { rotation: -12 }).style['transform']).toBe('rotate(-12deg)');
    expect(decrire('Texte', { rotation: 90 }, 'ZoneLibre').style).toMatchObject({ transform: 'rotate(90deg)', position: 'absolute' });
    expect(decrire('Image').style['transform']).toBeUndefined();
    expect(decrire('Forme', { rotation: 30 }).style['transform']).toBe('rotate(30deg)'); // la rotation des formes (phase 16), devenue commune
    const sans = composantsDeBase.filter((d) => !d.proprietes.some((p) => p.nom === 'rotation')).map((d) => d.nom);
    expect(sans.sort()).toEqual(['Application', 'Modale', 'Page', 'Requete', 'Variable']); // phase 19 : la modale est centrée par translate
  });

  it('phase 10 : largeur, hauteur et fond COMMUNS, dans n’importe quel parent', () => {
    expect(decrire('Bouton', { largeur: 200, hauteur: 60, fond: '#ffcc00' }, 'Conteneur').style).toMatchObject({ width: '200px', height: '60px', backgroundColor: '#ffcc00' });
    expect(decrire('Texte', { fond: 'primaire' }).style['backgroundColor']).toBe('#2f6fde'); // un nom de la palette
    const naturel = decrire('Bouton', {}).style;
    expect(naturel['height']).toBeUndefined();
    expect(naturel['width']).toBeUndefined();
    // Un conteneur : hauteur MINIMALE (le contenu peut l'agrandir).
    expect(decrire('Conteneur', { hauteur: 120 }).style).toMatchObject({ minHeight: '120px' });
    // Image : la largeur choisie remplace « toute la place » ; 0 = toute la place.
    expect(decrire('Image', { largeur: 320 }).style['width']).toBe('320px');
    expect(decrire('Image', { largeur: 0 }).style['width']).toBe('100%');
    // Une Zone libre a 480 px de hauteur minimale par défaut.
    expect(decrire('ZoneLibre').style['minHeight']).toBe('480px');
  });

  it('Grille : n colonnes égales', () => {
    expect(decrire('Grille', { colonnes: 4 }).style).toMatchObject({ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))' });
  });

  it('Section et Carte : un titre facultatif, en sous-élément', () => {
    expect(decrire('Section', { titre: 'Contact' }).interne?.[0]).toMatchObject({ balise: 'h2', texte: 'Contact' });
    expect(decrire('Section', { titre: '' }).interne).toBeUndefined();
    expect(decrire('Carte').balise).toBe('article');
    expect(decrire('Carte', { ombre: false }).style['boxShadow']).toBeUndefined();
  });

  it('Espace : une taille fixe dans le sens du parent', () => {
    expect(decrire('Espace', { taille: 40 }).style).toEqual({ flex: '0 0 40px' });
  });

  it('Liste : chaque enfant enveloppé dans un <li>', () => {
    expect(decrire('Liste', { numerotee: true })).toMatchObject({ balise: 'ol', enveloppe: { balise: 'li' } });
    expect(decrire('Liste').balise).toBe('ul');
  });
});

describe('typographie', () => {
  it.each([['1', 'h1', '2rem'], ['4', 'h4', '1.15rem']])('Titre de niveau %s → <%s>', (niveau, balise, taille) => {
    expect(decrire('Titre', { niveau })).toMatchObject({ balise, style: { fontSize: taille } });
  });

  it('Lien : href, et target + rel seulement pour un nouvel onglet', () => {
    expect(decrire('Lien', { adresse: 'https://a.b' }).attributs).toEqual({ href: 'https://a.b' });
    expect(decrire('Lien', { nouvelOnglet: true }).attributs).toMatchObject({ target: '_blank', rel: 'noopener noreferrer' });
  });
});

describe('formulaires', () => {
  it('Champ texte : une étiquette qui contient son libellé et la zone de saisie', () => {
    const e = decrire('ChampTexte', { libelle: 'Nom', genre: 'motDePasse', indication: 'secret', valeur: 'x', requis: true, desactive: true });
    expect(e.balise).toBe('label');
    expect(e.interne?.[0]).toMatchObject({ balise: 'span', texte: 'Nom *' });
    expect(e.interne?.[1]).toMatchObject({ balise: 'input', desactive: true, attributs: { type: 'password', placeholder: 'secret', value: 'x', required: true } });
  });

  it('Zone de texte : la valeur de départ est le TEXTE du <textarea>', () => {
    expect(decrire('ZoneTexte', { valeur: 'a\nb', lignes: 5 }).interne?.[1]).toMatchObject({ balise: 'textarea', texte: 'a\nb', attributs: { rows: 5 } });
  });

  it('Case à cocher : checked seulement si cochée', () => {
    expect(decrire('CaseACocher', { coche: true }).interne?.[0]?.attributs).toEqual({ type: 'checkbox', checked: true });
    expect(decrire('CaseACocher').interne?.[0]?.attributs).toEqual({ type: 'checkbox' });
  });

  it('Boutons radio : une option par ligne, même nom (unique au nœud), une seule cochée', () => {
    const e = decrire('GroupeRadio', { options: 'A\n\n B \nC', selection: 'B' });
    const radios = aplatir(e).filter((x) => x.balise === 'input');
    expect(radios.map((r) => r.attributs?.['value'])).toEqual(['A', 'B', 'C']); // lignes vides ignorées, espaces retirés
    expect(new Set(radios.map((r) => r.attributs?.['name']))).toEqual(new Set(['groupe-n']));
    expect(radios.filter((r) => r.attributs?.['checked'] === true)).toHaveLength(1);
  });

  it('Liste déroulante : <select> avec ses <option>, l’option choisie marquée selected', () => {
    const select = decrire('ListeDeroulante', { options: 'X\nY', selection: 'Y' }).interne?.[1];
    expect(select?.balise).toBe('select');
    expect(select?.interne?.map((o) => [o.texte, o.attributs?.['selected'] ?? false])).toEqual([['X', false], ['Y', true]]);
  });
});

describe('actions et données', () => {
  it('Icône : un <span> qui porte un <svg> et son tracé', () => {
    const e = decrire('Icone', { icone: 'coeur', taille: 32, description: 'Favori' });
    expect(e).toMatchObject({ balise: 'span', attributs: { role: 'img', 'aria-label': 'Favori' } });
    expect(e.interne?.[0]).toMatchObject({ balise: 'svg', attributs: { width: 32, height: 32, viewBox: '0 0 24 24' } });
    expect(e.interne?.[0]?.interne?.[0]?.attributs?.['d']).toBe(ICONES_SVG['coeur']);
  });

  it('Image : largeur 0 = toute la place ; ajustement', () => {
    const e = decrire('Image', { largeur: 0, hauteur: 0, ajustement: 'contenir' });
    expect(e.style).toMatchObject({ width: '100%', overflow: 'hidden' }); // le cadre (phase 13)
    expect(e.interne?.[0]?.style).toMatchObject({ width: '100%', height: 'auto', objectFit: 'contain' });
    expect(decrire('Image', { source: 'https://x/y.png', description: 'Y' }).interne?.[0]?.attributs).toEqual({ src: 'https://x/y.png', alt: 'Y' });
  });

  it('phase 13 : cadrage (point visible, zoom) sans modifier l’image', () => {
    // Par défaut : le centre, sans zoom.
    const defaut = decrire('Image').interne?.[0]?.style ?? {};
    expect(defaut['objectPosition']).toBe('50% 50%');
    expect(defaut['transform']).toBeUndefined();
    // Un point et un zoom : l'image s'agrandit AUTOUR de ce point, le cadre coupe le reste.
    const img = decrire('Image', { cadrageX: 20, cadrageY: 75, zoom: 150 }).interne?.[0]?.style ?? {};
    expect(img).toMatchObject({ objectPosition: '20% 75%', transform: 'scale(1.5)', transformOrigin: '20% 75%' });
    // Une hauteur choisie : le cadre la prend (propriété commune), l'image le remplit.
    const e = decrire('Image', { hauteur: 120 });
    expect(e.style['height']).toBe('120px');
    expect(e.interne?.[0]?.style['height']).toBe('100%');
  });

  it('Tableau : en-têtes et lignes ; une ligne trop courte est complétée', () => {
    const e = decrire('Tableau', { entetes: 'A;B;C', lignes: '1;2\n3;4;5' });
    const [thead, tbody] = e.interne ?? [];
    expect(thead?.interne?.[0]?.interne?.map((th) => th.texte)).toEqual(['A', 'B', 'C']);
    expect(tbody?.interne?.map((tr) => tr.interne?.map((td) => td.texte ?? ''))).toEqual([['1', '2', ''], ['3', '4', '5']]);
    expect(tbody?.interne?.[1]?.style['backgroundColor']).toBe('#f9fafb'); // rayure
  });

  it('Badge, Avatar (initiales ou photo), Séparateur, Barre de progression bornée', () => {
    expect(decrire('Badge', { variante: 'contour' }).style['backgroundColor']).toBe('#ffffff');
    expect(decrire('Avatar', { initiales: 'JD' }).texte).toBe('JD');
    expect(decrire('Avatar', { image: 'https://x/p.jpg' }).interne?.[0]).toMatchObject({ balise: 'img', attributs: { src: 'https://x/p.jpg' } });
    expect(decrire('Separateur', { epaisseur: 3 }).style['borderTop']).toBe('3px solid #6b7280');
    const barre = decrire('BarreProgression', { valeur: 100 });
    expect(barre.attributs).toMatchObject({ role: 'progressbar', 'aria-valuenow': 100 });
    expect(barre.interne?.[0]?.style['width']).toBe('100%');
  });
});

describe('le document vitrine', () => {
  it('est valide pour le noyau et utilise les composants de la palette (sauf la Modale, qui a besoin d’une variable : voir le site)', () => {
    expect(validerDocument(documentVitrine, catalogue)).toEqual([]);
    const utilises = new Set(Object.values(documentVitrine.noeuds).map((n) => n.composant));
    // Application et Page (phase 8) ne sont pas dans la palette : parents imposés.
    const palette = catalogue.lister().filter((d) => d.parentsPermis === undefined).map((d) => d.nom);
    expect(palette).toHaveLength(26);
    palette.splice(palette.indexOf('Modale'), 1);
    expect([...utilises].sort()).toEqual(palette.sort());
  });

  it('se traduit entièrement en arbre web, enfants de la Zone libre placés', () => {
    const arbre = arbreWeb(documentVitrine, catalogue, { inconnu: 'erreur' });
    const tous: NoeudWeb[] = [];
    const pile = [arbre];
    while (pile.length > 0) {
      const n = pile.pop()!;
      tous.push(n);
      pile.push(...n.enfants);
    }
    expect(tous).toHaveLength(Object.keys(documentVitrine.noeuds).length);
    expect(tous.find((n) => n.id === 'v-l-badge')?.style).toMatchObject({ position: 'absolute', left: '320px', top: '120px' });
  });
});

describe('phase 8 : pages et navigation', () => {
  it('le site est valide', () => {
    expect(validerDocument(documentSite, catalogue)).toEqual([]);
  });

  it('une Page place ses enfants librement, comme une Zone libre', () => {
    expect(decrire('Page', { hauteur: 300 }).style).toMatchObject({ position: 'relative', minHeight: '300px' });
    expect(decrire('Bouton', { x: 5, y: 6 }, 'Page').style).toMatchObject({ position: 'absolute', left: '5px', top: '6px' });
  });

  it('arbreWebPage : une seule page ; un bouton qui mène à une page porte son CHEMIN', () => {
    const accueil = arbreWebPage(documentSite, catalogue, 'p-accueil', { inconnu: 'erreur' });
    expect(accueil.id).toBe('p-accueil');
    const bouton = accueil.enfants.find((e) => e.id === 'a-bouton');
    expect(bouton?.navigation).toBe('/services');
  });

  it('un lien vers une page : adresse interne « #/chemin », sans nouvel onglet', () => {
    const accueil = arbreWebPage(documentSite, catalogue, 'p-accueil', { inconnu: 'erreur' });
    const lien = accueil.enfants[0]?.enfants.find((e) => e.id === 'p-accueil-l-contact');
    expect(lien).toMatchObject({ balise: 'a', navigation: '/contact', attributs: { href: '#/contact' } });
  });

  it('sans page visée (ou page inconnue) : aucune navigation', () => {
    expect(decrire('Bouton', { versPage: '' }).navigation).toBeUndefined();
    expect(decrireNoeud(noeud('Bouton', { versPage: 'x' }), catalogue, undefined, { cheminDePage: () => undefined })?.navigation).toBeUndefined();
  });
});

describe('phase 9 : le thème', () => {
  it('la palette par défaut vient du catalogue (une seule source)', () => {
    expect(PALETTE).toEqual(PALETTE_PAR_DEFAUT);
  });

  it('le site a son thème : bouton primaire prune, fond clair rose pâle', () => {
    const accueil = arbreWebPage(documentSite, catalogue, 'p-accueil', { inconnu: 'erreur' });
    expect(accueil.style['backgroundColor']).toBe('#fdf2f8');
    expect(accueil.enfants.find((e) => e.id === 'a-bouton')?.style['backgroundColor']).toBe('#9d174d');
  });

  it('un document sans Application garde la palette par défaut', () => {
    const arbre = arbreWeb(documentVitrine, catalogue, { inconnu: 'erreur' });
    expect(arbre.enfants[0]?.style['color']).toBe(PALETTE['primaire']); // le titre de la vitrine
  });
});

describe('phase 11 : noms des fichiers de pages', () => {
  it('PascalCase sans accents ; jamais vide, ni « App », ni un chiffre au début ; sans doublon', () => {
    expect(nomsDeComposantsPages(['Accueil', 'Nos services', 'Équipe & valeurs', 'Page 2', '2024', '', 'App', 'Accueil'])).toEqual([
      'Accueil', 'NosServices', 'EquipeValeurs', 'Page2', 'Page2024', 'Page6', 'App2', 'Accueil2',
    ]);
  });
});
