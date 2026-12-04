// Phase 24 bis : la plateforme à plusieurs utilisateurs. Se connecter → « Mes applications » →
// une application dans l'éditeur ; l'administrateur a en plus la page des comptes.
//
// L'adresse garde où l'on est (#/, #/app/<id>, #/admin) : recharger la page, ou revenir le
// lendemain (la session dure 7 jours), ramène au même endroit.
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ComponentProps } from 'react';
import { versImbrique } from '@plateforme/format-imbrique';
import { COMPOSANT_RACINE, migrerDocument, validerDocument } from '@plateforme/noyau';
import type { Catalogue, DocumentPivot } from '@plateforme/noyau';
import type { ClientServeur, Utilisateur } from '../adaptateurs/client-serveur';
import { documentVide, indexerCatalogue } from '../outils-editeur';
import { Administration } from './Administration';
import { Connexion } from './Connexion';
import { EspaceEdition } from './EspaceEdition';
import { MesApplications } from './MesApplications';

type Props = {
  client: ClientServeur;
  catalogue: Catalogue;
  /** Ce que l'éditeur reçoit en plus (service IA, téléchargements…). */
  editeur?: ComponentProps<typeof EspaceEdition>['editeur'];
  /** L'application gardée dans ce navigateur avant les comptes (localStorage), brute. */
  lireDocumentLocal?: () => unknown;
  nouvelId?: () => string;
  delaiMs?: number;
};

type Route = { vue: 'liste' } | { vue: 'application'; id: string } | { vue: 'admin' };

function lireRoute(): Route {
  const h = window.location.hash;
  const app = /^#\/app\/([\w-]+)$/.exec(h);
  if (app) return { vue: 'application', id: app[1] as string };
  if (h === '#/admin') return { vue: 'admin' };
  return { vue: 'liste' };
}
const aller = (hash: string) => {
  window.location.hash = hash;
};

export function Plateforme({ client, catalogue, editeur, lireDocumentLocal = () => null, nouvelId = () => crypto.randomUUID(), delaiMs }: Props) {
  // undefined : on demande encore au serveur qui est connecté.
  const [moi, setMoi] = useState<Utilisateur | null | undefined>(undefined);
  const [route, setRoute] = useState<Route>(lireRoute);

  useEffect(() => {
    void client.moi().then(setMoi);
  }, [client]);
  useEffect(() => {
    const suivre = () => setRoute(lireRoute());
    window.addEventListener('hashchange', suivre);
    return () => window.removeEventListener('hashchange', suivre);
  }, []);

  const documentNeuf = useCallback(
    (nom: string) => {
      const d = documentVide(indexerCatalogue(catalogue.lister()), nouvelId(), nouvelId());
      const racine = d.noeuds[d.racineId];
      const nomme: DocumentPivot = racine?.composant === COMPOSANT_RACINE ? { ...d, noeuds: { ...d.noeuds, [d.racineId]: { ...racine, proprietes: { ...racine.proprietes, nom } } } } : d;
      return versImbrique(nomme);
    },
    [catalogue, nouvelId],
  );

  // L'application d'avant les comptes : proposée à l'import si elle est valide pour le noyau.
  const documentLocal = useMemo(() => {
    const d = migrerDocument(lireDocumentLocal());
    // Valide pour le noyau (règles R1–R11) : c'est alors bien un DocumentPivot.
    return d !== null && d !== undefined && validerDocument(d, catalogue).length === 0 ? versImbrique(d as DocumentPivot) : null;
  }, [lireDocumentLocal, catalogue]);

  async function deconnecter() {
    await client.deconnecter();
    setMoi(null);
    aller('#/');
  }

  if (moi === undefined) return <p className="plateforme aide">Chargement…</p>;
  if (moi === null) return <Connexion client={client} connecte={setMoi} />;

  const barre = (
    <header className="barre-compte">
      <strong>PivotCode</strong>
      <nav>
        <a href="#/" aria-current={route.vue === 'liste' ? 'page' : undefined}>
          Mes applications
        </a>
        {moi.role === 'administrateur' && (
          <a href="#/admin" aria-current={route.vue === 'admin' ? 'page' : undefined}>
            Administration
          </a>
        )}
      </nav>
      <span className="qui">
        {moi.nom} · {moi.role}
      </span>
      <button type="button" onClick={deconnecter}>
        Se déconnecter
      </button>
    </header>
  );

  if (route.vue === 'application') {
    return <EspaceEdition key={route.id} client={client} catalogue={catalogue} id={route.id} quitter={() => aller('#/')} editeur={editeur} {...(delaiMs === undefined ? {} : { delaiMs })} />;
  }
  if (route.vue === 'admin' && moi.role === 'administrateur') return <Administration client={client} barre={barre} moi={moi} />;
  return <MesApplications client={client} barre={barre} ouvrir={(id) => aller(`#/app/${id}`)} documentNeuf={documentNeuf} documentLocal={documentLocal} />;
}
