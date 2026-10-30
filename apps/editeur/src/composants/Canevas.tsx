// Le canevas AFFICHE l'arbre web produit par @plateforme/rendu-web : les mêmes
// règles que celles des générateurs React et Vue. Il ne connaît aucun nom de
// composant : il crée simplement l'élément HTML décrit (balise, style, texte,
// attributs, sous-éléments), avec la MÊME traduction des attributs que le
// générateur React (`attributsReact`, D87).
//
// Deux modes :
// - édition : chaque élément est cliquable (sélection), avec des repères visuels ;
//   les champs, cases et liens sont INERTES (on les sélectionne, on ne les utilise pas) ;
// - aperçu  : le rendu exact, sans aucune décoration, comme dans l'application exportée.
import { createElement, useContext, useRef } from 'react';
import type { CSSProperties, DragEvent, MouseEvent, ReactNode } from 'react';
import { trouverNoeud } from '@plateforme/noyau';
import type { Catalogue, DocumentPivot, NoeudId, ValeurPropriete } from '@plateforme/noyau';
import { attributsReact, texteReact } from '@plateforme/generateur-react';
import { arbreWeb, arbreWebPage, BALISES_VIDES } from '@plateforme/rendu-web';
import type { ElementWeb, NoeudWeb } from '@plateforme/rendu-web';
import type { GestionGlisser } from '../glisser-deposer/use-glisser-deposer';
import { CadreRedimensionnement } from './CadreRedimensionnement';
import { STYLE_NOTIFICATION, STYLE_ZONE_NOTIFICATIONS } from '@plateforme/rendu-web';
import { ContexteLogique, texteLieAffiche } from '../logique-canevas';
import type { LogiqueCanevas, Notification } from '../logique-canevas';

type Props = {
  document: DocumentPivot;
  catalogue: Catalogue;
  selectionId: NoeudId | null;
  onSelectionner: (id: NoeudId | null) => void;
  apercu: boolean;
  glisser?: GestionGlisser;
  /** Grille magnétique active : les zones libres affichent leurs points (phase 6). */
  grille?: boolean;
  /** Redimensionner un élément de zone libre (phase 7) : une seule commande. */
  onRedimensionner?: (id: NoeudId, valeurs: Record<string, ValeurPropriete>) => void;
  /** Phase 8 : la PAGE affichée (absent : tout le document, s'il n'a qu'une page). */
  pageId?: NoeudId | undefined;
  /** Phase 8 : en aperçu, un bouton ou un lien vers une page la fait afficher. */
  onNaviguer?: (chemin: string) => void;
  /** Phase 13 : un fichier image lâché SUR une image (ou un avatar) la remplace. */
  onDeposerImage?: (id: NoeudId, fichier: File) => void;
  /** Phase 18 : les valeurs des variables, et (en aperçu) l'exécution des actions. */
  logique?: LogiqueCanevas;
  /** Phase 18 : les notifications en cours (aperçu). */
  notifications?: readonly Notification[];
};

