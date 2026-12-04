# Phase 22, étape 8 : l'évaluation (30 cas)

> **Date :** 03 et 04/12/2026 · **Statut : terminée ✅**

L'objectif est de **mesurer** l'agent au lieu de le juger « à l'œil ». Les 30 demandes sont écrites à l'avance, et chacune est vérifiée **automatiquement** sur le document rendu. On compare ensuite l'agent complet à trois versions amputées (sans exemples, sans réparations, sans catalogue d'API), pour savoir **ce que chaque partie apporte**. C'est le matériau du chapitre « évaluation » du mémoire.

---

## 1. Ce qui a été implémenté

```
apps/service-ia/
├── src/evaluation.ts       ← NOUVEAU : le vocabulaire des vérifications, verifier(), tableauResultats()
├── eval/
│   ├── cas.json            ← NOUVEAU : 3 documents de départ, 30 cas (10 faciles, 10 moyens, 10 difficiles)
│   ├── lancer.ts           ← NOUVEAU : pnpm eval     (appelle le vrai modèle, garde thermique)
│   ├── renoter.ts          ← NOUVEAU : pnpm eval:renoter <fichier.jsonl>   (re-note SANS rappeler le modèle)
│   ├── rejouer.ts          ← NOUVEAU : pnpm eval:rejouer <n>   (rejoue un cas, montre les réponses brutes)
│   └── resultats/          ← une ligne JSON par cas : document rendu, étapes, réponses brutes, mesures
└── test/evaluation.test.ts ← NOUVEAU : couleurs, vérifications, intégrité de cas.json, tableau
```

### 1.1 Les cas

| Niveau | Ce qu'il demande | Exemples |
|---|---|---|
| facile (1–10) | une seule modification, souvent sur la sélection | « Mets ce titre en rouge et centré. », « Supprime ce titre. » |
| moyen (11–20) | plusieurs nœuds, de la logique (variables, actions, pages) | formulaire de contact, compteur +1, trois boutons de navigation |
| difficile (21–30) | des **données réelles** d'une API publique, reliées à l'interface | météo de Yaoundé, population du Cameroun, liste d'articles |

Les cas partent de trois documents : `vide`, `vitrine` (une page avec titre, texte et bouton) et `formulaire`. Un test vérifie que **le document de départ seul ne réussit aucun cas**. Sans ce test, une vérification trop lâche pourrait passer sans que l'agent ait rien fait.

### 1.2 Les vérifications (sur le document imbriqué rendu)

| Forme | Sens |
|---|---|
| `{ composant, proprietes?, auMoins?, auPlus?, dans? }` | compter les nœuds de ce composant (`*` pour tous, `A\|B` pour l'un ou l'autre) qui ont ces propriétés |
| `{ noeud: "racine.enfants[0]…", proprietes }` | ce nœud précis a ces propriétés (la sélection a bien été modifiée **à sa place**) |
| `{ requeteVers: "open-meteo" }` | une Requete appelle bien cette adresse |
| `{ api: "meteo-actuelle" \| null }` | l'agent a choisi cette API du catalogue |
| `{ unParmi: [ … ] }` | au moins une des vérifications passe (plusieurs bonnes façons de faire) |

Une valeur attendue peut être un texte exact, une expression régulière (`"~d[ée]finir"`) ou une **couleur** (`"couleur:rouge"`). Pour une couleur, un rôle du thème (`danger`, `gris`…) est d'abord traduit en `#rrggbb`, puis classé selon sa teinte, sa luminosité et sa chroma. Le modèle peut ainsi écrire `danger`, `#e53935` ou `#ff0000` : les trois sont du rouge.

Un cas est **valide** si le noyau accepte le document (R1 à R11). Il est **réussi** s'il est valide **et** si toutes ses vérifications passent.

### 1.3 Les configurations comparées

| Configuration | Ce qui change |
|---|---|
| `complet` | l'agent tel qu'il est livré |
| `sans-exemples` | le manuel sans ses exemples de documents (règles seulement) |
| `sans-reparations` | aucune réparation automatique : le modèle doit tout corriger lui-même |
| `sans-api` | catalogue d'API vide (seulement les cas 21–30, les seuls qui en ont besoin) |

### 1.4 La garde thermique

La machine s'est éteinte le 03/12 à 16 h 50 en pleine charge (voir l'étape 5, blocage 2). Le lanceur lit donc la température avant **chaque** cas (`nvidia-smi --query-gpu=temperature.gpu`). Au-dessus du seuil (`--temp-max 80`), il attend que le GPU redescende à 15 °C sous ce seuil. Il marque aussi une pause de 15 s après chaque cas (`--pause 15`). Sur toute la deuxième campagne (100 cas, environ 3 h), le GPU a été mesuré entre 63 et **73 °C** avant chaque cas : la garde ne s'est jamais déclenchée.

