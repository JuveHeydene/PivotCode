# Phase 22, étape 7 : le panneau « Assistant » dans l'éditeur

> **Date :** 03/12/2026 · **Statut : terminée ✅**

L'objectif : que l'auteur **écrive sa demande dans l'éditeur** (« je veux une page grise avec un formulaire… »), et que le document proposé par l'IA locale s'applique **comme n'importe quelle modification** : validé, visible tout de suite, et annulable d'un seul Ctrl+Z.

---

## 1. Ce qui a été implémenté

```
apps/editeur/src/
├── outils-assistant.ts          ← NOUVEAU (règles pures) :
│     cheminDuNoeud / noeudAuChemin   NoeudId ↔ « racine.enfants[0].enfants[2] »
│     masquerImages / restaurerImages les images téléversées ne partent pas au modèle
│     demanderAssistant               envoi, puis REVALIDATION par depuisImbrique
├── composants/PanneauAssistant.tsx  ← NOUVEAU : le panneau
├── Editeur.tsx                  + la section « Assistant (IA locale) », en haut à droite
├── editeur.css                  + styles .assistant…
├── outils-assistant.test.ts     ← NOUVEAU : 8 tests
└── Assistant.test.tsx           ← NOUVEAU : 5 tests d'intégration (vrai noyau, faux service)
```

**Ce que voit l'auteur** (colonne de droite, au-dessus des propriétés) :

```
┌ ASSISTANT (IA LOCALE) ─────────────────────────────┐
│ La demande portera sur l'élément sélectionné : Titre. │
│ ┌──────────────────────────────────────────────┐ │
│ │ mets ce titre en rouge et centré              │ │
│ └──────────────────────────────────────────────┘ │
│ [Envoyer]  L'assistant travaille… 23 s  [Arrêter]   │
│ ✅ Le titre est maintenant rouge et centré.          │
│    1 tour, 29 s, 1 réparation automatique.           │
│    Ctrl+Z pour tout défaire.                          │
└────────────────────────────────────────────────────┘
```

**Le trajet d'une demande :**

```
document (à plat, NoeudId)
  → versImbrique(…, { ids: false })      l'arbre pur que le modèle connaît (manuel, exemples)
  → masquerImages                        data:… (300 Ko) → "data:image/png;base64,IMAGE1"
  → POST {SERVICE_IA}/agent  { instruction, document, selection: "racine.enfants[0].enfants[0]" }
  ← { succes, document, resume, tours, reparations, avertissements… }
  → restaurerImages                      le jeton redevient l'image d'origine
  → depuisImbrique                       REVALIDATION complète (R1 à R11) dans l'éditeur
  → service.executer(remplacer-document) UNE commande, donc UN Ctrl+Z
  → noeudAuChemin                        la sélection revient sur le même élément
```

## 2. Vérifications faites

- `pnpm --filter @plateforme/editeur test` : **181 tests passent** (168 avant, plus 13 nouveaux).
- **Règles pures** (`outils-assistant.test.ts`) :
  - le chemin et son inverse font un aller-retour exact pour **chaque** nœud ;
  - deux images identiques donnent le **même** jeton, et une petite image (moins de 200 caractères) reste telle quelle ;
  - le document envoyé ne contient **aucun** `"id"` ;
  - un document invalide venu du réseau est **refusé par l'éditeur** (« Document refusé par l'éditeur : … ») ;
  - service éteint, réponse HTML (502), arrêt par l'auteur : toujours un message, jamais une exception.
- **Intégration** (`Assistant.test.tsx`, vrai `EditeurApplicatif`) :
  - le document est appliqué, puis `annuler()` rend **exactement** le texte d'avant (« Bienvenue ») : une seule commande ;
  - pendant l'attente : le chronomètre s'affiche, le champ et « Envoyer » sont désactivés, et « Arrêter » coupe vraiment la requête (`signal.aborted`) ;
  - **conflit** : l'auteur modifie un bouton pendant l'attente ; la réponse n'écrase rien tant qu'il n'a pas cliqué « Appliquer quand même » ;
  - service éteint : un message clair, et le document ne bouge pas (même référence) ;
  - sélection dans l'arbre, puis Ctrl+Entrée : la demande part avec `selection: "racine.enfants[0]"`.
- `pnpm typecheck` et `pnpm lint` (oxlint) : aucune erreur.

## 3. Les décisions

