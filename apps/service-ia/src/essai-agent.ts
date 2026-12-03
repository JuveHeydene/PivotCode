// Essai RÉEL de bout en bout de POST /agent (étape 5), par HTTP, comme l'éditeur le fera.
//   pnpm start            (dans un autre terminal)
//   pnpm essai:agent                      (les demandes de référence, 1 fois chacune)
//   pnpm essai:agent 3                    (chaque demande 3 fois : le modèle n'est pas déterministe)
//   pnpm essai:agent "ta demande"         (ta demande, sur une application vide)
import type { DocumentImbrique } from '@plateforme/format-imbrique';

const SERVICE = process.env['SERVICE'] ?? 'http://127.0.0.1:4300';

const vide: DocumentImbrique = {
  format: 'pivot-imbrique',
  versionMetamodele: 3,
  racine: { composant: 'Application', proprietes: { nom: 'Mon application' }, enfants: [{ composant: 'Page', proprietes: { titre: 'Accueil', chemin: '/' }, enfants: [] }] },
};
const vitrine: DocumentImbrique = {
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
          { composant: 'Texte', proprietes: { contenu: 'Météo', x: 24, y: 96 } },
          { composant: 'Texte', proprietes: { contenu: 'Population', x: 24, y: 140 } },
        ],
      },
    ],
  },
};

type Cas = { instruction: string; document: DocumentImbrique; selection: string | null };
const REFERENCE: Cas[] = [
  { instruction: 'Mets ce titre en rouge et centré.', document: vitrine, selection: 'racine.enfants[0].enfants[0]' },
  { instruction: 'Affiche la température actuelle de Yaoundé dans ce texte.', document: vitrine, selection: 'racine.enfants[0].enfants[1]' },
  { instruction: 'Affiche la population du Cameroun dans ce texte.', document: vitrine, selection: 'racine.enfants[0].enfants[2]' },
  { instruction: 'Ajoute un tableau des utilisateurs avec leur nom et leur courriel.', document: vide, selection: null },
  {
    instruction: "Je veux une page toute grise avec un formulaire pour obtenir les informations utiles d'un étudiant d'université, avec un bouton Valider de couleur noire.",
    document: vide,
    selection: null,
  },
];

const argument = process.argv.slice(2).join(' ').trim();
const repetitions = /^\d+$/.test(argument) ? Number(argument) : 1;
const cas = argument !== '' && !/^\d+$/.test(argument) ? [{ instruction: argument, document: vide, selection: null }] : REFERENCE;

type Resultat = {
  succes: boolean;
  tours: number;
  dureeMs: number;
  resume?: string;
  erreurs?: string[];
  api?: { id: string } | null;
  reparations?: { sorte: string; propriete: string }[];
  document?: DocumentImbrique;
  avertissements?: string[];
  etapes?: { etape: string; tour?: number; valide?: boolean; erreurs?: string[]; dureeMs?: number; mesures?: Record<string, number> }[];
};

let reussis = 0;
let total = 0;
for (const c of cas) {
  for (let i = 0; i < repetitions; i++) {
    total++;
    const r = (await (await fetch(`${SERVICE}/agent`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(c) })).json()) as Resultat;
    if (r.succes) reussis++;
    const reparations = [...new Set((r.reparations ?? []).map((x) => x.sorte))].join(',');
    console.log(
      `${r.succes ? '✅' : '❌'} ${c.instruction.slice(0, 60).padEnd(60)} tours ${r.tours}  ${(r.dureeMs / 1000).toFixed(1).padStart(5)} s  api ${r.api?.id ?? '-'}  réparations [${reparations}]`,
    );
    if (!r.succes) console.log(`     erreurs : ${(r.erreurs ?? []).slice(0, 3).join(' | ')}`);
    if ((r.avertissements ?? []).length > 0) console.log(`     avertissements : ${(r.avertissements ?? []).join(' | ')}`);
    // Un appel lent : où est passé le temps ? (le découpage de l'étape 2)
    if (r.dureeMs > 40_000) {
      for (const e of r.etapes ?? []) {
        const m = e.mesures;
        console.log(
          `     ${e.etape}${e.tour === undefined ? '' : ` tour ${e.tour}`} : ${m === undefined ? `${e.dureeMs} ms` : `durée ${m['dureeMs']} = chargement ${m['chargementMs']} + lecture ${m['lectureMs']} + écriture ${m['ecritureMs']} + autre ${m['autreMs']} ; horloge ${m['horlogeMs']} ; ${m['jetonsSortie']} jetons à ${m['jetonsParSeconde']}/s`}`,
        );
      }
    }
    else if (cas.length === 1 && repetitions === 1) console.log(`     résumé : ${r.resume}\n     document : ${JSON.stringify(r.document, null, 2)}`);
  }
}
console.log(`\n${reussis} / ${total} réussis.`);
