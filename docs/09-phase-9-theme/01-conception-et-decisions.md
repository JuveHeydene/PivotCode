# 01 — Conception et décisions de la phase 9 (D117 à D120)

## 1. Le principe

```mermaid
flowchart LR
    B["Bouton<br/>couleur : primaire (un NOM)"] --> R{"Règle de rendu<br/>l.couleur('primaire')"}
    A["Application<br/>couleurPrimaire : #9d174d"] --> C["Contexte de rendu<br/>palette = défaut + thème"]
    C --> R
    D["PALETTE_PAR_DEFAUT<br/>(catalogue)"] --> C
    R --> V["backgroundColor : #9d174d<br/>(canevas, React, Vue)"]
```

1. Un composant garde un **nom** de couleur (« primaire »), comme depuis la phase 2 (D36).
2. L'**Application** porte le thème : une propriété par couleur (`couleurPrimaire`, … `couleurBlanc`), de forme `#rrggbb`.
3. Le **contexte de rendu** (phase 8) contient la palette : les valeurs par défaut, remplacées par celles du thème.
4. La règle demande `l.couleur('primaire')` au lieu de lire une palette fixe.

Un document **sans** Application (une seule page) utilise la palette par défaut, comme avant.

---

### D117 — Le thème : des propriétés de l'Application
- **Décision** : 8 propriétés texte sur l'Application, `couleur<Nom>`, avec un `motif` (`^#[0-9a-fA-F]{6}$`) et une **présentation** « couleur » (sélecteur dans le panneau). Leurs valeurs par défaut sont celles de la palette.
- **Alternatives** : (a) des couleurs libres sur chaque composant (`#9d174d` dans chaque bouton) : changer de thème voudrait dire modifier chaque bouton, et le modèle perdrait l'intention (« primaire ») ; (b) un composant « Thème » séparé : un nœud de plus, avec des règles d'imbrication à inventer.
- **Arguments** : un changement = une propriété = un Ctrl+Z ; le thème voyage **avec** l'application (export JSON, format imbriqué, schémas) ; validé comme toute propriété.

### D118 — Les valeurs par défaut dans le catalogue (précise D36)
- **Contexte** : D36 plaçait les **valeurs** de la palette dans `rendu-web`. Elles deviennent les **valeurs par défaut** du thème, donc une donnée du catalogue.
- **Décision** : `PALETTE_PAR_DEFAUT` (noyau) ; `PALETTE` (rendu-web) en est l'alias. Un test vérifie qu'ils sont égaux.
- **Arguments** : une seule source de vérité ; D36 reste vraie pour l'essentiel (le modèle des composants ne contient que des noms).

### D119 — Le thème passe par le contexte de rendu
- **Décision** : `ContexteRendu.palette` ; `Lecteur.couleur(nom)` ; `contexteDu(document)` lit le thème sur la racine si c'est une Application.
- **Arguments** : même mécanisme que la navigation (D111). Les règles ne lisent jamais le document directement, et les trois cibles (canevas, React, Vue) reçoivent exactement le même contexte.
- **Limite** : la couleur du texte de `body` dans `CSS_DE_BASE` reste celle par défaut (une feuille commune à tous les projets).

### D120 — L'éditeur : « 🎨 Thème » et le sélecteur de couleur
- **Décision** : un bouton « 🎨 Thème » dans la barre des pages sélectionne l'Application **sans changer la page affichée** ; une propriété présentée comme « couleur » s'édite avec `<input type="color">` et affiche sa valeur.
- **Alternative** : passer par l'arbre (sélectionner « Application ») : possible, mais peu visible.