## 2. Les résultats

### 2.1 Première passe (03/12, 23 h 03, `complet`)

| Niveau | Valides | Réussis (note d'origine) | Réussis (re-notés, §3) |
|---|---|---|---|
| facile | 100 % | 80 % | 100 % |
| moyen | 90 % | 60 % | 90 % |
| difficile | 90 % | 60 % | 60 % |
| **tous** | **93 %** | **67 %** (20/30) | **83 %** (25/30) |

Sur les 10 échecs d'origine, 5 venaient de **mes vérifications**, trop étroites (§3), et 5 de vrais défauts de l'agent (§4).

### 2.2 Deuxième passe (03/12 23 h 51 → 04/12 02 h 57), après les corrections

| Configuration | Valides | Réussis | Facile | Moyen | Difficile | Tours moy. | Réparations moy. | Durée médiane | Jetons entrée / sortie moy. |
|---|---|---|---|---|---|---|---|---|---|
| **complet** | **93 %** | **90 %** (27/30) | 100 % | 90 % | 80 % | 1,43 | 1,17 | 43 s | 8 347 / 453 |
| sans-reparations | 80 % | 73 % (22/30) | 90 % | 80 % | 50 % | 1,93 | 0 | 66 s | 11 580 / 624 |
| sans-exemples | 73 % | 60 % (18/30) | 90 % | 70 % | 20 % | 1,97 | 0,07 | 81 s | 9 180 / 790 |
| sans-api (cas 21–30) | 80 % | **10 %** (1/10) | – | – | 10 % | 1,70 | 0,20 | 85 s | 9 671 / 656 |

Fichiers : `eval/resultats/2026-12-03-23h51.jsonl` (complet et sans-reparations 1–28), `2026-12-04-01h44.jsonl` (sans-reparations 29–30, voir le blocage 3), `2026-12-04-01h51.jsonl` (sans-exemples) et `2026-12-04-01h24.jsonl` (sans-api). Les chiffres ci-dessus viennent de `pnpm eval:renoter` sur ces quatre fichiers mis bout à bout, avec le `cas.json` final.

### 2.3 Ce que disent les comparaisons

- **Les exemples du manuel sont la partie la plus utile**, surtout pour les cas difficiles (80 % → 20 % sans eux). Sans exemples, 4 des 8 documents invalides butent sur le **mini-langage des actions** : `action inconnue`, ou `un texte est attendu` quand le modèle écrit un tableau JSON au lieu du texte `notifier "…"`. Les règles décrivent ce langage, mais seul un exemple montre au modèle comment l'écrire.
- **Les réparations valent 17 points** (90 % → 73 %). Elles **raccourcissent** aussi le travail : 1,43 tour au lieu de 1,93, 8 347 jetons lus au lieu de 11 580, une durée médiane de 43 s au lieu de 66 s. Sans elles, les cas difficiles échouent sur exactement ce qu'elles corrigent :
  - un nom de variable non permis (`Variable.nom : forme non respectée`, cas 30), corrigé par la réparation `nom` ;
  - un `id` posé sur une Page puis un `versPage` qui ne la désigne pas (cas 16), corrigé par la réparation `page` ;
  - un `auChargement` mal écrit (`caractère inattendu « ; »`) et des champs liés à des variables qui n'existent pas, `etudiantNom` par exemple (cas 29). Les réparations `actions` et `nom` traitent ces deux familles d'erreurs, mais faute de réponse brute, je ne peux pas dire laquelle aurait sauvé ce cas.
  En configuration complète, les réparations les plus fréquentes sont `nom` (16 fois en 30 cas) et `position` (14 fois).
- **Sans catalogue d'API, le modèle n'invente pas de requête** : 8 documents sur 10 restent valides, mais affichent un texte fixe à la place de la donnée réelle. Le seul cas réussi (29, un formulaire d'inscription) n'a pas besoin d'API. Le catalogue n'est donc pas un confort : sans lui, l'objectif OG4 (relier un composant à une API) n'est pas atteint.
- **Des cas faciles aux difficiles, le coût est multiplié par 4** : 27 s contre 119 s en médiane, et 6 092 jetons lus contre 11 006. Les cas difficiles ajoutent un appel pour choisir l'API, un essai réseau, et plus de tours de correction.

## 3. Les vérifications changées après avoir vu les résultats

Corriger une vérification **après** avoir vu les résultats peut fausser une évaluation. La règle suivie ici :
- le document rendu est gardé dans chaque ligne, et `renoter.ts` re-note **sans rappeler le modèle** ;
- les **deux** notes sont données (§2.1) ;
- chaque changement est listé ci-dessous avec sa raison ;
- **aucune** vérification n'a été rendue plus lâche que ce que l'instruction demande : on a seulement accepté une autre façon **correcte** de faire.

| Cas | Instruction | Vérification d'origine | Document refusé à tort | Changement |
|---|---|---|---|---|
| 2 | « Écris ce texte en grand et en gras. » | `taille: "grand"` | `tailleTexte: 48` : du texte en grand, par une autre propriété | `unParmi` : `taille: grand` **ou** `tailleTexte` ≥ 20 |
| 8 | « Rends ce champ obligatoire. » | `noeud: racine.enfants[0]…` | le modèle a ajouté une Variable **avant** la Page, ce qui décale tous les chemins | les vérifications par chemin passent par `pagesDabord` : les Pages sont rangées en tête avant de lire le chemin |
| 11 | formulaire de contact « avec nom, courriel et message » | `ChampTexte` ≥ 3 | le message dans une `ZoneTexte` (plusieurs lignes), qui est le bon composant | `ChampTexte\|ZoneTexte` ≥ 3 |
| 14 | « un tableau de trois fruits avec leur prix » | `lignes` non vide | le tableau rempli **par une variable** de données (phase 20), ce qui est valide | `unParmi` : `lignes` **ou** `donnees` |
| 18 | compteur « un bouton +1 qui l'augmente » | `actions: "~definir"` | `définir compteur = compteur + 1` : l'action est écrite avec l'accent | `"~d[ée]finir"` |
| 9 | « Mets le fond de la page en gris clair. » | `couleur:gris` avec chroma < 0,08 | `fond: "gris"`, le rôle **gris du thème** (#6b7280), de chroma 0,082 | chroma < 0,12. Un test vérifie que le gris du thème est gris et que #3b82f6 (bleu) ne l'est pas. Seul le cas 9 change de note, dans les deux passes |

Le cas 27 (« Affiche la liste des tâches à faire dans un tableau ») n'a **pas** été changé, alors qu'il échoue partout. Le modèle choisit `aucune` API et dresse lui-même une liste de tâches. C'est une lecture possible de la phrase : « les tâches à faire » ne dit pas « celles de l'API ». Je garde le cas tel quel et je le compte comme un échec, mais il mesure plutôt l'**ambiguïté de l'instruction** que l'agent.

## 4. Les vrais défauts trouvés, et leur correction

| Cas | Ce qui se passait (lu dans les `etapes` de la ligne) | Correction | 2e passe |
|---|---|---|---|
| 16 | « Trois boutons Accueil / Produits / Contact » : le modèle écrit `versPage: "/produits"`, un **chemin**, alors que `versPage` attend l'**id** d'une Page (R9) | réparation `page` : un `versPage` qui ressemble au chemin ou au titre d'une Page est remplacé par son id, et la Page reçoit un id au besoin. Le manuel (règle 4) le dit aussi | ✅ |
| 24 | « Prévisions météo de Douala » : le choix d'API donnait `latitude`/`longitude` (fausses) sans `ville`, donc le géocodage était sauté | le modèle ne voit plus jamais les coordonnées : `decrireApi` montre un champ `ville`, le schéma JSON du choix l'**exige**, et les coordonnées viennent du géocodage (D22-4f) | ✅ |
| 21 | « Affiche la température… **dans ce texte** » : le modèle créait un **nouveau** Texte au lieu de relier celui qui était sélectionné | `decrireSelection` : le message dit **ce que contient** le nœud sélectionné (`le Texte {"contenu":"Météo"…}`) et qu'il faut le modifier à sa place | ✅ |
| – | bogue de l'**étape 7** : l'éditeur retirait tous les `id`, y compris ceux des Pages désignées par `versPage`, donc un document à plusieurs pages devenait invalide | les Pages gardent leur id (étape 7, blocage 3) | ✅ (testé) |
| 26 | « Un bouton Charger qui charge la liste des articles » : `Requete.extraire : caractère inattendu « = »`, 3 tours de suite, dans **les quatre** configurations | **non corrigé** (voir §6) | ❌ |

## 5. Les décisions

| N° | Décision | Pourquoi |
|---|---|---|
| D22-8a | 30 cas écrits **avant** la mesure, 3 niveaux, vérifiés **automatiquement** sur le document | Un jugement « à l'œil » ne se répète pas et ne se compare pas d'une version à l'autre. Une vérification automatique se rejoue sur chaque version |
| D22-8b | Vérifier le **sens** (une couleur rouge, un texte relié `{{ … }}`, une requête vers la bonne adresse), pas un document exact | Il y a beaucoup de documents corrects pour une même demande. Comparer à un document attendu compterait comme fautes des choix tout aussi bons |
| D22-8c | Garder le document rendu dans chaque ligne et **re-noter sans rappeler le modèle** ; publier les deux notes | Corriger une vérification ne doit pas coûter une nouvelle campagne de 1 à 2 h, et chaque correction reste visible (§3) |
| D22-8d | Comparer l'agent à trois versions **amputées** | Le chiffre seul (90 %) ne dit pas ce qui marche. Les amputations mesurent ce que chaque partie apporte (§2.3) |
| D22-8e | Garde thermique avant chaque cas, et pause de 15 s | La machine s'est éteinte en surchauffe le 03/12. Une campagne dure plusieurs heures |
| D22-8f | Une génération **coupée par Ollama** (`token repeat limit reached`) coûte un **tour**, ce n'est pas une panne | Le modèle a bouclé sur sa réponse : c'est une mauvaise réponse, comme un JSON illisible, et le tour suivant peut réussir. Seule une vraie panne (Ollama arrêté, connexion refusée) donne un 503 |
| D22-8g | Les **réponses brutes** du modèle vont dans les résultats de l'évaluation, pas dans le journal du service | Sans elles, un échec qui ne se reproduit pas reste inexpliqué (blocage 4). Le journal, lui, ne garde volontairement aucun document (D22-6) |

## 6. Les limites (à dire dans le mémoire)

- **Une seule exécution par cas.** Le modèle n'est pas déterministe, même à la température 0,1 : le cas 12 réussit dans la première passe, échoue dans la deuxième, puis réussit quand on le rejoue (blocage 4). Le passage de 83 % à 90 % entre les deux passes vaut **deux cas sur trente** : c'est dans la marge du hasard. Les corrections sont prouvées **cas par cas** (16, 21 et 24 réussissent et les tests unitaires couvrent chaque correction), mais le gain global n'est pas démontré. Pour cela, il faudrait plusieurs exécutions par cas (`--repetitions 3`), soit environ 9 h de GPU.
- **Les cas sont écrits par l'auteur de l'agent**, qui a aussi corrigé l'agent après la première passe. Il y a un risque de sur-ajustement. La deuxième passe rejoue les **mêmes** 30 cas : un jeu de cas neuf, écrit par quelqu'un d'autre, serait une meilleure mesure.
- **Les durées sont celles d'un GPU bridé à 35 W** (environ 7 jetons/s au lieu de 62 ; étape 5, blocage 2). Les durées comptent pour comparer les configurations **entre elles**, pas en valeur absolue. L'étape 5 demandait aussi de noter la fréquence et la puissance du GPU pour chaque série, et de faire d'abord un essai de vitesse de référence. Le lanceur n'enregistre que la **température**. Un relevé manuel pendant la première passe donnait environ 35 W et 315 MHz, donc le même bridage qu'à l'étape 5. Ce n'est pas un relevé par cas. À ajouter au lanceur si on veut comparer des durées entre deux jours.
- **Le cas 26 reste en échec.** Le message du noyau (`caractère inattendu « = »`) dit que le modèle écrit dans `extraire` une syntaxe que ce langage ne connaît pas. Ce pourrait être un filtre, mais le document invalide n'était pas gardé : je ne peux pas dire quelle expression il a écrite. Les réponses brutes sont maintenant gardées (D22-8g) : la prochaine passe le montrera.

## 7. Les blocages rencontrés

### Blocage 1 : 5 échecs sur 10 venaient de mes vérifications (**résolu**)

**Symptôme.** La première passe donnait 67 % de réussite. En lisant chaque document refusé (champ `document` de la ligne), cinq faisaient **correctement** ce qui était demandé, mais autrement que je l'avais prévu.

**Diagnostic et correction.** Le §3 donne chaque cas. Le cas 8 a demandé un changement d'outil plutôt que de valeur. Le modèle avait inséré une Variable avant la Page, donc `racine.enfants[0]` désignait la Variable. La fonction `pagesDabord` range maintenant les Pages en tête avant de suivre un chemin, comme l'éditeur les affiche. Un test (`pagesDabord / A|B`) le vérifie.

### Blocage 2 : les fichiers de résultats portaient l'heure UTC (**résolu**)

Le nom du fichier venait de `toISOString()`, qui donne l'heure **UTC**. La machine est en heure locale (WAT, UTC+1), donc le nom avait une heure de retard sur l'heure du lancement. Le nom est maintenant construit avec `getHours()` et les autres méthodes locales, comme le nom de fichier du journal (étape 6).

### Blocage 3 : la campagne s'est arrêtée au cas 29 « sans réparations » (**résolu**)

**Symptôme.** Après environ 2 h, le lanceur s'est arrêté sur une exception :

```
ResponseError: prediction aborted, token repeat limit reached   (status_code: 500)
    at Modele.discuter (src/modele.ts:86) ← executerAgent (src/agent.ts:320) ← eval/lancer.ts:140
```

**Diagnostic.** Le message ne vient ni du paquet `ollama` (npm), ni de mon code. `strings` sur le binaire `ollama` 0.40.19 le trouve en clair : `prediction aborted, token repeat limit reached`. C'est le **serveur** Ollama qui coupe une génération quand le modèle répète le même jeton trop de fois, puis répond 500. Dans `executerAgent`, l'appel au modèle n'était pas protégé. Une génération en boucle remontait donc comme une panne : un 503 dans le service, et l'arrêt de toute la campagne dans le lanceur.

**Correction.**
- Dans `agent.ts`, `estUneBoucle(e)` reconnaît ce message. Le tour est alors compté comme perdu (nouvelle étape `{ etape: 'boucle', tour, erreur }`), et le modèle reçoit : « Ta réponse précédente a été coupée : tu répétais le même texte sans fin. Recommence… ». Toute **autre** erreur remonte comme avant (D22-8f).
- Deux tests utilisent un faux Ollama qui lève exactement cette erreur :
  - une boucle suivie d'une bonne réponse donne un succès en 2 tours ;
  - trois boucles donnent un échec lisible, sans exception.
- Dans le lanceur, une exception imprévue est enregistrée comme un échec du cas, et la campagne continue.
- Les cas 29 et 30 « sans réparations » ont été relancés après la correction (`2026-12-04-01h44.jsonl`). Le cas 29 compté est donc sa **deuxième** tentative. Aucune autre boucle ne s'est produite sur les 32 cas joués après la correction.

### Blocage 4 : l'échec du cas 12 ne se reproduit pas (**expliqué, pas corrigé**)

**Symptôme.** Dans la deuxième passe, le cas 12 (« une case à cocher et un bouton S'inscrire ») échoue 3 tours de suite sur `Bouton.desactive : un booléen (true ou false) est attendu`.

**Diagnostic.**
- Les `etapes` gardent le message du noyau, mais pas la valeur écrite par le modèle.
- Je l'ai rejoué avec `pnpm eval:rejouer 12`, qui affiche chaque réponse brute. Cette fois, le cas **réussit** en 3 tours, par un autre chemin : au tour 1, la Variable `accepteConditions` est écrite **hors** du document, puis remise à sa place.
- L'erreur d'origine ne se reproduit donc pas, et je ne sais pas quelle valeur le modèle avait donnée à `desactive`.

**Décision.** Je n'ajoute **pas** de réparation `booléen` à l'aveugle : réparer une valeur qu'on n'a jamais vue, c'est deviner. J'ai corrigé la cause de l'aveuglement : le lanceur garde maintenant **toutes les réponses brutes** dans chaque ligne (D22-8g). C'est vérifié sur un cas réel : la ligne contient bien `reponsesBrutes`. Ce cas illustre aussi la limite « une seule exécution » (§6).

## 8. Vérifications faites

- `pnpm --filter @plateforme/service-ia test` : **131 tests** passent, dont 12 pour l'évaluation (couleurs, vérifications, intégrité de `cas.json`, tableau) et 2 pour la génération en boucle.
- Tout le dépôt : **784 tests** passent (`pnpm test`). `pnpm typecheck` et `oxlint` (éditeur et service IA) ne signalent aucune erreur.
- La campagne réelle (§2) : 130 cas joués sur le vrai modèle, soit 30 dans la première passe et 100 dans la deuxième.

## 9. Comment la relancer

```bash
cd apps/service-ia
pnpm eval                                     # complet, 30 cas (30 à 40 min avec le GPU bridé)
pnpm eval --config complet,sans-exemples --cas 21-30 --repetitions 3 --pause 15 --temp-max 80
pnpm eval:renoter eval/resultats/<fichier>.jsonl   # après avoir changé une vérification de cas.json
pnpm eval:rejouer 26                          # voir les réponses brutes d'un cas
```

## 10. Suite

La phase 22 est terminée : voir le bilan, [00-objectifs-et-bilan.md](00-objectifs-et-bilan.md). La phase suivante est la **phase 23 : image → modèle pivot** (OG5).
