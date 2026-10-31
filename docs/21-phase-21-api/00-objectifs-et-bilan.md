# Phase 21 — La connexion aux API

| | |
|---|---|
| **Période** | 31 octobre 2026 |
| **Origine** | Plan validé par l'auteur (D162) : « la logique, puis les API ; arrête-toi quand il faut commencer l'IA ». C'est la dernière phase avant l'agent IA (OG4), qui **connectera un composant à une API** : il faut d'abord que le modèle sache ce qu'est une API. |
| **Révise** | Phase 18 (D166 : deux sortes d'actions ; actions seulement sur un clic) |
| **Première décision** | D184 |
| **Suite** | Phase 22 : l'agent IA. **Les modèles d'IA sont à choisir avec l'auteur** : le travail s'arrête ici. |

## 1. Ce que l'on peut faire maintenant

- « **+ Requête** » (barre des pages) crée une **requête** :
  - un **nom** et une méthode (GET, POST, PUT, PATCH, DELETE) ;
  - une **adresse**, qui peut contenir des liaisons : `https://api…/produits?q={{ recherche }}` ;
  - un **corps** pour un POST : une expression, par exemple `{nom: recherche}` ;
  - la variable où **ranger la réponse** et, au besoin, ce qu'il faut en **extraire** (`reponse.produits`) ;
  - des variables facultatives « **en cours** » (vrai pendant l'appel) et « **erreur** » (le message en cas d'échec).
- Une nouvelle action, « **Appeler une requête** ». Les actions qui suivent **attendent** la réponse (`appeler commander`, puis `notifier confirmation`).
- Une page a une section « **Au chargement de la page** » : ses actions s'exécutent quand elle s'affiche (par exemple `appeler catalogue`).
- En **aperçu**, les requêtes sont réellement envoyées : on essaie l'application avec ses vraies données. En édition, rien n'est envoyé.
- Le code **React et Vue** exporté fait exactement la même chose, sans bibliothèque (`fetch`).

L'exemple de la recette d'export (une petite épicerie) :
1. la page appelle le catalogue au chargement (le texte « Chargement… » s'affiche pendant l'attente) ;
2. une recherche reliée à un champ relance l'appel ;
3. « Commander » envoie un POST, puis notifie la réponse du serveur.

## 2. Objectifs et bilan

| N° | Objectif | Atteint ? | Preuve |
|---|---|---|---|
| O1 | Décrire une API dans le modèle | ✅ | Composant `Requete` (D184) ; R11 (requête, variables, `reponse`) |
| O2 | L'appeler au clic et au chargement d'une page, réponse dans une variable | ✅ | `appeler` (D185) ; « au chargement » (D186) ; tests |
| O3 | Attendre la réponse avant les actions suivantes | ✅ | `L.suite` / interprète asynchrone ; test « un appel est ATTENDU » |
| O4 | « En cours », erreur, extraction : le même déroulé partout | ✅ | D187 ; le code généré `appeler()` est **exécuté** dans un test avec un faux `fetch` (succès, puis 404) ; même test pour l'éditeur |
| O5 | Même comportement dans le canevas, React et Vue | ✅ | Recette d'export : fausse API locale ; **parité après un GET et après un POST**, en React et en Vue ; **72/72** |
| O6 | Utilisable sans écrire de syntaxe | ✅ | Recette **P21-1** : requête, variable, bouton, construits à la souris ; réponse affichée en aperçu |
| O7 | Aucune régression | ✅ | 639 tests ; recette Chrome 49/49 |

**Chiffres** : **639 tests** (624 avant) ; recette Chrome **49/49** ; recette d'export **72/72** (14 vérifications de plus : le document « api ») ; 7 décisions (D184 à D190) ; 3 problèmes (P21-01 à P21-03).

## 3. À retenir en 4 phrases
1. Une **requête est un nœud** de l'application, comme une variable ou une page : le modèle sait maintenant **quelles API** l'application utilise, et **où** vont leurs réponses. C'est ce que l'agent IA aura à produire.
2. Une action qui appelle une API est **asynchrone**. Les actions d'un clic s'enchaînent donc en attendant chaque appel, et chacune lit l'état **au moment** où elle s'exécute.
3. Le déroulé d'un appel est écrit **deux fois** (l'éditeur en TypeScript, le module généré en JavaScript). Les deux sont exécutés par des tests avec le même faux réseau, puis comparés dans un vrai navigateur.
4. La recette ne dépend pas d'Internet : elle démarre sa propre **fausse API**, avec CORS ouvert comme une vraie API publique.

