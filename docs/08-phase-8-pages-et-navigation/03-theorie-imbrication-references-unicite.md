# 03 — Théorie : imbrication, références, unicité

## 1. Trois règles nouvelles, trois natures

| Règle | Exemple | Nature | Ce qu'il faut regarder pour la vérifier |
|---|---|---|---|
| **R6 bis** Imbrication | Une Page n'est que dans une Application | **Relationnelle** : relie un nœud à son **parent** | Deux nœuds : l'enfant et son parent |
| **R9** Référence | `versPage` désigne une Page qui existe | **Référentielle** : relie un nœud à un **autre nœud quelconque** | Deux nœuds : le bouton et la page visée |
| **R10** Unicité | Deux pages n'ont pas le même chemin | **Globale** : compare **tous** les nœuds d'un composant | Tous les nœuds Page |
| Motif | Un chemin commence par « / » | **Locale** | Une seule valeur |

C'est la même grille de lecture qu'en phase 3 ([phase 3 › 03 §4](../03-phase-3-deplacement-et-json-schema/03-json-schema-et-ses-limites.md)) : **local**, **référentiel**, **global**. Elle permet de prédire, sans essayer, ce qu'un JSON Schema saura vérifier.

## 2. Ce que JSON Schema exprime, format par format

| Règle | À plat | Imbriqué | Pourquoi |
|---|---|---|---|
| Motif du chemin | ✅ `pattern` | ✅ `pattern` | Locale |
| Imbrication (R6 bis, R3 bis) | ❌ | ✅ **exacte** | À plat, un enfant est un identifiant dans une liste : le schéma ne voit pas son composant. En imbriqué, l'enfant **est** dans son parent : `Application.enfants.items → Noeud_dans_Application`, qui n'accepte que des Pages ; `racine → Racine`, qui refuse une Page |
| Référence (R9) | ❌ | ❌ | `versPage` est un **identifiant**, même en imbriqué. L'imbrication supprime les références **structurelles** (parent → enfant), pas les références **sémantiques** (bouton → page) |
| Unicité (R10) | ❌ | ❌ | Il faut comparer des nœuds entre eux. `uniqueItems` ne vaut que pour un tableau, et les pages ne sont pas « un tableau de chemins » |

**La leçon de la phase 4, précisée.** Un format imbriqué fait disparaître les références qui **décrivent l'arbre**. Il ne peut rien contre les références qui **font partie du sens** de l'application : un bouton qui mène à une page relie deux branches éloignées de l'arbre. Ces règles restent au noyau, quel que soit le format.

**Une conséquence vérifiée par un test** : un export imbriqué **sans identifiants** (`{ ids: false }`, phase 4) ne peut plus porter de références. À l'import, les pages reçoivent de nouveaux identifiants, et chaque `versPage` désigne un identifiant qui n'existe plus : l'import refuse (`REFERENCE_INVALIDE`). Pour échanger une application de plusieurs pages, il faut garder les identifiants.

## 3. Supprimer ce qui est référencé : l'analogie des bases de données

Que faire d'un bouton qui mène à une page qu'on supprime ? Les bases de données relationnelles ont trois réponses pour une **clé étrangère** :

| Politique SQL | Effet ici | Choix |
|---|---|---|
| `ON DELETE RESTRICT` | Refuser de supprimer la page tant qu'un bouton la vise | Écarté : l'utilisateur ne comprend pas pourquoi « Supprimer » ne marche pas, ni où sont les boutons à changer |
| `ON DELETE CASCADE` | Supprimer aussi les boutons qui la visent | Écarté : on perdrait du contenu sans l'avoir demandé |
| **`ON DELETE SET NULL`** | Le bouton reste, mais ne mène plus nulle part (`versPage: ''`) | **Choisi** (D107) : le document reste valide, rien n'est perdu, et un seul Ctrl+Z restaure **tout**, la page et les liens |

La commande `supprimer-noeud` le fait elle-même : le document produit est toujours valide (R9), et l'événement `propriete-modifiee` signale chaque référence vidée.

## 4. Pourquoi « unique » est vérifié par les commandes

La validation complète (R1 à R10) vérifie l'unicité en **un** parcours, avec une table « composant.propriété + valeur → premier nœud » : O(n). Mais une commande ne revalide pas tout le document : elle ne vérifie que ce qu'elle change (D18, D84). Pour l'unicité, `verifierReferencesEtUnicite` compare la nouvelle valeur aux nœuds **du même composant** : O(n) par commande, ce qui est acceptable (un document a peu de pages). Les tests par propriétés confirment l'accord : sur 300 suites aléatoires, **98** ajouts de page avec un chemin déjà pris sont refusés, **120** sont acceptés, et chaque document produit est revalidé en entier.

## 5. Une contrainte, et la saisie : le brouillon

Une règle sur une valeur **finale** devient un obstacle pendant la **saisie**. Pour remplacer « /contact » par « /aide », on passe forcément par « » (forme invalide) puis « / » (déjà pris par l'accueil). Avec un champ directement relié au modèle, chaque frappe refusée ramène l'ancienne valeur : on ne peut **pas** taper. C'est le même problème que les nombres en phase 1 (D20, `ChampNombre`).

La solution (D114) : le champ garde un **brouillon**. Chaque frappe envoie la commande ; si elle est refusée, le brouillon reste affiché avec le message d'erreur ; en quittant le champ, il reprend la valeur du modèle. **Le modèle n'est jamais invalide**, et l'utilisateur peut écrire.

## 6. Lectures

- E. F. Codd (1970) et la norme SQL : clés étrangères et actions référentielles (`ON DELETE`).
- W3C, *URL Living Standard* : le fragment (`#…`), qui ne part jamais au serveur ; MDN, `hashchange`.
- JSON Schema 2020-12, *Validation* §6.4 (`uniqueItems`) et §6.3 (`pattern`) : ce que chacun peut, et ne peut pas, exprimer.
