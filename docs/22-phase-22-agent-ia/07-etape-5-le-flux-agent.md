# Phase 22, étape 5 : le flux de l'agent (`POST /agent`)

> **Date :** 03/12/2026 · **Statut : terminée ✅**

L'objectif : **une** route HTTP qui reçoit une instruction en langage naturel et le document actuel, et qui rend un document modifié **validé par le noyau**, ou un échec expliqué. C'est la route que l'éditeur appellera à l'étape 7.

---

## 1. Ce qui a été implémenté

```
apps/service-ia/
├── src/
│   ├── agent.ts          ← NOUVEAU : executerAgent, messageCorrection, verifierAvecDonnees
│   ├── app.ts            + POST /agent (corps vérifié par zod, 400 / 200 / 503)
│   ├── essai-agent.ts    ← NOUVEAU : `pnpm essai:agent`, essai réel par HTTP
│   ├── api.ts            chercherApi : il faut un MOT-CLÉ pour être candidate
│   └── reparer.ts        + réparation « tableau » (lignes = "" quand donnees est rempli)
├── donnees/
│   └── catalogue-api.json   mot-clé « change » retiré (taux de change)
└── test/
    ├── agent.test.ts     ← NOUVEAU : 19 tests (faux modèle + faux réseau)
    └── outils.ts         fauxOllama : une SUITE de réponses, et une panne de chat()
```

### Le flux, en étapes fixes

```
 instruction + document (+ sélection)
   │
   0. depuisImbrique(document reçu)        ── invalide → échec, le modèle n'est pas appelé
   1. chercherApi(instruction)              (code)  ── aucune candidate → on saute 1 et 2
      └─ le modèle CHOISIT : schéma JSON { api: enum[candidates…, "aucune"], ville, parametres }
   2. trouverLieu(ville) si latitude/longitude ; construireAdresse ; essayerApi   (code)
      └─ la FORME réelle de la réponse        ── panne → le modèle est prié de l'expliquer
   3. le modèle écrit le document complet   (MANUEL + instruction + sélection + API + forme + document)
   4. reparer()                             (code, toutes les réparations sont signalées)
   5. depuisImbrique()                      (le NOYAU juge la structure)
   6. verifierAvecDonnees()                 (le SERVICE juge face aux vraies données de l'API)
   7. invalide → message de correction → retour en 3   (3 tours au plus)
```

### La réponse

```json
{ "succes": true, "document": { … }, "resume": "…", "reparations": [ … ],
  "avertissements": [], "api": { "id": "meteo-actuelle", "adresse": "https://…" },
  "tours": 1, "etapes": [ … ], "dureeMs": 12000 }
```

