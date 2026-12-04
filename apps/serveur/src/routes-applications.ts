// Les routes des APPLICATIONS (phase 24 bis, étape 2). Toutes exigent d'être connecté, et ne
// touchent qu'aux applications de l'utilisateur connecté (le module de la base filtre chaque
// requête sur lui).
//
// Le NOYAU est le juge : un document n'est écrit qu'après `depuisImbrique` (structure, catalogue,
// règles R1–R11). Il est ensuite écrit sous sa forme CANONIQUE (`versImbrique` du document lu) :
// la base ne contient que ce que le noyau sait relire.
import type { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';
import { depuisImbrique, versImbrique } from '@plateforme/format-imbrique';
import type { DocumentImbrique } from '@plateforme/format-imbrique';
import { Catalogue, composantsDeBase } from '@plateforme/noyau';
import type { Applications } from '@plateforme/base-de-donnees';
import type { Env } from './outils-http';
import { erreur, lireCorps } from './outils-http';

const schemaCreation = z.object({
  document: z.unknown().optional(),
  /** Le nom, si le document n'en porte pas (racine qui n'est pas une Application nommée). */
  nom: z.string().trim().min(1, 'nom vide').max(200, 'nom trop long (200 caractères au plus)').optional(),
});
const schemaEnregistrement = z.object({
  document: z.unknown().optional(),
  version: z.number().int().min(1, 'version : 1 au moins'),
});

/**
 * Lu par le noyau, puis remis sous forme canonique. Le nom vient de l'Application (racine), s'il y
 * en a un ; sinon null (un document dont la racine est un Conteneur, comme l'exemple de l'éditeur).
 */
export function normaliser(document: unknown, catalogue: Catalogue): { ok: true; document: DocumentImbrique; nom: string | null } | { ok: false; erreurs: string[] } {
  if (document === undefined) return { ok: false, erreurs: ['document : obligatoire'] };
  const lu = depuisImbrique(document, catalogue);
  if (!lu.succes) return { ok: false, erreurs: lu.erreurs.map((e) => e.message) };
  const canonique = versImbrique(lu.document);
  const nom = canonique.racine.proprietes['nom'];
  const nomDocument = canonique.racine.composant === 'Application' && typeof nom === 'string' && nom.trim().length > 0 ? nom.trim().slice(0, 200) : null;
  return { ok: true, document: canonique, nom: nomDocument };
}

export function routesApplications(app: Hono<Env>, applications: Applications, options: { tailleMaxOctets: number }): void {
  const catalogue = new Catalogue(composantsDeBase);

  app.use('/applications/*', async (c, next) => {
    if (c.get('utilisateur') === null) return erreur(c, 401, 'Non connecté.');
    await next();
  });
  // Les images téléversées sont DANS le document (adresses data:) : il peut peser plusieurs Mo.
  app.use(
    '/applications/*',
    bodyLimit({ maxSize: options.tailleMaxOctets, onError: (c) => erreur(c, 413, `Application trop lourde (${Math.round(options.tailleMaxOctets / 1024 / 1024)} Mo au plus).`) }),
  );
  const moi = (c: { get(k: 'utilisateur'): Env['Variables']['utilisateur'] }) => (c.get('utilisateur') as NonNullable<Env['Variables']['utilisateur']>).id;

  app.get('/applications', async (c) => c.json({ succes: true, applications: await applications.lister(moi(c)) }));

  app.post('/applications', async (c) => {
    const lu = await lireCorps(c, schemaCreation);
    if (!lu.ok) return lu.reponse;
    const n = normaliser(lu.valeur.document, catalogue);
    if (!n.ok) return erreur(c, 400, 'Document invalide :', ...n.erreurs);
    const nom = n.nom ?? lu.valeur.nom ?? 'Sans nom';
    return c.json({ succes: true, application: await applications.creer(moi(c), { nom, document: n.document }) }, 201);
  });

  app.get('/applications/:id', async (c) => {
    const a = await applications.lire(moi(c), c.req.param('id'));
    return a === null ? erreur(c, 404, 'Application introuvable.') : c.json({ succes: true, application: a });
  });

  app.put('/applications/:id', async (c) => {
    const lu = await lireCorps(c, schemaEnregistrement);
    if (!lu.ok) return lu.reponse;
    const n = normaliser(lu.valeur.document, catalogue);
    if (!n.ok) return erreur(c, 400, 'Document invalide :', ...n.erreurs);
    const r = await applications.enregistrer(moi(c), c.req.param('id'), { nom: n.nom, document: n.document, version: lu.valeur.version });
    if (r.ok) return c.json({ succes: true, application: r.application });
    if (r.raison === 'introuvable') return erreur(c, 404, 'Application introuvable.');
    return c.json(
      { succes: false, erreurs: ['L’application a été enregistrée ailleurs entre-temps (un autre onglet ?). Rechargez-la avant d’enregistrer.'], versionActuelle: r.versionActuelle },
      409,
    );
  });

  app.delete('/applications/:id', async (c) =>
    (await applications.supprimer(moi(c), c.req.param('id'))) ? c.json({ succes: true }) : erreur(c, 404, 'Application introuvable.'),
  );
}
