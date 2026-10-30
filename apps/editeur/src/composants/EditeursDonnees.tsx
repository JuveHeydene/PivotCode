// Phase 12 : des éditeurs adaptés aux DONNÉES saisies en texte (D90). Le modèle ne
// change pas : une liste d'options reste « une option par ligne », un tableau reste
// « en-têtes séparés par ; » et « une ligne par ligne, cellules séparées par ; ».
// Seule la SAISIE change : des lignes à ajouter, déplacer, supprimer ; une grille.
import { useState } from 'react';
import { depuisGrille, depuisListe, versGrille, versListe } from '../outils-donnees';

/**
 * Un BROUILLON de la structure éditée (comme ChampTexte, phase 8) : ce qu'on tape
 * reste tel quel, même une espace à la fin d'une option (le modèle, relu à chaque
 * frappe, la retirerait). Il se resynchronise si le modèle change ailleurs (annuler).
 */
function useBrouillon<T>(texte: string, lire: (t: string) => T, ecrire: (v: T) => string, envoyer: (t: string) => void) {
  const [brouillon, setBrouillon] = useState<T>(() => lire(texte));
  const [connu, setConnu] = useState(texte);
  if (texte !== connu) {
    setConnu(texte);
    setBrouillon(lire(texte));
  }
  const changer = (v: T) => {
    const t = ecrire(v);
    setBrouillon(v);
    setConnu(t);
    envoyer(t);
  };
  return [brouillon, changer] as const;
}

/** Éditeur d'une LISTE d'options : une ligne par option, ↑ ↓ ✕, « + Ajouter une option ». */
export function EditeurListe({ id, valeur, onModifier }: { id: string; valeur: string; onModifier: (v: string) => void }) {
  const [liste, changer] = useBrouillon(valeur, versListe, depuisListe, onModifier);
  const deplacer = (i: number, d: number) => {
    const n: string[] = [...liste];
    const [x] = n.splice(i, 1);
    n.splice(i + d, 0, x ?? '');
    changer(n);
  };
  return (
    <div className="editeur-liste" id={id} role="group">
      {liste.map((option, i) => (
        <div key={i} className="ligne-liste">
          <input aria-label={`Option ${i + 1}`} value={option} onChange={(e) => changer(liste.map((o, k) => (k === i ? e.target.value : o)))} />
          <button type="button" aria-label={`Monter l’option ${i + 1}`} disabled={i === 0} onClick={() => deplacer(i, -1)}>
            ↑
          </button>
          <button type="button" aria-label={`Descendre l’option ${i + 1}`} disabled={i === liste.length - 1} onClick={() => deplacer(i, 1)}>
            ↓
          </button>
          <button type="button" aria-label={`Supprimer l’option ${i + 1}`} disabled={liste.length <= 1} onClick={() => changer(liste.filter((_, k) => k !== i))}>
            ✕
          </button>
        </div>
      ))}
      <button type="button" className="ajout-ligne" onClick={() => changer([...liste, `Option ${liste.length + 1}`])}>
        + Ajouter une option
      </button>
    </div>
  );
}

/**
 * Éditeur d'un TABLEAU : une grille de cellules, en-têtes compris. Autant de lignes
 * et de colonnes que l'on veut. Une modification = UNE commande pour les deux
 * propriétés (en-têtes et lignes) : un seul Ctrl+Z.
 */
export function EditeurTableau({
  entetes,
  lignes,
  onModifier,
}: {
  entetes: string;
  lignes: string;
  onModifier: (valeurs: { entetes: string; lignes: string }) => void;
}) {
  // Le texte du modèle : les deux propriétés, réunies (séparées par un caractère impossible).
  const texte = `${entetes}\u0000${lignes}`;
  const [g, changer] = useBrouillon(
    texte,
    (t) => versGrille(t.split('\u0000')[0] ?? '', t.split('\u0000')[1] ?? ''),
    (v) => {
      const d = depuisGrille(v);
      return `${d.entetes}\u0000${d.lignes}`;
    },
    (t) => onModifier({ entetes: t.split('\u0000')[0] ?? '', lignes: t.split('\u0000')[1] ?? '' }),
  );
  const colonnes = g.entetes.length;
  return (
    <div className="editeur-tableau">
      <table>
        <thead>
          <tr>
            {g.entetes.map((t, j) => (
              <th key={j}>
                <input aria-label={`En-tête ${j + 1}`} value={t} onChange={(e) => changer({ ...g, entetes: g.entetes.map((x, k) => (k === j ? e.target.value : x)) })} />
                <button
                  type="button"
                  aria-label={`Supprimer la colonne ${j + 1}`}
                  disabled={colonnes <= 1}
                  onClick={() => changer({ entetes: g.entetes.filter((_, k) => k !== j), lignes: g.lignes.map((l) => l.filter((_, k) => k !== j)) })}
                >
                  ✕
                </button>
              </th>
            ))}
            <th aria-hidden="true" />
          </tr>
        </thead>
        <tbody>
          {g.lignes.map((ligne, i) => (
            <tr key={i}>
              {ligne.map((c, j) => (
                <td key={j}>
                  <input
                    aria-label={`Ligne ${i + 1}, colonne ${j + 1}`}
                    value={c}
                    onChange={(e) => changer({ ...g, lignes: g.lignes.map((l, k) => (k === i ? l.map((x, m) => (m === j ? e.target.value : x)) : l)) })}
                  />
                </td>
              ))}
              <td>
                <button type="button" aria-label={`Supprimer la ligne ${i + 1}`} onClick={() => changer({ ...g, lignes: g.lignes.filter((_, k) => k !== i) })}>
                  ✕
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="actions-tableau">
        <button type="button" onClick={() => changer({ ...g, lignes: [...g.lignes, g.entetes.map(() => '')] })}>
          + Ajouter une ligne
        </button>
        <button type="button" onClick={() => changer({ entetes: [...g.entetes, `Colonne ${colonnes + 1}`], lignes: g.lignes.map((l) => [...l, '']) })}>
          + Ajouter une colonne
        </button>
      </div>
    </div>
  );
}
