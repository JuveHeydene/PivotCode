// Le glisser-déposer branché sur les événements HTML5 du navigateur (dragstart,
// dragover, drop…). Les décisions sont prises par les fonctions pures de
// regles-depot.ts ; ce hook ne fait que lire la souris et envoyer la commande.
//
// Phase 5 : dans une Zone libre, l'élément est posé LÀ OÙ on le lâche (x, y) ;
// un repère montre l'emplacement pendant le survol.
// Phase 6 : au pixel près par défaut ; la grille de 8 px est une option, et la
// touche Alt inverse le réglage le temps d'un geste (D96).
import { useState } from 'react';
import type { DragEvent } from 'react';
import { trouverNoeud } from '@plateforme/noyau';
import type { Commande, DocumentPivot, NoeudId, ResultatExecution, ValeurPropriete } from '@plateforme/noyau';
import type { IndexCatalogue } from '../outils-editeur';
import { axeDesEnfants, cibleDepot, depotPermis, estLibre, GRILLE, positionEnCascade, positionLibre, zoneDepot } from './regles-depot';
import type { Axe, Glisse, Point, Zone } from './regles-depot';

/** Où l'on se trouve dans l'interface : l'arbre est toujours vertical. */
export type Contexte = 'canevas' | 'arbre';

/** Repère affiché dans une zone libre pendant le survol : où l'élément va être posé. */
export type Marqueur = { readonly x: number; readonly y: number; readonly largeur: number; readonly hauteur: number };

/** Ce qu'un composant (canevas, arbre, palette) reçoit pour participer au glisser-déposer. */
export type GestionGlisser = {
  debuter: (glisse: Glisse, e: DragEvent) => void;
  survoler: (id: NoeudId, contexte: Contexte, e: DragEvent) => void;
  quitter: (id: NoeudId) => void;
  deposer: (id: NoeudId, contexte: Contexte, e: DragEvent) => void;
  terminer: () => void;
  /** Classe CSS d'indication pour cet élément (ligne avant / après, fond dedans), ou undefined. */
  indication: (id: NoeudId, contexte: Contexte) => string | undefined;
  /** Repère de placement à dessiner DANS cette zone libre, ou undefined. */
  marqueur: (id: NoeudId) => Marqueur | undefined;
  enCours: boolean;
};

/** Où l'élément tombera : parent, rang, zone ; et, dans une zone libre, sa position. */
type Resultat = { parentId: NoeudId; position: number; zone: Zone; axe: Axe; point?: Point };

type Survol = { id: NoeudId; contexte: Contexte; zone: Zone; axe: Axe; parentId: NoeudId; point?: Point };

/** Comment l'élément est tenu : décalage depuis son coin, et sa taille (pour le repère). */
type Prise = { decalage: Point; largeur: number; hauteur: number };

/** L'élément DOM du nœud `id`, en remontant depuis `element` (sans sélecteur CSS à échapper). */
function ancetreDuNoeud(element: HTMLElement, id: NoeudId): HTMLElement | null {
  let courant = element.parentElement;
  while (courant !== null && courant.getAttribute('data-noeud-id') !== id) courant = courant.parentElement;
  return courant;
}

const PRISE_PAR_DEFAUT: Prise = { decalage: { x: 0, y: 0 }, largeur: 120, hauteur: 32 };

