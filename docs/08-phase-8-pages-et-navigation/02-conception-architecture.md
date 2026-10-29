# 02 — Conception et architecture de la phase 8

## 1. Le modèle : une page est un nœud

```mermaid
flowchart TB
    A["Application « Atelier Awa »<br/>(racine ; n'accepte que des Pages)"]
    P1["Page « Accueil »<br/>chemin : /"]
    P2["Page « Services »<br/>chemin : /services"]
    P3["Page « Contact »<br/>chemin : /contact"]
    B["Bouton « Découvrir nos services »<br/>versPage : p-services"]
    L["Lien « Contact »<br/>versPage : p-contact"]
    A --> P1 & P2 & P3
    P1 --> B
    P2 --> L
    B -. "référence" .-> P2
    L -. "référence" .-> P3
```

| Notion | Où dans le métamodèle | Rôle |
|---|---|---|
| **Application** | Composant, racine seulement (`parentsPermis: []`), n'accepte que des Pages (`enfantsPermis: ['Page']`) | Contient les pages, dans l'ordre ; la première est la page d'accueil |
| **Page** | Composant, seulement dans une Application (`parentsPermis: ['Application']`) ; place ses enfants librement (attache x, y, taille) | Titre, **chemin** (unique, forme imposée), hauteur, fond |
| **Référence** | Type de propriété `reference` avec une `cible` (`'Page'`) | `versPage` d'un Bouton ou d'un Lien : l'identifiant de la page visée, ou `''` |

Un document **sans** Application (racine Conteneur, Zone libre) reste un document d'**une seule page**, exactement comme avant : aucune migration, `versionMetamodele` reste 1. Un **nouveau** document est une Application avec une page « Accueil ».

## 2. Ce qui change, paquet par paquet

| Paquet | Changement |
|---|---|
| `noyau` | `enfantPermis`, `racinePermise` ; type `reference` ; `unique`, `motif` ; Application et Page ; `versPage` ; règles R3 bis, R6 bis, R9, R10 ; commandes : imbrication, références, unicité, **vidage** des références à la suppression ; `pagesDuDocument`, `pageDuNoeud` ; document initial à deux nœuds |
| `rendu-web` | Règles Application et Page (placement libre) ; champ `navigation` ; `ContexteRendu` (chemin d'une page) ; `arbreWebPage` ; document « site » |
| `generateur-react` | Plusieurs pages : une fonction `PageN` par page, `App` avec un `switch` sur le chemin ; `onClick={() => naviguer('/…')}` |
| `generateur-vue` | Plusieurs pages : `<script setup>` (chemin, `naviguer`) et une chaîne `v-if` / `v-else-if` / `v-else` ; `@click="naviguer('/…')"` |
| `schema-json` | `pattern` pour le chemin ; type référence ; en imbriqué : `Racine`, `Noeud_dans_Application` (imbrication **exacte**) |
| `format-imbrique` | **Aucun changement** de code |
| `editeur` | Barre des pages ; page courante ; « + Page » ; aperçu qui navigue ; panneau : liste des pages pour une référence, page non supprimable si c'est la dernière, **champ texte à brouillon** ; palette sans Application ni Page ; « Charger le site » |

## 3. La navigation générée (D110)

Le modèle dit **où** mène un bouton (une page), pas **comment**. Chaque générateur choisit la façon la plus simple et standard, **sans bibliothèque** :

| | React | Vue |
|---|---|---|
| Page affichée | `useState(cheminActuel)`, mis à jour sur `hashchange` | `ref(lire())`, mis à jour sur `hashchange` |
| Choix de la page | `switch (chemin)` : `case '/services': return <Page2 …/>` ; `default` : la page d'accueil | `<div v-if="chemin === '/services'">` … `v-else` : la page d'accueil |
| Bouton vers une page | `onClick={() => naviguer('/services')}` | `@click="naviguer('/services')"` |
| Lien vers une page | `href="#/contact"` (aucun JavaScript) | `href="#/contact"` |
| `naviguer(vers)` | `window.location.hash = vers` | `window.location.hash = vers` |

**Pourquoi l'adresse (`#/…`)** : le bouton « précédent » du navigateur fonctionne, une page peut être mise en favori ou partagée, et l'application reste un simple site statique (le serveur ne connaît qu'un fichier). La recette le vérifie ([06](06-tests-et-recette.md)).

**Un document d'une seule page** produit **exactement le même code qu'avant** : les tests d'égalité exacte des phases précédentes passent sans changement.

## 4. Le rendu : une page à la fois

- `arbreWebPage(document, catalogue, pageId)` traduit **une** page. Le canevas affiche la page courante ; les générateurs écrivent chaque page séparément.
- Les règles reçoivent un **contexte** du document (`cheminDePage`) : la règle du Bouton transforme `versPage: 'p-services'` en `navigation: '/services'`. Une règle ne lit jamais le document directement : le contexte est la seule porte, et il est construit une fois par rendu.
- La représentation intermédiaire gagne un champ **neutre** `navigation` ; chaque cible l'écrit à sa façon (`onClick`, `@click`, changement de page dans l'aperçu).

## 5. L'éditeur

```mermaid
flowchart LR
    S["Sélection"] -- "pageDuNoeud" --> PC{"Page courante"}
    C["Page choisie<br/>(onglet, ou navigation en aperçu)"] --> PC
    F["Première page"] --> PC
    PC --> CV["Canevas : arbreWebPage"]
    PC --> PA["Palette : ajoute dans cette page"]
    PC --> BP["Barre des pages : onglet actif"]
```

- **Page courante** : celle qui contient la sélection (sélectionner dans l'arbre un élément d'une autre page l'affiche), sinon la page choisie (onglet), sinon la première.
- **Barre des pages** : un onglet par page (titre et chemin) ; cliquer affiche la page **et** la sélectionne (le panneau montre titre, chemin, hauteur, fond, Supprimer) ; « + Page » crée « Page N » au chemin libre « /page-N ». L'ordre des pages se change dans l'arbre (glisser) ou par Monter / Descendre.
- **Palette** : n'affiche pas Application ni Page (leurs parents sont imposés) ; ajoute dans la page courante.
- **Panneau** : une propriété `reference` devient une liste « (aucune), Accueil (/), Services (/services)… ». La dernière page n'est pas supprimable.
- **Aperçu** : un bouton ou un lien vers une page affiche cette page dans l'éditeur ; l'adresse de l'éditeur ne change pas.
- **Glisser-déposer** : `depotPermis` applique les règles d'imbrication (un Texte ne tombe pas dans l'Application ; une Page ne tombe pas dans une page).
