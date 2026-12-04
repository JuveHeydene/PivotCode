// Les réglages du serveur, lus une seule fois au démarrage.
import { adresseBase } from '@plateforme/base-de-donnees';

export type Config = {
  /** Port HTTP (4400 ; le service IA est sur 4300, l'éditeur sur 5173). */
  readonly port: number;
  /** Adresse d'écoute : 127.0.0.1 = seulement cet ordinateur. */
  readonly hote: string;
  /** Origines autorisées (CORS, avec cookies) : l'éditeur en `vite dev` et `vite preview`. */
  readonly origines: readonly string[];
  /** L'adresse de PostgreSQL. */
  readonly base: string;
  /** Cookie « Secure » (envoyé seulement en HTTPS) : à mettre à « oui » en production. */
  readonly cookieSecurise: boolean;
  /** Durée d'une session, en jours. */
  readonly dureeSessionJours: number;
  /** Taille maximale d'une application envoyée (images comprises), en Mo. */
  readonly tailleMaxApplicationMo: number;
};

export function lireConfig(env: Readonly<Record<string, string | undefined>> = process.env): Config {
  return {
    port: Number(env['PORT'] ?? 4400),
    hote: env['HOTE'] ?? '127.0.0.1',
    origines: (env['ORIGINES'] ?? 'http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,http://127.0.0.1:4173').split(',').map((o) => o.trim()),
    base: adresseBase(env),
    cookieSecurise: env['COOKIE_SECURISE'] === 'oui',
    dureeSessionJours: Number(env['DUREE_SESSION_JOURS'] ?? 7),
    tailleMaxApplicationMo: Number(env['TAILLE_MAX_APPLICATION_MO'] ?? 20),
  };
}
