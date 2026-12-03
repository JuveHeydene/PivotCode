// Essai RÉEL du manuel (étape 3) : quelques tâches, différentes des exemples du manuel.
// Pour chacune : la réponse est-elle du JSON ? Le document est-il VALIDE pour le noyau ?
//   pnpm essai:manuel                      (les 3 tâches de référence)
//   pnpm essai:manuel "ta demande"         (ta propre demande, sur une application vide)
// Ce n'est pas encore le flux de l'agent (étape 5) : pas de boucle de correction ici.
import { Ollama } from 'ollama';
import { Catalogue, composantsDeBase } from '@plateforme/noyau';
import { depuisImbrique } from '@plateforme/format-imbrique';
import type { DocumentImbrique } from '@plateforme/format-imbrique';
import { lireConfig } from './config';
import { MANUEL } from './manuel';
import { Modele } from './modele';
import { reparer } from './reparer';
import { CATALOGUE_API, construireAdresse, essayerApi } from './api';

const catalogue = new Catalogue(composantsDeBase);
const config = lireConfig();
const modele = new Modele(new Ollama({ host: config.ollama }), config.modele, config.numCtx);

const depart: DocumentImbrique = {
  format: 'pivot-imbrique',
  versionMetamodele: 3,
  racine: {
    composant: 'Application',
    proprietes: { nom: 'Vitrine' },
    enfants: [
      {
        composant: 'Page',
        proprietes: { titre: 'Accueil', chemin: '/' },
        enfants: [
          { composant: 'Titre', proprietes: { contenu: 'Bienvenue au Cameroun', niveau: '1', x: 24, y: 24 } },
          { composant: 'Texte', proprietes: { contenu: 'Population', x: 24, y: 96 } },
        ],
      },
    ],
  },
};

const TACHES = [
  { instruction: 'Mets ce titre en rouge et centré.', selection: 'racine.enfants[0].enfants[0]', extra: '' },
  { instruction: 'Ajoute un champ pour saisir son prénom, et un texte qui dit Bonjour suivi du prénom.', selection: null, extra: '' },
  {
    instruction: 'Affiche la population du Cameroun dans ce texte.',
    selection: 'racine.enfants[0].enfants[1]',
    // Étape 4 : l'API vient du CATALOGUE, et sa forme d'un VRAI appel (plus de forme écrite à la main).
    extra: await (async () => {
      const api = CATALOGUE_API.find((a) => a.id === 'population-pays');
      if (api === undefined) throw new Error('API population-pays absente du catalogue');
      const adresse = construireAdresse(api, { pays: 'CM' });
      const essai = await essayerApi(adresse);
      if (!essai.ok) throw new Error(`API injoignable : ${essai.erreur}`);
      return `API à utiliser : GET ${adresse}\nForme de sa réponse (chemins à recopier dans le champ extraire de la Requete, et nulle part ailleurs) :\n${essai.forme}`;
    })(),
  },
];

// Une demande passée en argument : elle part d'une application VIDE (une page sans rien).
const demande = process.argv.slice(2).join(' ').trim();
const vide: DocumentImbrique = {
  format: 'pivot-imbrique',
  versionMetamodele: 3,
  racine: { composant: 'Application', proprietes: { nom: 'Mon application' }, enfants: [{ composant: 'Page', proprietes: { titre: 'Accueil', chemin: '/' }, enfants: [] }] },
};
const document = demande === '' ? depart : vide;
const taches = demande === '' ? TACHES : [{ instruction: demande, selection: null, extra: '' }];

const message = (t: (typeof TACHES)[number]) =>
  [
    `Instruction : « ${t.instruction} »`,
    `Composant sélectionné : ${t.selection ?? 'aucun'}`,
    ...(t.extra === '' ? [] : [t.extra]),
    `Document actuel : ${JSON.stringify(document)}`,
  ].join('\n');

for (const t of taches) {
  const { texte, mesures } = await modele.discuter({
    messages: [
      { role: 'system', content: MANUEL },
      { role: 'user', content: message(t) },
    ],
    format: 'json',
    temperature: 0.1,
  });
  let bilan: string;
  let reponse: { resume?: unknown; document?: unknown } = {};
  try {
    reponse = JSON.parse(texte) as typeof reponse;
    const { document: repare, reparations } = reparer(reponse.document, catalogue);
    reponse.document = repare;
    const r = depuisImbrique(repare, catalogue);
    const notes = reparations.map((x) => `\n  (réparé : ${x.propriete} « ${x.avant} » → « ${x.apres ?? "(retiré)"} »)`).join('');
    bilan = (r.succes ? 'VALIDE ✅' : `INVALIDE ❌\n  - ${r.erreurs.map((e) => e.message).join('\n  - ')}`) + notes;
  } catch {
    bilan = 'PAS DU JSON ❌';
  }
  console.log(`\n### ${t.instruction}\n${bilan}\nrésumé : ${String(reponse.resume)}`);
  console.log(`document : ${demande === '' ? JSON.stringify(reponse.document) : JSON.stringify(reponse.document, null, 2)}`);
  console.log(
    `jetons ${mesures.jetonsEntree} → ${mesures.jetonsSortie} ; ${mesures.dureeMs} ms (chargement ${mesures.chargementMs}, lecture ${mesures.lectureMs}, écriture ${mesures.ecritureMs}) ; coupée : ${mesures.coupee}`,
  );
}