export function Canevas({
  document,
  catalogue,
  selectionId,
  onSelectionner,
  apercu,
  glisser,
  grille = false,
  onRedimensionner,
  pageId,
  onNaviguer,
  onDeposerImage,
  logique = { valeurs: {} },
  notifications = [],
}: Props) {
  const arbre =
    pageId === undefined ? arbreWeb(document, catalogue, { inconnu: 'remplacer' }) : arbreWebPage(document, catalogue, pageId, { inconnu: 'remplacer' });
  const conteneur = useRef<HTMLDivElement>(null);
  // Phase 10 : le cadre de redimensionnement apparaît pour TOUT élément qui a les
  // propriétés communes largeur et hauteur (lu dans le catalogue), sauf la racine
  // affichée (la page, ou le document d'une seule page).
  const selection = selectionId === null ? undefined : trouverNoeud(document, selectionId);
  const racineAffichee = pageId ?? document.racineId;
  const redimensionnable =
    selection !== undefined &&
    selection.id !== racineAffichee &&
    catalogue.trouverPropriete(selection.composant, 'largeur') !== undefined &&
    catalogue.trouverPropriete(selection.composant, 'hauteur') !== undefined;
  // Phase 14 : un élément placé LIBREMENT (son parent lui attache x et y) se déplace quand
  // on tire son bord gauche ou haut ; le bord opposé reste en place.
  const parent = selection?.parentId ? trouverNoeud(document, selection.parentId) : undefined;
  const libre = parent !== undefined && catalogue.proprietesAttachees(parent.composant).some((p) => p.nom === 'x');
  const nombre = (v: unknown) => (typeof v === 'number' ? v : 0);
  const position = libre && selection !== undefined ? { x: nombre(selection.proprietes['x']), y: nombre(selection.proprietes['y']) } : undefined;
  // Phase 17 : la rotation, si le composant en a une (pas une page).
  const rotation = selection !== undefined && catalogue.trouverPropriete(selection.composant, 'rotation') !== undefined ? nombre(selection.proprietes['rotation']) : undefined;
  return (
    <div
      ref={conteneur}
      className={`canevas${apercu ? ' mode-apercu' : ''}${grille ? ' avec-grille' : ''}`}
      data-testid="canevas"
      onClick={apercu ? undefined : () => onSelectionner(null)}
    >
      <ContexteLogique.Provider value={logique}>
        <RenduWeb
          noeud={arbre}
          selectionId={selectionId}
          onSelectionner={onSelectionner}
          apercu={apercu}
          glisser={glisser}
          catalogue={catalogue}
          onNaviguer={onNaviguer}
          onDeposerImage={onDeposerImage}
          estRacine
        />
      </ContexteLogique.Provider>
      {/* Phase 18 : les notifications, comme dans l'application générée (ici, en bas du canevas). */}
      {notifications.length > 0 && (
        <div role="status" aria-live="polite" className="zone-notifications" style={{ ...(STYLE_ZONE_NOTIFICATIONS as CSSProperties), position: 'absolute' }}>
          {notifications.map((n) => (
            <div key={n.id} className="notification" style={STYLE_NOTIFICATION as CSSProperties}>
              {n.message}
            </div>
          ))}
        </div>
      )}
      {!apercu && redimensionnable && selectionId !== null && onRedimensionner !== undefined && glisser?.enCours !== true && (
        <CadreRedimensionnement
          conteneur={conteneur}
          id={selectionId}
          grille={grille}
          onRedimensionner={onRedimensionner}
          version={document}
          position={position}
          rotation={rotation}
        />
      )}
    </div>
  );
}

type PropsRendu = {
  noeud: NoeudWeb;
  selectionId: NoeudId | null;
  onSelectionner: (id: NoeudId | null) => void;
  apercu: boolean;
  glisser?: GestionGlisser | undefined;
  catalogue: Catalogue;
  onNaviguer?: ((chemin: string) => void) | undefined;
  onDeposerImage?: ((id: NoeudId, fichier: File) => void) | undefined;
  estRacine?: boolean;
};

/** Phase 13 : on glisse un FICHIER (depuis le bureau), et non un élément de l'éditeur. */
const glisseUnFichier = (e: DragEvent) => e.dataTransfer?.types.includes('Files') === true;

/**
 * Les props React d'un élément : attributs traduits pour React, et style.
 * En édition, un élément du MODÈLE désactivé n'a pas `disabled`, sinon il ne
 * recevrait plus le clic et ne pourrait plus être sélectionné (décision D29).
 */
function propsReact(e: ElementWeb, apercu: boolean, estNoeud: boolean): Record<string, unknown> {
  const props: Record<string, unknown> = {};
  for (const [nom, valeur] of attributsReact(e)) {
    if (nom === 'disabled' && !apercu && estNoeud) props['aria-disabled'] = true;
    else props[nom] = valeur;
  }
  if (Object.keys(e.style).length > 0) props['style'] = e.style as CSSProperties;
  return props;
}

/**
 * Un élément et son contenu (texte, puis enfants), sauf pour un élément vide (<input>, <img>…).
 * Phase 18 : un texte LIÉ est affiché avec les valeurs des variables.
 */
function creer(e: ElementWeb, props: Record<string, unknown>, contenu: ReactNode[], valeurs: Readonly<Record<string, unknown>>) {
  const texte = e.texteLie !== undefined ? texteLieAffiche(e.texteLie, valeurs) : texteReact(e);
  return BALISES_VIDES.has(e.balise) ? createElement(e.balise, props) : createElement(e.balise, props, texte, ...contenu);
}

/** Un sous-élément produit par une règle (étiquette, cellule, dessin d'icône) : aucun nœud du modèle. */
function RenduInterne({ element, apercu }: { element: ElementWeb; apercu: boolean }) {
  const { valeurs } = useContext(ContexteLogique);
  const props = propsReact(element, apercu, false);
  // En édition, les sous-éléments ne réagissent pas à la souris : le clic atteint le nœud (CSS .interne).
  if (!apercu) props['className'] = 'interne';
  const contenu = (element.interne ?? []).map((i, rang) => <RenduInterne key={rang} element={i} apercu={apercu} />);
  return creer(element, props, contenu, valeurs);
}

