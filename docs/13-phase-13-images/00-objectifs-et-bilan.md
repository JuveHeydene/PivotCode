# Phase 13 — Les images : téléverser, cadrer, exporter

| | |
|---|---|
| **Période** | 30 octobre 2026 |
| **Origine** | Retour de l'auteur : « pour les images, permettre qu'on puisse téléverser une image dans cette zone, la recadrer selon notre bon vouloir, et mettre les règles correctes pour que, s'il y a un export, tout soit pris en compte. » |
| **Révise** | Phase 5 (D91 : l'Image n'avait qu'une **adresse** ; la balise `img` était l'élément lui-même) ; phase 1 (Ctrl+Z ignoré dans **tout** champ) |
| **Première décision** | D137 |
| **Plan suivi** | [01-conception-et-decisions.md §1](01-conception-et-decisions.md) |

## 1. Ce que l'on peut faire maintenant

1. **Téléverser** : dans le panneau d'une Image (ou d'un Avatar), « ⤒ Téléverser une image… » ouvre le sélecteur de fichiers. On peut aussi **lâcher un fichier** depuis le bureau sur le champ, ou **directement sur l'image dans le canevas**. Formats : PNG, JPEG, WebP, GIF, SVG, AVIF. Une photo de plus de 1 600 px est **réduite** (l'écran n'en montre pas plus), pour que le document reste léger.
2. **Cadrer** : la section « Cadrage » montre l'image entière. On **clique ou on glisse** dans l'image pour choisir le point qui doit rester visible quand le cadre la coupe, et le **curseur de zoom** agrandit l'image autour de ce point. Les chiffres sont aussi modifiables à la main. L'image elle-même n'est **jamais modifiée** : on peut changer d'avis à tout moment.
3. **Exporter** : chaque image téléversée devient un **vrai fichier** du projet, `src/assets/image-1.jpg`. Les pages qui l'affichent l'**importent** (`import image1 from '../assets/image-1.jpg'`), comme dans tout projet React ou Vue. Une image utilisée deux fois ne fait qu'**un** fichier. Le code généré ne contient plus aucune adresse `data:`.

## 2. Objectifs et bilan

| N° | Objectif | Atteint ? | Preuve |
|---|---|---|---|
| O1 | Téléverser une image depuis le panneau | ✅ | Test d'interface ; recette **P13-1** (vrai fichier PNG choisi dans Chrome) |
| O2 | … ou en la **lâchant** sur l'image du canevas, sans quitter l'éditeur | ✅ | Test d'interface ; recette **P13-2** (un SVG lâché remplace l'image ; l'adresse de l'éditeur ne change pas) |
| O3 | Refuser clairement un fichier qui n'est pas une image, ou trop lourd | ✅ | Message `IMAGE_REFUSEE` ; test d'interface ; recette P13-2 (`notes.txt`) |
| O4 | Une grande photo est **réduite** | ✅ | Recette d'export : photo de 2 400 px → 1 600 px dans le modèle |
| O5 | **Cadrer** à la souris : point visible et zoom ; une commande par geste | ✅ | Recette **P13-1** : clic au quart / tiers → (25 %, 33 %) ; zoom tiré à 400 % ; **un** Ctrl+Z annule le geste |
| O6 | Le cadrage ne modifie pas l'image | ✅ | Tests : la `source` est identique avant et après |
| O7 | **Export** : un fichier par image, importé ; aucune adresse `data:` dans le code | ✅ | Tests des générateurs ; recette d'export (« images ») : `src/assets/image-1.jpg`, un seul fichier pour deux images |
| O8 | **Parité** : l'image est **chargée**, de la même taille, avec le même cadrage, dans le canevas, React et Vue | ✅ | Recette d'export : dimensions réelles de chaque image, `objectPosition`, `transform`, `overflow` comparés ; **55/55** |
| O9 | Le modèle reste lisible et l'éditeur prévient s'il devient trop lourd | ✅ | JSON abrégé à l'affichage (D143) ; avertissement `STOCKAGE_PLEIN` (D144) |
| O10 | Aucune régression ; aucun ancien document à migrer | ✅ | 503 tests ; recette Chrome 41/41 ; propriétés de cadrage **facultatives** |

**Chiffres** : **503 tests** (483 avant) ; recette Chrome **41/41** (39 avant) ; recette d'export **55/55** (41 avant : un quatrième document, « images ») ; 9 décisions (D137 à D145) ; 6 problèmes (P13-01 à P13-06).

## 3. À retenir en 5 phrases
1. Une image téléversée est rangée **dans le document**, en adresse `data:`. Le modèle pivot reste ainsi **un seul fichier** qui contient toute l'application : on peut le copier, l'envoyer, le recharger sans rien perdre.
2. Le **cadrage** est fait de trois nombres (point visible x / y, zoom) appliqués par le CSS (`object-position`, `transform: scale`) dans un cadre qui coupe ce qui dépasse. C'est un recadrage **non destructif** : l'image d'origine est intacte.
3. À l'export, ce qui est pratique dans un document (tout en un) ne l'est pas dans un projet. Le générateur **sépare** donc les images en fichiers `src/assets/`, que Vite optimise et met en cache comme n'importe quelle ressource.
4. La parité compare maintenant les **dimensions réelles** de chaque image chargée : une image absente ou différente dans le projet généré serait vue. La parité garantit des rendus **identiques**. Pour savoir qu'ils sont **justes**, on regarde les captures.
5. Le poids est le vrai coût de ce choix. Il est **contenu** par plusieurs règles : réduction à 1 600 px, limite par image, affichage abrégé, et avertissement si le stockage du navigateur est plein.

## 4. Documents
- [01-conception-et-decisions.md](01-conception-et-decisions.md) : le plan ; où ranger une image ; le cadrage ; l'export ; D137 à D145.
- [02-journal-tests-et-code.md](02-journal-tests-et-code.md) : chronologie, problèmes, tests, fichiers.
- Captures :
  - [captures/36-p13-cadrage.png](captures/36-p13-cadrage.png) : le cadrage dans le panneau (point sur le disque, zoom 400 %) et le résultat dans le canevas ;
  - [captures/37-p13-images-canevas.png](captures/37-p13-images-canevas.png), [38-p13-images-react.png](captures/38-p13-images-react.png), [39-p13-images-vue.png](captures/39-p13-images-vue.png) : la **même** photo, cadrée de deux façons, dans le canevas, puis dans les applications React et Vue générées.

## 5. Évolutions ultérieures

> Cette section liste ce qui, réalisé dans cette phase, a été **révisé dans une phase suivante**. Le contenu de la phase n'est pas réécrit : on ajoute seulement un lien vers la phase où la révision est documentée.

| Élément de la phase 13 | Révisé en | Lien |
|---|---|---|
| *(aucune révision pour l'instant)* | | |
