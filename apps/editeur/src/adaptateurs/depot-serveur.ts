// Phase 24 bis : adaptateur sortant qui conserve le document SUR LE SERVEUR (une application d'un
// compte), à la place du localStorage. Le noyau ne voit aucune différence : c'est le même port
// `DepotDocument` (architecture hexagonale).
//
// Le noyau appelle `enregistrer` à CHAQUE changement (une frappe, un déplacement…). Envoyer à
// chaque fois serait lourd (une application peut peser plusieurs Mo, images comprises) : les
// changements sont REGROUPÉS (800 ms sans changement, puis un envoi), et un seul envoi à la fois
// part, toujours le document le plus récent.
//
// Deux onglets : le serveur refuse un envoi fait sur une version périmée (409). L'adaptateur
// s'arrête alors (état « conflit ») et laisse l'auteur choisir : recharger, ou écraser.
import { depuisImbrique, versImbrique } from '@plateforme/format-imbrique';
import type { Catalogue, DepotDocument, DocumentPivot } from '@plateforme/noyau';
import type { Application, ClientServeur } from './client-serveur';

export type EtatEnregistrement =
  | { readonly etat: 'enregistre' }
  | { readonly etat: 'en-attente' }
  | { readonly etat: 'envoi' }
  | { readonly etat: 'conflit'; readonly versionActuelle: number }
  | { readonly etat: 'session-expiree' }
  | { readonly etat: 'erreur'; readonly erreurs: readonly string[]; readonly reessai: boolean };

export type OptionsDepotServeur = {
  /** Attente sans changement avant d'envoyer (ms). */
  readonly delaiMs?: number;
  /** Après une panne du réseau ou du serveur, nouvel essai au bout de… (ms). */
  readonly reessaiMs?: number;
};

export class DepotServeur implements DepotDocument {
  readonly #client: ClientServeur;
  readonly #application: Application;
  readonly #catalogue: Catalogue;
  readonly #delai: number;
  readonly #reessai: number;
  readonly #ecouteurs = new Set<(etat: EtatEnregistrement) => void>();
  #version: number;
  #nom: string;
  #aEnvoyer: DocumentPivot | null = null;
  #enCours: Promise<void> | null = null;
  #minuteur: ReturnType<typeof setTimeout> | null = null;
  #etat: EtatEnregistrement = { etat: 'enregistre' };

  constructor(client: ClientServeur, application: Application, catalogue: Catalogue, options: OptionsDepotServeur = {}) {
    this.#client = client;
    this.#application = application;
    this.#catalogue = catalogue;
    this.#delai = options.delaiMs ?? 800;
    this.#reessai = options.reessaiMs ?? 5000;
    this.#version = application.version;
    this.#nom = application.nom;
  }

  get version(): number {
    return this.#version;
  }
  get nom(): string {
    return this.#nom;
  }
  get etat(): EtatEnregistrement {
    return this.#etat;
  }

  /** Le document de l'application, lu par le noyau ; null s'il est illisible (le noyau repart alors d'un document neuf). */
  charger(): unknown {
    const lu = depuisImbrique(this.#application.document, this.#catalogue);
    return lu.succes ? lu.document : null;
  }

  enregistrer(document: DocumentPivot): void {
    this.#aEnvoyer = document;
    // En conflit ou session expirée, on n'envoie plus rien : on garde seulement le plus récent.
    if (this.#etat.etat === 'conflit' || this.#etat.etat === 'session-expiree') return;
    this.#planifier(this.#delai);
  }

  /** Être prévenu de chaque changement d'état. Renvoie le désabonnement. */
  surveiller(ecouteur: (etat: EtatEnregistrement) => void): () => void {
    this.#ecouteurs.add(ecouteur);
    ecouteur(this.#etat);
    return () => this.#ecouteurs.delete(ecouteur);
  }

  /** Vrai si des changements ne sont pas encore sur le serveur. */
  nonEnregistre(): boolean {
    return this.#aEnvoyer !== null || this.#enCours !== null;
  }

  /** Après un conflit : écraser la version du serveur par celle-ci. */
  ecraser(): void {
    if (this.#etat.etat !== 'conflit') return;
    this.#version = this.#etat.versionActuelle;
    this.#planifier(0);
  }

  /** Après une reconnexion (session expirée) : reprendre les envois. */
  reprendre(): void {
    if (this.#etat.etat === 'session-expiree' || this.#etat.etat === 'erreur') this.#planifier(0);
  }

  /** Envoyer tout de suite ce qui attend, et attendre la fin. Vrai si tout est enregistré. */
  async vider(): Promise<boolean> {
    if (this.#minuteur !== null) clearTimeout(this.#minuteur);
    this.#minuteur = null;
    for (let i = 0; i < 10 && this.nonEnregistre() && (this.#etat.etat === 'en-attente' || this.#etat.etat === 'envoi' || this.#etat.etat === 'enregistre'); i++) {
      await (this.#enCours ?? this.#envoyer());
    }
    return !this.nonEnregistre();
  }

  #changer(etat: EtatEnregistrement) {
    this.#etat = etat;
    for (const e of this.#ecouteurs) e(etat);
  }

  #planifier(ms: number) {
    if (this.#minuteur !== null) clearTimeout(this.#minuteur);
    this.#minuteur = setTimeout(() => {
      this.#minuteur = null;
      void this.#envoyer();
    }, ms);
    if (this.#enCours === null) this.#changer({ etat: 'en-attente' });
  }

  #envoyer(): Promise<void> {
    // Un envoi part déjà : à sa fin, il relancera s'il reste quelque chose.
    if (this.#enCours !== null || this.#aEnvoyer === null) return this.#enCours ?? Promise.resolve();
    const document = this.#aEnvoyer;
    this.#aEnvoyer = null;
    this.#changer({ etat: 'envoi' });
    this.#enCours = (async () => {
      const r = await this.#client.enregistrer(this.#application.id, versImbrique(document), this.#version);
      this.#enCours = null;
      if (r.ok) {
        this.#version = r.version;
        this.#nom = r.nom;
        if (this.#aEnvoyer !== null) this.#planifier(0);
        else this.#changer({ etat: 'enregistre' });
        return;
      }
      // Échec : ce document reste à envoyer (sauf si un plus récent attend déjà).
      this.#aEnvoyer ??= document;
      if (r.conflit) this.#changer({ etat: 'conflit', versionActuelle: r.versionActuelle });
      else if (r.statut === 401) this.#changer({ etat: 'session-expiree' });
      else {
        // Réseau coupé ou serveur en panne (0, 5xx) : on réessaie ; une demande refusée (400, 413) : non.
        const reessai = r.statut === 0 || r.statut >= 500;
        this.#changer({ etat: 'erreur', erreurs: r.erreurs, reessai });
        if (reessai) {
          if (this.#minuteur !== null) clearTimeout(this.#minuteur);
          this.#minuteur = setTimeout(() => {
            this.#minuteur = null;
            void this.#envoyer();
          }, this.#reessai);
        }
      }
    })();
    return this.#enCours;
  }
}
