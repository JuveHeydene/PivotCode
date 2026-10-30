// Phase 16 : choisir une FORME en voyant son dessin. Chaque bouton montre la forme,
// découpée par le MÊME `clip-path` que le rendu (rendu-web) : l'aperçu ne peut pas mentir.
import { dessinDeForme } from '@plateforme/rendu-web';

export function ChoixForme({ id, choix, valeur, onModifier }: { id: string; choix: readonly string[]; valeur: string; onModifier: (v: string) => void }) {
  return (
    <div id={id} className="choix-forme" role="radiogroup" aria-label="Forme">
      {choix.map((nom) => (
        <button
          key={nom}
          type="button"
          role="radio"
          aria-checked={nom === valeur}
          aria-label={nom}
          title={nom}
          className="choix-forme-bouton"
          onClick={() => onModifier(nom)}
        >
          <span className="choix-forme-dessin" style={{ clipPath: dessinDeForme(nom) === 'none' ? undefined : dessinDeForme(nom) }} />
        </button>
      ))}
    </div>
  );
}
