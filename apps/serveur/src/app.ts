// L'application HTTP du serveur (Hono), séparée du démarrage : les tests l'appellent avec
// `app.request(...)`, sans ouvrir de port.
//
// Sécurité des requêtes :
//   - la session voyage dans un cookie httpOnly (le JavaScript de la page ne peut pas le lire),
//     SameSite=Lax, et Secure en production ;
//   - un POST doit être du JSON : un formulaire d'un autre site ne peut pas en envoyer, et un fetch
//     d'un autre site en JSON doit d'abord passer le contrôle CORS, qui n'accepte que les origines
//     de l'éditeur. PUT, PATCH et DELETE passent TOUJOURS par ce contrôle (le navigateur ne les
//     envoie jamais sans demande préalable) ; PUT et PATCH ont un corps, du JSON lui aussi. Le
//     middleware csrf de Hono s'ajoute par-dessus.
import { Hono } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { cors } from 'hono/cors';
import { csrf } from 'hono/csrf';
import { z } from 'zod';
import { ROLES } from '@plateforme/base-de-donnees';
import type { Applications, Base, Comptes, Utilisateur } from '@plateforme/base-de-donnees';
import type { Config } from './config';
import { creerLimiteur } from './limiteur';
import type { Limiteur } from './limiteur';
import type { Env } from './outils-http';
import { erreur, lireCorps } from './outils-http';
import { routesApplications } from './routes-applications';

export const COOKIE_SESSION = 'pivot_session';

const schemaInscription = z.object({
  courriel: z.string().trim().max(254, 'courriel trop long').pipe(z.email('courriel invalide')),
  nom: z.string().trim().min(1, 'nom vide').max(100, 'nom trop long (100 caractères au plus)'),
  // Pas de « trim » : un espace fait partie du mot de passe. 128 au plus : le hachage a un coût.
  motDePasse: z.string().min(8, 'mot de passe trop court (8 caractères au moins)').max(128, 'mot de passe trop long (128 caractères au plus)'),
});
const schemaConnexion = z.object({
  courriel: z.string().trim().min(1, 'courriel vide').max(254),
  motDePasse: z.string().min(1, 'mot de passe vide').max(128),
});
const schemaModification = z
  .object({ role: z.enum(ROLES).optional(), actif: z.boolean().optional() })
  .strict()
  .refine((m) => m.role !== undefined || m.actif !== undefined, 'rien à modifier (role ou actif)');

export type OptionsApp = { readonly limiteur?: Limiteur };

export function creerApp(config: Config, base: Base, comptes: Comptes, applications: Applications, options: OptionsApp = {}): Hono<Env> {
  const app = new Hono<Env>();
  const limiteur = options.limiteur ?? creerLimiteur();

  // credentials : le navigateur envoie le cookie de session au serveur (autre port que l'éditeur).
  app.use('*', cors({ origin: [...config.origines], credentials: true }));
  app.use('*', csrf({ origin: [...config.origines] }));
  app.use('*', async (c, next) => {
    if (!['GET', 'HEAD', 'OPTIONS', 'DELETE'].includes(c.req.method) && !/^application\/json\b/i.test(c.req.header('content-type') ?? '')) {
      return erreur(c, 415, 'Le corps de la demande doit être du JSON (Content-Type: application/json).');
    }
    const jeton = getCookie(c, COOKIE_SESSION);
    c.set('utilisateur', jeton === undefined ? null : await comptes.lireSession(jeton));
    await next();
  });

  const ouvrirSession = async (c: Parameters<typeof erreur>[0], utilisateur: Utilisateur) => {
    const s = await comptes.ouvrirSession(utilisateur.id);
    setCookie(c, COOKIE_SESSION, s.jeton, {
      httpOnly: true,
      sameSite: 'Lax',
      secure: config.cookieSecurise,
      path: '/',
      expires: s.expireLe,
      maxAge: Math.floor((s.expireLe.getTime() - Date.now()) / 1000),
    });
  };

  app.get('/sante', async (c) => {
    let baseOk = true;
    try {
      await base.requete('SELECT 1');
    } catch {
      baseOk = false;
    }
    return c.json({ ok: true, service: 'serveur', base: baseOk });
  });

  // --- Les comptes ---------------------------------------------------------------------------

  app.post('/comptes/inscription', async (c) => {
    const lu = await lireCorps(c, schemaInscription);
    if (!lu.ok) return lu.reponse;
    const r = await comptes.inscrire(lu.valeur);
    // Dire « déjà pris » révèle qu'un compte existe : c'est le prix d'une inscription sans
    // courriel de confirmation (pas de serveur de courriel à cette étape).
    if (!r.ok) return erreur(c, 409, 'Un compte existe déjà avec ce courriel.');
    await ouvrirSession(c, r.utilisateur);
    return c.json({ succes: true, utilisateur: r.utilisateur }, 201);
  });

  app.post('/comptes/connexion', async (c) => {
    const lu = await lireCorps(c, schemaConnexion);
    if (!lu.ok) return lu.reponse;
    const cle = lu.valeur.courriel.toLowerCase();
    const attente = limiteur.attente(cle);
    if (attente > 0) {
      c.header('Retry-After', String(Math.ceil(attente / 1000)));
      return erreur(c, 429, `Trop de tentatives. Réessayez dans ${Math.ceil(attente / 60_000)} minute(s).`);
    }
    const r = await comptes.verifier(lu.valeur);
    if (!r.ok) {
      if (r.raison === 'identifiants') {
        limiteur.echec(cle);
        return erreur(c, 401, 'Courriel ou mot de passe incorrect.');
      }
      return erreur(c, 403, 'Ce compte est désactivé. Contactez un administrateur.');
    }
    limiteur.reussite(cle);
    await ouvrirSession(c, r.utilisateur);
    return c.json({ succes: true, utilisateur: r.utilisateur });
  });

  app.post('/comptes/deconnexion', async (c) => {
    const jeton = getCookie(c, COOKIE_SESSION);
    if (jeton !== undefined) await comptes.fermerSession(jeton);
    deleteCookie(c, COOKIE_SESSION, { path: '/', secure: config.cookieSecurise });
    return c.json({ succes: true });
  });

  app.get('/comptes/moi', (c) => {
    const u = c.get('utilisateur');
    return u === null ? erreur(c, 401, 'Non connecté.') : c.json({ succes: true, utilisateur: u });
  });

  // --- L'administration (rôle « administrateur ») ---------------------------------------------

  app.use('/admin/*', async (c, next) => {
    const u = c.get('utilisateur');
    if (u === null) return erreur(c, 401, 'Non connecté.');
    if (u.role !== 'administrateur') return erreur(c, 403, 'Réservé aux administrateurs.');
    await next();
  });

  app.get('/admin/utilisateurs', async (c) => c.json({ succes: true, utilisateurs: await comptes.lister() }));

  app.patch('/admin/utilisateurs/:id', async (c) => {
    const lu = await lireCorps(c, schemaModification);
    if (!lu.ok) return lu.reponse;
    const r = await comptes.modifier(c.req.param('id'), lu.valeur);
    if (r.ok) return c.json({ succes: true, utilisateur: r.utilisateur });
    return r.raison === 'introuvable'
      ? erreur(c, 404, 'Compte introuvable.')
      : erreur(c, 409, 'Impossible : ce serait retirer le dernier administrateur actif.');
  });

  // --- Les applications de l'utilisateur connecté ----------------------------------------------
  routesApplications(app, applications, { tailleMaxOctets: config.tailleMaxApplicationMo * 1024 * 1024 });

  return app;
}
