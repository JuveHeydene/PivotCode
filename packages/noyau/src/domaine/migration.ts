// Phase 10 : MIGRATION du métamodèle, version 1 → version 2 (D121, D124).
// Le champ `versionMetamodele`, prévu dès la phase 1 (« permettra les migrations
// futures »), sert ici pour la première fois. Une migration est une transformation
// de modèle à modèle (M2M) : un document v1 devient un document v2 équivalent.
//
// Ce qui change en v2 : la taille d'un élément est une propriété COMMUNE à tous
// les composants (`largeur`, `hauteur`), et non plus une propriété attachée par
// la Zone libre (`largeurCadre`, `hauteurCadre`, phase 7).
//
// La migration ne valide rien : elle ne fait que transformer ce qu'elle reconnaît.
// La validation complète (R1 à R10) vient APRÈS, comme pour toute entrée externe.

/** La version actuelle du métamodèle. */
export const VERSION_METAMODELE = 2;

const RENOMMAGES_V2: Readonly<Record<string, string>> = { largeurCadre: 'largeur', hauteurCadre: 'hauteur' };

function estObjet(x: unknown): x is Record<string, unknown> {
  return typeof x === 'object' && x !== null && !Array.isArray(x);
}

/** Les propriétés d'un nœud v1, en v2. Une propriété renommée l'emporte sur l'ancienne du même nom. */
function proprietesV2(proprietes: Record<string, unknown>): Record<string, unknown> {
  const sortie: [string, unknown][] = Object.entries(proprietes).filter(([nom]) => !Object.hasOwn(RENOMMAGES_V2, nom));
  for (const [ancien, nouveau] of Object.entries(RENOMMAGES_V2)) {
    if (!Object.hasOwn(proprietes, ancien)) continue;
    const valeur = proprietes[ancien];
    // largeurCadre = 0 voulait dire « taille naturelle » : rien à reporter.
    if (valeur === 0) continue;
    const i = sortie.findIndex(([nom]) => nom === nouveau);
    if (i === -1) sortie.push([nouveau, valeur]);
    else sortie[i] = [nouveau, valeur]; // le cadre remplaçait déjà la taille propre (Image)
  }
  return Object.fromEntries(sortie);
}

/**
 * Amène un document (non vérifié) à la version actuelle. Un document déjà en v2,
 * ou qui n'est pas reconnu, est renvoyé TEL QUEL (la validation dira ce qui ne va pas).
 * Fonction pure : l'entrée n'est jamais modifiée.
 */
export function migrerDocument(candidat: unknown): unknown {
  if (!estObjet(candidat) || candidat['versionMetamodele'] !== 1 || !estObjet(candidat['noeuds'])) return candidat;
  const noeuds = Object.fromEntries(
    Object.entries(candidat['noeuds']).map(([id, n]) => [
      id,
      estObjet(n) && estObjet(n['proprietes']) ? { ...n, proprietes: proprietesV2(n['proprietes']) } : n,
    ]),
  );
  return { ...candidat, versionMetamodele: 2, noeuds };
}

/** La même migration pour les propriétés d'un nœud seul (format imbriqué). */
export function migrerProprietesV1(proprietes: Record<string, unknown>): Record<string, unknown> {
  return proprietesV2(proprietes);
}