- **`etapes`** : le déroulé complet, avec les mesures de chaque appel au modèle (choix de l'API, essai de l'API, chaque tour du document avec ses réparations et ses erreurs). C'est la matière du journal (étape 6).
- **`avertissements`** : au dernier tour, un document **valide pour le noyau** mais douteux face aux données est rendu quand même, avec le doute écrit. L'utilisateur décide.
- **Codes HTTP** : 200 dès que la demande est bien formée (un échec de l'agent est un **résultat**, avec ses erreurs) ; 400 pour une demande mal formée ; 503 si le modèle ne répond pas (le service, lui, reste en vie).

### Le message de correction : dire QUOI FAIRE

Chaque erreur du noyau est renvoyée **telle quelle** (un fait, pas un reproche), et suivie d'un conseil quand on sait quoi conseiller :

| Erreur | Conseil ajouté |
|---|---|
| la variable « etudiant.nom » n'existe pas | crée une Variable par champ (par exemple etudiantNom), sans objet |
| la variable « prenom » n'existe pas | ajoute une Variable « prenom » dans l'Application, ou utilise une variable existante : *liste* |
| la requête « envoyer » n'existe pas | ajoute une Requete « envoyer », ou appelle une requête existante : *liste* |
| « element » n'existe que dans un conteneur répété | element et index ne s'utilisent que dans les enfants d'un conteneur qui a repeterPour |

Chaque message de correction se termine par « Corrige UNIQUEMENT ces points. Garde tout le reste identique : ne retire aucune Variable, aucune Requete, aucun composant. »

## 2. Vérifications faites

- `pnpm test` : **103 tests réussis** (19 nouveaux pour l'agent). Ils tournent sans GPU ni Internet : le modèle est un faux qui rend une **suite** de réponses, et le réseau est un faux qui répond selon l'adresse.
  - Sans API : un seul appel au modèle.
  - Les réparations passent avant le noyau.
  - Un document invalide puis valide prend 2 tours, et la correction repart du document **réparé**.
  - Un document toujours invalide échoue après 3 tours.
  - Une réponse qui n'est pas du JSON est corrigée.
  - Un document reçu invalide est refusé **sans** appeler le modèle.
  - Avec API : le schéma du choix ne contient que les candidates et « aucune », à température 0, et la forme réelle est dans le message.
  - Météo : le service géocode la ville.
  - Une ville introuvable, une API en panne ou le choix « aucune » ne créent jamais de requête inventée.
  - Côté HTTP : 400, 200 et 503.
- `pnpm typecheck` : aucune erreur.
- **Essai réel par HTTP** (`pnpm start`, puis `pnpm essai:agent 3`) : 5 demandes, 3 fois chacune.

| Demande | Réussite | Tours | API | Réparations |
|---|---|---|---|---|
| Mets ce titre en rouge et centré | 3 / 3 | 1 | – | couleur |
| Affiche la température actuelle de Yaoundé dans ce texte | 3 / 3 | 1 | meteo-actuelle (géocodage de Yaoundé) | – |
| Affiche la population du Cameroun dans ce texte | 3 / 3 | 1 | population-pays | reponse |
| Ajoute un tableau des utilisateurs avec leur nom et leur courriel | 3 / 3 | 2 | utilisateurs-fictifs | tableau, puis vérification des données |
| Page grise + formulaire étudiant + bouton Valider noir (demande de l'auteur) | 3 / 3 | 1 | – | actions |
| **Total** | **15 / 15** | | | |

Le cas du tableau, en détail :
- **Tour 1** : la réparation `tableau` ajoute `lignes: ""`. Le document est alors **valide pour le noyau**, mais la vérification avec les données détecte des en-têtes « Nom;Courriel » sur des objets `{id, name, username, email, …}` : le tableau serait vide.
- **Tour 2** : `entetes: "name;email"`. Valide, **et** le tableau affiche vraiment les données.

## 3. Les décisions

| N° | Décision | Pourquoi |
|---|---|---|
| D22-5a | **Workflow à étapes fixes** plutôt qu'agent autonome (D191 bis) | Un modèle de 8 milliards de paramètres choisit mal ses outils et boucle facilement. Ici, le **code** décide de l'ordre : chercher, essayer, écrire, réparer, juger. Le modèle ne fait que deux choses : choisir parmi quelques API, et écrire le document. La comparaison avec un agent autonome est une expérience possible pour l'étape 8 |
| D22-5b | Le choix d'API est contraint par un **schéma JSON** dont l'`enum` ne contient que les candidates et « aucune », à température 0 | Le modèle **ne peut pas** inventer une API. Petit schéma, donc très fiable (essais : 9 choix sur 9 corrects) |
| D22-5c | Pas de candidate, donc **pas d'appel de choix** | Une demande de mise en page (la plupart) coûte un seul appel au modèle. D'où la correction de `chercherApi` (D22-5g) |
| D22-5d | La correction repart de la réponse **réparée**, et le message dit **quoi faire** | Essais de l'étape 4 : l'erreur seule laissait le modèle bloqué 3 tours, et une correction pouvait **empirer** le document (variables perdues) |
| D22-5e | **Vérification avec les vraies données** (`verifierAvecDonnees`), après le noyau | Le noyau juge la structure, mais il ne connaît pas l'API. Le service vient de l'appeler : il vérifie que chaque `extraire` donne une valeur sur la vraie réponse, et que chaque en-tête d'un tableau alimenté par cette requête est un vrai champ. Cas réel : « Nom;Courriel » était valide… et vide |
| D22-5f | Au dernier tour, un document **valide** mais douteux est rendu **avec un avertissement**, plutôt qu'un échec | Le document est correct pour le noyau, et l'utilisateur peut corriger un en-tête à la main. Lui refuser tout le travail serait pire |
| D22-5g | `chercherApi` : une API n'est candidate que si **un mot-clé** correspond ; le mot-clé « change » est retiré | Les tests de l'étape 5 ont montré des faux positifs : « Mets ce texte en gras » proposait les articles (« titre et **texte** » dans leur description), et « Ne **change** rien » ou « **Change** la couleur… » proposaient les taux de **change** (la comparaison sur 5 lettres fait correspondre « changer »). Chaque faux positif coûtait un appel au modèle pour rien |
| D22-5h | Réparation « tableau » : `donnees` rempli et `lignes` absent, donc `lignes = ""` | Erreur répétée au 1er tour dans les essais (« la propriété obligatoire lignes est absente ») ; elle coûtait un tour, environ 10 à 50 s |
| D22-5i | Le document reçu doit être **valide** ; sinon, refus sans appeler le modèle | L'agent modifie, il ne répare pas l'existant. Et c'est un appel au modèle d'économisé |

## 4. Les blocages rencontrés

### Blocage 1 : 15 essais réussis… avec l'ANCIEN code (**résolu**)

**Constat.** Après avoir changé le code, j'ai voulu redémarrer le service avec `pkill -f "tsx src/serveur.ts"`. La série d'essais a donné 15 sur 15, mais :
- le tableau ne montrait **pas** la nouvelle réparation `tableau` ;
- le nouveau serveur était **mort** (code 1).

**Diagnostic.**
1. Sortie du nouveau serveur : `Error: listen EADDRINUSE: address already in use 127.0.0.1:4300`.
2. `ss -ltnp | grep 4300` : le port était tenu par le PID 647639, **l'ancien** processus Node.
3. Cause : `pkill -f` cherche le motif dans toutes les lignes de commande, **y compris celle du terminal qui le lance**. Il a tué son propre terminal (code 144), et n'a tué que l'enveloppe `tsx` (code 143), pas le processus Node enfant qui tenait le port. **C'est la même erreur qu'à l'étape 2** (`pgrep -f` qui se trouve lui-même).

**Correction.**
- Arrêt par **numéro de processus** (`kill 647639 647621`), puis vérification que le port est libre avant de redémarrer.
- `essai-agent` affiche maintenant les `avertissements`, un champ qui n'existe que dans le nouveau code : on voit tout de suite quelle version répond. Vérifié avant la série définitive.
- Les 15 essais de l'ancien code **ne sont pas comptés**. Le tableau ci-dessus vient de la série refaite avec le nouveau code.

**Leçon (retenue pour la suite) :** ne jamais arrêter un processus avec `pkill -f` ou `pgrep -f` sur un motif présent dans sa propre commande ; viser le PID, et vérifier le port.

### Blocage 2 : le modèle écrit 9 fois plus lentement qu'au matin (**cause trouvée, matérielle**)

**Constat.** Même modèle, mêmes demandes : 4 à 26 s par demande au matin, et **29 à 129 s** dans la série définitive. Vitesse d'écriture : **7 à 8 jetons/s**, contre **62** à l'étape 2.

**Diagnostic, avec le découpage du temps de l'étape 2.**
1. Sur chaque appel lent, lecture ≈ 0,1 à 1,6 s, « autre » < 0,5 s, et horloge du service = durée Ollama. **Tout** le temps est dans l'**écriture**. Ce ne sont donc ni le réseau, ni le code, ni une file d'attente : c'est le calcul.
2. `ollama ps` : modèle à **100 % sur le GPU**. Ce n'est donc pas un passage sur le processeur.
3. Carte graphique mesurée **pendant** une génération (`nvidia-smi -l 1`) : utilisation à **99 %**, mais fréquence à **330–450 MHz** (maximum 1 635), puissance plafonnée à **35 W**, température 75 °C, brides actives `0x24` (= `sw_power_cap` + `sw_thermal_slowdown`).
4. `nvidia-smi -q -d POWER` : limite **appliquée 35 W**, alors que la limite **demandée et par défaut est 80 W**.
5. `uptime -s` : **le portable a redémarré à 16 h 50**, ce qui a aussi coupé la session de travail. Depuis, `nvidia-powerd` (le service NVIDIA « Dynamic Boost » qui accorde la pleine puissance au GPU d'un portable) **n'est pas installé**, et la machine est chaude au repos (zone ACPI à 83 °C, processeur à 76 °C).

**Conclusion.** Le GPU tourne à environ un quart de sa vitesse parce que le portable le **bride en puissance et en température**. Le code n'est pas en cause, et **les résultats (15 / 15) restent valables** : seules les durées sont faussées.

**Correction (vérification refaite à 21 h 11, à la demande de l'auteur).** Deux affirmations d'une première version de ce paragraphe étaient fausses ou non vérifiées :
- « `nvidia-powerd` n'est pas installé » : **faux**. Le programme `/usr/bin/nvidia-powerd` est installé, avec le pilote 595.99.02 ; seul son service systemd manque, donc il ne démarre jamais tout seul. Et comme il ne démarrait sans doute pas non plus le matin (62 jetons/s), son absence **n'explique pas** la différence entre le matin et l'après-midi.
- « vérifier la ventilation » : c'était une **supposition**. Aucune vitesse de ventilateur n'est lisible : le pilote `hp` n'expose que `pwm1_enable`. Et la bride « SW Thermal Slowdown » est active alors que le GPU est à **59 °C**, très loin de ses propres seuils (87 °C visés, 95 °C pour ralentir). La bride ne vient donc pas de la chaleur du GPU : elle est imposée par la **plateforme** (le micrologiciel HP, via ACPI).

**Ce qui est établi :** depuis le redémarrage, la plateforme plafonne le GPU à 35 W (au lieu de 80 W) avec une bride thermique logicielle. **Sa cause n'est pas encore trouvée.**

**Fait rapporté ensuite par l'auteur :** l'arrêt de 16 h 50 était un **arrêt par surchauffe** (« la machine a beaucoup chauffé »). Cela rend la piste thermique **probable** : le micrologiciel protège un boîtier trop chaud en bridant le GPU, même si le GPU lui-même reste sous ses seuils. Ce n'est pas encore une preuve. Il manque une mesure de la température du boîtier, qui n'est pas lisible ici. En conséquence, l'évaluation de l'étape 8 lit la température du GPU avant chaque cas, et fait une pause tant qu'elle reste au-dessus d'un seuil.

**Expériences proposées pour la trouver** (réversibles ; mesure = vitesse d'écriture, 62 jetons/s attendus, et limite appliquée par `nvidia-smi -q -d POWER`) :
1. `powerprofilesctl set performance` (actuellement `balanced`), puis remesurer ; retour par `powerprofilesctl set balanced` ;
2. lancer `nvidia-powerd` à la main (sudo), puis voir si la limite remonte au-dessus de 35 W ;
3. laisser refroidir le portable 15 minutes, puis remesurer (cela teste si la chaleur du boîtier déclenche la bride).

Remarque : une lecture instantanée au repos a affiché 752 W, ce qui est impossible pour cette carte. Les lectures `power.draw` ponctuelles ne sont donc pas fiables ; il faut des moyennes sur plusieurs secondes.

**Conséquence pour l'étape 8.** Les durées ne sont comparables que si la machine est dans le même état. Il faudra noter, avec chaque série de mesures, la fréquence, la puissance et la température du GPU, et refaire un essai de vitesse de référence (≈ 62 jetons/s attendus) avant de mesurer.

## 5. Limite connue : des en-têtes en anglais

Le tableau final affiche les en-têtes « name » et « email », parce que dans le métamodèle **un en-tête est aussi le nom du champ lu**. Pour afficher « Nom » tout en lisant `name`, il faudrait séparer le **libellé** de la colonne et le **champ** lu, c'est-à-dire une évolution du noyau (une propriété « colonnes » du Tableau). Elle avait été proposée avant la phase 22 et reportée. L'agent, lui, est prêt à l'utiliser dès qu'elle existera.

## 6. Comment l'utiliser

```bash
cd apps/service-ia
pnpm start                           # le service, sur 127.0.0.1:4300
pnpm essai:agent                     # les 5 demandes de référence, par HTTP
pnpm essai:agent 3                   # chacune 3 fois
pnpm essai:agent "ta demande"        # ta demande, sur une application vide (document complet affiché)

curl -s localhost:4300/agent -H 'Content-Type: application/json' \
  -d '{"instruction":"Ajoute un titre Bienvenue.","document":{"format":"pivot-imbrique","versionMetamodele":3,"racine":{"composant":"Application","proprietes":{"nom":"A"},"enfants":[{"composant":"Page","proprietes":{"titre":"Accueil","chemin":"/"},"enfants":[]}]}}}'
```

## 7. Étape suivante

**Étape 6 : le journal.** Chaque demande à `/agent` sera écrite (une ligne JSON par demande, dans un fichier) avec l'instruction, les étapes, les réparations, les erreurs, les tours et les mesures. Ce sont les données brutes du chapitre d'évaluation du mémoire.
