# Décisions en vigueur

> 🟢 **Document de RÉFÉRENCE : il décrit l'état ACTUEL du système.** Dernière mise à jour : **31/10/2026, état à la fin de la phase 21**.
>
> Ce tableau ne réécrit pas les décisions. Il dit seulement **si chacune est toujours en vigueur** et **où elle est argumentée**. Une décision révisée plus tard garde son numéro. Son statut passe alors à « révisée en phase N », avec un lien vers la phase concernée.

| N° | Décision (résumé) | Statut | Argumentée dans |
|---|---|---|---|
| D1 | Le modèle pivot est au centre de l'hexagone ; l'éditeur est un adaptateur | ✅ En vigueur | [phase 1 › 05 §A](../01-phase-1-modele-pivot-et-editeur/05-decisions.md) |
| D2 | L'interface n'écrit que par des commandes | ✅ En vigueur | idem |
| D3 | Les commandes sont des données | ✅ En vigueur | idem |
| D4 | Monodépôt pnpm, un paquet par module | ✅ En vigueur | idem |
| D5 | Noyau compilé sans les types du navigateur | ✅ En vigueur | idem |
| D6 | Un seul port entrant `ServiceEditeur`, défini par le noyau | ✅ En vigueur | idem |
| D7 | Document immuable | ✅ En vigueur | idem |
| D8 | Stockage à plat `noeuds: { id → nœud }` + `parentId` + `enfants` | ✅ En vigueur (format **interne** ; complété en phase 4 par un format d'échange, D71) | idem |
| D9 | Ne jamais faire confiance à l'extérieur (validation complète) | ✅ En vigueur | idem |
| D10 | Identifiants et stockage = ports sortants | ✅ En vigueur | idem |
| D11 | `readonly` partout dans le métamodèle | ✅ En vigueur | [phase 1 › 05 §B](../01-phase-1-modele-pivot-et-editeur/05-decisions.md) |
| D12 | `noUncheckedIndexedAccess` activé | ✅ En vigueur | idem |
| D13 | `DefinitionPropriete` en union discriminée | ✅ En vigueur | idem |
| D14 | Catalogue indexé par des `Map`, vérifié à la construction | ✅ En vigueur | idem |
| D15 | Accès sûrs (`Object.hasOwn`, `trouverNoeud`, `Object.fromEntries`) | ✅ En vigueur | idem |
| D16 | Validation : arrêt après R1 et R2, puis toutes les erreurs | ✅ En vigueur | idem |
| D17 | `copierDocumentValide` : copie défensive et nettoyée | ✅ En vigueur | idem |
| D18 | Commande sans effet ⇒ même document, aucun événement | ✅ En vigueur | idem |
| D19 | Identifiant déjà utilisé ⇒ erreur | ✅ En vigueur | idem |
| D20 | « Obligatoire » = présent ; nombres finis | ✅ En vigueur | idem |
| D21 | Codes d'erreur typés | ✅ En vigueur | idem |
| D22 | `executer` renvoie aussi les événements | ✅ En vigueur | idem |
| D23 | Historique : deux piles de documents (100 max.) | ✅ En vigueur | idem |
| D24 | Notification sur une copie du `Set` d'écouteurs | ✅ En vigueur | idem |
| D25 | Démarrage et persistance tolérants aux pannes | ✅ En vigueur | idem |
| D26 | Propriété `desactive` (booléen) sur le Bouton | ✅ En vigueur | idem |
| D27 | Sélection et messages hors du modèle ; sélection dérivée | ✅ En vigueur | idem |
| D28 | Règle d'insertion de la palette | ✅ En vigueur | idem |
| D29 | Canevas : table de rendus ; `aria-disabled` | 🔁 **Révisée en phase 2 par D39** : la table de rendus est déplacée dans `rendu-web` et partagée. `aria-disabled` en mode édition : toujours en vigueur | [phase 1 › 05 §B](../01-phase-1-modele-pivot-et-editeur/05-decisions.md) → [phase 2 › 04 D39](../02-phase-2-generateurs-react-vue/04-decisions.md) |
| D30 | `ChampNombre` avec brouillon local | ✅ En vigueur | [phase 1 › 05 §B](../01-phase-1-modele-pivot-et-editeur/05-decisions.md) |
| D31 | Une seule version de TypeScript ; noms `@plateforme/*` | ✅ En vigueur | idem |
| D32 | Tests sur trois niveaux, recette Chrome sans téléchargement de navigateur | ✅ En vigueur | idem |
| D33 | Captures de la recette dans `docs/reference/captures/` ; les captures des phases restent figées | ✅ En vigueur | [docs/README.md §5](../README.md) (restructuration du 21/10/2026) |
| D34 | Les générateurs avant le glisser-déposer (phase 2 = T3, phase 3 = T2) | ✅ En vigueur | [phase 2 › 04](../02-phase-2-generateurs-react-vue/04-decisions.md) |
| D35 | Mise en page relative au parent (flexbox), pas de coordonnées absolues | 🔁 **Nuancée en phase 5 par D83** : la Zone libre place ses enfants en x / y ; partout ailleurs, D35 s'applique | idem |
| D36 | Palette fixe de couleurs nommées | ✅ En vigueur, **précisée en phase 9 (D117, D118)** : valeurs par défaut dans le catalogue, remplaçables par le thème de l'application | idem |
| D37 | Nouvelles propriétés facultatives ; `versionMetamodele` reste 1 | ✅ En vigueur | idem |
| D38 | Bornes `min` / `max` sur les propriétés nombre | ✅ En vigueur | idem |
| D39 | Une représentation web commune (`rendu-web`) pour le canevas et les générateurs | ✅ En vigueur | idem |
| D40 | Les règles lisent les valeurs par défaut dans le catalogue | ✅ En vigueur | idem |
| D41 | Styles en ligne dans le code généré | ✅ En vigueur | idem |
| D42 | Générateurs = fonctions pures `document → fichiers` | ✅ En vigueur | idem |
| D43 | Transformation déterministe, sans IA | ✅ En vigueur | idem |
| D44 | Écriture du code par un imprimeur maison | ✅ En vigueur | idem |
| D45 | Échappement propre à chaque cible ; texte collé aux balises en Vue | ✅ En vigueur | idem |
| D46 | Composant sans règle : erreur (générateurs) ou encadré (canevas) | ✅ En vigueur | idem |
| D47 | Mode « Aperçu » | ✅ En vigueur | idem |
| D48 | Les styles de l'éditeur ne touchent pas les éléments du canevas | ✅ En vigueur, **généralisée en phase 5 par D95** (tous les éléments, pas seulement les boutons) | idem |
| D49 | Export : adaptateur de téléchargement injecté, zip `fflate` à date fixe | ✅ En vigueur | idem |
| D50 | Projets générés : Vite + JavaScript, versions fixées, icône vide | ✅ En vigueur | idem |
| D51 | Recette de parité sur les styles calculés | ✅ En vigueur | idem |
| D52 | Document de démonstration partagé | ✅ En vigueur | idem |
| D53 | Commande `deplacer-noeud` : position comptée sans le nœud ; même place = même document | ✅ En vigueur | [phase 3 › 04](../03-phase-3-deplacement-et-json-schema/04-decisions.md) |
| D54 | Cycle détecté en remontant les `parentId` (O(profondeur)) ; `estDansSousArbre` | ✅ En vigueur | idem |
| D55 | Codes `RACINE_IMMOBILE`, `DEPLACEMENT_CYCLIQUE` | ✅ En vigueur | idem |
| D56 | Glisser-déposer HTML5 natif, sans bibliothèque | ✅ En vigueur | idem |
| D57 | Règles de dépôt pures, séparées du hook | ✅ En vigueur | idem |
| D58 | Zones de dépôt : bords et milieu, moitiés ; axe du parent ; racine = dedans | ✅ En vigueur | idem |
| D59 | Objet glissé gardé dans l'état React (pas dans `dataTransfer`) | ✅ En vigueur | idem |
| D60 | Dépôt interdit : rien ; double protection interface et noyau | ✅ En vigueur | idem |
| D61 | Monter / Descendre (sans souris) | ✅ En vigueur | idem |
| D62 | Pas de glisser-déposer en aperçu | ✅ En vigueur | idem |
| D63 | JSON Schema produit automatiquement à partir du catalogue | ✅ En vigueur | idem |
| D64 | Schéma strict, noyau tolérant (principe de robustesse) | ✅ En vigueur | idem |
| D65 | Nœud = `oneOf` discriminé par `composant` | 🔁 **Révisée en phase 5 par D93** : aiguillage `if` / `then` (coût linéaire) | idem |
| D66 | Schéma publié, vérifié à jour, régénéré par script | ✅ En vigueur | idem |
| D67 | Tests par propriétés, avec mesure de la répartition des cas | ✅ En vigueur | idem |
| D68 | Ajv seulement pour les tests | ✅ En vigueur | idem |
| D69 | Typage séparé pour les tests utilisant Node | ✅ En vigueur | idem |
| D70 | Téléchargement du schéma par un adaptateur injecté | ✅ En vigueur | idem |
| D71 | Format d'échange **imbriqué** en plus du format interne à plat (D8 inchangée) | ✅ En vigueur | [phase 4 › 03](../04-phase-4-format-d-echange-imbrique/03-decisions.md) |
| D72 | Identifiants facultatifs dans l'imbriqué ; fabriqués `n1`, `n2`… (déterministe) | ✅ En vigueur | idem |
| D73 | Pas de champ `enfants` pour un composant sans enfants ; facultatif pour un conteneur | ✅ En vigueur | idem |
| D74 | Import = conversion puis validation complète du noyau ; erreurs avec chemin | ✅ En vigueur | idem |
| D75 | Conversions itératives ; garde contre les objets partagés | ✅ En vigueur | idem |
| D76 | Paquet `format-imbrique` séparé ; schéma imbriqué dans `schema-json` | ✅ En vigueur | idem |
| D77 | « À plat / Imbriqué » et ⤓ dans le panneau JSON | ✅ En vigueur | idem |
| D78 | Champ discriminant `format: "pivot-imbrique"` | ✅ En vigueur | idem |
| D79 | 23 composants ; Modale, Notification, Onglets reportés ; Étiquette fusionnée ; groupe de boutons radio | ✅ En vigueur | [phase 5 › 05](../05-phase-5-composants-et-zone-libre/05-decisions.md) |
| D80 | Ligne et Colonne = variantes du Conteneur | ✅ En vigueur | idem |
| D81 | Une rubrique (`categorie`) par composant ; palette par rubriques | ✅ En vigueur | idem |
| D82 | Propriétés attachées (`proprietesEnfants`) ; R5 bis ; `PROPRIETE_ATTACHEE_HORS_CONTEXTE` | ✅ En vigueur | idem |
| D83 | Composant Zone libre ; racine des nouveaux documents | 🔁 **Révisée en phase 8 par D109** : la racine d'un nouveau document est une Application avec une page (qui place librement) ; la Zone libre reste un composant | idem |
| D84 | `ajouter-noeud` / `deplacer-noeud` avec `proprietes` ; nettoyage en changeant de parent | ✅ En vigueur | idem |
| D85 | Glisser libre : prise, grille de 8 px, repère ; cascade ; flèches | 🔁 **Révisée en phase 6 par D96 à D98** : au pixel par défaut, grille en option, flèches 1 px (Maj : 8 px) | idem |
| D86 | Représentation web : attributs, sous-éléments, enveloppe ; placement | ✅ En vigueur | idem |
| D87 | `attributsReact` partagé par le générateur et le canevas ; champs non contrôlés | ✅ En vigueur | idem |
| D88 | Canevas d'édition inerte ; un lien ne quitte jamais l'éditeur | ✅ En vigueur | idem |
| D89 | 14 icônes SVG intégrées | ✅ En vigueur | idem |
| D90 | Données saisies en texte ; propriété `multiligne` | ✅ En vigueur pour le **stockage**, **précisée en phase 12 (D132 à D134)** : le panneau présente une liste et une grille ; **phase 15 (D151)** : texte riche par marqueurs | idem |
| D91 | Image par défaut intégrée | ✅ En vigueur, **étendue en phase 13 (D137, D140)** : toute image téléversée est intégrée de la même façon ; l'Image est un cadre | idem |
| D92 | Schémas : attachées partout à plat, exactes en imbriqué | ✅ En vigueur | idem |
| D93 | Aiguillage `if` / `then` dans les schémas | ✅ En vigueur | idem |
| D94 | Document vitrine ; parité sur 87 éléments, état des champs | ✅ En vigueur | idem |
| D95 | Le CSS de l'éditeur n'atteint jamais le canevas | ✅ En vigueur | idem |
| D96 | Zone libre : position au pixel près par défaut | ✅ En vigueur | [phase 6 › 01](../06-phase-6-placement-fin/01-conception-et-decisions.md) |
| D97 | Grille de 8 px : réglage de l'éditeur (bouton), inversé par Alt | ✅ En vigueur | idem |
| D98 | Flèches : 1 px ; Maj : 8 px | ✅ En vigueur | idem |
| D99 | Le résumé de l'arbre ignore les adresses | ✅ En vigueur | idem |
| D100 | Taille du cadre : propriétés attachées `largeurCadre`, `hauteurCadre` (0 = naturelle) | 🔁 **Révisée en phase 10 par D121, D124** : taille commune `largeur` / `hauteur`, migration | [phase 7 › 01](../07-phase-7-redimensionnement/01-conception-et-decisions.md) |
| D101 | Commande `modifier-proprietes` (plusieurs propriétés, une étape) | ✅ En vigueur | idem |
| D102 | Redimensionnement : calque, Pointer Events, aperçu direct puis une commande | ✅ En vigueur | idem |
| D103 | Pas de cadre hors zone libre ; pas de poignées gauche / haut (pour l'instant) | 🔁 **Révisée en phase 10 par D125** (cadre pour tout élément) **et en phase 14 par D146, D147** (poignées gauche et haut) | idem |
| D104 | Une page est un nœud : Application racine, Pages enfants ; aucune migration | ✅ En vigueur | [phase 8 › 04](../08-phase-8-pages-et-navigation/04-decisions.md) |
| D105 | Règles d'imbrication (`enfantsPermis`, `parentsPermis`) ; R3 bis, R6 bis | ✅ En vigueur | idem |
| D106 | Type de propriété référence ; R9 | ✅ En vigueur | idem |
| D107 | Supprimer une page vide les références (ON DELETE SET NULL) | ✅ En vigueur | idem |
| D108 | `unique` (R10) et `motif` ; chemin d'une page | ✅ En vigueur | idem |
| D109 | La page place librement ; nouveau document = Application + « Accueil » | ✅ En vigueur, **précisée en phase 12 (D135)** : « pleine largeur » s'arrête au bord droit | idem |
| D110 | Navigation générée par l'adresse `#/chemin`, sans bibliothèque | ✅ En vigueur, **précisée en phase 11 (D127)** : un fichier par page, `navigation.js` | idem |
| D111 | `navigation`, contexte de rendu, `arbreWebPage` | ✅ En vigueur | idem |
| D112 | Éditeur : barre des pages, page courante | ✅ En vigueur | idem |
| D113 | Aperçu : navigation ; édition : sélection | ✅ En vigueur | idem |
| D114 | Champ texte à brouillon | ✅ En vigueur | idem |
| D115 | Schémas : `pattern` ; imbrication exacte en imbriqué | ✅ En vigueur | idem |
| D116 | Recette de parité avec navigation | ✅ En vigueur | idem |
| D117 | Thème : 8 propriétés de couleur de l'Application | ✅ En vigueur | [phase 9 › 01](../09-phase-9-theme/01-conception-et-decisions.md) |
| D118 | Valeurs par défaut de la palette dans le catalogue | ✅ En vigueur | idem |
| D119 | Thème transmis par le contexte de rendu (`Lecteur.couleur`) | ✅ En vigueur | idem |
| D120 | « 🎨 Thème » et sélecteur de couleur | ✅ En vigueur | idem |
| D121 | Propriétés communes : largeur, hauteur, fond | ✅ En vigueur | [phase 10 › 01](../10-phase-10-proprietes-communes/01-conception-et-decisions.md) |
| D122 | Type couleur : palette ou #rrggbb | ✅ En vigueur | idem |
| D123 | `styleCommun`, appliqué après la règle | ✅ En vigueur | idem |
| D124 | Version 2 du métamodèle et migration v1 → v2 | 🔁 **Prolongée en phase 18 (D165)** : version 3, migrations enchaînées | idem |
| D125 | Redimensionner tout élément | ✅ En vigueur | idem |
| D126 | Panneau : groupes et champ couleur | ✅ En vigueur | idem |
| D127 | Code généré : un fichier par page ; App = table des routes ; `navigation.js` | ✅ En vigueur | [phase 11](../11-phase-11-un-fichier-par-page/00-objectifs-et-bilan.md) |
| D128 | Nom d'une page à partir de son titre | ✅ En vigueur | idem |
| D129 | Toujours sans bibliothèque de routage | ✅ En vigueur | idem |
| D130 | Séparateurs à tirer (souris, clavier, ARIA) | ✅ En vigueur | [phase 12 › 01](../12-phase-12-ergonomie/01-conception-et-decisions.md) |
| D131 | Disposition des panneaux : préférence de l'éditeur, hors du document | ✅ En vigueur | idem |
| D132 | `presentation` / `source` : présenter sans changer la valeur | ✅ En vigueur | idem |
| D133 | Éditeur de liste ; champ « option » | ✅ En vigueur | idem |
| D134 | Éditeur de tableau : une grille, une commande par action | ✅ En vigueur | idem |
| D135 | Placé à x, « pleine largeur » jusqu'au bord droit | ✅ En vigueur | idem |
| D136 | Brouillons dans les éditeurs de données | ✅ En vigueur | idem |
| D137 | Image téléversée rangée dans sa propriété (`data:`) | ✅ En vigueur | [phase 13 › 01](../13-phase-13-images/01-conception-et-decisions.md) |
| D138 | Préparer l'image : formats, réduction à 1 600 px, limite | ✅ En vigueur | idem |
| D139 | Cadrage non destructif : point visible et zoom | ✅ En vigueur | idem |
| D140 | L'Image est un cadre qui contient l'image | ✅ En vigueur | idem |
| D141 | Export : images intégrées → fichiers `src/assets/` importés | ✅ En vigueur | idem |
| D142 | Champ image ; fichier lâché sur le canevas | ✅ En vigueur | idem |
| D143 | JSON abrégé à l'affichage | ✅ En vigueur | idem |
| D144 | Avertissement « stockage plein » | ✅ En vigueur | idem |
| D145 | Ctrl+Z hors des champs de frappe | ✅ En vigueur | idem |
| D146 | Huit poignées, nommées par les points cardinaux | ✅ En vigueur | [phase 14](../14-phase-14-poignees-sur-tous-les-cotes/00-objectifs-et-bilan.md) |
| D147 | Bord gauche ou haut : le bord opposé reste en place (x / y suivent) | ✅ En vigueur, **étendue en phase 17 (D161)** aux éléments tournés | idem |
| D148 | Mise en forme du texte : un groupe de propriétés par composant ; n'écrire que ce qui change | ✅ En vigueur | [phase 15](../15-phase-15-mise-en-forme-du-texte/00-objectifs-et-bilan.md) |
| D149 | Polices présentes partout (piles CSS), aucune police téléchargée | ✅ En vigueur | idem |
| D150 | Booléen présenté en bouton bascule (`bouton`) | ✅ En vigueur | idem |
| D151 | Texte riche : marqueurs dans le texte (`**`, `*`, `__`, `~~`) | ✅ En vigueur | idem |
| D152 | Passage : balise sémantique et style explicite ; sans marqueur, texte simple | ✅ En vigueur | idem |
| D153 | Texte : retours à la ligne gardés ; justifié | ✅ En vigueur, **corrigée en phase 16 (D158)** pour le code Vue | idem |
| D154 | Une composante Forme, des variantes de palette | ✅ En vigueur | [phase 16](../16-phase-16-formes/00-objectifs-et-bilan.md) |
| D155 | Dessin des formes : `clip-path` en pourcentages, calculé | ✅ En vigueur | idem |
| D156 | Le cadre porte contour, ombre, rotation, opacité ; pas de fond ; pas de compression | ✅ En vigueur ; la rotation est **commune depuis la phase 17 (D159)** | idem |
| D157 | Choisir une forme sur son aperçu (`presentation: 'formes'`) | ✅ En vigueur | idem |
| D158 | Vue garde les retours à la ligne ; la parité compte les lignes affichées | ✅ En vigueur | idem |
| D159 | Rotation commune à tout élément (sauf la page) | ✅ En vigueur | [phase 17](../17-phase-17-rotation/00-objectifs-et-bilan.md) |
| D160 | Poignée de rotation : Maj par 15°, une commande, cadre tourné | ✅ En vigueur | idem |
| D161 | Redimensionner un élément tourné : axes de l'élément, position compensée | ✅ En vigueur | idem |
| D162 | La logique avant les plugins ; l'IA après les API, modèles à choisir ensemble | ✅ En vigueur | [phase 18](../18-phase-18-logique-variables-actions/00-objectifs-et-bilan.md) |
| D163 | Une variable est un nœud non visuel de l'application | ✅ En vigueur | idem |
| D164 | Un langage d'expressions propre et sûr (sans `eval`) | ✅ En vigueur | idem |
| D165 | Liaisons `{{ … }}` ; version 3 et migration | ✅ En vigueur | idem |
| D166 | Actions : une par ligne, éditées sans syntaxe | ✅ En vigueur | idem |
| D167 | R11 ; une variable utilisée ne se supprime pas (RESTRICT) | ✅ En vigueur | idem |
| D168 | Code généré : magasin d'état sans bibliothèque, aides communes, équivalence testée | ✅ En vigueur | idem |
| D169 | Notifications | ✅ En vigueur | idem |
| D170 | Canevas : valeurs de départ en édition, état vivant en aperçu | ✅ En vigueur | idem |
| D171 | Champ relié à une variable (contrôlé en React, `v-model` en Vue) | ✅ En vigueur | [phase 19](../19-phase-19-logique-formulaires-modale-onglets/00-objectifs-et-bilan.md) |
| D172 | « Visible si », commun à tout élément | ✅ En vigueur | idem |
| D173 | La Modale (fixe, voile par ombre, « ✕ », non placée) | ✅ En vigueur | idem |
| D174 | Les Onglets reliés à une variable | ✅ En vigueur | idem |
| D175 | `styleSi` et `visibiliteEnfants` dans la représentation intermédiaire | ✅ En vigueur | idem |
| D176 | Le CSS de l'éditeur n'atteint aucun bouton du canevas | ✅ En vigueur | idem |
| D177 | La recette d'export joue un scénario | ✅ En vigueur | idem |
| D178 | « Répéter pour » : les enfants d'un conteneur sont un modèle | ✅ En vigueur | [phase 20](../20-phase-20-listes-repetees/00-objectifs-et-bilan.md) |
| D179 | Un tableau alimenté par des données (en-tête = nom du champ) | ✅ En vigueur | idem |
| D180 | Objets, `ajouter`, `sans` (nouvelles listes) | ✅ En vigueur | idem |
| D181 | `element` et `index` : permis dans une répétition, réservés ailleurs ; calcul linéaire | ✅ En vigueur | idem |
| D182 | Répétition générée : `.map` + Fragment (React), `<template v-for>` (Vue) | ✅ En vigueur | idem |
| D183 | Répétition dans le canevas (modèle visible si la liste est vide) | ✅ En vigueur | idem |
| D184 | Une requête est un nœud non visuel de l'application | ✅ En vigueur | [phase 21](../21-phase-21-api/00-objectifs-et-bilan.md) |
| D185 | Action « appeler » ; enchaînement (`L.suite`) | ✅ En vigueur | idem |
| D186 | « Au chargement de la page » (`useEffect`, `onMounted`) | ✅ En vigueur | idem |
| D187 | Le déroulé d'un appel, le même partout ; réseau injecté dans l'éditeur | ✅ En vigueur | idem |
| D188 | Noms locaux par propriété (`reponse`) ; R11 pour les requêtes | ✅ En vigueur | idem |
| D189 | Fausse API locale pour la recette ; adresse `data:` pour l'éditeur | ✅ En vigueur | idem |
| D190 | Limites : clés visibles, CORS, pas d'authentification (proxy à venir, lot P6) | ✅ En vigueur | idem |
