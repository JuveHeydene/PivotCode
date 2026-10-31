// Phase 8 : la BARRE DES PAGES, au-dessus du canevas. Un onglet par page de
// l'application (titre et chemin) ; cliquer affiche la page et la sélectionne
// (le panneau permet alors de la renommer, de changer son chemin ou de la
// supprimer) ; « + Page » en ajoute une. L'ordre des pages se change dans l'arbre.
import type { Noeud, NoeudId } from '@plateforme/noyau';

type Props = {
  pages: readonly Noeud[];
  pageCourante: NoeudId | undefined;
  onChoisir: (id: NoeudId) => void;
  onAjouter: () => void;
  /** Phase 9 : sélectionner l'application (son nom et son thème). */
  onTheme: () => void;
  /** Phase 18 : ajouter une variable à l'application. */
  onAjouterVariable?: () => void;
  /** Phase 21 : ajouter une requête (API) à l'application. */
  onAjouterRequete?: () => void;
};

export function BarrePages({ pages, pageCourante, onChoisir, onAjouter, onTheme, onAjouterVariable, onAjouterRequete }: Props) {
  return (
    <div className="barre-pages" role="tablist" aria-label="Pages de l’application">
      {pages.map((page) => (
        <button
          key={page.id}
          type="button"
          role="tab"
          aria-selected={page.id === pageCourante}
          className="onglet-page"
          title={`Afficher la page ${String(page.proprietes['chemin'] ?? '')}`}
          onClick={() => onChoisir(page.id)}
        >
          {String(page.proprietes['titre'] ?? page.id)}
          <span className="chemin-page">{String(page.proprietes['chemin'] ?? '')}</span>
        </button>
      ))}
      <button type="button" className="ajout-page" onClick={onAjouter} title="Ajouter une page à l’application">
        + Page
      </button>
      <button type="button" className="bouton-theme" onClick={onTheme} title="Le nom de l’application et ses couleurs (thème)">
        🎨 Thème
      </button>
      {onAjouterVariable !== undefined && (
        <button type="button" className="ajout-variable" onClick={onAjouterVariable} title="Ajouter une variable : une donnée de l’application, affichée par {{ nom }} et modifiée par les actions">
          + Variable
        </button>
      )}
      {onAjouterRequete !== undefined && (
        <button type="button" className="ajout-variable" onClick={onAjouterRequete} title="Ajouter une requête : appeler une API (adresse, méthode) et ranger sa réponse dans une variable">
          + Requête
        </button>
      )}
    </div>
  );
}
