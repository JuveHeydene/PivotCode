# Phase 17 — La rotation de tout élément

| | |
|---|---|
| **Période** | 30 octobre 2026 |
| **Origine** | Demande de l'auteur : « on doit être capable de faire des rotations ; les composants ne peuvent pas être inclinés, il faut ajouter cela. » |
| **Révise** | Phase 16 (D156 : la rotation n'existait que pour les formes) ; phase 14 (D147 : le bord opposé reste en place, sans tenir compte d'une rotation) |
| **Première décision** | D159 |
| **Note** | Les plugins passent en phase 18, la logique en phase 19 ([plan](../00-analyse-et-conception/00-objectifs-du-projet.md)). |

## 1. Ce que l'on peut faire maintenant

- **Tout élément** (sauf une page) peut être **incliné**, de −180° à 180°, autour de son centre.
- **À la souris** : une poignée ronde, au-dessus du cadre de sélection, se tire autour de l'élément. L'angle s'affiche pendant le geste. Avec **Maj**, l'angle avance par pas de **15°** (0, 15, 30, 45, 90…).
- **Avec les chiffres** : « Rotation (°) » dans la section « Taille et fond » du panneau.
- Le cadre de sélection **tourne avec l'élément** ; ses huit poignées de taille restent sur ses bords.
- **Redimensionner un élément tourné** se fait dans **ses** axes. Pour un bouton tourné de 90°, tirer son bord droit, c'est tirer vers le bas. Pour un élément placé librement, le bord opposé reste en place à l'écran.
- Un seul Ctrl+Z annule une rotation ; un seul Ctrl+Z annule un redimensionnement, position comprise.
- Le code React et Vue exporté montre les mêmes inclinaisons.

## 2. Objectifs et bilan

| N° | Objectif | Atteint ? | Preuve |
|---|---|---|---|
| O1 | Une rotation pour tout élément, sauf une page | ✅ | Test : seuls l'Application et la Page n'ont pas `rotation` |
| O2 | Tourner à la souris, Maj par 15°, une commande | ✅ | Test d'interface ; recette **P17-1** : poignée tirée à la vraie souris, Maj → **90°**, matrice de rotation mesurée à l'écran |
| O3 | … et par les chiffres | ✅ | Test d'interface (`-15` → `rotate(-15deg)`) |
| O4 | Redimensionner un élément tourné dans **ses** axes, le bord opposé immobile | ✅ | 3 tests de la formule ; P17-1 : tourné de 90°, tiré de 40 px vers le bas → largeur +40, centre descendu de 20 px exactement |
| O5 | Même rendu exporté | ✅ | Vitrine : un badge et un bouton inclinés ; recette d'export 55/55 (`transform` comparé) |
| O6 | Aucune régression, aucune migration | ✅ | 544 tests ; recette Chrome 45/45 ; la rotation des formes (phase 16) a le même nom |

**Chiffres** : **544 tests** (535 avant) ; recette Chrome **45/45** ; recette d'export **55/55** ; 3 décisions (D159 à D161) ; 4 problèmes (P17-01 à P17-04).

## 3. Décisions

### D159 — La rotation devient une propriété commune (révise D156)
- **Décision** : `communes()` ajoute `rotation` (degrés, −180 à 180, défaut 0, groupe « Taille et fond ») à tout composant, sauf l'Application et la Page (`sansRotation`). `styleCommun` écrit `transform: rotate(…deg)` seulement si l'angle n'est pas 0.
- **Compatibilité** : la rotation propre des formes (phase 16) avait **le même nom** ; elle est simplement devenue commune, sans migration.
- **Comportement** : la rotation se fait autour du **centre** (le défaut du navigateur), et la place occupée dans la mise en page ne change pas, comme dans les outils de dessin. Un élément incliné peut donc déborder sur ses voisins.
- **Pourquoi pas la page** : incliner une page entière n'a pas de sens pour une application, et cela gênerait toute l'édition.

### D160 — La poignée de rotation : une commande par geste (complète D102)
- **Décision** :
  - une poignée ronde au-dessus du cadre, reliée par une tige ;
  - l'angle est celui du pointeur autour du centre de l'élément (`angleVers`, fonction pure), au degré près, ou par pas de 15° avec Maj ;
  - pendant le geste, seul l'affichage change ; au lâcher, **une** commande `modifier-proprietes { rotation }` ;
  - le cadre tourne avec l'élément ; il est mesuré avec la taille **non tournée** de l'élément (`offsetWidth`, `offsetHeight`), centrée au même point. Le rectangle « englobant » de l'écran serait plus grand que l'élément.