## 4. Décisions

### D184 — Une requête est un nœud non visuel de l'application
- **Décision** : composant `Requete` (`nonVisuel`, enfant de l'Application seulement) avec `nom` (unique), `methode`, `adresse` (avec liaisons), `corps` (expression), `resultat`, `extraire` (expression où `reponse` est la réponse), `chargement`, `erreur` (des noms de variables). L'Application accepte des pages, des variables et des requêtes.
- **Arguments** : le même choix que pour les variables (D163) ; les requêtes se voient dans l'arbre, se valident, s'annulent, s'échangent (format imbriqué) comme le reste.

### D185 — L'action « appeler » ; les actions s'enchaînent
- **Décision** : `appeler nom` ; dans le panneau, « Appeler une requête (API) » et la liste des requêtes. Quand un clic a **plusieurs** actions dont un appel, le code généré les enchaîne : `L.suite([() => L.appeler("commander"), () => L.notifier(L.etatActuel().confirmation)])`. Chaque action est une fonction, évaluée **après** la précédente. Une action seule reste simple : `L.appeler("catalogue")`.
- **Alternative** : `async () => { await …; … }`. Vue n'accepte pas `await` dans un gestionnaire écrit en ligne dans le template. `L.suite` est la même écriture en React et en Vue.

### D186 — « Au chargement de la page »
- **Décision** : propriété `auChargement` de la Page (des actions). React : `useEffect(() => { … }, [])` ; Vue : `onMounted(() => { … })`. Dans l'éditeur : en aperçu, quand la page s'affiche (en entrant en aperçu, puis à chaque changement de page).

### D187 — Le déroulé d'un appel, le même partout
- **Décision** :
  1. « en cours » passe à vrai et l'erreur est vidée ;
  2. l'adresse et le corps sont calculés **avec l'état du moment** ;
  3. `fetch` envoie le corps en JSON (`Content-Type: application/json`) ;
  4. un statut HTTP qui n'est pas « ok » est une erreur (« Erreur HTTP 404 ») ;
  5. la réponse JSON (vide = nul) est extraite puis rangée dans sa variable ;
  6. en cas d'erreur, le message va dans la variable d'erreur ; sans elle, il est **notifié** ;
  7. « en cours » revient à faux.
- **Écrit deux fois** : `APPELS_JS` (rendu-web, dans `src/logique.js`) et `appelerRequete` (éditeur). Le réseau de l'éditeur est **injecté** (`recuperer` : le vrai `fetch`, ou une doublure de test). Les deux sont éprouvés par le même scénario (succès, erreur HTTP), puis par la parité dans le navigateur.

### D188 — Des noms locaux par propriété ; R11 pour les requêtes
- **Décision** : une propriété texte peut déclarer `locaux` : des noms permis en plus des variables (`extraire` permet `reponse`). R11 vérifie qu'une requête appelée existe (`REQUETE_INCONNUE`), et que ses variables existent. Une requête encore appelée ne se supprime pas et ne se renomme pas (comme une variable, D167). `reponse` est un nom réservé.

### D189 — Une fausse API pour la recette ; une adresse `data:` pour l'éditeur
- **Décision** :
  - la recette d'export démarre une petite API locale (`127.0.0.1:4190`, CORS ouvert, un délai de 150 ms pour que « Chargement… » existe vraiment) ;
  - un document « api » est collé dans le panneau JSON de l'éditeur, joué dans le canevas, puis exporté, construit et rejoué en React et en Vue ;
  - la recette de l'éditeur (P21-1) utilise une adresse `data:application/json,…`, que le navigateur sert lui-même, sans serveur.
- **Argument** : une recette qui dépend d'Internet échoue pour des raisons qui ne sont pas les nôtres.

### D190 — Limites connues (à traiter avec les connecteurs, lot P6)
- **Les clés d'API** écrites dans une adresse sont **visibles** dans le code généré, puisqu'il s'exécute dans le navigateur. Une vraie application devra passer par un **proxy** côté serveur (prévu au lot P6 : « proxy NestJS, Vault »).
- **CORS** : une API qui n'autorise pas l'origine de l'application refusera l'appel, dans l'aperçu comme dans le code généré. C'est une règle du navigateur ; le même proxy la résoudra.
- **Pas d'authentification** (en-têtes, jetons) pour l'instant ; pas de nouvel essai, pas de délai d'expiration.

## 5. Problèmes

- **P21-01 — « Compter (111) » dans le canevas** (trouvé par la recette d'export). La recette charge plusieurs documents **sans quitter l'aperçu**. Le nouvel « état courant » (une référence, pour qu'une réponse tardive lise l'état du moment) n'était remis à zéro qu'en **entrant** en aperçu : il gardait l'état du document précédent, où `visites` n'existe pas. Et `nul + 1` vaut « 1 » (un texte), puis « 11 », puis « 111 ». Correction : l'état de l'aperçu repart des valeurs de départ dès que le document change.
- **P21-02 — `L.suite` pour une seule action.** Le code généré enveloppait un appel seul (« au chargement ») dans `L.suite([…])`, ce qui est correct mais inutile. Les tests des générateurs, écrits avec le code attendu, l'ont montré. Simplifié dans le générateur.
- **P21-03 — Tests mis à jour** (comportements voulus) : 30 composants ; une page a `auChargement: ''` ; Requête et Variable n'ont ni rendu ni rotation.

## 6. Tests et fichiers

| Paquet | Tests |
|---|---|
| `noyau` (+4) | Analyse de « appeler » ; requête valide, `reponse` permis seulement dans « extraire » ; requête ou variable inconnue, adresse fausse ; requête utilisée non supprimable |
| `rendu-web` (+3) | Enchaînement `L.suite` ; table des requêtes (adresse liée, corps, extraire, variables) ; `appeler()` **exécuté** avec un faux `fetch` (succès avec l'ordre des changements, puis erreur 404) |
| `generateur-react`, `generateur-vue` (+2 chacun) | `logique.js` (table, `appeler`) ; « au chargement » (`useEffect`, `onMounted`) |
| `editeur` (+2 outils, +2 interface) | Appel attendu avant l'action suivante ; requête de l'éditeur (adresse, corps, extraction, « en cours », erreur notifiée) ; aperçu avec faux réseau (« au chargement », POST, notification) ; éditeur d'actions et « + Requête » |

**Recette Chrome P21-1** : une requête vers une adresse `data:` JSON, une variable, un texte lié, un bouton qui appelle ; « Il fait 31 °C » en aperçu ; capture 53.

**Recette d'export** : fausse API locale ; document « api » (chargement, recherche GET, commande POST) ; parité en React et en Vue après chaque réponse ; captures 50 à 52.

Fichiers :
- **noyau** : `expressions.ts` (action `appeler`, `expressionsDe`), `logique.ts` (`requetesDuDocument`, R11, `locaux`), `composant.ts` (`locaux`), `composants-base.ts` (Requête, `auChargement`), `commandes.ts`, `erreur.ts` ;
- **rendu-web** : `logique-js.ts` (`requetesJs`, `APPELS_JS`, `suite`, préfixe d'aides vide, noms locaux), `element-web.ts` (`auChargement`), `regles.ts` (Page) ;
- **générateurs** : `generer.ts` (React : `useEffect` ; Vue : `onMounted` ; table des requêtes dans `logique.js`) ;
- **éditeur** : `logique-canevas.ts` (interprète asynchrone, `appelerRequete`), `Editeur.tsx` (état courant, réseau injecté, « au chargement », « + Requête »), `BarrePages.tsx`, `EditeursLogique.tsx`, `outils-logique.ts`, `PanneauProprietes.tsx` ;
- recettes (`export.mjs` : fausse API, document « api »).

Captures :
- [captures/53-p21-requete.png](captures/53-p21-requete.png) : une requête construite dans le panneau ;
- [captures/50-p21-api-canevas.png](captures/50-p21-api-canevas.png), [51-p21-api-react.png](captures/51-p21-api-react.png), [52-p21-api-vue.png](captures/52-p21-api-vue.png) : l'épicerie après une recherche et une commande, dans le canevas, puis dans les applications **générées**.

## 7. Évolutions ultérieures

> Cette section liste ce qui, réalisé dans cette phase, a été **révisé dans une phase suivante**. Le contenu de la phase n'est pas réécrit : on ajoute seulement un lien vers la phase où la révision est documentée.

| Élément de la phase 21 | Révisé en | Lien |
|---|---|---|
| *(aucune révision pour l'instant)* | | |
