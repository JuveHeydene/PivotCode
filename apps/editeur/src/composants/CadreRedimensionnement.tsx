// Phase 7 : le CADRE DE REDIMENSIONNEMENT de l'élément sélectionné. Phase 10 : pour
// N'IMPORTE QUEL élément (la taille est une propriété commune), pas seulement en zone libre.
// Trois poignées (bord droit, bord bas, coin) qu'on tire à la souris. Pendant le
// geste, seul l'affichage change (aperçu immédiat) ; au lâcher, UNE commande
// `modifier-proprietes` enregistre largeur / hauteur (un seul Ctrl+Z).
//
// Le cadre est dessiné PAR-DESSUS le canevas (calque absolu), et non dans
// l'élément : une <img> ou un <input> ne peuvent pas contenir d'autres éléments.
import { useLayoutEffect, useRef, useState } from 'react';
import type { PointerEvent as PointerEventReact, RefObject } from 'react';
import type { NoeudId, ValeurPropriete } from '@plateforme/noyau';
import { GRILLE } from '../glisser-deposer/regles-depot';
import { tailleRedimensionnee } from '../glisser-deposer/regles-redimensionnement';
import type { Sens } from '../glisser-deposer/regles-redimensionnement';

type Props = {
  /** Le conteneur du canevas : le cadre est placé par rapport à lui. */
  conteneur: RefObject<HTMLDivElement | null>;
  id: NoeudId;
  grille: boolean;
  onRedimensionner: (id: NoeudId, valeurs: Record<string, ValeurPropriete>) => void;
  /** Change à chaque nouveau document : le cadre se remesure. */
  version: unknown;
};

type Boite = { left: number; top: number; width: number; height: number };
type Geste = { sens: Sens; depart: { x: number; y: number }; largeur: number; hauteur: number; element: HTMLElement; resultat?: { largeur: number; hauteur: number } };

/** L'élément DOM du nœud dans le canevas (sans sélecteur CSS à échapper). */
function elementDuNoeud(conteneur: HTMLElement, id: NoeudId): HTMLElement | undefined {
  return [...conteneur.querySelectorAll<HTMLElement>('[data-noeud-id]')].find((e) => e.getAttribute('data-noeud-id') === id);
}

/** Le cadre de l'élément, en coordonnées du conteneur (défilement compris). */
function mesurerBoite(c: HTMLElement | null, id: NoeudId): Boite | null {
  const element = c === null ? undefined : elementDuNoeud(c, id);
  if (c === null || element === undefined) return null;
  const r = element.getBoundingClientRect();
  const rc = c.getBoundingClientRect();
  return { left: r.left - rc.left + c.scrollLeft, top: r.top - rc.top + c.scrollTop, width: r.width, height: r.height };
}

/** Garde l'ancien objet s'il est identique : React ne réaffiche pas pour rien. */
function memeBoite(avant: Boite | null, apres: Boite | null): Boite | null {
  if (avant === null || apres === null) return apres;
  return avant.left === apres.left && avant.top === apres.top && avant.width === apres.width && avant.height === apres.height ? avant : apres;
}

export function CadreRedimensionnement({ conteneur, id, grille, onRedimensionner, version }: Props) {
  const [boite, setBoite] = useState<Boite | null>(null);
  const geste = useRef<Geste | null>(null);

  // Remesure après chaque rendu du document, et quand la fenêtre change de taille.
  // C'est le cas d'usage d'un effet de mise en page : lire le DOM APRÈS le rendu
  // (la taille réelle de l'élément n'existe qu'à l'écran), puis afficher le cadre.
  useLayoutEffect(() => {
    const mettreAJour = () => setBoite((b) => memeBoite(b, mesurerBoite(conteneur.current, id)));
    // oxlint-disable-next-line react/set-state-in-effect
    mettreAJour();
    window.addEventListener('resize', mettreAJour);
    return () => window.removeEventListener('resize', mettreAJour);
  }, [conteneur, id, version]);

  /** Pendant un geste : le cadre suit l'élément. */
  function mesurer() {
    setBoite((b) => memeBoite(b, mesurerBoite(conteneur.current, id)));
  }

  function debuter(sens: Sens, e: PointerEventReact) {
    const c = conteneur.current;
    const element = c === null ? undefined : elementDuNoeud(c, id);
    if (element === undefined) return;
    e.preventDefault();
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    geste.current = {
      sens,
      depart: { x: Number.isFinite(e.clientX) ? e.clientX : 0, y: Number.isFinite(e.clientY) ? e.clientY : 0 },
      largeur: element.offsetWidth,
      hauteur: element.offsetHeight,
      element,
    };
  }

  function bouger(e: PointerEventReact) {
    const g = geste.current;
    if (g === null || !Number.isFinite(e.clientX) || !Number.isFinite(e.clientY)) return;
    // Alt inverse le réglage de la grille, comme pour le placement (D97).
    const pas = grille !== (e.altKey === true) ? GRILLE : 1;
    const taille = tailleRedimensionnee(g.sens, { largeur: g.largeur, hauteur: g.hauteur }, { x: e.clientX - g.depart.x, y: e.clientY - g.depart.y }, pas);
    g.resultat = taille;
    // Aperçu immédiat, sans commande : seul l'affichage change pendant le geste.
    if (g.sens !== 's') g.element.style.width = `${taille.largeur}px`;
    if (g.sens !== 'e') g.element.style.height = `${taille.hauteur}px`;
    mesurer();
  }

  function terminer() {
    const g = geste.current;
    geste.current = null;
    if (g?.resultat === undefined) return;
    const valeurs: Record<string, ValeurPropriete> = {};
    if (g.sens !== 's') valeurs['largeur'] = g.resultat.largeur;
    if (g.sens !== 'e') valeurs['hauteur'] = g.resultat.hauteur;
    onRedimensionner(id, valeurs);
  }

  if (boite === null) return null;
  const poignee = (sens: Sens, titre: string) => (
    <span
      className={`poignee poignee-${sens}`}
      role="presentation"
      title={titre}
      data-poignee={sens}
      onPointerDown={(e) => debuter(sens, e)}
      onPointerMove={bouger}
      onPointerUp={terminer}
      onPointerCancel={terminer}
      onClick={(e) => e.stopPropagation()}
    />
  );
  return (
    <div className="cadre-redimensionnement" style={boite} aria-hidden="true">
      {poignee('e', 'Tirer pour changer la largeur')}
      {poignee('s', 'Tirer pour changer la hauteur')}
      {poignee('se', 'Tirer pour changer la largeur et la hauteur')}
    </div>
  );
}
