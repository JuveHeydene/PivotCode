# 01 — Conception et décisions de la phase 10 (D121 à D126)

## 1. Les propriétés communes

| Propriété | Type | Défaut | Rendu |
|---|---|---|---|
| `largeur` | nombre ≥ 0 | 0 (taille naturelle) | `width` si > 0 |
| `hauteur` | nombre ≥ 0 | 0 | `height` si > 0 ; pour un **conteneur**, `min-height` (le contenu peut l'agrandir) |
| `fond` | **couleur** (ou « aucun ») | « aucun » | `background-color` |

Défauts particuliers : Zone libre et Page, hauteur 480 ; Image, 240 × 160 (largeur 0 = toute la place) ; Carte, fond blanc ; Barre de progression, hauteur 8 (son épaisseur).

```mermaid
flowchart LR
    R["Règle du composant<br/>(Bouton, Texte…)"] --> F["Style final"]
    C["styleCommun<br/>largeur, hauteur, fond"] --> F
    P["Placement par le parent<br/>(x, y dans une zone libre)"] --> F
```

Dans `decrireNoeud`, l'ordre est : la règle, **puis** le style commun (une largeur choisie l'emporte sur « pleine largeur »), **puis** le placement.

## 2. La migration v1 → v2

```mermaid
flowchart LR
    E["Document reçu<br/>(stockage, JSON collé, import imbriqué)"] --> M{"versionMetamodele = 1 ?"}
    M -- oui --> T["migrerDocument :<br/>largeurCadre → largeur<br/>hauteurCadre → hauteur<br/>(0 = naturel : supprimé)"]
    M -- non --> V
    T --> V{"validerDocument<br/>(R1 à R10, version 2)"}
    V -- valide --> OK["Document v2"]
    V -- erreurs --> X["Refus, avec les erreurs"]
```

---

### D121 — Des propriétés communes à tous les composants
- **Décision** : `largeur`, `hauteur`, `fond`, rangées dans le groupe « Taille et fond », ajoutées à chaque composant visible par une fonction `communes()` (avec des défauts par composant). L'Application (non visible) n'en a pas.
- **Alternatives** : (a) une notion « propriétés communes » dans le **métamodèle** (le catalogue les injecterait) : plus abstrait, mais le panneau, les schémas et la validation devraient tous la connaître, alors qu'écrites dans chaque définition, ils les traitent **comme les autres** ; (b) garder la taille comme propriété **attachée** par la zone libre (phase 7) : impossible de redimensionner un élément en flux.
- **Arguments** : la notion « commune » vit dans la **façon d'écrire le catalogue** (une fonction, pas de copier-coller). Les outils n'ont rien à apprendre. Le **groupe** (`groupe: 'Taille et fond'`) est une simple indication de présentation.

### D122 — Le type de propriété « couleur » (précise D36)
- **Décision** : une couleur est un **nom de la palette** (« primaire » : suit le thème, phase 9) **ou** une couleur libre `#rrggbb` ; « aucun » est permis pour un fond. Toutes les propriétés de couleur (couleur d'un texte, d'un bouton, fond) prennent ce type.
- **Alternatives** : seulement la palette (D36, trop limité pour l'auteur) ; seulement des couleurs libres (on perdrait le thème).
- **Arguments** : les deux usages coexistent. JSON Schema l'exprime (`anyOf: [enum, pattern]`) : une contrainte **locale**.

### D123 — Un seul rendu pour les propriétés communes
- **Décision** : `styleCommun(lecteur, conteneur)` dans `rendu-web`, appliqué après la règle. Les règles ne gèrent plus `fond` ni `hauteur` ; l'Image garde le sens propre de 0 (toute la place, hauteur automatique).
- **Arguments** : une seule source de vérité, donc une seule chose à tester ; les générateurs n'ont rien à changer (parité intacte).

### D124 — Première migration du métamodèle : version 2
- **Contexte** : `largeurCadre` / `hauteurCadre` (attachées, phase 7) deviennent `largeur` / `hauteur` (communes). Un document v1 qui les contient serait refusé (propriété inconnue).
- **Décision** : `VERSION_METAMODELE = 2` ; `migrerDocument` (fonction pure, transformation M2M) renomme ces propriétés et supprime une taille 0. Elle est appliquée **avant** la validation : au chargement du stockage, dans `remplacer-document` et à l'import imbriqué. Les schémas n'acceptent que la version 2.
- **Alternatives** : (a) garder la version 1 et accepter `largeurCadre` comme synonyme : deux noms pour une même chose, pour toujours ; (b) refuser les anciens documents.
- **Arguments** : c'est exactement ce que le champ `versionMetamodele` annonçait depuis la phase 1 (« permettra les migrations futures »). Une migration explicite, testée, garde le modèle **propre**.

### D125 — Redimensionner tout élément (révise D103)
- **Décision** : le cadre à poignées (phase 7) s'affiche pour tout élément qui a `largeur` et `hauteur`, sauf la racine affichée (la page). Il écrit `largeur` / `hauteur` avec `modifier-proprietes` (une seule annulation).
- **Conséquence** : en flux, la hauteur d'un conteneur est une hauteur **minimale** : on ne peut pas le rendre plus petit que son contenu (c'est voulu).

### D126 — Le panneau : groupes et champ couleur
- **Décision** : les propriétés d'un même groupe sont réunies dans un cadre « Taille et fond » ; un champ couleur = une liste (palette, « Personnalisée… ») et, pour une couleur libre, le sélecteur du navigateur.
