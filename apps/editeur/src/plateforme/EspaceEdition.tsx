// Phase 24 bis : une application du compte, ouverte dans l'éditeur. Le document vient du serveur
// et y retourne (DepotServeur) ; l'éditeur lui-même ne change pas.
import { useEffect, useState } from 'react';
import type { ComponentProps } from 'react';
import { EditeurApplicatif } from '@plateforme/noyau';
import type { Catalogue } from '@plateforme/noyau';
import { GenerateurUuid } from '../adaptateurs/generateur-uuid';
import type { ClientServeur } from '../adaptateurs/client-serveur';
import { DepotServeur } from '../adaptateurs/depot-serveur';
import type { EtatEnregistrement } from '../adaptateurs/depot-serveur';
import { Editeur } from '../Editeur';

type ProprietesEditeur = Omit<ComponentProps<typeof Editeur>, 'service' | 'enTete'>;

type Props = {
  client: ClientServeur;
  catalogue: Catalogue;
  id: string;
  /** Revenir à « Mes applications ». */
  quitter: () => void;
  editeur?: ProprietesEditeur;
  /** Attente avant d'enregistrer (ms) : réglable pour les tests. */
  delaiMs?: number;
};

type Ouverte = { depot: DepotServeur; service: EditeurApplicatif };

const TEXTE_ETAT: Record<EtatEnregistrement['etat'], string> = {
  enregistre: 'Enregistré',
  'en-attente': 'Modifications en attente…',
  envoi: 'Enregistrement…',
  conflit: 'Modifiée ailleurs',
  'session-expiree': 'Session expirée',
  erreur: 'Non enregistré',
};

export function EspaceEdition({ client, catalogue, id, quitter, editeur, delaiMs }: Props) {
  const [ouverte, setOuverte] = useState<Ouverte | null>(null);
  const [erreurs, setErreurs] = useState<readonly string[]>([]);
  const [etat, setEtat] = useState<EtatEnregistrement>({ etat: 'enregistre' });
  const [nom, setNom] = useState('');
  const [chargement, setChargement] = useState(0);

  // Ouvrir (et rouvrir, après « Recharger ») : le document est lu sur le serveur.
  useEffect(() => {
    let annule = false;
    void client.ouvrir(id).then((r) => {
      if (annule) return;
      if (!r.ok) return setErreurs(r.erreurs);
      const depot = new DepotServeur(client, r.valeur, catalogue, delaiMs === undefined ? {} : { delaiMs });
      setNom(r.valeur.nom);
      setOuverte({ depot, service: new EditeurApplicatif(catalogue, new GenerateurUuid(), depot) });
    });
    return () => {
      annule = true;
    };
  }, [client, catalogue, id, chargement, delaiMs]);

  useEffect(() => {
    if (ouverte === null) return;
    const { depot } = ouverte;
    const arreter = depot.surveiller((e) => {
      setEtat(e);
      setNom(depot.nom);
    });
    // Fermer l'onglet avec des modifications pas encore envoyées : le navigateur demande confirmation.
    const avantDeQuitter = (e: BeforeUnloadEvent) => {
      if (depot.nonEnregistre()) e.preventDefault();
    };
    window.addEventListener('beforeunload', avantDeQuitter);
    return () => {
      arreter();
      window.removeEventListener('beforeunload', avantDeQuitter);
    };
  }, [ouverte]);

  async function retour() {
    if (ouverte !== null && !(await ouverte.depot.vider())) {
      if (!window.confirm('Des modifications ne sont pas enregistrées sur le serveur. Quitter quand même ?')) return;
    }
    quitter();
  }

  if (erreurs.length > 0) {
    return (
      <main className="plateforme">
        <section className="contenu">
          <div className="erreurs" role="alert">
            {erreurs.map((m) => (
              <p key={m}>{m}</p>
            ))}
          </div>
          <button type="button" onClick={quitter}>
            ← Mes applications
          </button>
        </section>
      </main>
    );
  }
  if (ouverte === null) return <p className="plateforme aide">Ouverture…</p>;

  const enTete = (
    <div className="entete-application">
      <button type="button" onClick={retour}>
        ← Mes applications
      </button>
      <h1>{nom}</h1>
      <span className={`etat-enregistrement ${etat.etat}`} role="status" title={etat.etat === 'erreur' ? etat.erreurs.join(' ') : undefined}>
        {TEXTE_ETAT[etat.etat]}
      </span>
      {etat.etat === 'conflit' && (
        <span className="conflit" role="alert">
          Cette application a été enregistrée depuis un autre onglet.{' '}
          <button type="button" onClick={() => setChargement((n) => n + 1)}>
            Recharger (perdre mes dernières modifications)
          </button>{' '}
          <button type="button" className="danger" onClick={() => ouverte.depot.ecraser()}>
            Garder les miennes (écraser)
          </button>
        </span>
      )}
      {etat.etat === 'session-expiree' && (
        <span className="conflit" role="alert">
          Votre session a expiré. Reconnectez-vous dans un autre onglet, puis{' '}
          <button type="button" onClick={() => ouverte.depot.reprendre()}>
            Réessayer
          </button>
        </span>
      )}
      {etat.etat === 'erreur' && !etat.reessai && (
        <span className="conflit" role="alert">
          {etat.erreurs.join(' ')}
        </span>
      )}
    </div>
  );
  return <Editeur key={chargement} {...editeur} service={ouverte.service} enTete={enTete} application={id} />;
}
