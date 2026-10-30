# 02 — Journal, tests et code de la phase 13

## 1. Chronologie
1. **Métamodèle** : `presentation: 'image'` (Image, Avatar), propriétés de cadrage facultatives.
2. **Rendu** : cadre et image cadrée ; deux tests de rendu mis à jour, un ajouté (P13-01).
3. **Export** : `images.ts` dans rendu-web (décodage, registre, `extraireImages`), champ `ressources` dans la représentation intermédiaire ; générateurs React et Vue ; fichiers binaires.
4. **Éditeur** : `outils-images.ts`, `preparer-image.ts`, `EditeursImage.tsx` (champ image, éditeur de cadrage), dépôt sur le canevas, JSON abrégé, stockage surveillé. Un poids faux de 2 octets (P13-02).
5. **Schémas** régénérés : description de la propriété image. Un test ne compilait pas (P13-03).
6. **Recette d'export** : un quatrième document, « images ». `transformOrigin` ne pouvait pas être comparé (P13-04). 55/55.
7. **Recette Chrome** : P13-1, P13-2. Deux découvertes : l'image d'exemple annoncée comme « téléversée » (P13-05), et Ctrl+Z sans effet depuis le curseur (P13-06). 41/41.
8. Vérification complète, documentation, commit.

## 2. Problèmes

### P13-01 — Les tests de l'Image supposaient un `img` à la racine
- **Cause** : l'Image est maintenant un cadre qui contient l'image (D140). L'un des tests supposait aussi une hauteur automatique, alors que la hauteur par défaut d'une Image est de 160 px depuis la phase 10.
- **Correction** : les tests lisent l'image dans `interne[0]` et donnent `hauteur: 0` quand ils veulent la hauteur automatique.

### P13-02 — Le poids affiché était faux de 2 octets
- **Constat** : le test attendait « 70 o » pour un PNG de 70 octets ; le panneau affichait « 72 o ».
- **Cause** : en base64, la fin est complétée par `=` ; ces caractères ne représentent aucun octet.
- **Correction** : `poidsAdresse` retire le remplissage ; un test le vérifie.

### P13-03 — `TextDecoder` inconnu dans les tests de rendu-web
- **Cause** : ce paquet compile avec la bibliothèque ES2022 seule (sans DOM), exprès : il ne dépend d'aucun environnement. C'est aussi pourquoi `decoderAdresseData` décode le base64 elle-même au lieu d'appeler `atob`.
- **Correction** : les tests comparent directement les octets.

### P13-04 — `transformOrigin` ne peut pas servir à la parité
- **Symptôme** : 12 écarts sur la démo, la vitrine et le site, par exemple `391px 86px ≠ 484px 86px`.
- **Cause** : le navigateur calcule `transform-origin` **en pixels**, à partir de la largeur de l'élément, qui dépend de la fenêtre. Les deux fenêtres (éditeur et application) n'ont pas la même largeur ; c'est pour cette raison que les largeurs étaient déjà exclues.
- **Correction** : la propriété est retirée de la comparaison. `objectPosition` (en %) et `transform` (une matrice, sans unité de longueur) restent comparés.

### P13-05 — L'image d'exemple était annoncée comme « téléversée »
- **Symptôme** : la recette P13-1 a vérifié le modèle **avant** la fin du téléversement. Elle attendait le texte « Image téléversée », qui était **déjà** affiché.
- **Cause** : l'image d'exemple (D91) est elle aussi une adresse `data:` ; le champ l'annonçait comme « Image téléversée · 412 o », avec un bouton « Utiliser une adresse ». C'est trompeur pour l'utilisateur.
- **Correction** : le champ compare la valeur à la valeur par défaut du catalogue et affiche « Image d'exemple : téléversez la vôtre, ou donnez une adresse. » Un test le vérifie. **La recette a trouvé un défaut d'interface, et pas seulement un défaut de recette.**

