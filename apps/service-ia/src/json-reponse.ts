// Phase 23 : lire la réponse JSON du modèle SANS perdre d'enfants.
//
// Essai réel (étape 2, cas « profil ») : le modèle écrit une Carte avec TROIS clés "enfants"
// ({"enfants": [ligne avatar…], "enfants": [texte], "enfants": [bouton]}). JSON.parse garde la
// DERNIÈRE clé en double, sans rien dire : l'avatar, le nom, le badge et le texte disparaissaient
// avant même la validation. Ici, des "enfants" en double sont mis BOUT À BOUT, dans l'ordre (la
// seule lecture possible d'une liste d'enfants écrite en morceaux), et chaque fusion est signalée.
// Pour toute autre clé en double, on fait comme JSON.parse (la dernière gagne).

export type LectureJson = { readonly valeur: unknown; readonly fusions: readonly string[] };

/** Comme JSON.parse (même SyntaxError sur un texte invalide), avec la fusion des "enfants". */
export function lireJsonReponse(texte: string): LectureJson {
  const fusions: string[] = [];
  let i = 0;
  const erreur = (quoi: string): never => {
    throw new SyntaxError(`JSON invalide (${quoi}) en position ${i}`);
  };
  const blancs = () => {
    while (i < texte.length && ' \t\n\r'.includes(texte[i] as string)) i++;
  };

  const chaine = (): string => {
    const debut = i;
    i++; // "
    while (i < texte.length && texte[i] !== '"') i += texte[i] === '\\' ? 2 : 1;
    if (i >= texte.length) erreur('chaîne non fermée');
    i++;
    return JSON.parse(texte.slice(debut, i)) as string; // les échappements, exactement comme JSON
  };

  const valeur = (chemin: string): unknown => {
    blancs();
    const c = texte[i];
    if (c === '{') return objet(chemin);
    if (c === '[') return tableau(chemin);
    if (c === '"') return chaine();
    const reste = texte.slice(i);
    const mot = /^(true|false|null)/.exec(reste)?.[0];
    if (mot !== undefined) {
      i += mot.length;
      return mot === 'true' ? true : mot === 'false' ? false : null;
    }
    const nombre = /^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?/.exec(reste)?.[0];
    if (nombre !== undefined) {
      i += nombre.length;
      return Number(nombre);
    }
    return erreur('valeur attendue');
  };

  const tableau = (chemin: string): unknown[] => {
    i++; // [
    const t: unknown[] = [];
    blancs();
    if (texte[i] === ']') {
      i++;
      return t;
    }
    for (;;) {
      t.push(valeur(`${chemin}[${t.length}]`));
      blancs();
      if (texte[i] === ',') i++;
      else if (texte[i] === ']') {
        i++;
        return t;
      } else erreur('« , » ou « ] » attendu');
    }
  };

  const objet = (chemin: string): Record<string, unknown> => {
    i++; // {
    const o: Record<string, unknown> = {};
    blancs();
    if (texte[i] === '}') {
      i++;
      return o;
    }
    for (;;) {
      blancs();
      if (texte[i] !== '"') erreur('nom de clé attendu');
      const cle = chaine();
      blancs();
      if (texte[i] !== ':') erreur('« : » attendu');
      i++;
      const v = valeur(chemin === '' ? cle : `${chemin}.${cle}`);
      const avant = o[cle];
      if (cle === 'enfants' && Object.hasOwn(o, cle) && Array.isArray(avant) && Array.isArray(v)) {
        o[cle] = [...avant, ...v];
        fusions.push(chemin === '' ? cle : `${chemin}.${cle}`);
      } else o[cle] = v;
      blancs();
      if (texte[i] === ',') i++;
      else if (texte[i] === '}') {
        i++;
        return o;
      } else erreur('« , » ou « } » attendu');
    }
  };

  const v = valeur('');
  blancs();
  if (i < texte.length) erreur('texte après la fin');
  return { valeur: v, fusions };
}
