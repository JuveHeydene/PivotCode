import type { DepotDocument, DocumentPivot } from '@plateforme/noyau';

/** Adaptateur sortant : conserve le document dans le localStorage du navigateur. */
export class DepotLocalStorage implements DepotDocument {
  readonly #cle: string;
  readonly #stockage: Storage;
  // Phase 13 : qui veut savoir si le dernier enregistrement a échoué (stockage plein).
  readonly #ecouteurs = new Set<(plein: boolean) => void>();
  #plein = false;

  constructor(cle: string, stockage: Storage = localStorage) {
    this.#cle = cle;
    this.#stockage = stockage;
  }

  /** Phase 13 : être prévenu quand l'enregistrement échoue, puis réussit de nouveau. Renvoie le désabonnement. */
  surveiller(ecouteur: (plein: boolean) => void): () => void {
    this.#ecouteurs.add(ecouteur);
    ecouteur(this.#plein);
    return () => this.#ecouteurs.delete(ecouteur);
  }

  #signaler(plein: boolean) {
    if (plein === this.#plein) return;
    this.#plein = plein;
    for (const e of this.#ecouteurs) e(plein);
  }

  charger(): unknown {
    try {
      const texte = this.#stockage.getItem(this.#cle);
      return texte === null ? null : (JSON.parse(texte) as unknown);
    } catch {
      // Stockage bloqué (navigation privée stricte) ou JSON corrompu :
      // on fait comme si rien n'était enregistré, le service repartira de zéro.
      return null;
    }
  }

  enregistrer(document: DocumentPivot): void {
    try {
      this.#stockage.setItem(this.#cle, JSON.stringify(document));
      this.#signaler(false);
    } catch (e) {
      // Quota dépassé ou stockage bloqué : l'édition continue, seule la
      // persistance est perdue. On le signale dans la console, et à l'éditeur (phase 13).
      console.error('Impossible d’enregistrer le document :', e);
      this.#signaler(true);
    }
  }
}