function RenduWeb({ noeud, selectionId, onSelectionner, apercu, glisser, catalogue, onNaviguer, onDeposerImage, estRacine = false }: PropsRendu) {
  const logique = useContext(ContexteLogique);
  const attributs: Record<string, unknown> = { 'data-noeud-id': noeud.id, ...propsReact(noeud, apercu, true) };
  // Un lien ne fait jamais quitter l'éditeur, même en aperçu. Phase 8 : un bouton ou
  // un lien vers une PAGE de l'application affiche cette page (aperçu seulement).
  const sansNavigation = (e: MouseEvent) => {
    if (noeud.balise === 'a') e.preventDefault();
    if (noeud.desactive ?? false) return;
    // Phase 18 : d'abord les actions, puis la page (même ordre que le code généré).
    if (noeud.actions !== undefined) logique.executer?.(noeud.actions);
    if (noeud.navigation !== undefined) onNaviguer?.(noeud.navigation);
  };
  if (apercu) {
    attributs['onClick'] = sansNavigation;
  } else {
    const indication = glisser?.indication(noeud.id, 'canevas');
    attributs['data-composant'] = noeud.composant;
    // Repères d'édition lus dans le CATALOGUE (aucun nom de composant ici) :
    // un conteneur vide reste visible, une zone libre affiche sa grille.
    const conteneur = catalogue.trouver(noeud.composant)?.accepteEnfants === true;
    const libre = catalogue.proprietesAttachees(noeud.composant).some((p) => p.nom === 'x');
    attributs['className'] = [
      'apercu',
      `apercu-${noeud.balise}`,
      conteneur ? 'apercu-conteneur' : '',
      libre ? 'apercu-libre' : '',
      noeud.id === selectionId ? 'selectionne' : '',
      indication ?? '',
    ]
      .filter((c) => c !== '')
      .join(' ');
    attributs['onClick'] = (e: MouseEvent) => {
      e.stopPropagation(); // sinon le clic remonterait et sélectionnerait le parent
      // Pas de navigation (lien), pas de case cochée par son étiquette : on SÉLECTIONNE.
      e.preventDefault();
      onSelectionner(noeud.id);
    };
    if (glisser !== undefined) {
      // Glisser-déposer (édition seulement). La racine peut recevoir, pas partir.
      attributs['draggable'] = !estRacine;
      attributs['onDragStart'] = (e: DragEvent) => glisser.debuter({ type: 'deplacer', id: noeud.id }, e);
      // Phase 13 : un fichier image se lâche sur un composant qui a une propriété « image »
      // (lu dans le catalogue). Ailleurs, le fichier est ignoré (l'éditeur empêche le navigateur de l'ouvrir).
      const recoitImage =
        onDeposerImage !== undefined && (catalogue.trouver(noeud.composant)?.proprietes.some((p) => p.type === 'texte' && p.presentation === 'image') ?? false);
      attributs['onDragOver'] = (e: DragEvent) => {
        if (!glisseUnFichier(e)) return glisser.survoler(noeud.id, 'canevas', e);
        if (!recoitImage) return;
        e.preventDefault();
        e.stopPropagation();
        e.dataTransfer.dropEffect = 'copy';
      };
      attributs['onDragLeave'] = () => glisser.quitter(noeud.id);
      attributs['onDrop'] = (e: DragEvent) => {
        if (!glisseUnFichier(e)) return glisser.deposer(noeud.id, 'canevas', e);
        if (!recoitImage) return;
        e.preventDefault();
        e.stopPropagation();
        const fichier = e.dataTransfer.files[0];
        if (fichier !== undefined) onDeposerImage?.(noeud.id, fichier);
      };
      attributs['onDragEnd'] = glisser.terminer;
    }
  }

  const internes = (noeud.interne ?? []).map((i, rang) => <RenduInterne key={`i${rang}`} element={i} apercu={apercu} />);
  const enfants = noeud.enfants.map((enfant) => {
    const rendu = (
      <RenduWeb
        key={enfant.id}
        noeud={enfant}
        selectionId={selectionId}
        onSelectionner={onSelectionner}
        apercu={apercu}
        glisser={glisser}
        catalogue={catalogue}
        onNaviguer={onNaviguer}
        onDeposerImage={onDeposerImage}
      />
    );
    // Enveloppe (les <li> d'une Liste) : la même que dans le code généré.
    return noeud.enveloppe === undefined ? rendu : createElement(noeud.enveloppe.balise, { key: enfant.id, style: noeud.enveloppe.style }, rendu);
  });
  // Zone libre survolée : un repère montre où l'élément va être posé.
  const repere = glisser?.marqueur(noeud.id);
  const marqueur =
    repere === undefined ? null : (
      <div
        key="marqueur"
        className="marqueur-libre"
        aria-hidden="true"
        style={{ left: repere.x, top: repere.y, width: repere.largeur, height: repere.hauteur }}
      >
        <span>
          {repere.x}, {repere.y}
        </span>
      </div>
    );
  return creer(noeud, attributs, [...internes, ...enfants, marqueur], logique.valeurs);
}
