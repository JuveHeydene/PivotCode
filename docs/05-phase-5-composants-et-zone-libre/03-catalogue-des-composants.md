# 03 — Le catalogue des composants (23)

## 1. La liste proposée, et ce que j'en ai fait (D79, D80)

L'auteur a proposé 28 composants. Voici leur sort, avec la raison de chaque écart.

| Proposé | Décision | Raison |
|---|---|---|
| Conteneur, Texte, Bouton | **Déjà là** (inchangés) | — |
| Ligne, Colonne | **Variantes** du Conteneur (D80) | Ce sont des Conteneurs dont la direction est choisie. Deux composants de plus feraient **deux façons** d'écrire la même chose dans le modèle, ce qui complique les générateurs, la validation et le travail d'une IA. Dans la palette, elles existent bien : « + Ligne », « + Colonne » |
| Grille, Section, Espace, Titre, Lien, Champ texte, Zone de texte, Case à cocher, Liste déroulante, Icône, Image, Liste, Tableau, Carte, Badge, Avatar, Séparateur, Barre de progression | **Ajoutés** | — |
| Bouton radio | **Transformé** en « Boutons radio » (`GroupeRadio`) | Un bouton radio seul n'a pas de sens : c'est un **choix parmi plusieurs**. Un groupe porte ses options, l'option choisie et un nom commun, qui garantit un seul choix à la fois |
| Étiquette (Label) | **Fusionnée** dans chaque champ (`libelle`) | Une étiquette séparée devrait **désigner** son champ par une référence (`for` → `id`), donc une règle entre deux nœuds de plus, et elle se perdrait au moindre déplacement. Chaque champ a donc **son** libellé, dans un `<label>` qui l'enveloppe : l'association est garantie, et les lecteurs d'écran lisent le bon libellé |
| Modale, Notification (Toast), Onglets | **Reportés** à la phase « logique » | Leur raison d'être est un **comportement** : s'ouvrir, se fermer, apparaître, changer d'onglet. Le modèle n'a pas encore d'événements ni d'état. Les faire maintenant donnerait soit des imitations immobiles dans l'application exportée (des onglets sur lesquels on clique sans effet), soit du code d'état écrit en dehors du modèle, ce qui casserait la parité et le principe « tout est dans le modèle » |
| *(non proposé)* **Zone libre** | **Ajoutée** | C'est la réponse à la seconde demande : poser un élément **là où on le lâche**. Voir [04](04-proprietes-attachees-et-zone-libre.md) |

## 2. Les composants, rubrique par rubrique

Toutes les propriétés sont **facultatives**, sauf celles marquées *. Une propriété obligatoire a toujours une valeur par défaut, donc un ajout par la palette est toujours valide. Les couleurs sont des **noms** de la palette fixe (D36).

### Conteneurs

| Composant | Propriétés | Rendu HTML |
|---|---|---|
| **Conteneur** (+ variantes **Ligne**, **Colonne**) | direction, espacement, alignement, répartition, marge interne, fond, bordure, arrondi, marge | `div` flex |
| **Zone libre** | hauteur minimale (480), fond, bordure, arrondi, marge ; **attache x et y** à ses enfants | `div` `position: relative` ; enfants en `position: absolute; left; top` |
| **Grille** | colonnes (1 à 12), espacement, marge interne, fond, marge | `div` `display: grid`, colonnes égales `repeat(n, minmax(0, 1fr))` |
| **Section** | titre (facultatif), espacement, marge interne (24), fond, bordure, arrondi, marge | `section` ; titre en `h2` (sous-élément) |
| **Espace** | taille (24) | `div` `flex: 0 0 24px` : de l'espace dans le sens du parent |

### Typographie

| Composant | Propriétés | Rendu HTML |
|---|---|---|
| **Texte** | contenu*, taille, couleur, gras, alignement, marge | `p` |
| **Titre** | contenu*, niveau 1 à 6, couleur, alignement, marge | `h1` … `h6` (2rem … 0,9rem) |
| **Lien** | texte*, adresse*, nouvel onglet, couleur, souligné, marge | `a href` (+ `target="_blank" rel="noopener noreferrer"` si nouvel onglet) |

