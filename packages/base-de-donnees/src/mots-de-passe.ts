// Les mots de passe : on n'en garde jamais que l'EMPREINTE (scrypt, avec un sel aléatoire).
//
// scrypt est la fonction que l'OWASP recommande quand Argon2id n'est pas disponible (Password
// Storage Cheat Sheet) ; elle est dans Node (`node:crypto`) : aucune dépendance, rien à compiler.
// Réglage retenu : N=2^15, r=8, p=3 — l'une des combinaisons équivalentes de l'OWASP, 32 Mio par
// calcul (au lieu de 128 Mio pour N=2^17, p=1) ; mesuré à environ 300 ms sur la machine de
// développement (phase 24 bis, étape 1).
//
// Format gardé en base : « scrypt$N$r$p$sel$cle » (base64url). Les paramètres voyagent avec
// l'empreinte : on pourra durcir le réglage plus tard sans invalider les comptes existants.
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

export type CoutScrypt = { readonly N: number; readonly r: number; readonly p: number };

export const COUT_RECOMMANDE: CoutScrypt = { N: 2 ** 15, r: 8, p: 3 };
/** Pour les TESTS seulement : rapide, et sans valeur contre une attaque. */
export const COUT_ESSAI: CoutScrypt = { N: 2 ** 4, r: 8, p: 1 };

const LONGUEUR_CLE = 32;

function deriver(motDePasse: string, sel: Buffer, cout: CoutScrypt): Promise<Buffer> {
  // maxmem : Node limite scrypt à 32 Mio par défaut ; 128·N·r = 32 Mio exactement, plus le reste.
  const maxmem = 2 * 128 * cout.N * cout.r + 1024 * 1024;
  return new Promise((ok, ko) => scrypt(motDePasse.normalize('NFC'), sel, LONGUEUR_CLE, { ...cout, maxmem }, (e, cle) => (e ? ko(e) : ok(cle))));
}

export async function hacherMotDePasse(motDePasse: string, cout: CoutScrypt = COUT_RECOMMANDE): Promise<string> {
  const sel = randomBytes(16);
  const cle = await deriver(motDePasse, sel, cout);
  return ['scrypt', cout.N, cout.r, cout.p, sel.toString('base64url'), cle.toString('base64url')].join('$');
}

/** Vrai si le mot de passe correspond. Comparaison en temps constant ; faux pour une empreinte mal formée. */
export async function verifierMotDePasse(motDePasse: string, empreinte: string): Promise<boolean> {
  const [algo, n, r, p, sel, cle] = empreinte.split('$');
  if (algo !== 'scrypt' || sel === undefined || cle === undefined) return false;
  const cout = { N: Number(n), r: Number(r), p: Number(p) };
  if (![cout.N, cout.r, cout.p].every((x) => Number.isInteger(x) && x > 0)) return false;
  const attendue = Buffer.from(cle, 'base64url');
  const obtenue = await deriver(motDePasse, Buffer.from(sel, 'base64url'), cout);
  return attendue.length === obtenue.length && timingSafeEqual(attendue, obtenue);
}
