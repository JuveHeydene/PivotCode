/** fontSize → font-size : nom de propriété CSS à partir du nom camelCase. */
export function versNomCss(propriete: string): string {
  return propriete.replace(/[A-Z]/g, (majuscule) => `-${majuscule.toLowerCase()}`);
}

/** { fontSize: '1rem', color: 'red' } → "font-size: 1rem; color: red" */
export function styleEnLigne(style: Readonly<Record<string, string>>): string {
  return Object.entries(style)
    .map(([nom, valeur]) => `${versNomCss(nom)}: ${valeur}`)
    .join('; ');
}

/** « Mon Appli ! » → « mon-appli » : nom de paquet npm valide (projets générés). */
export function nomDePaquet(nom: string): string {
  const slug = nom
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '') // retire les accents
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug === '' ? 'application-generee' : slug;
}

/** Échappe & < > " pour du texte ou un attribut HTML. */
export function echapperHtml(texte: string): string {
  return texte.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/**
 * Phase 11 : un nom de composant (et de fichier) par page, à partir de son titre :
 * « Nos services » → « NosServices », « Page 2 » → « Page2 ». Sans accents, en
 * PascalCase, jamais vide ni commençant par un chiffre, jamais « App », sans doublon.
 */
export function nomsDeComposantsPages(titres: readonly string[]): string[] {
  const pris = new Set<string>(['App']);
  return titres.map((titre, i) => {
    const mots = titre
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .split(/[^A-Za-z0-9]+/)
      .filter((m) => m !== '');
    let nom = mots.map((m) => m.charAt(0).toUpperCase() + m.slice(1)).join('');
    if (nom === '' || /^[0-9]/.test(nom)) nom = `Page${nom === '' ? i + 1 : nom}`;
    let unique = nom;
    for (let k = 2; pris.has(unique); k++) unique = `${nom}${k}`;
    pris.add(unique);
    return unique;
  });
}