export function useGlisserDeposer(
  document: DocumentPivot,
  index: IndexCatalogue,
  executer: (commande: Commande) => ResultatExecution,
  selectionner: (id: NoeudId) => void,
  grille = false,
): GestionGlisser {
  const [glisse, setGlisse] = useState<Glisse | null>(null);
  const [prise, setPrise] = useState<Prise>(PRISE_PAR_DEFAUT);
  const [survol, setSurvol] = useState<Survol | null>(null);

  /** Dépôt libre DANS la zone dont l'élément DOM est `zone` (identifiant `zoneId`). */
  function enZoneLibre(zoneId: NoeudId, zone: Element | null, e: DragEvent, rang: number): Resultat | null {
    if (glisse === null || !(zone instanceof HTMLElement) || !depotPermis(document, index, glisse, zoneId)) return null;
    // Alt inverse le réglage : grille active ⇒ au pixel, et inversement.
    // (`=== true` : un événement simulé peut ne pas avoir de altKey du tout.)
    const pas = grille !== (e.altKey === true) ? GRILLE : 1;
    const point = positionLibre(
      zone.getBoundingClientRect(),
      { x: zone.clientLeft, y: zone.clientTop },
      { x: e.clientX, y: e.clientY },
      prise.decalage,
      pas,
    );
    return { parentId: zoneId, position: rang, zone: 'libre', axe: 'vertical', point };
  }

  /** Rang à donner dans une zone libre : on GARDE le sien si l'on y est déjà (seule la position change). */
  function rangDans(zoneId: NoeudId): number {
    const zone = trouverNoeud(document, zoneId);
    if (zone === undefined) return 0;
    const sans = zone.enfants.filter((id) => glisse?.type !== 'deplacer' || id !== glisse.id);
    const actuel = glisse?.type === 'deplacer' ? zone.enfants.indexOf(glisse.id) : -1;
    return actuel === -1 ? sans.length : actuel;
  }

  function calculer(id: NoeudId, contexte: Contexte, e: DragEvent): Resultat | null {
    if (glisse === null) return null;
    const noeud = trouverNoeud(document, id);
    if (noeud === undefined) return null;
    const element = e.currentTarget as HTMLElement;

    if (contexte === 'canevas') {
      // 1. On survole une zone libre : on pose à l'endroit exact, partout dans la zone.
      if (estLibre(index, noeud.composant) && !(glisse.type === 'deplacer' && glisse.id === id)) {
        return enZoneLibre(id, element, e, rangDans(id));
      }
      // 2. On survole un ENFANT d'une zone libre : on pose dans la zone, à l'endroit exact,
      //    sauf au milieu d'un conteneur, qui reçoit alors l'élément « dedans ».
      const parent = noeud.parentId === null ? undefined : trouverNoeud(document, noeud.parentId);
      if (parent !== undefined && estLibre(index, parent.composant)) {
        const accepte = index.get(noeud.composant)?.accepteEnfants ?? false;
        const soiMeme = glisse.type === 'deplacer' && glisse.id === id;
        const auMilieu = zoneDepot(element.getBoundingClientRect(), { x: e.clientX, y: e.clientY }, 'vertical', true) === 'dedans';
        if (!accepte || soiMeme || !auMilieu) {
          return enZoneLibre(parent.id, ancetreDuNoeud(element, parent.id), e, rangDans(parent.id));
        }
      }
    }

    // 3. Cas général (phase 3) : avant, après ou dedans.
    const axe: Axe = contexte === 'arbre' ? 'vertical' : axeDesEnfants(document, noeud.parentId);
    const zone = zoneDepot(element.getBoundingClientRect(), { x: e.clientX, y: e.clientY }, axe, index.get(noeud.composant)?.accepteEnfants ?? false);
    const cible = cibleDepot(document, id, zone, glisse.type === 'deplacer' ? glisse.id : undefined);
    if (cible === null || !depotPermis(document, index, glisse, cible.parentId)) return null;
    return { ...cible, axe };
  }

  /** Propriétés attachées à envoyer avec la commande (position x / y), si le parent est libre. */
  function placement(r: Resultat, deplace?: NoeudId): Record<string, ValeurPropriete> {
    if (r.point !== undefined) return { x: r.point.x, y: r.point.y };
    const parent = trouverNoeud(document, r.parentId);
    if (!estLibre(index, parent?.composant)) return {};
    // Dépôt dans une zone libre sans position (depuis l'arbre) : on garde la position
    // actuelle si l'élément y est déjà, sinon on en propose une en cascade.
    const dejaDedans = deplace !== undefined && trouverNoeud(document, deplace)?.parentId === r.parentId;
    return dejaDedans ? {} : { ...positionEnCascade(document, r.parentId) };
  }

  function terminer() {
    setGlisse(null);
    setSurvol(null);
    setPrise(PRISE_PAR_DEFAUT);
  }

  return {
    enCours: glisse !== null,
    debuter(nouveau, e) {
      e.stopPropagation(); // dans le canevas, seul l'élément le plus profond démarre le glissement
      // Firefox exige des données pour démarrer un glissement. On ne les relit pas :
      // pendant le survol, le navigateur les cache (mode protégé), d'où l'état React `glisse`.
      e.dataTransfer?.setData('text/plain', nouveau.type === 'nouveau' ? nouveau.composant : nouveau.id);
      if (e.dataTransfer) e.dataTransfer.effectAllowed = nouveau.type === 'nouveau' ? 'copy' : 'move';
      // Où l'élément est tenu (marge comprise), pour le poser sans « saut » dans une zone libre.
      const element = e.currentTarget as HTMLElement | null;
      if (nouveau.type === 'deplacer' && element?.hasAttribute('data-noeud-id')) {
        const rect = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        // Sans position de souris connue (événement simulé), on tient l'élément par son coin.
        const sx = Number.isFinite(e.clientX) ? e.clientX : rect.left;
        const sy = Number.isFinite(e.clientY) ? e.clientY : rect.top;
        setPrise({
          decalage: {
            x: sx - rect.left + (Number.parseFloat(style.marginLeft) || 0),
            y: sy - rect.top + (Number.parseFloat(style.marginTop) || 0),
          },
          largeur: rect.width,
          hauteur: rect.height,
        });
      } else {
        setPrise(PRISE_PAR_DEFAUT);
      }
      setGlisse(nouveau);
    },
    survoler(id, contexte, e) {
      e.stopPropagation();
      const resultat = calculer(id, contexte, e);
      if (resultat === null) {
        if (survol?.id === id) setSurvol(null);
        return; // pas de preventDefault : le navigateur affiche « dépôt interdit »
      }
      e.preventDefault(); // autorise le dépôt
      if (e.dataTransfer) e.dataTransfer.dropEffect = glisse?.type === 'nouveau' ? 'copy' : 'move';
      const memePoint = survol?.point?.x === resultat.point?.x && survol?.point?.y === resultat.point?.y;
      if (survol?.id !== id || survol.zone !== resultat.zone || survol.contexte !== contexte || survol.parentId !== resultat.parentId || !memePoint) {
        setSurvol({
          id,
          contexte,
          zone: resultat.zone,
          axe: resultat.axe,
          parentId: resultat.parentId,
          ...(resultat.point === undefined ? {} : { point: resultat.point }),
        });
      }
    },
    quitter(id) {
      if (survol?.id === id) setSurvol(null);
    },
    deposer(id, contexte, e) {
      e.preventDefault();
      e.stopPropagation();
      const resultat = calculer(id, contexte, e);
      const g = glisse;
      terminer();
      if (resultat === null || g === null) return;
      if (g.type === 'nouveau') {
        const proprietes = { ...g.proprietes, ...placement(resultat) };
        const r = executer({
          type: 'ajouter-noeud',
          parentId: resultat.parentId,
          composant: g.composant,
          position: resultat.position,
          ...(Object.keys(proprietes).length > 0 ? { proprietes } : {}),
        });
        const ajout = r.succes ? r.evenements.find((ev) => ev.type === 'noeud-ajoute') : undefined;
        if (ajout !== undefined) selectionner(ajout.id);
      } else {
        const proprietes = placement(resultat, g.id);
        const r = executer({
          type: 'deplacer-noeud',
          id: g.id,
          nouveauParentId: resultat.parentId,
          position: resultat.position,
          ...(Object.keys(proprietes).length > 0 ? { proprietes } : {}),
        });
        if (r.succes) selectionner(g.id);
      }
    },
    terminer,
    indication(id, contexte) {
      if (survol === null || survol.contexte !== contexte) return undefined;
      // Dépôt libre : c'est la ZONE qui s'allume, même si la souris est sur un de ses enfants.
      if (survol.zone === 'libre') return survol.parentId === id ? 'depot-libre' : undefined;
      if (survol.id !== id) return undefined;
      return survol.zone === 'dedans' ? 'depot-dedans' : `depot-${survol.zone}-${survol.axe === 'vertical' ? 'v' : 'h'}`;
    },
    marqueur(id) {
      if (survol?.zone !== 'libre' || survol.parentId !== id || survol.point === undefined) return undefined;
      return { x: survol.point.x, y: survol.point.y, largeur: prise.largeur, hauteur: prise.hauteur };
    },
  };
}
