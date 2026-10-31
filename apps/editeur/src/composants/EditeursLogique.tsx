// Phase 18 : éditer la LOGIQUE dans le panneau, sans écrire la syntaxe à la main.
// - EditeurActions : les actions d'un clic, une ligne par action (comme l'éditeur de
//   liste de la phase 12). La valeur stockée reste un texte : « définir x = … », « notifier … ».
// - InsererVariable : ajoute « {{ nom }} » à un texte qui accepte des liaisons.
import { useState } from 'react';
import { lignesActions, texteActions } from '../outils-logique';
import type { LigneAction } from '../outils-logique';

const TYPES: readonly { readonly type: LigneAction['type']; readonly libelle: string }[] = [
  { type: 'definir', libelle: 'Modifier une variable' },
  { type: 'notifier', libelle: 'Afficher une notification' },
  { type: 'appeler', libelle: 'Appeler une requête (API)' },
];

export function EditeurActions({
  id,
  valeur,
  variables,
  requetes = [],
  onModifier,
}: {
  id: string;
  valeur: string;
  variables: readonly string[];
  requetes?: readonly string[];
  onModifier: (v: string) => void;
}) {
  // Brouillon : une expression en cours de frappe (« compteur + ») est refusée par le
  // noyau (R11) ; la ligne reste affichée avec le message, au lieu de s'effacer.
  const [lignes, setLignes] = useState<LigneAction[]>(() => lignesActions(valeur));
  // La dernière valeur du MODÈLE vue. On ne relit le modèle que s'il a changé AILLEURS
  // (annuler, JSON) : après un refus, il garde l'ancienne valeur, et le brouillon doit rester.
  const [connu, setConnu] = useState(valeur);
  if (valeur !== connu) {
    setConnu(valeur);
    if (valeur !== texteActions(lignes)) setLignes(lignesActions(valeur));
  }
  const changer = (nouvelles: LigneAction[]) => {
    setLignes(nouvelles);
    onModifier(texteActions(nouvelles));
  };
  const modifier = (i: number, l: Partial<LigneAction>) => changer(lignes.map((x, j) => (j === i ? { ...x, ...l } : x)));
  const deplacer = (i: number, d: number) => {
    const n = [...lignes];
    const [x] = n.splice(i, 1);
    if (x !== undefined) n.splice(i + d, 0, x);
    changer(n);
  };
  return (
    <div className="editeur-actions" id={id} role="group" aria-label="Actions au clic">
      {lignes.length === 0 && <p className="indice">Aucune action : le bouton ne fait rien (sauf aller à une page).</p>}
      {lignes.map((l, i) => (
        <div key={i} className="ligne-action">
          <span className="numero-action">{i + 1}.</span>
          <select
            aria-label={`Action ${i + 1}`}
            value={l.type}
            onChange={(e) => {
              const type = e.target.value as LigneAction['type'];
              // Changer de sorte d'action : le nom choisi n'a plus le même sens (variable / requête).
              modifier(i, type === 'appeler' ? { type, variable: requetes[0] ?? '' } : type === 'definir' && l.type === 'appeler' ? { type, variable: variables[0] ?? '' } : { type });
            }}
          >
            {TYPES.map((t) => (
              <option key={t.type} value={t.type}>
                {t.libelle}
              </option>
            ))}
          </select>
          {l.type === 'definir' && (
            <span className="action-definir">
              <select aria-label={`Variable de l’action ${i + 1}`} value={l.variable} onChange={(e) => modifier(i, { variable: e.target.value })}>
                {!variables.includes(l.variable) && <option value={l.variable}>{l.variable === '' ? '(choisir)' : l.variable}</option>}
                {variables.map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
              <span aria-hidden="true">=</span>
            </span>
          )}
          {l.type === 'appeler' ? (
            <select aria-label={`Requête de l’action ${i + 1}`} value={l.variable} onChange={(e) => modifier(i, { variable: e.target.value })}>
              {!requetes.includes(l.variable) && <option value={l.variable}>{l.variable === '' ? '(choisir)' : l.variable}</option>}
              {requetes.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          ) : (
            <input
              type="text"
              aria-label={l.type === 'definir' ? `Nouvelle valeur de l’action ${i + 1}` : `Message de l’action ${i + 1}`}
              placeholder={l.type === 'definir' ? `${l.variable || 'x'} + 1` : '"Merci !"'}
              value={l.expression}
              onChange={(e) => modifier(i, { expression: e.target.value })}
            />
          )}
          <span className="boutons-action">
            <button type="button" aria-label={`Monter l’action ${i + 1}`} disabled={i === 0} onClick={() => deplacer(i, -1)}>
              ↑
            </button>
            <button type="button" aria-label={`Descendre l’action ${i + 1}`} disabled={i === lignes.length - 1} onClick={() => deplacer(i, 1)}>
              ↓
            </button>
            <button type="button" aria-label={`Supprimer l’action ${i + 1}`} onClick={() => changer(lignes.filter((_, j) => j !== i))}>
              ✕
            </button>
          </span>
        </div>
      ))}
      <button type="button" onClick={() => changer([...lignes, { type: variables.length > 0 ? 'definir' : 'notifier', variable: variables[0] ?? '', expression: variables.length > 0 ? `${variables[0]}` : '"Bonjour !"' }])}>
        + Ajouter une action
      </button>
      <p className="indice">
        Expressions : <code>compteur + 1</code>, <code>"Merci " + nom</code>, <code>age &gt;= 18 ? "oui" : "non"</code>, <code>longueur(liste)</code>.
      </p>
    </div>
  );
}

/** Ajoute « {{ variable }} » à la fin d'un texte qui accepte des liaisons. */
export function InsererVariable({ variables, onInserer }: { variables: readonly string[]; onInserer: (nom: string) => void }) {
  if (variables.length === 0) return null;
  return (
    <select className="inserer-variable" aria-label="Insérer une variable" value="" onChange={(e) => e.target.value !== '' && onInserer(e.target.value)}>
      <option value="">＋ Insérer une variable…</option>
      {variables.map((v) => (
        <option key={v} value={v}>
          {`{{ ${v} }}`}
        </option>
      ))}
    </select>
  );
}
