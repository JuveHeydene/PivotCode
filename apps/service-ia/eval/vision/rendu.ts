// Phase 23 : rendre un document pivot en IMAGE, pour le comparer à l'image d'origine
// (étape 1 : voir le résultat ; étape 4 : fabriquer les couples image / document vrai).
//
// On ne construit pas une application React par document (plusieurs minutes chacune) : on
// écrit l'arbre web de `rendu-web` en HTML STATIQUE. Ce sont les MÊMES règles de rendu que
// le canevas et les générateurs React / Vue (arbreWebPage, CSS_DE_BASE) ; seule la logique
// (liaisons, « visible si », répétitions) n'est pas exécutée : la vision ne produit pas de logique.
import { mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { chromium } from 'playwright-core';
import type { Browser } from 'playwright-core';
import { depuisImbrique } from '@plateforme/format-imbrique';
import { Catalogue, composantsDeBase, pagesDuDocument } from '@plateforme/noyau';
import type { DocumentPivot } from '@plateforme/noyau';
import { arbreWebPage, BALISES_VIDES, CSS_DE_BASE, echapperHtml, styleEnLigne } from '@plateforme/rendu-web';
import type { ElementWeb, NoeudWeb } from '@plateforme/rendu-web';

const catalogue = new Catalogue(composantsDeBase);

function attributs(e: ElementWeb): string {
  const liste: string[] = [];
  if (Object.keys(e.style).length > 0) liste.push(`style="${echapperHtml(styleEnLigne(e.style))}"`);
  if (e.balise === 'button') liste.push('type="button"');
  if (e.desactive === true) liste.push('disabled');
  for (const [nom, valeur] of Object.entries(e.attributs ?? {})) liste.push(valeur === true ? nom : `${nom}="${echapperHtml(String(valeur))}"`);
  return liste.length === 0 ? '' : ` ${liste.join(' ')}`;
}

/** Le texte d'un élément ; un texte LIÉ montre ses expressions telles quelles ({{ nom }}). */
function texte(e: ElementWeb): string {
  if (e.texteLie !== undefined) return e.texteLie.map((p) => echapperHtml('expression' in p ? `{{ ${p.expression} }}` : p.texte)).join('');
  return e.texte === undefined ? '' : echapperHtml(e.texte);
}

function html(e: ElementWeb, enfants: readonly NoeudWeb[]): string {
  if (BALISES_VIDES.has(e.balise)) return `<${e.balise}${attributs(e)} />`;
  const internes = (e.interne ?? []).map((i) => html(i, []));
  const modele = enfants.map((n) => (e.enveloppe === undefined ? html(n, n.enfants) : `<${e.enveloppe.balise}${attributs({ balise: e.enveloppe.balise, style: e.enveloppe.style })}>${html(n, n.enfants)}</${e.enveloppe.balise}>`));
  return `<${e.balise}${attributs(e)}>${texte(e)}${internes.join('')}${modele.join('')}</${e.balise}>`;
}

/** Le HTML complet de la PREMIÈRE page du document (la vision n'en produit qu'une). */
export function htmlStatique(document: DocumentPivot): string {
  const page = pagesDuDocument(document)[0];
  if (page === undefined) throw new Error('Le document n’a aucune page.');
  const arbre = arbreWebPage(document, catalogue, page.id, { inconnu: 'remplacer' });
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><style>${CSS_DE_BASE}</style></head><body>${html(arbre, arbre.enfants)}</body></html>`;
}

/** Un document imbriqué (la réponse de /vision) → son HTML, après validation par le noyau. */
export function htmlDepuisImbrique(imbrique: unknown): string {
  const r = depuisImbrique(imbrique, catalogue);
  if (!r.succes) throw new Error(`Document invalide : ${r.erreurs.map((e) => e.message).join(' | ')}`);
  return htmlStatique(r.document);
}

const CHROME = process.env['CHROME'] ?? '/usr/bin/google-chrome';

/** Un navigateur réutilisé pour plusieurs captures (le lancer coûte environ 1 s). */
export async function ouvrirNavigateur(): Promise<Browser> {
  return chromium.launch({ executablePath: CHROME, headless: true });
}

/**
 * Capture à la largeur donnée (celle de l'image d'origine), écrite en PNG. La hauteur est celle
 * du CONTENU de la page (le bas de ses enfants), pas celle de la page : une Page a une hauteur
 * minimale (512 px), et une grande marge blanche sous le contenu fausserait la comparaison.
 */
export async function capturer(navigateur: Browser, contenuHtml: string, largeur: number, chemin: string): Promise<{ largeur: number; hauteur: number }> {
  const page = await navigateur.newPage({ viewport: { width: largeur, height: 200 } });
  try {
    await page.setContent(contenuHtml, { waitUntil: 'load' });
    await mkdir(dirname(chemin), { recursive: true });
    // (une chaîne évaluée DANS la page : le service n'a pas les types du DOM)
    const bas = Number(await page.evaluate('Math.max(16, ...[...(document.body.firstElementChild?.children ?? [])].map((e) => e.getBoundingClientRect().bottom))'));
    const hauteur = Math.ceil(bas);
    await page.setViewportSize({ width: largeur, height: Math.max(hauteur, 1) });
    await page.screenshot({ path: chemin, clip: { x: 0, y: 0, width: largeur, height: hauteur } });
    return { largeur, hauteur };
  } finally {
    await page.close();
  }
}
