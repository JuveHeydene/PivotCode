// Phase 15 : la MISE EN FORME DU TEXTE dans le panneau, comme dans un traitement de texte.
// - BarreMiseEnForme : les boutons bascules G I S ab de l'élément ENTIER (propriétés
//   booléennes qui déclarent un `bouton` dans le métamodèle) ;
// - ChampTexteRiche : un texte dont on met en forme un PASSAGE (la sélection), rangé
//   avec des marqueurs (**gras**, *italique*, __souligné__, ~~barré~~).
import { useLayoutEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import type { DefinitionPropriete, ValeurPropriete } from '@plateforme/noyau';
import { basculerMarque, MARQUES } from '../outils-texte';
import type { Marque } from '../outils-texte';

/** Les boutons bascules d'un groupe (gras, italique…) : une barre d'outils accessible. */
export function BarreMiseEnForme({
  libelle,
  proprietes,
  valeurs,
  onModifier,
}: {
  libelle: string;
  proprietes: readonly DefinitionPropriete[];
  valeurs: Readonly<Record<string, ValeurPropriete>>;
  onModifier: (nom: string, valeur: boolean) => void;
}) {
  return (
    <div className="barre-mise-en-forme" role="toolbar" aria-label={libelle}>
      {proprietes.map((p) => {
        if (p.type !== 'booleen' || p.bouton === undefined) return null;
        const actif = (valeurs[p.nom] ?? p.defaut) === true;
        return (
          <button
            key={p.nom}
            type="button"
            className={`bouton-format format-${p.nom}`}
            aria-pressed={actif}
            aria-label={p.libelle}
            title={p.libelle}
            onClick={() => onModifier(p.nom, !actif)}
          >
            {p.bouton}
          </button>
        );
      })}
    </div>
  );
}

/** Les raccourcis habituels : Ctrl+B (bold), Ctrl+I, Ctrl+U ; Ctrl+Maj+X pour barré. */
const RACCOURCIS: Readonly<Record<string, Marque>> = { b: 'gras', i: 'italique', u: 'souligne', x: 'barre' };

/**
 * Un texte dont on met en forme des PASSAGES : on sélectionne des mots, puis G, I, S,
 * ab (ou Ctrl+B, Ctrl+I, Ctrl+U). Le texte reçoit des marqueurs, que le rendu interprète.
 * Brouillon local, comme le champ texte de la phase 8.
 */
export function ChampTexteRiche({ id, valeur, onModifier }: { id: string; valeur: string; onModifier: (v: string) => void }) {
  const zone = useRef<HTMLTextAreaElement>(null);
  const [brouillon, setBrouillon] = useState(valeur);
  const [connu, setConnu] = useState(valeur);
  // La sélection à rétablir APRÈS l'affichage du nouveau texte (sinon le curseur saute à la fin).
  const [selection, setSelection] = useState<{ debut: number; fin: number } | null>(null);
  if (valeur !== connu) {
    setConnu(valeur);
    setBrouillon(valeur);
  }
  useLayoutEffect(() => {
    if (selection === null || zone.current === null) return;
    zone.current.focus();
    zone.current.setSelectionRange(selection.debut, selection.fin);
  }, [selection]);
  const changer = (v: string) => {
    setBrouillon(v);
    setConnu(v);
    onModifier(v);
  };
  const mettreEnForme = (marque: Marque) => {
    const z = zone.current;
    if (z === null) return;
    const r = basculerMarque(brouillon, z.selectionStart, z.selectionEnd, marque);
    changer(r.texte);
    setSelection({ debut: r.debut, fin: r.fin });
  };
  const clavier = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (!(e.ctrlKey || e.metaKey)) return;
    const touche = e.key.toLowerCase();
    const marque = RACCOURCIS[touche];
    if (marque === undefined || (touche === 'x' && !e.shiftKey)) return; // Ctrl+X seul : couper
    e.preventDefault();
    mettreEnForme(marque);
  };
  return (
    <div className="champ-texte-riche">
      <div className="barre-mise-en-forme" role="toolbar" aria-label="Mettre en forme la sélection">
        {MARQUES.map((m) => (
          <button
            key={m.marque}
            type="button"
            className={`bouton-format format-${m.marque}`}
            aria-label={`${m.libelle} (sélection)`}
            title={`${m.libelle} la sélection (${m.raccourci})`}
            // La zone de texte garde sa sélection : le bouton ne prend pas le focus.
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => mettreEnForme(m.marque)}
          >
            {m.bouton}
          </button>
        ))}
      </div>
      <textarea id={id} ref={zone} rows={4} value={brouillon} onChange={(e) => changer(e.target.value)} onKeyDown={clavier} />
      <span className="indice">Sélectionne des mots, puis G, I, S ou ab. Dans le texte : **gras**, *italique*, __souligné__, ~~barré~~.</span>
    </div>
  );
}
