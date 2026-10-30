// Phase 12 : un SÉPARATEUR qu'on tire pour redimensionner un panneau (palette,
// propriétés, JSON). À la souris (Pointer Events), ou au clavier (flèches : 16 px).
// Accessible : role="separator", avec sa valeur courante.
import { useRef } from 'react';
import type { KeyboardEvent, PointerEvent } from 'react';
import { borner } from '../outils-donnees';

type Props = {
  /** 'vertical' : une barre verticale qui change une LARGEUR ; 'horizontal' : une HAUTEUR. */
  orientation: 'vertical' | 'horizontal';
  valeur: number;
  min: number;
  max: number;
  /** +1 si tirer vers la droite (ou le bas) agrandit, −1 sinon (le panneau de droite). */
  sens: 1 | -1;
  libelle: string;
  onChanger: (valeur: number) => void;
};

export function Separateur({ orientation, valeur, min, max, sens, libelle, onChanger }: Props) {
  const depart = useRef<{ position: number; valeur: number } | null>(null);
  const position = (e: PointerEvent) => (orientation === 'vertical' ? e.clientX : e.clientY);
  return (
    <div
      role="separator"
      tabIndex={0}
      aria-label={libelle}
      aria-orientation={orientation}
      aria-valuenow={valeur}
      aria-valuemin={min}
      aria-valuemax={max}
      className={`separateur-panneau separateur-${orientation}`}
      onPointerDown={(e) => {
        e.preventDefault();
        (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
        depart.current = { position: position(e), valeur };
      }}
      onPointerMove={(e) => {
        if (depart.current === null || !Number.isFinite(position(e))) return;
        onChanger(borner(depart.current.valeur + sens * (position(e) - depart.current.position), min, max));
      }}
      onPointerUp={() => {
        depart.current = null;
      }}
      onKeyDown={(e: KeyboardEvent) => {
        const plus = orientation === 'vertical' ? 'ArrowRight' : 'ArrowDown';
        const moins = orientation === 'vertical' ? 'ArrowLeft' : 'ArrowUp';
        if (e.key !== plus && e.key !== moins) return;
        e.preventDefault();
        onChanger(borner(valeur + sens * (e.key === plus ? 16 : -16), min, max));
      }}
    />
  );
}
