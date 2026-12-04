// Envoie UNE image au pipeline vision (sans passer par HTTP) et affiche chaque réponse BRUTE
// du modèle, avant réparation et validation : pour comprendre un échec.
//   pnpm eval:rejouer-vision chemin/vers/image.png ["consigne"]
import { readFile } from 'node:fs/promises';
import { Ollama } from 'ollama';
import { Catalogue, composantsDeBase } from '@plateforme/noyau';
import { lireConfig } from '../src/config';
import { lireImage } from '../src/image';
import { Modele } from '../src/modele';
import { executerVision } from '../src/vision';

const [chemin, consigne] = process.argv.slice(2);
if (chemin === undefined) throw new Error('usage : pnpm eval:rejouer-vision <image> ["consigne"]');
const lue = lireImage((await readFile(chemin)).toString('base64'));
if (!lue.succes) throw new Error(lue.erreur);
const config = lireConfig(process.env);
const vrai = new Modele(new Ollama({ host: config.ollama }), config.modele, config.numCtx);
let n = 0;
const modele = {
  nom: vrai.nom,
  discuter: async (appel: Parameters<Modele['discuter']>[0]) => {
    const r = await vrai.discuter(appel);
    console.log(`--- réponse brute du tour ${++n} (${r.mesures.jetonsEntree} jetons lus, ${r.mesures.jetonsSortie} écrits, ${Math.round(r.mesures.dureeMs / 1000)} s) :\n${r.texte}`);
    return r;
  },
} as unknown as Modele;
const r = await executerVision(lue.image, consigne, { modele, catalogue: new Catalogue(composantsDeBase) });
console.log(`=== succès : ${r.succes}, ${r.tours} tour(s), ${Math.round(r.dureeMs / 1000)} s`);
console.log(r.succes ? `résumé : ${r.resume}\nréparations : ${r.reparations.map((x) => `${x.sorte} ${x.propriete}`).join(', ') || 'aucune'}` : r.erreurs.join('\n'));
