// Re-note des résultats DÉJÀ obtenus avec les vérifications ACTUELLES de eval/cas.json,
// sans rappeler le modèle (les documents rendus sont gardés dans chaque ligne).
//   pnpm eval:renoter eval/resultats/2026-12-03-23h03.jsonl
// Sert quand une vérification était trop étroite : on la corrige, on re-note, et le mémoire
// donne les DEUX notes, avec la raison du changement.
import { readFile } from 'node:fs/promises';
import type { NoeudImbrique } from '@plateforme/format-imbrique';
import { schemaFichierCas, tableauResultats, verifier } from '../src/evaluation';
import type { LigneResultat } from '../src/evaluation';

type Ligne = LigneResultat & { id: number; instruction: string; api: string | null; echecs: string[]; document: { racine: NoeudImbrique } | null };

const chemin = process.argv[2];
if (chemin === undefined) throw new Error('usage : pnpm eval:renoter <fichier.jsonl>');
const cas = new Map(schemaFichierCas.parse(JSON.parse(await readFile(new URL('./cas.json', import.meta.url), 'utf8'))).cas.map((c) => [c.id, c]));
const lignes = (await readFile(chemin, 'utf8'))
  .trim()
  .split('\n')
  .map((l) => JSON.parse(l) as Ligne);

const renotees: Ligne[] = lignes.map((l) => {
  const c = cas.get(l.id);
  if (c === undefined || l.document === null) return l;
  const echecs = verifier(l.document, l.api, c.verifications);
  return { ...l, reussi: l.valide && echecs.length === 0, echecs };
});
for (const [avant, apres] of lignes.map((l, i) => [l, renotees[i] as Ligne] as const)) {
  if (avant.reussi !== apres.reussi) console.log(`cas ${avant.id} [${avant.configuration}] : ${avant.reussi ? 'réussi' : 'échoué'} → ${apres.reussi ? 'réussi' : 'échoué'}  (${avant.instruction})`);
}
console.log(`\nAvant :\n${tableauResultats(lignes)}\nAprès :\n${tableauResultats(renotees)}`);
