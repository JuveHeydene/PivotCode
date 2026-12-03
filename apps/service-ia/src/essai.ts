// Un appel au modèle depuis le terminal, pour essayer et MESURER :
//   pnpm essai "Dis bonjour en une phrase."
//   MODELE=qwen3-vl:8b pnpm essai "…"        (un autre modèle)
import { Ollama } from 'ollama';
import { lireConfig } from './config';
import { Modele } from './modele';

const config = lireConfig();
const modele = new Modele(new Ollama({ host: config.ollama }), config.modele, config.numCtx);
const question = process.argv.slice(2).join(' ') || 'Dis bonjour en une phrase.';

const etat = await modele.etat();
if (!etat.joignable || !etat.disponible) {
  console.error('Modèle indisponible :', etat);
  process.exit(1);
}
const { texte, mesures } = await modele.discuter({ messages: [{ role: 'user', content: question }] });
console.log(texte);
console.table(mesures);