### P13-06 — Ctrl+Z sans effet après avoir tiré le zoom
- **Cause** : le raccourci était ignoré dans **tout** `input`, pour laisser aux champs texte leur propre « annuler ». Un curseur n'en a pas : la commande ne pouvait plus être annulée au clavier.
- **Correction** : D145. Le test d'interface du cadrage tape maintenant Ctrl+Z **dans** le curseur.
- (En passant : le premier clic de la recette n'atteignait pas la zone de cadrage, cachée sous le bas du panneau qui défile ; elle est maintenant amenée à l'écran, comme le ferait l'utilisateur.)

## 3. Tests (+20)

| Paquet | Tests |
|---|---|
| `rendu-web` (`images.test.ts`, nouveau, +5) | Décodage base64 (signature PNG, 70 octets) ; décodage d'un SVG encodé (octets UTF-8) ; refus (pas une image, base64 abîmé, adresse web) ; extraction : un fichier par image **différente**, adresses web intactes ; registre partagé entre pages |
| `rendu-web` (+1) | Cadrage : point par défaut, point et zoom, hauteur choisie |
| `generateur-react` (+2) | Une page : `import` depuis `./assets`, `src={image1}`, pas d'adresse `data:`, octets du fichier ; plusieurs pages : chacune importe **ses** images, un seul fichier |
| `generateur-vue` (+2) | `<script setup>` avec l'import, `:src` ; navigation **et** image : un seul `<script setup>` |
| `editeur` (`outils-images.test.ts`, nouveau, +3) | Réduction à 1 600 px ; poids et tailles lisibles ; JSON abrégé (longues adresses seulement, original intact) |
| `editeur` (`depot-local-storage.test.ts`, +1) | Avis « plein », puis « plus plein », puis plus d'avis après le désabonnement |
| `editeur` (`Editeur.test.tsx`, +6) | Téléverser ; refuser un fichier texte ; lâcher sur le canevas ; cadrer au clavier, zoom (une commande au lâcher), Ctrl+Z dans le curseur ; JSON abrégé mais téléchargement complet ; avertissement de stockage plein |

**Recette Chrome** :
- **P13-1** : une photo PNG (1 200 × 600) choisie dans le sélecteur de fichiers ; JSON abrégé ; clic au quart et au tiers de l'aperçu → point (25 %, 33 %) ; zoom tiré à 400 % ; rendu vérifié (`25% 33%`, `matrix(4, 0, 0, 4, 0, 0)`) ; un Ctrl+Z annule le geste ;
- **P13-2** : `notes.txt` lâché sur l'image, refusé avec un message ; un SVG lâché la remplace ; toujours dans l'éditeur.

**Recette d'export**, quatrième document, « images », construit dans l'éditeur :
- une photo JPEG de 2 400 × 1 200 est téléversée deux fois et réduite à 1 600 px ;
- elle est cadrée de deux façons (point 25 % et zoom 180 %, puis point 80 %) ;
- en React et en Vue : **un seul** fichier `src/assets/image-1.jpg`, aucune adresse `data:` dans le code, construction, et **parité sur 5 éléments × 44 critères**, dimensions réelles des images comprises.

Pour **tous** les documents, la signature compare maintenant les dimensions réelles de chaque image (`naturalWidth × naturalHeight`) et attend qu'elles soient chargées. La vitrine vérifie donc aussi l'image par défaut, devenue `image-1.svg`.

Totaux : **503 tests** ; recette Chrome **41/41** ; recette d'export **55/55**.

## 4. Fichiers

| Fichier | Changement |
|---|---|
| `packages/noyau/src/domaine/composant.ts` | `presentation: 'image'` |
| `packages/noyau/src/domaine/composants-base.ts` | `cadrage` (3 propriétés) ; source de l'Image et photo de l'Avatar présentées comme `image` |
| `packages/rendu-web/src/images.ts` | **Nouveau** : `decoderAdresseData`, `extraireImages`, `RegistreImages` |
| `packages/rendu-web/src/element-web.ts` | Champ `ressources` |
| `packages/rendu-web/src/regles.ts` | Image : cadre + image cadrée |
| `packages/generateur-react/src/{generer,jsx}.ts` | Registre, imports, `src={…}`, fichiers `src/assets/` ; `FichierGenere.contenu` : texte ou octets |
| `packages/generateur-vue/src/{generer,template}.ts` | Idem, avec `:src` et `<script setup>` |
| `packages/schema-json/src/generer-schema.ts` | Description de la propriété image |
| `apps/editeur/src/outils-images.ts` | **Nouveau** : règles pures |
| `apps/editeur/src/adaptateurs/preparer-image.ts` | **Nouveau** : lire, réduire |
| `apps/editeur/src/composants/EditeursImage.tsx` | **Nouveau** : `ChampImage`, `EditeurCadrage` |
| `apps/editeur/src/composants/PanneauProprietes.tsx` | Champ image ; éditeur de cadrage en tête du groupe ; aide par groupe |
| `apps/editeur/src/composants/Canevas.tsx` | Fichier lâché sur une image |
| `apps/editeur/src/composants/VueModelePivot.tsx` | Affichage abrégé |
| `apps/editeur/src/adaptateurs/depot-local-storage.ts`, `src/main.tsx` | `surveiller` ; branchement |
| `apps/editeur/src/adaptateurs/telechargement.ts` | Zip de fichiers binaires |
| `apps/editeur/src/Editeur.tsx` | `deposerImage`, garde contre l'ouverture d'un fichier, messages `IMAGE_REFUSEE` et `STOCKAGE_PLEIN`, `CHAMP_DE_FRAPPE` (D145) |
| `apps/editeur/recette/recette.mjs`, `recette/export.mjs` | P13-1, P13-2 ; document « images », dimensions des images, attente du chargement |