- **Argument** : le même schéma que le redimensionnement (phase 7) : un aperçu direct, puis une seule étape dans l'historique.

### D161 — Redimensionner un élément tourné (révise D147)
- **Décision** :
  - le déplacement de la souris est d'abord exprimé dans les **axes de l'élément** (`versAxesElement`) ;
  - pour un élément **placé librement**, la position est **compensée** (`decalageTourne`). L'élément tourne autour de son centre ; agrandir sa boîte déplace ce centre de *s* dans ses axes, donc de *R(angle)·s* à l'écran. La position doit alors changer de *p = R(angle)·s − Δtaille/2*. Sans rotation, on retrouve le décalage de la phase 14.
- **Limite** : en flux (dans un Conteneur, une Ligne…), la mise en page place l'élément ; sa position ne peut pas être compensée, et un élément tourné grandit depuis le haut gauche de sa boîte.

## 4. Problèmes

- **P17-01** — Le test « valeurs par défaut d'un nouveau Bouton » attendait l'ancienne liste : il reçoit maintenant aussi `rotation: 0`. Test mis à jour : c'est le comportement voulu.
- **P17-02** — Les deux schémas publiés n'étaient plus à jour (une propriété commune de plus) : régénérés. Le test a joué son rôle.
- **P17-03** — Un test comparait `{ y: 0 }` et recevait `{ y: -0 }`. Le calcul trigonométrique donne −0 ; ce n'est pas faux, mais −0 pourrait finir dans le modèle (`"y": -0` n'est pas joli dans le JSON). Correction **dans le code** (`+ 0` après l'arrondi), et non dans le test.
- **P17-04** — **Trouvé par la recette Chrome** : après avoir tourné un bouton de 90° et tiré son bord droit (en bas à l'écran), le bouton **glissait** à droite, au lieu de grandir vers le bas en gardant son haut en place. Cause : un élément tourne autour de son centre, et agrandir la boîte déplace ce centre. Correction : la compensation de D161. La recette vérifie maintenant que le centre descend d'exactement la moitié de la croissance (20 px pour 40).

## 5. Tests et fichiers

| Paquet | Tests |
|---|---|
| `rendu-web` (+1) | Rotation commune, en flux et en zone libre ; 0 = rien ; une forme ; seuls l'Application et la Page n'en ont pas |
| `editeur` (`regles-redimensionnement.test.ts`, +6) | Angle de la poignée (4 directions) ; Maj et normalisation ; déplacement dans les axes ; compensation à 0°, 90°, 180° |
| `editeur` (`Editeur.test.tsx`, +2) | Poignée : rotation, cadre tourné, un seul « Annuler », champ du panneau ; une page n'a pas de rotation |

**Recette Chrome P17-1** :
- un bouton placé en (200, 150) ;
- la poignée tirée autour de lui, Maj enfoncée → 90°, matrice `matrix(0, 1, -1, 0, …)` mesurée ;
- son bord droit tiré de 40 px vers le bas → largeur +40, centre descendu de 20 px ;
- capture 44.

**Recette d'export** : le badge « Bêta » (−10°) et le bouton de la zone libre (6°) de la vitrine sont inclinés ; parité en React et en Vue.

Fichiers :
- `packages/noyau/src/domaine/composants-base.ts` (`rotation` commune, `sansRotation`) ;
- `packages/rendu-web/src/regles.ts` (`styleCommun`), `document-vitrine.ts` ;
- `apps/editeur/src/glisser-deposer/regles-redimensionnement.ts` (`angleVers`, `normaliserAngle`, `versAxesElement`, `decalageTourne`) ;
- `src/composants/CadreRedimensionnement.tsx` (poignée de rotation, cadre tourné, compensation) ;
- `src/composants/Canevas.tsx` (rotation de la sélection) ;
- `src/editeur.css` ;
- `recette/recette.mjs`.

Captures :
- [captures/44-p17-rotation.png](captures/44-p17-rotation.png) : un bouton tourné de 90°, son cadre tourné, la poignée de rotation ;
- [captures/24-p5-vitrine-react.png](captures/24-p5-vitrine-react.png) : la vitrine **générée en React**, badge et bouton inclinés.

## 6. Évolutions ultérieures

> Cette section liste ce qui, réalisé dans cette phase, a été **révisé dans une phase suivante**. Le contenu de la phase n'est pas réécrit : on ajoute seulement un lien vers la phase où la révision est documentée.

| Élément de la phase 17 | Révisé en | Lien |
|---|---|---|
| *(aucune révision pour l'instant)* | | |
