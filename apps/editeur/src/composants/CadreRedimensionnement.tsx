// Phase 7 : le CADRE DE REDIMENSIONNEMENT de l'élément sélectionné. Phase 10 : pour
// N'IMPORTE QUEL élément (la taille est une propriété commune), pas seulement en zone libre.
// Phase 14 : HUIT poignées (les quatre bords, les quatre coins) qu'on tire à la souris.
// Pendant le geste, seul l'affichage change (aperçu immédiat) ; au lâcher, UNE commande
// `modifier-proprietes` enregistre largeur / hauteur, et x / y si l'élément est placé
// librement et qu'on a tiré un bord gauche ou haut (un seul Ctrl+Z).
//
// Le cadre est dessiné PAR-DESSUS le canevas (calque absolu), et non dans
// l'élément : une <img> ou un <input> ne peuvent pas contenir d'autres éléments.
import { useLayoutEffect, useRef, useState } from 'react';
import type { PointerEvent as PointerEventReact, RefObject } from 'react';
import type { NoeudId, ValeurPropriete } from '@plateforme/noyau';
import { GRILLE } from '../glisser-deposer/regles-depot';
import { angleVers, changeHauteur, changeLargeur, decalageTourne, redimensionner, SENS, versAxesElement } from '../glisser-deposer/regles-redimensionnement';
import type { Redimensionnement, Sens } from '../glisser-deposer/regles-redimensionnement';

type Props = {
  /** Le conteneur du canevas : le cadre est placé par rapport à lui. */
  conteneur: RefObject<HTMLDivElement | null>;
  id: NoeudId;
  grille: boolean;
  onRedimensionner: (id: NoeudId, valeurs: Record<string, ValeurPropriete>) => void;
  /** Change à chaque nouveau document : le cadre se remesure. */
  version: unknown;
  /**
   * Phase 14 : la position (x, y) d'un élément placé LIBREMENT (page, zone libre).
   * Tirer son bord gauche ou haut la déplace, pour que le bord opposé reste en place.
   * Absente en flux : c'est la mise en page qui place l'élément.
   */
  position?: { x: number; y: number } | undefined;
  /**
   * Phase 17 : la rotation de l'élément (degrés), ou undefined s'il ne peut pas tourner.
   * Le cadre tourne avec lui ; une poignée ronde au-dessus le fait tourner.
   */
  rotation?: number | undefined;
};

type Boite = { left: number; top: number; width: number; height: number };
/** Phase 17 : un geste de ROTATION (le centre de l'élément à l'écran, l'angle en cours). */
type GesteRotation = { centre: { x: number; y: number }; element: HTMLElement; angle?: number };
type Geste = { sens: Sens; depart: { x: number; y: number }; largeur: number; hauteur: number; element: HTMLElement; resultat?: Redimensionnement };

const TITRES: Readonly<Record<Sens, string>> = {
  n: 'Tirer pour changer la hauteur (bord haut)',
  s: 'Tirer pour changer la hauteur',
  e: 'Tirer pour changer la largeur',
  w: 'Tirer pour changer la largeur (bord gauche)',
  ne: 'Tirer pour changer la largeur et la hauteur',
  nw: 'Tirer pour changer la largeur et la hauteur',
  se: 'Tirer pour changer la largeur et la hauteur',
  sw: 'Tirer pour changer la largeur et la hauteur',
};

/** L'élément DOM du nœud dans le canevas (sans sélecteur CSS à échapper). */
function elementDuNoeud(conteneur: HTMLElement, id: NoeudId): HTMLElement | undefined {
  return [...conteneur.querySelectorAll<HTMLElement>('[data-noeud-id]')].find((e) => e.getAttribute('data-noeud-id') === id);
}

/**
 * Le cadre de l'élément, en coordonnées du conteneur (défilement compris).
 * Phase 17 : pour un élément TOURNÉ, le rectangle de l'écran est celui qui l'englobe ;
 * le cadre garde la taille de l'élément (offsetWidth / offsetHeight), centrée au même
 * point, et tourne avec lui.
 */
function mesurerBoite(c: HTMLElement | null, id: NoeudId, tourne: boolean): Boite | null {
  const element = c === null ? undefined : elementDuNoeud(c, id);
  if (c === null || element === undefined) return null;
  const r = element.getBoundingClientRect();
  const rc = c.getBoundingClientRect();
  const largeur = tourne ? element.offsetWidth : r.width;
  const hauteur = tourne ? element.offsetHeight : r.height;
  const cx = r.left + r.width / 2 - rc.left + c.scrollLeft;
  const cy = r.top + r.height / 2 - rc.top + c.scrollTop;
  return { left: cx - largeur / 2, top: cy - hauteur / 2, width: largeur, height: hauteur };
}

/** Garde l'ancien objet s'il est identique : React ne réaffiche pas pour rien. */
function memeBoite(avant: Boite | null, apres: Boite | null): Boite | null {
  if (avant === null || apres === null) return apres;
  return avant.left === apres.left && avant.top === apres.top && avant.width === apres.width && avant.height === apres.height ? avant : apres;
}

