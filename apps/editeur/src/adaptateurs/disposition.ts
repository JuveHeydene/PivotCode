// Phase 12 : la DISPOSITION de l'éditeur (largeur des panneaux, hauteur du JSON).
// C'est une préférence de l'éditeur, pas une donnée du modèle : elle est retenue
// dans le stockage du navigateur, sous une clé séparée du document.
export type Disposition = { readonly gauche: number; readonly droite: number; readonly json: number };

const CLE = 'plateforme.disposition';
export const DISPOSITION_PAR_DEFAUT: Disposition = { gauche: 240, droite: 360, json: 320 };

/** La disposition retenue, ou celle par défaut (stockage absent, illisible ou incomplet). */
export function lireDisposition(): Disposition {
  try {
    const brut = JSON.parse(localStorage.getItem(CLE) ?? 'null') as Partial<Disposition> | null;
    const nombre = (v: unknown, defaut: number) => (typeof v === 'number' && Number.isFinite(v) ? v : defaut);
    return {
      gauche: nombre(brut?.gauche, DISPOSITION_PAR_DEFAUT.gauche),
      droite: nombre(brut?.droite, DISPOSITION_PAR_DEFAUT.droite),
      json: nombre(brut?.json, DISPOSITION_PAR_DEFAUT.json),
    };
  } catch {
    return DISPOSITION_PAR_DEFAUT;
  }
}

export function ecrireDisposition(disposition: Disposition): void {
  try {
    localStorage.setItem(CLE, JSON.stringify(disposition));
  } catch {
    // stockage plein ou interdit : la disposition ne sera simplement pas retenue
  }
}