### Formulaires

| Composant | Propriétés | Rendu HTML |
|---|---|---|
| **Champ texte** | libellé*, texte indicatif, genre (texte, email, mot de passe, nombre, date, téléphone), valeur de départ, requis, désactivé, pleine largeur, marge | `label` > `span` + `input` |
| **Zone de texte** | libellé*, texte indicatif, valeur de départ (multiligne), lignes, désactivé, pleine largeur, marge | `label` > `span` + `textarea` |
| **Case à cocher** | libellé*, cochée, désactivé, marge | `label` > `input type=checkbox` + `span` |
| **Boutons radio** | libellé*, options* (une par ligne), option choisie, direction, désactivé, marge | `fieldset` > `legend` + un `label` > `input type=radio name=groupe-<id>` + `span` par option |
| **Liste déroulante** | libellé*, options* (une par ligne), option choisie, désactivé, pleine largeur, marge | `label` > `span` + `select` > `option`… |

### Actions

| Composant | Propriétés | Rendu HTML |
|---|---|---|
| **Bouton** | libellé*, variante, couleur, pleine largeur, désactivé, marge | `button type=button` |
| **Icône** | icône* (14 dessins), taille, couleur, description (lecteurs d'écran), marge | `span` > `svg` > `path` (D89) |

### Affichage de données

| Composant | Propriétés | Rendu HTML |
|---|---|---|
| **Image** | adresse*, description* (texte alternatif), largeur (0 = toute la place), hauteur (0 = automatique), ajustement, arrondi, marge | `img` ; image par défaut **intégrée** (D91) |
| **Liste** | numérotée, espacement, marge ; accepte des enfants | `ul` / `ol`, chaque enfant dans un `li` (enveloppe) |
| **Tableau** | en-têtes* (séparés par `;`), lignes* (une par ligne, cellules séparées par `;`), lignes rayées, pleine largeur, marge | `table` > `thead` / `tbody` ; une ligne trop courte est complétée |
| **Carte** | titre, espacement, marge interne, fond (blanc), ombre, arrondi (10), marge ; accepte des enfants | `article` ; titre en `h3` |
| **Badge** | texte*, couleur, variante (plein, contour), marge | `span` arrondi |
| **Avatar** | initiales*, photo (facultative), taille, couleur, marge | `div` rond : les initiales, ou une `img` |

### Structure

| Composant | Propriétés | Rendu HTML |
|---|---|---|
| **Séparateur** | épaisseur, couleur, marge | `hr` |
| **Barre de progression** | avancement* (0 à 100), couleur, épaisseur, description, marge | `div role=progressbar aria-valuenow…` > `div` (la partie remplie) |

## 3. Accessibilité, prise en compte dès maintenant

- Chaque champ est **dans** son `<label>` : cliquer sur le libellé active le champ, et un lecteur d'écran l'annonce.
- Les boutons radio d'un même groupe partagent un **nom unique** (`groupe-<identifiant du nœud>`) et sont dans un `fieldset` avec sa `legend`.
- Une icône sans description est cachée aux lecteurs d'écran (`aria-hidden`) ; avec une description, elle est annoncée comme une image (`role="img"`, `aria-label`).
- La barre de progression a son rôle et ses valeurs (`role="progressbar"`, `aria-valuenow`, `aria-valuemin`, `aria-valuemax`).
- Une image a toujours un **texte alternatif** : la description est obligatoire.

## 4. Les données « saisies en texte » (D90)

Les options d'une liste déroulante et les lignes d'un tableau sont saisies comme du **texte** : une option par ligne ; des cellules séparées par `;`. Le panneau affiche alors une **zone de texte** (propriété `multiligne`).

C'est volontairement simple : la vraie **liaison de données** (une liste qui vient d'une API ou d'une variable) arrivera avec la phase des données. Le texte reste une donnée du modèle, validée par le schéma (une chaîne), et traduite par la règle.