export function CadreRedimensionnement({ conteneur, id, grille, onRedimensionner, version, position, rotation }: Props) {
  const [boite, setBoite] = useState<Boite | null>(null);
  const geste = useRef<Geste | null>(null);
  const rotationGeste = useRef<GesteRotation | null>(null);
  // Pendant un geste de rotation, l'angle affiché (le modèle ne change qu'au lâcher).
  const [angleEnCours, setAngleEnCours] = useState<number | null>(null);
  const angle = angleEnCours ?? rotation ?? 0;
  const tourne = angle !== 0;

  // Remesure après chaque rendu du document, et quand la fenêtre change de taille.
  // C'est le cas d'usage d'un effet de mise en page : lire le DOM APRÈS le rendu
  // (la taille réelle de l'élément n'existe qu'à l'écran), puis afficher le cadre.
  useLayoutEffect(() => {
    const mettreAJour = () => setBoite((b) => memeBoite(b, mesurerBoite(conteneur.current, id, tourne)));
    // oxlint-disable-next-line react/set-state-in-effect
    mettreAJour();
    window.addEventListener('resize', mettreAJour);
    return () => window.removeEventListener('resize', mettreAJour);
  }, [conteneur, id, version, tourne]);

  /** Pendant un geste : le cadre suit l'élément. */
  function mesurer() {
    setBoite((b) => memeBoite(b, mesurerBoite(conteneur.current, id, tourne)));
  }

  // --- Phase 17 : la poignée de ROTATION ---
  function debuterRotation(e: PointerEventReact) {
    const c = conteneur.current;
    const element = c === null ? undefined : elementDuNoeud(c, id);
    if (element === undefined) return;
    e.preventDefault();
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    const r = element.getBoundingClientRect();
    rotationGeste.current = { centre: { x: r.left + r.width / 2, y: r.top + r.height / 2 }, element };
  }

  function tourner(e: PointerEventReact) {
    const g = rotationGeste.current;
    if (g === null || !Number.isFinite(e.clientX) || !Number.isFinite(e.clientY)) return;
    // Maj : par pas de 15° (0, 15, 30, 45…), comme dans les logiciels de dessin.
    g.angle = angleVers(g.centre, { x: e.clientX, y: e.clientY }, e.shiftKey ? 15 : 1);
    g.element.style.transform = g.angle === 0 ? '' : `rotate(${g.angle}deg)`; // aperçu immédiat
    setAngleEnCours(g.angle);
  }

  function terminerRotation() {
    const g = rotationGeste.current;
    rotationGeste.current = null;
    setAngleEnCours(null);
    if (g?.angle !== undefined && g.angle !== (rotation ?? 0)) onRedimensionner(id, { rotation: g.angle });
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
    // Phase 17 : pour un élément tourné, le déplacement est lu dans SES axes.
    const deplacement = versAxesElement({ x: e.clientX - g.depart.x, y: e.clientY - g.depart.y }, angle);
    const r = redimensionner(g.sens, { largeur: g.largeur, hauteur: g.hauteur }, deplacement, pas, position);
    g.resultat = r;
    // Aperçu immédiat, sans commande : seul l'affichage change pendant le geste.
    if (changeLargeur(g.sens)) g.element.style.width = `${r.largeur}px`;
    if (changeHauteur(g.sens)) g.element.style.height = `${r.hauteur}px`;
    if (position !== undefined) {
      const d = decalageTourne(r, { largeur: g.largeur, hauteur: g.hauteur }, angle);
      g.element.style.left = `${position.x + d.x}px`;
      g.element.style.top = `${position.y + d.y}px`;
    }
    mesurer();
  }

  function terminer() {
    const g = geste.current;
    geste.current = null;
    if (g?.resultat === undefined) return;
    const r = g.resultat;
    const valeurs: Record<string, ValeurPropriete> = {};
    if (changeLargeur(g.sens)) valeurs['largeur'] = r.largeur;
    if (changeHauteur(g.sens)) valeurs['hauteur'] = r.hauteur;
    // Phase 17 : pour un élément tourné, la position compense la rotation (le bord opposé reste à l'écran).
    const d = decalageTourne(r, { largeur: g.largeur, hauteur: g.hauteur }, angle);
    if (position !== undefined && d.x !== 0) valeurs['x'] = Math.max(0, position.x + d.x);
    if (position !== undefined && d.y !== 0) valeurs['y'] = Math.max(0, position.y + d.y);
    onRedimensionner(id, valeurs);
  }

  if (boite === null) return null;
  const poignee = (sens: Sens) => (
    <span
      key={sens}
      className={`poignee poignee-${sens}`}
      role="presentation"
      title={TITRES[sens]}
      data-poignee={sens}
      onPointerDown={(e) => debuter(sens, e)}
      onPointerMove={bouger}
      onPointerUp={terminer}
      onPointerCancel={terminer}
      onClick={(e) => e.stopPropagation()}
    />
  );
  return (
    <div className="cadre-redimensionnement" style={{ ...boite, ...(angle === 0 ? {} : { transform: `rotate(${angle}deg)` }) }} aria-hidden="true">
      {SENS.map(poignee)}
      {rotation !== undefined && (
        <span
          className="poignee-rotation"
          role="presentation"
          title="Tirer pour faire tourner (Maj : par 15°)"
          data-poignee="rotation"
          onPointerDown={debuterRotation}
          onPointerMove={tourner}
          onPointerUp={terminerRotation}
          onPointerCancel={terminerRotation}
          onClick={(e) => e.stopPropagation()}
        />
      )}
      {/* L'angle reste lisible : il tourne en sens inverse du cadre. */}
      {angleEnCours !== null && (
        <span className="angle-en-cours" style={{ transform: `translateX(-50%) rotate(${-angleEnCours}deg)` }}>
          {angleEnCours}°
        </span>
      )}
    </div>
  );
}
