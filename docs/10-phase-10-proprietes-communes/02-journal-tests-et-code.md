# 02 — Journal, tests et code de la phase 10

## 1. Chronologie
1. **Noyau** : `migration.ts` (`VERSION_METAMODELE`, `migrerDocument`, `migrerProprietesV1`) ; version 2 dans la validation, la copie, le document initial ; migration au chargement et dans `remplacer-document`.
2. **Métamodèle** : type `couleur` (`NOMS_COULEURS`, `MOTIF_COULEUR`) ; `groupe` ; catalogue réécrit avec `communes()` et `DEFAUTS_COMMUNS` ; les propriétés propres devenues communes sont retirées (fond des conteneurs, hauteur des zones libres et pages, taille de l'image, épaisseur de la barre) ; x et y restent attachés.
3. Tous les documents et tests passent en version 2 (remplacement automatique), sauf les tests de migration, qui gardent la version 1 **exprès**.
4. **Rendu** : `styleCommun`, `Lecteur.couleur` accepte `#rrggbb` ; vitrine et site migrés.
5. **Schémas** : type couleur (`anyOf`), version 2 ; le format imbriqué accepte et migre une version 1.
6. **Éditeur** : cadre pour tout élément ; panneau par groupes ; `ChampCouleur`.
7. **Recettes** : P7 adaptés ; P10-1, P10-2. Chrome 37/37, export 41/41.

## 2. Problèmes
- **P10-01** — Le remplacement automatique « version 1 → 2 » a aussi changé deux tests qui vérifiaient qu'une **autre** version est refusée : ils testaient alors la version courante. Remis à 3.
- **P10-02** — Le test de cohérence imbriqué a signalé 25 « contradictions » : des documents en version 1 refusés par le schéma mais **acceptés** par l'import. Ce n'est pas un défaut : l'import migre (tolérance), le schéma décrit la forme actuelle (strict). Ces cas sont désormais comptés à part (« migré par l'import »).
- **P10-03** — Une constante `fond` restée inutilisée dans le catalogue : le compilateur de l'éditeur (`noUnusedLocals`) l'a signalée. Supprimée.
- **P10-04** — Recette : après la phase 10, un bouton ajouté par la palette a `hauteur: 0` (défaut commun) et non « pas de hauteur » ; la vérification « aucune hauteur enregistrée » a été corrigée en « aucune hauteur choisie ».

## 3. Tests (+10)

| Paquet | Tests |
|---|---|
| `noyau` (`migration.test.ts`, nouveau) | Version 2 ; renommage, taille 0 supprimée ; le cadre l'emporte ; document migré valide, original intact ; v2 ou non-document renvoyé tel quel ; stockage et `remplacer-document` migrent ; propriétés communes partout sauf l'Application ; couleurs (palette, libre, « aucun » seulement pour un fond) |
| `rendu-web` | Taille et fond communs dans n'importe quel parent ; hauteur minimale d'un conteneur ; Image 0 = toute la place ; Zone libre 480 |
| `editeur` | Cadre pour un élément en flux, pas pour la racine ; redimensionner en flux puis saisir ; fond personnalisé |

Recette Chrome : **P10-1** (bouton en flux : +60 × +20 px à la souris, puis 200 px au clavier, vérifiés à l'écran), **P10-2** (fond `#ffcc00`).

## 4. Fichiers

| Fichier | Changement |
|---|---|
| `packages/noyau/src/domaine/migration.ts` | **Nouveau** |
| `packages/noyau/src/domaine/composant.ts` | Type `couleur`, `groupe`, `NOMS_COULEURS`, `MOTIF_COULEUR` |
| `packages/noyau/src/domaine/composants-base.ts` | `communes()`, `DEFAUTS_COMMUNS`, couleurs en type `couleur` |
| `packages/noyau/src/domaine/{noeud,validation,document-initial,commandes}.ts`, `application/editeur-applicatif.ts` | Version 2 ; migration aux entrées |
| `packages/rendu-web/src/regles.ts` | `styleCommun` ; couleurs libres |
| `packages/format-imbrique/src/format-imbrique.ts` | Accepte et migre la version 1 |
| `packages/schema-json/src/generer-schema.ts` | Type couleur ; version 2 |
| `apps/editeur/src/composants/{Canevas,CadreRedimensionnement,PanneauProprietes}.tsx` | Cadre partout ; groupes ; `ChampCouleur` |
