// La palette ne connaît AUCUN composant en dur : elle lit le catalogue.
// Un composant s'ajoute par un clic (à l'endroit de la sélection) ou par
// glisser-déposer (à l'endroit exact choisi dans le canevas ou l'arbre).
//
// Phase 5 : les entrées sont rangées par RUBRIQUE (champ `categorie`), et un
// composant peut avoir des VARIANTES (« Ligne » et « Colonne » sont des Conteneurs).
import type { Categorie, DefinitionComposant, ValeurPropriete } from '@plateforme/noyau';
import type { GestionGlisser } from '../glisser-deposer/use-glisser-deposer';

type Props = {
  definitions: readonly DefinitionComposant[];
  onAjouter: (composant: string, proprietes?: Readonly<Record<string, ValeurPropriete>>) => void;
  glisser?: GestionGlisser;
};

/** Titres des rubriques, dans l'ordre d'affichage. */
const RUBRIQUES: readonly (readonly [Categorie, string])[] = [
  ['conteneurs', 'Conteneurs'],
  ['typographie', 'Typographie'],
  ['formulaires', 'Formulaires'],
  ['actions', 'Actions'],
  ['donnees', 'Affichage de données'],
  ['formes', 'Formes'], // phase 16
  ['structure', 'Structure'],
];

/** Une entrée de palette : un composant, ou une de ses variantes. */
type Entree = { cle: string; libelle: string; composant: string; proprietes?: Readonly<Record<string, ValeurPropriete>> };

function entrees(d: DefinitionComposant): Entree[] {
  return [
    { cle: d.nom, libelle: d.libelle, composant: d.nom },
    ...(d.variantes ?? []).map((v) => ({ cle: `${d.nom}/${v.libelle}`, libelle: v.libelle, composant: d.nom, proprietes: v.proprietes })),
  ];
}

export function Palette({ definitions, onAjouter, glisser }: Props) {
  return (
    <div className="palette">
      {RUBRIQUES.map(([categorie, titre]) => {
        // Phase 8 : un composant à parent imposé (Application, Page) n'est pas dans la palette.
        const liste = definitions.filter((d) => d.categorie === categorie && d.parentsPermis === undefined).flatMap(entrees);
        if (liste.length === 0) return null;
        return (
          <div key={categorie} className="palette-rubrique" role="group" aria-label={titre}>
            <h3>{titre}</h3>
            <div className="palette-entrees">
              {liste.map((e) => (
                <button
                  key={e.cle}
                  type="button"
                  onClick={() => (e.proprietes === undefined ? onAjouter(e.composant) : onAjouter(e.composant, e.proprietes))}
                  draggable={glisser !== undefined}
                  onDragStart={
                    glisser &&
                    ((ev) =>
                      glisser.debuter(
                        e.proprietes === undefined
                          ? { type: 'nouveau', composant: e.composant }
                          : { type: 'nouveau', composant: e.composant, proprietes: e.proprietes },
                        ev,
                      ))
                  }
                  onDragEnd={glisser?.terminer}
                  title="Cliquer pour ajouter, ou glisser vers le canevas ou l’arbre"
                >
                  + {e.libelle}
                </button>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
