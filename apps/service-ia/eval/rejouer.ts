// Rejoue UN cas de eval/cas.json en configuration complète et affiche chaque réponse BRUTE du
// modèle (avant réparation et validation) : pour comprendre un échec.
//   pnpm eval:rejouer 12
import { readFile } from 'node:fs/promises';
import { Ollama } from 'ollama';
import { Catalogue, composantsDeBase } from '@plateforme/noyau';
import { executerAgent } from '../src/agent';
import { lireConfig } from '../src/config';
import { schemaFichierCas } from '../src/evaluation';
import { Modele } from '../src/modele';
const config = lireConfig(process.env);
const fichier = schemaFichierCas.parse(JSON.parse(await readFile(new URL('./cas.json', import.meta.url), 'utf8')));
const cas = fichier.cas.find((c) => c.id === Number(process.argv[2]));
if (cas === undefined) throw new Error('usage : pnpm eval:rejouer <numéro du cas>');
const vrai = new Modele(new Ollama({ host: config.ollama }), config.modele, config.numCtx);
const modele = { nom: vrai.nom, discuter: async (a: Parameters<Modele['discuter']>[0]) => { const r = await vrai.discuter(a); console.log('--- réponse brute :\n' + r.texte); return r; } } as unknown as Modele;
const r = await executerAgent({ instruction: cas.instruction, document: fichier.departs[cas.depart], selection: cas.selection }, { modele: modele, catalogue: new Catalogue(composantsDeBase) });
console.log('=== succes', r.succes, r.succes ? '' : r.erreurs);