| N° | Décision | Pourquoi |
|---|---|---|
| D22-7a | On envoie le document **sans identifiants** (`ids: false`) et la sélection comme **chemin** | Le manuel et les exemples sont écrits sans `id`. Avec des UUID (36 caractères par nœud), le modèle devrait les recopier sans faute, ce qui coûte des jetons et casse facilement. Un chemin se retrouve après l'import (`noeudAuChemin`) |
| D22-7b | **Revalidation** de la réponse dans l'éditeur, par `depuisImbrique` | Ne jamais croire le réseau (D9), même un service local. Le noyau revalide encore une fois dans `remplacer-document` |
| D22-7c | Application par **`remplacer-document`** | Une seule commande dans l'historique : un Ctrl+Z défait toute la proposition, quel que soit le nombre de nœuds touchés |
| D22-7d | Les **images téléversées** sont remplacées par un jeton court avant l'envoi, puis remises au retour | Une image de 300 Ko (environ 100 000 jetons) dépasse à elle seule le contexte de 32 768 jetons. Le modèle n'a pas besoin des pixels, seulement de l'endroit où l'image se trouve |
| D22-7e | **Conflit** : si le document a changé pendant l'attente, rien n'est appliqué sans accord | Un appel dure de 10 s à plus d'une minute ; l'auteur continue souvent à travailler. Appliquer la proposition effacerait son travail sans le dire. Il choisit « Appliquer quand même » (Ctrl+Z reste possible) ou « Ignorer » |
| D22-7f | Un **chronomètre** et un bouton **« Arrêter »** (`AbortController`) | Avec le modèle local, une attente silencieuse de 60 s ressemble à une panne. « Arrêter » plutôt qu'« Annuler », pour ne pas confondre avec l'annulation (Ctrl+Z) de la barre d'outils |
| D22-7g | Adresse du service : `VITE_SERVICE_IA`, sinon `http://127.0.0.1:4300` ; réseau **injecté** (`recupererIa`) | Même patron que les adaptateurs existants (téléchargement, requêtes de l'aperçu) : les tests passent une doublure, aucun modèle ne tourne pendant `pnpm test` |
| D22-7h | Ctrl+Entrée envoie ; Entrée seule va à la ligne | Une demande peut tenir sur plusieurs lignes (formulaires à plusieurs champs) |

## 4. Les blocages rencontrés

### Blocage 1 : un test envoyait `racine.enfants[2]` au lieu de `racine.enfants[0]` (**résolu : erreur du test, pas du code**)

**Symptôme.** Le test « sélection dans l'arbre » attendait `selection: "racine.enfants[0]"` et recevait `"racine.enfants[2]"`, alors que le document d'exemple n'a que **deux** enfants à la racine.

**Diagnostic.** J'ai affiché les éléments trouvés par la requête du test, `getAllByText(/Texte/)` :

```
'<button … title="Cliquer pour ajouter…">+ Texte</button>'   ← le bouton de la PALETTE
'<span class="arbre-composant">Texte</span>'                   ← le nœud de l'arbre
```

Le test cliquait sur le premier, donc sur le bouton de la palette. Ce clic **ajoutait** un Texte, en troisième position (`enfants[2]`), et le sélectionnait. Le chemin envoyé était donc **juste** pour ce nouveau Texte : le code faisait ce qu'il devait.

**Correction.** Le test vise maintenant le nœud de l'arbre : `getByText('Texte', { selector: '.arbre-composant' })`.

### Blocage 2 : `tsc -b` refusait le test (**résolu**)

`constructor(public contenu: unknown) {}` déclenche l'erreur TS1294, parce que l'éditeur compile avec `erasableSyntaxOnly`. Les propriétés de paramètre génèrent du code, ce que cette option interdit. J'ai écrit le champ et l'affectation à la main, comme dans `Editeur.test.tsx`.

## 5. Comment l'utiliser

```bash
# terminal 1 : le service IA (Ollama doit tourner)
pnpm --filter @plateforme/service-ia start
# terminal 2 : l'éditeur
pnpm --filter @plateforme/editeur dev        # http://localhost:5173
```

Sélectionne un élément, si besoin, puis écris ta demande dans **Assistant (IA locale)** et envoie avec le bouton ou Ctrl+Entrée.

## 6. Étape suivante

**Étape 8 : l'évaluation**, sur 30 cas mesurés automatiquement. C'est le chapitre du mémoire.
