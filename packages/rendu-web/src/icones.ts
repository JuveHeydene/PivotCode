// Les DESSINS des icônes (le modèle ne contient que leur NOM, comme pour les couleurs).
// Tracés au trait sur une grille de 24 × 24, inspirés du jeu d'icônes libre Feather (MIT).
// Un seul attribut `d` par icône : plusieurs sous-chemins séparés par « M ».
export const ICONES_SVG: Readonly<Record<string, string>> = {
  etoile: 'M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z',
  coeur:
    'M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z',
  maison: 'M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM9 22V12h6v10',
  utilisateur: 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 3a4 4 0 1 0 0 8a4 4 0 1 0 0-8z',
  recherche: 'M11 3a8 8 0 1 0 0 16a8 8 0 1 0 0-16zM21 21l-4.35-4.35',
  panier:
    'M9 22a1 1 0 1 0 0-2a1 1 0 1 0 0 2zM20 22a1 1 0 1 0 0-2a1 1 0 1 0 0 2zM1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6',
  courriel: 'M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM22 6l-10 7L2 6',
  cloche: 'M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 0 1-3.46 0',
  calendrier: 'M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM16 2v4M8 2v4M3 10h18',
  info: 'M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20zM12 16v-4M12 8h.01',
  coche: 'M20 6L9 17l-5-5',
  croix: 'M18 6L6 18M6 6l12 12',
  plus: 'M12 5v14M5 12h14',
  fleche: 'M5 12h14M12 5l7 7-7 7',
};
