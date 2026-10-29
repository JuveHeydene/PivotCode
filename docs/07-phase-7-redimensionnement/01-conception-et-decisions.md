# 01 — Conception et décisions de la phase 7 (D100 à D103)

## 1. Le parcours d'un redimensionnement

```mermaid
sequenceDiagram
    actor U as Utilisateur
    participant K as CadreRedimensionnement
    participant R as regles-redimensionnement (pur)
    participant E as Editeur
    participant S as EditeurApplicatif
    U->>K: pointerdown sur la poignée du coin
    K->>K: retient la taille de départ (offsetWidth, offsetHeight)
    loop pendant le mouvement
        U->>K: pointermove (dx, dy)
        K->>R: tailleRedimensionnee('se', départ, (dx, dy), pas)
        R-->>K: nouvelle taille (au pixel ou grille, minimum 8 px)
        K->>K: aperçu : style de l'élément + cadre remesuré (aucune commande)
    end
    U->>K: pointerup
    K->>E: onRedimensionner(id, { largeurCadre, hauteurCadre })
    E->>S: executer(modifier-proprietes) : une seule commande
    S-->>E: nouveau document : le rendu applique width / height (annulable en un Ctrl+Z)
```

| Pièce | Rôle |
|---|---|
| `regles-redimensionnement.ts` | **Règle pure** : `tailleRedimensionnee(sens, départ, déplacement, pas)` : seul l'axe de la poignée change ; arrondi au pas ; jamais sous 8 px |
| `CadreRedimensionnement.tsx` | Le **cadre** et ses 3 poignées, dessinés dans un calque absolu au-dessus du canevas ; mesure de l'élément après chaque rendu ; gestes à la souris (*Pointer Events*) |
| `Canevas.tsx` | Affiche le cadre si le **parent** de la sélection attache une taille de cadre (lu dans le catalogue), en édition, hors glissement |
| Noyau | Propriétés attachées `largeurCadre`, `hauteurCadre` ; commande `modifier-proprietes` |
| `rendu-web` | Règle de placement de la Zone libre : `width` et `height` si > 0 |

---

### D100 — La taille du cadre : deux propriétés attachées de plus
- **Décision** : la Zone libre attache aussi `largeurCadre` et `hauteurCadre` à ses enfants (nombres ≥ 0 ; **0 = taille naturelle**). La règle de placement les traduit en `width` / `height`.
- **Alternatives** : (a) des propriétés `largeur` / `hauteur` sur **tous** les composants, ce qui pose le même problème qu'en phase 5 pour x / y (des valeurs sans effet dans un flux) ; (b) les noms `largeur` / `hauteur` comme propriétés attachées : **refusé par le catalogue**, parce que l'Image a déjà ses propres `largeur` et `hauteur` (règle de la phase 5 : pas d'ambiguïté de noms).
- **Arguments** : même mécanisme que x / y, donc la validation, le nettoyage en sortant de la zone, les schémas (exacts en imbriqué), le panneau et le rendu suivent **sans code nouveau**.
- **Conséquence** : dans une zone libre, la taille du cadre **remplace** la taille propre de l'élément (une Image de 240 px tirée à 320 px fait 320 px).

### D101 — La commande `modifier-proprietes`
- **Décision** : `{ type: 'modifier-proprietes', id, valeurs }` : plusieurs propriétés d'un même nœud, **tout ou rien**, en une étape. Chaque valeur est vérifiée comme dans `modifier-propriete` (propre ou attachée). Aucune valeur changée : le même document, sans événement (D18).
- **Alternatives** : deux `modifier-propriete` (largeur, puis hauteur), donc deux Ctrl+Z et un état intermédiaire ; ou détourner `deplacer-noeud` (qui accepte des propriétés attachées), ce qui est trompeur pour un redimensionnement.
- **Arguments** : un geste = une commande = une étape d'annulation (comme D84). La commande est **générale** : elle servira aussi ailleurs (appliquer un style, plusieurs réglages d'un coup).

### D102 — Le geste : un calque, des Pointer Events, un aperçu direct
- **Décision** :
  - le cadre est un **calque absolu** du canevas (`position: relative`), placé sur l'élément mesuré (`getBoundingClientRect`, défilement compris) ;
  - le geste utilise les **Pointer Events** (`pointerdown`, `pointermove`, `pointerup`, capture du pointeur), pas le glisser-déposer HTML5 ;
  - pendant le geste, le **style de l'élément** est modifié directement (aperçu immédiat), sans commande ; au lâcher, **une** commande ;
  - la grille et Alt fonctionnent comme pour le placement (D97) ; taille minimale 8 px.
- **Alternatives** : (a) des poignées **dans** l'élément : impossible pour une `<img>`, un `<input>` ou un `<hr>` ; (b) le glisser-déposer HTML5 : il est fait pour déplacer des données d'un endroit à un autre, il affiche une image fantôme et ne donne pas de suivi fiable de la souris ; (c) une commande à chaque mouvement : l'historique se remplirait de dizaines d'étapes.
- **Arguments** : les Pointer Events sont faits pour ce genre de geste (souris, stylet, tactile), et la capture garde le geste même si la souris sort de la poignée.

### D103 — Ce qui n'est pas redimensionnable (pour l'instant)
- **Décision** : pas de cadre hors d'une zone libre ; pas de poignées à gauche ni en haut.
- **Arguments** : dans un **flux**, la taille dépend du parent (étirement, `pleineLargeur`) ; un redimensionnement libre y contredirait la mise en page (D35). Une poignée **gauche** ou **haute** change en même temps la taille **et** la position (x ou y) : c'est faisable avec `modifier-proprietes`, mais j'ai préféré livrer d'abord les trois poignées les plus utiles, sans risque.
