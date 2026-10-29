# 08 — Tests et recette de la phase 5

## 1. Vue d'ensemble

| Niveau | Fin de phase 4 | **Fin de phase 5** |
|---|---|---|
| Tests automatisés (`pnpm test`, 7 paquets) | 279 | **383** (environ 7 s) |
| Recette dans Chrome (`pnpm recette`) | 21 / 21 | **26 / 26** (5 scénarios de phase 5) |
| Recette d'export et de parité (`pnpm recette:export`) | 12 / 12 (démo, 7 éléments) | **23 / 23** (démo **et** vitrine : 87 éléments × 40 critères) |

## 2. Inventaire (383)

| Paquet | Fichier | Nombre | Nouveautés de la phase 5 |
|---|---|---|---|
| `noyau` | `catalogue.test.ts` | 14 (+7) | 23 composants dans l'ordre, 6 rubriques ; conteneurs ; obligatoires non vides ; **propriétés attachées** ; conflit de noms refusé ; **variantes** ; variante invalide refusée |
| | `commandes.test.ts` | 57 (+14) | Racine Zone libre ; `ajouter-noeud` avec variante, avec position, 5 refus ; `deplacer-noeud` dans la zone (rang conservé), même document, **sortir retire x et y**, entrer avec position, 2 refus ; `modifier-propriete` sur x, refus hors contexte |
| | `validation.test.ts` | 40 (+4) | **R5 bis** : x / y dans une zone libre, hors contexte (Conteneur, racine), bornes |
| | `proprietes.test.ts` | 2 | Les suites aléatoires contiennent maintenant des **placements** (voir §3) |
| | `editeur-applicatif.test.ts` | 14 | Racine Zone libre ; 23 composants |
| `rendu-web` | `composants.test.ts` (**nouveau**) | 43 | **Une règle par composant** (23 cas) ; une icône par nom ; placement en zone libre ; Grille, Section, Carte, Espace, Liste ; Titre (niveaux), Lien ; **formulaires** (structure, attributs, groupe radio, option choisie) ; Icône, Image, Tableau (ligne complétée), Badge, Avatar, Séparateur, Barre ; **vitrine** valide, 23 composants, entièrement traduite |
| | `rendu-web.test.ts` | 17 | Inchangés |
| `generateur-react` | | 23 (+5) | Vitrine déterministe ; `defaultValue` / `defaultChecked`, jamais `value` / `checked` / `selected` sur un champ ; SVG en camelCase ; éléments vides, `<li>`, placement, `target` ; `attributsReact` |
| `generateur-vue` | | 19 (+5) | Vitrine déterministe ; `value`, `checked`, `selected` ; texte du `<textarea>` ; `<li>`, placement ; attribut échappé (`href` piégé) |
| `format-imbrique` | `conversion.test.ts` | 23 (+2) | Aller-retour exact de la vitrine (positions comprises) ; x hors contexte refusé, avec chemin |
| `schema-json` | `schema.test.ts` | 24 (+3) | x / y dans une zone libre ; **nouvelle limite** à plat (schéma accepte, noyau refuse) ; bornes |
| | `imbrique.test.ts` | 16 (+2) | Définitions `X_dans_ZoneLibre` ; x **exact** en imbriqué (refusé par le schéma et l'import) |
| | `coherence.test.ts`, `fichier-publie.test.ts` | 2 + 2 | À partir de la **vitrine**, x / y dans les corruptions |
| `editeur` | `Editeur.test.tsx` | 50 (+15) | Palette : 6 rubriques, 25 entrées ; « + Ligne » en une étape ; **les 25 entrées s'ajoutent** sans composant inconnu ; champ inerte ; lien sans navigation ; vitrine + export ; aperçu : vrais champs. **Zone libre** : racine, cascade, glisser déjà posé (repère, grille, Ctrl+Z), depuis la palette, jamais négatif, panneau, flèches, sortir retire x et y |
| | `regles-depot.test.ts` | 19 (+4) | `estLibre`, `positionLibre` (bordure, prise, grille), jamais négatif, `positionEnCascade` |
| | autres | 15 | Inchangés |

## 3. Le « test du test » : ce que les tests aléatoires exercent

**Noyau** (300 suites, commandes au hasard, dont des placements x / y pris entre −10 et 400) :

| Commande | Acceptée | Refusée, et pourquoi |
|---|---|---|
| `ajouter-noeud` **avec placement** | **83** | 349 hors contexte (le parent n'est pas une zone libre), 349 enfants interdits, 9 valeurs négatives |
| `ajouter-noeud` sans placement | 96 | 52 enfants interdits |
| `deplacer-noeud` **avec placement** | **153** | 447 hors contexte, 567 enfants interdits, 120 cycles, 17 valeurs négatives, 4 racine |
| `deplacer-noeud` sans placement | 84 (+ 19 sans effet) | 106 enfants interdits, 25 cycles, 2 racine |
| `modifier-propriete` | 491 (+ 145 sans effet) | 226 type, 64 choix |
| `supprimer-noeud` | 302 | 1 racine |

Chaque cas nouveau est exercé des centaines de fois, dans les deux sens (accepté, refusé). Et à chaque étape, le document reste valide et l'original intact.

**Cohérence schéma ↔ noyau**, 1 000 corruptions de la **vitrine** (lors d'une exécution) :

| Format | Refusé par les deux | Accepté par les deux | Accepté par le schéma seul | Contradiction |
|---|---|---|---|---|
| À plat | 847 | 85 | 68 : **uniquement** liens, cycles, propriétés attachées hors contexte (règles entre deux nœuds) | **0** |
| Imbriqué | 821 | 94 | 85 : **uniquement** identifiants en double | **0** |

## 4. Recette dans Chrome : les scénarios de la phase 5

| N° | Scénario | Résultat |
|---|---|---|
| P5-1 | « Charger la vitrine » : 23 composants ; tableau de 3 lignes ; badge en position absolue ; en aperçu, la liste déroulante vaut « Cameroun » | ✅ |
| P5-2 | En édition, cliquer sur une case la **sélectionne** sans la cocher | ✅ |
| P5-3 | **Vraie souris** : bouton tenu à 6 px de son coin, lâché en (326, 214) ; zone allumée, repère « 320, 208 » ; position (320, 208) dans le modèle **et** à l'écran | ✅ |
| P5-4 | « + Image » glissée de la palette en (96, 240) dans la zone | ✅ |
| P5-5 | Flèches : → → puis Maj + ↑ ; (336, 207) ; le panneau suit | ✅ |

Toute la recette : **26 / 26**, sans erreur dans la console.

**Recette d'export** : pour la démo **et** pour la vitrine, téléchargement réel du zip, installation, construction, lancement, puis comparaison **élément par élément** avec le canevas en aperçu : balise, texte, **état** (valeur d'un champ, case cochée), `disabled`, et 36 propriétés CSS calculées, dont 9 nouvelles (`position`, `left`, `top`, `textDecorationLine`, `objectFit`, `borderCollapse`, `boxShadow`, `listStyleType`, `flexBasis`).

| Document | Éléments | React | Vue |
|---|---|---|---|
| Démo (phase 2) | 7 | ✅ parité | ✅ parité |
| Vitrine (23 composants) | 87 | ✅ parité | ✅ parité |

## 5. Captures (dans [captures/](captures/))

| Fichier | Contenu |
|---|---|
| `19-p5-vitrine-edition.png` | L'éditeur : palette par rubriques, vitrine dans le canevas |
| `20-p5-vitrine-apercu.png` | La vitrine en aperçu |
| `21-p5-zone-libre-glissement.png` | **Pendant** un glissement : zone allumée, repère « 320, 208 », panneau « Position dans : Zone libre » |
| `22-p5-panneau-position.png` | Après les flèches : position (336, 207) |
| `23-p5-vitrine-canevas.png` | La vitrine, canevas seul (référence de la parité) |
| `24-p5-vitrine-react.png`, `25-p5-vitrine-vue.png` | Les applications **générées** React et Vue, page entière |

## 6. Ce qui n'est pas couvert

- Firefox, Safari, tactile (P3-10).
- Les zones libres **imbriquées** à plusieurs niveaux ne sont testées que par les tests aléatoires, pas dans Chrome.
- Le comportement des projets générés sur de **petits écrans** (voir les limites de la zone libre).
