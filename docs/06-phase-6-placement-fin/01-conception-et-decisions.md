# 01 — Conception et décisions de la phase 6 (D96 à D99)

## 1. Ce qui change

| Où | Avant (phase 5) | Après (phase 6) |
|---|---|---|
| `regles-depot.ts` : `positionLibre(…)` | Toujours arrondie à 8 px | Paramètre **`pas`** : 1 (au pixel, par défaut) ou `GRILLE` (8) |
| `use-glisser-deposer.ts` | — | Reçoit le réglage `grille` ; pendant le geste, `pas = (grille ≠ Alt enfoncé) ? 8 : 1` |
| `Editeur.tsx` | — | État `grille` (faux au départ) ; bouton **« ⌗ Grille 8 px »** (`aria-pressed`) à côté d'« Aperçu » ; flèches : 1 px, Maj : 8 px |
| `Canevas.tsx`, `editeur.css` | Points de la grille toujours affichés | Points affichés **seulement** quand la grille est active (`avec-grille`) |
| `outils-editeur.ts` : `resume` | Première propriété texte | Première propriété texte non vide qui **n'est pas une adresse** |
| Noyau, rendu, générateurs, schémas | — | **Aucun changement** |

```ts
// La règle pure : le même calcul, avec un pas.
positionLibre(cadre, bordure, souris, prise, pas = 1)
  → x = max(0, pas × round((souris.x − cadre.gauche − bordure.x − prise.x) / pas))

// Le hook, au survol et au lâcher :
const pas = grille !== (e.altKey === true) ? GRILLE : 1;
```

---

### D96 — Au pixel près par défaut (révise D85)
- **Contexte** : avec le magnétisme imposé de D85, un petit glissement ne bougeait rien, et un moyen sautait de 8 px (mesuré : §1 du 00).
- **Décision** : la position suit la souris **au pixel**. La grille de 8 px devient une **option**.
- **Alternatives** : (a) garder la grille et réduire son pas (4 px) : le problème reste, en plus petit ; (b) un magnétisme **relatif** (déplacer par multiples de 8 depuis la position de départ) : un élément décalé resterait décalé, et l'alignement promis par la grille serait perdu.
- **Arguments** : la demande porte sur la **précision**. Les outils de dessin (Figma, Penpot) placent au pixel et proposent l'aimantation comme une aide.

### D97 — La grille : un réglage de l'éditeur, inversé par Alt
- **Décision** : bouton « ⌗ Grille 8 px » dans l'en-tête du canevas, éteint au départ. Les points de la grille ne s'affichent que quand elle est active. Pendant un glissement, **Alt** inverse le réglage (grille active, donc au pixel ; et inversement).
- **Alternative** : enregistrer la grille dans le **document** (une propriété de la Zone libre).
- **Arguments** : la grille ne change que **la façon de poser**, pas ce qui est enregistré (x et y restent des nombres). C'est donc un état de l'**éditeur**, comme la sélection ou le mode aperçu (même raisonnement que pour la sélection en phase 1). Alt sert à « désactiver l'aimantation » le temps d'un geste dans plusieurs outils de dessin.
- **Détail** : le test est `e.altKey === true`, car un événement simulé (tests, outils d'accessibilité) peut ne pas avoir de `altKey` du tout (P6-01).

### D98 — Flèches : 1 px, Maj : 8 px (révise D85)
- **Décision** : une flèche déplace de **1 px** ; avec Maj, d'un pas de grille (**8 px**).
- **Alternative** : l'inverse (8 px, Maj : 1 px), choisi en phase 5.
- **Arguments** : le clavier est l'outil de **l'ajustement fin** ; c'est aussi la convention de la plupart des éditeurs graphiques (petit pas par défaut, grand pas avec Maj).

### D99 — Le résumé de l'arbre ignore les adresses
- **Contexte** : une Image apparaissait dans l'arbre comme « `data:image/svg+xml,%3Cs…` ».
- **Décision** : `resume` prend la première propriété texte **non vide** qui n'est pas une adresse (commence par `data:` ou contient `://`). Pour une Image, c'est sa description ; pour un Lien, son texte.
- **Alternative** : marquer dans le catalogue la propriété « résumé » de chaque composant. C'est plus précis, mais c'est une notion de plus dans le métamodèle pour un détail d'affichage.
