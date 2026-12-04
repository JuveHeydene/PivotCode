// Re-note un réglage vision DÉJÀ fait, avec le code ACTUEL (lecture JSON, réparations, noyau,
// mesures), SANS rappeler le modèle : la DERNIÈRE réponse brute de chaque essai (celle qui a
// donné le document final) repasse par examinerReponse, exactement comme dans la boucle.
//   pnpm eval:vision-renoter eval/resultats-vision/<date>
// Le mémoire donne les DEUX notes, avec la raison de chaque changement (comme en phase 22).
// Limite : un essai qui avait ÉCHOUÉ n'est re-noté que sur sa dernière réponse ; les tours de
// correction qu'une meilleure lecture aurait évités ne sont pas rejoués.
import { readFile, writeFile } from 'node:fs/promises';
import { depuisImbrique } from '@plateforme/format-imbrique';
import type { DocumentImbrique } from '@plateforme/format-imbrique';
import { Catalogue, composantsDeBase } from '@plateforme/noyau';
import { examinerReponse } from '../../src/agent';
import { mesurer } from '../../src/mesures-vision';
import type { MesuresVision } from '../../src/mesures-vision';
import { completerImages } from '../../src/vision';
import { JEU_DE_TEST } from './jeu-de-test';
import { MISE_AU_POINT } from './mise-au-point';
import { capturer, htmlStatique, ouvrirNavigateur } from './rendu';
import { tableauVision } from './tableau';
import type { LigneVision } from './tableau';

type LigneGardee = LigneVision & { readonly reponsesBrutes: readonly string[]; readonly reparations: readonly string[] };

const dossier = process.argv[2];
if (dossier === undefined) throw new Error('usage : pnpm eval:vision-renoter <dossier de résultats>');
const catalogue = new Catalogue(composantsDeBase);
const lignes = (await readFile(`${dossier}/resultats.jsonl`, 'utf8'))
  .trim()
  .split('\n')
  .map((l) => JSON.parse(l) as LigneGardee);

const navigateur = await ouvrirNavigateur();
const renotees: LigneVision[] = [];
const f = (m: MesuresVision | null) => (m === null ? 'invalide' : `F1 ${m.composants.f1.toFixed(2)}, textes ${m.textes.rappel.toFixed(2)} (inventés ${m.textes.inventes.toFixed(2)})`);
for (const l of lignes) {
  const vrai = [...MISE_AU_POINT, ...JEU_DE_TEST].find((c) => c.id === l.cas);
  // La dernière VRAIE réponse (une génération coupée n'a pas de texte : « <<échec… >> »).
  const derniere = [...l.reponsesBrutes].reverse().find((r) => !r.startsWith('<<'));
  if (vrai === undefined || derniere === undefined) {
    renotees.push(l);
    continue;
  }
  const { verdict, repare, reparations } = examinerReponse(derniere, { catalogue, sansLogique: true });
  let mesures: MesuresVision | null = null;
  if (verdict.succes) {
    const { document } = completerImages(repare as DocumentImbrique);
    mesures = mesurer(vrai.document.racine, document.racine);
    const produit = depuisImbrique(document, catalogue);
    if (produit.succes) await capturer(navigateur, htmlStatique(produit.document), vrai.largeur, `${dossier}/${l.variante}-${l.cas}-renote.png`);
  }
  const apres: LigneVision = { ...l, valide: verdict.succes, mesures };
  renotees.push(apres);
  const avant = f(l.mesures);
  const maintenant = f(mesures);
  if (avant !== maintenant) {
    const nouvelles = reparations.map((r) => `${r.sorte} ${r.propriete}`).filter((r) => !l.reparations.includes(r));
    console.log(`[${l.variante}] ${l.cas} : ${avant} → ${maintenant}${nouvelles.length > 0 ? `  (nouvelles réparations : ${nouvelles.join(', ')})` : ''}`);
  }
}
await navigateur.close();
const texte = `## Avant (notes d'origine)\n\n${tableauVision(lignes)}\n\n## Après re-notation (code actuel)\n\n${tableauVision(renotees)}\n`;
await writeFile(`${dossier}/resume-renote.md`, texte);
console.log(`\n${texte}`);
