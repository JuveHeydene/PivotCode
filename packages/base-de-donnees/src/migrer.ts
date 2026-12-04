// `pnpm migrer` : applique les migrations manquantes à la base (PIVOT_PG_URL, sinon celle du compose.yaml).
import { adresseBase, basePostgres } from './base';
import { migrer } from './migrations';

const adresse = adresseBase();
const base = basePostgres(adresse, { max: 1 });
try {
  const { appliquees, dejaLa } = await migrer(base);
  console.log(`base ${adresse.replace(/:[^:@/]*@/, ':***@')}`);
  console.log(`déjà appliquées : ${dejaLa.length === 0 ? 'aucune' : dejaLa.join(', ')} · appliquées maintenant : ${appliquees.length === 0 ? 'aucune' : appliquees.join(', ')}`);
} finally {
  await base.fermer();
}
