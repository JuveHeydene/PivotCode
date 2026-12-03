// Vérifie POUR DE VRAI chaque API du catalogue (étape 4) :
// - elle répond, en JSON ;
// - elle autorise le navigateur (CORS), sinon l'application générée ne pourra pas l'appeler ;
// - le chemin d'extraction de l'exemple, évalué par le VRAI évaluateur du noyau, donne le type annoncé.
//   pnpm essai:api                 (tout le catalogue)
//   pnpm essai:api "un besoin"     (les API proposées pour ce besoin, et la forme de la première)
import { analyserExpression, evaluer } from '@plateforme/noyau';
import { CATALOGUE_API, chercherApi, construireAdresse, essayerApi, trouverLieu } from './api';

const typeDe = (v: unknown) => (Array.isArray(v) ? 'liste' : v === null ? 'nul' : typeof v === 'boolean' ? 'booleen' : typeof v === 'string' ? 'texte' : typeof v === 'number' ? 'nombre' : 'objet');

const besoin = process.argv.slice(2).join(' ').trim();
if (besoin !== '') {
  const candidates = chercherApi(besoin);
  console.log(`Besoin : « ${besoin} »\nCandidates : ${candidates.map((a) => a.id).join(', ') || 'aucune'}`);
  const premiere = candidates[0];
  if (premiere !== undefined) {
    const r = await essayerApi(construireAdresse(premiere, premiere.essai.parametres));
    console.log(r.ok ? `\nForme de la réponse de « ${premiere.id} » :\n${r.forme}` : `\nÉchec : ${r.erreur}`);
  }
  process.exit(0);
}

let echecs = 0;
for (const api of CATALOGUE_API) {
  const r = await essayerApi(construireAdresse(api, api.essai.parametres));
  if (!r.ok) {
    echecs++;
    console.log(`❌ ${api.id} : ${r.erreur}`);
    continue;
  }
  const valeur = evaluer(analyserExpression(api.essai.extraire), { reponse: r.json });
  const bonType = typeDe(valeur) === api.essai.type;
  if (!bonType || !r.cors) echecs++;
  console.log(
    `${bonType && r.cors ? '✅' : '❌'} ${api.id.padEnd(22)} ${String(r.dureeMs).padStart(5)} ms  CORS ${r.cors ? 'oui' : 'NON'}  ${api.essai.extraire} = ${JSON.stringify(valeur)?.slice(0, 40)}${bonType ? '' : `  (attendu : ${api.essai.type})`}`,
  );
}
const lieu = await trouverLieu('Yaoundé');
console.log(`\ntrouverLieu("Yaoundé") → ${JSON.stringify(lieu)}`);
console.log(`\n${CATALOGUE_API.length - echecs} / ${CATALOGUE_API.length} API vérifiées.`);
process.exit(echecs === 0 ? 0 : 1);
