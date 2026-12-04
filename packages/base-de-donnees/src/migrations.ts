// Les MIGRATIONS : le schéma de la base, écrit en SQL, une étape numérotée à la fois.
//
// Règles :
//   - une migration appliquée n'est JAMAIS modifiée : on en ajoute une nouvelle. Son empreinte
//     (SHA-256 du SQL) est gardée en base ; si le code ne correspond plus, `migrer` refuse.
//   - tout se fait dans UNE transaction, sous un verrou : deux serveurs qui démarrent ensemble
//     n'appliquent pas deux fois la même migration, et une migration qui échoue ne laisse rien.
import { createHash } from 'node:crypto';
import type { Base } from './base';

export type Migration = { readonly numero: number; readonly nom: string; readonly sql: string };

export const MIGRATIONS: readonly Migration[] = [
  {
    numero: 1,
    nom: 'comptes et applications',
    sql: `
      -- Les comptes. Le courriel est unique sans tenir compte des majuscules (index sur lower()).
      -- Le mot de passe n'est jamais gardé : seulement son empreinte (scrypt, avec un sel).
      CREATE TABLE utilisateurs (
        id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        courriel     text NOT NULL CHECK (length(courriel) BETWEEN 3 AND 254),
        nom          text NOT NULL CHECK (length(nom) BETWEEN 1 AND 100),
        mot_de_passe text NOT NULL,
        role         text NOT NULL DEFAULT 'utilisateur' CHECK (role IN ('administrateur', 'utilisateur')),
        actif        boolean NOT NULL DEFAULT true,
        cree_le      timestamptz NOT NULL DEFAULT now()
      );
      CREATE UNIQUE INDEX utilisateurs_courriel ON utilisateurs (lower(courriel));

      -- Les sessions de connexion. Le navigateur garde un jeton aléatoire dans un cookie ; la base
      -- ne garde que son EMPREINTE (SHA-256) : une fuite de la table ne donne aucune session.
      CREATE TABLE sessions (
        id             text PRIMARY KEY,
        utilisateur_id uuid NOT NULL REFERENCES utilisateurs (id) ON DELETE CASCADE,
        cree_le        timestamptz NOT NULL DEFAULT now(),
        expire_le      timestamptz NOT NULL
      );
      CREATE INDEX sessions_utilisateur ON sessions (utilisateur_id);

      -- Les applications : chacune appartient à UN utilisateur. Le document est le modèle pivot
      -- (format imbriqué), validé par le noyau avant d'être écrit. « version » augmente à chaque
      -- enregistrement : un enregistrement fait sur une version périmée est refusé (deux onglets).
      CREATE TABLE applications (
        id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        utilisateur_id uuid NOT NULL REFERENCES utilisateurs (id) ON DELETE CASCADE,
        nom            text NOT NULL CHECK (length(nom) BETWEEN 1 AND 200),
        document       jsonb NOT NULL,
        version        integer NOT NULL DEFAULT 1,
        cree_le        timestamptz NOT NULL DEFAULT now(),
        modifie_le     timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX applications_utilisateur ON applications (utilisateur_id, modifie_le DESC);
    `,
  },
  {
    numero: 2,
    nom: 'fils de conversation',
    sql: `
      -- Phase 24 bis, étape 4 : à QUI appartient chaque fil de conversation. Le contenu du fil
      -- (messages, document, historique) est gardé par LangGraph lui-même (PostgresSaver, schéma
      -- « langgraph ») sous le même identifiant (thread_id = fils.id).
      CREATE TABLE fils (
        id             text PRIMARY KEY CHECK (id ~ '^[A-Za-z0-9_-]{1,100}$'),
        utilisateur_id uuid NOT NULL REFERENCES utilisateurs (id) ON DELETE CASCADE,
        application_id uuid REFERENCES applications (id) ON DELETE SET NULL,
        titre          text NOT NULL DEFAULT '' CHECK (length(titre) <= 200),
        cree_le        timestamptz NOT NULL DEFAULT now(),
        modifie_le     timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX fils_utilisateur ON fils (utilisateur_id, modifie_le DESC);
    `,
  },
];

const empreinte = (sql: string) => createHash('sha256').update(sql).digest('hex');
/** Un nombre fixe, propre à PivotCode : le verrou consultatif des migrations. */
const VERROU = 2_424_001;

export type BilanMigrations = { readonly appliquees: readonly number[]; readonly dejaLa: readonly number[] };

export async function migrer(base: Base, migrations: readonly Migration[] = MIGRATIONS): Promise<BilanMigrations> {
  const numeros = migrations.map((m) => m.numero);
  if (numeros.some((n, i) => i > 0 && n <= (numeros[i - 1] as number))) throw new Error('migrations : les numéros doivent croître');
  return base.transaction(async (b) => {
    await b.requete('SELECT pg_advisory_xact_lock($1)', [VERROU]);
    await b.executer(`CREATE TABLE IF NOT EXISTS migrations (
      numero      integer PRIMARY KEY,
      nom         text NOT NULL,
      empreinte   text NOT NULL,
      appliquee_le timestamptz NOT NULL DEFAULT now()
    )`);
    const faites = await b.requete<{ numero: number; empreinte: string }>('SELECT numero, empreinte FROM migrations ORDER BY numero');
    const connues = new Map(migrations.map((m) => [m.numero, m]));
    for (const f of faites) {
      const m = connues.get(f.numero);
      if (m === undefined) throw new Error(`migrations : la base contient la migration ${f.numero}, inconnue de ce code (code plus ancien que la base ?)`);
      if (empreinte(m.sql) !== f.empreinte) throw new Error(`migrations : la migration ${f.numero} (« ${m.nom} ») a été modifiée après avoir été appliquée ; ajoutez-en une nouvelle`);
    }
    const dejaLa = faites.map((f) => f.numero);
    const appliquees: number[] = [];
    for (const m of migrations) {
      if (dejaLa.includes(m.numero)) continue;
      await b.executer(m.sql);
      await b.requete('INSERT INTO migrations (numero, nom, empreinte) VALUES ($1, $2, $3)', [m.numero, m.nom, empreinte(m.sql)]);
      appliquees.push(m.numero);
    }
    return { appliquees, dejaLa };
  });
}
