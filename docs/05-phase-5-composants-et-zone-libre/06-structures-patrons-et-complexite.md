# 06 — Structures de données, complexité et patrons de la phase 5

## 1. Structures de données

| Structure | Où | Pourquoi |
|---|---|---|
| `Map<composant, Map<nom, DefinitionPropriete>>` pour les propriétés **attachées** (`#attachees`) | `Catalogue` | `proprieteDuNoeud` en **O(1)** : deux recherches dans des `Map` |
| `Set<string>` des noms attachés (`#nomsAttaches`) | `Catalogue` | `estNomAttache` en O(1) : choisir le bon code d'erreur |
| Arbre `ElementWeb` avec `interne` et `enveloppe` | `rendu-web` | Représentation commune, indépendante de la cible |
| Table `placements : composant → (enfant) → style` | `rendu-web/regles.ts` | Patron Stratégie, comme la table `regles` |
| État React `prise` (décalage, taille) | `use-glisser-deposer.ts` | Mesuré une fois au début du glissement ; relu à chaque survol |

## 2. Complexité

| Opération | Coût | Commentaire |
|---|---|---|
| `proprieteDuNoeud` | O(1) | Deux `Map` |
| Validation R5 bis | O(p) | Pour chaque propriété : une recherche O(1). Le parent est lu dans la `Map` des nœuds de la validation, en O(1). Total inchangé : O(n + p + e) |
| `ajouter-noeud` avec k valeurs de départ | O(k) de plus | Vérification de chaque valeur |
| `deplacer-noeud` avec changement de parent | O(p) de plus | Filtrage des propriétés du nœud déplacé (p = ses propriétés) |
| `positionLibre`, `positionEnCascade` | O(1) | Arithmétique ; `positionEnCascade` lit seulement le nombre d'enfants |
| Un `dragover` dans une zone libre | O(1) de calcul + un rendu React | Le rendu ne se refait que si la position arrondie **change** (pas de 8 px) |
| Validation JSON Schema d'un nœud | **O(1) définition** au lieu de 23 (et 23^profondeur en imbriqué) | Aiguillage `if` / `then` (D93) |
| `arbreWeb` | O(n + s) | s = sous-éléments produits par les règles (cellules d'un tableau, options…) |

## 3. Patrons de conception

| Patron | Où | Rôle |
|---|---|---|
| **Propriétés attachées** (*Attached Property*, WPF) | `proprietesEnfants`, `proprieteDuNoeud` | Un parent fournit des propriétés à ses enfants ([04](04-proprietes-attachees-et-zone-libre.md)) |
| **Type Object** (déjà en phase 1) | Catalogue | Ajouter 20 composants = ajouter 20 **données**, sans nouvelle classe |
| **Stratégie** (table de règles) | `regles`, `placements` | Un comportement par composant, choisi par son nom |
| **Représentation intermédiaire** (compilateurs) | `ElementWeb` | Une traduction modèle → web, plusieurs sorties (canevas, React, Vue) |
| **Adaptateur** | `attributsReact` | Traduit la représentation commune vers les conventions de React ; partagé par deux consommateurs |
| **Préréglage** (*Prototype* léger) | `variantes` | Une entrée de palette = un composant + des valeurs de départ |
| **Noyau fonctionnel, coquille impérative** (phase 3) | `regles-depot.ts` (pur) et `use-glisser-deposer.ts` | Les calculs de position sont testés sans navigateur |
| **Commande** (phase 1) | `ajouter-noeud` / `deplacer-noeud` avec `proprietes` | Un geste = une commande = un Ctrl+Z |
| **Aiguillage par discriminant** | JSON Schema `if` / `then` | Une seule branche évaluée |
