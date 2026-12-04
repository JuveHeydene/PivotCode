// Phase 24 bis : « Mes applications » — la page où l'on arrive après la connexion.
import { useCallback, useEffect, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import type { ClientServeur, ResumeApplication } from '../adaptateurs/client-serveur';

type Props = {
  client: ClientServeur;
  /** La barre du compte (nom, administration, déconnexion). */
  barre: ReactNode;
  ouvrir: (id: string) => void;
  /** Un document neuf (imbriqué), portant le nom donné. */
  documentNeuf: (nom: string) => unknown;
  /** L'application gardée dans CE navigateur avant les comptes (localStorage), s'il y en a une. */
  documentLocal: unknown;
};

const date = (iso: string) => new Date(iso).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' });

export function MesApplications({ client, barre, ouvrir, documentNeuf, documentLocal }: Props) {
  const [liste, setListe] = useState<readonly ResumeApplication[] | null>(null);
  const [erreurs, setErreurs] = useState<readonly string[]>([]);
  const [nom, setNom] = useState('');
  const [aSupprimer, setASupprimer] = useState<string | null>(null);
  const [importee, setImportee] = useState(false);

  const charger = useCallback(async () => {
    const r = await client.lister();
    if (r.ok) setListe(r.valeur);
    else setErreurs(r.erreurs);
  }, [client]);
  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- chargement initial depuis le serveur
    void charger();
  }, [charger]);

  async function creer(e: FormEvent) {
    e.preventDefault();
    const n = nom.trim();
    if (n.length === 0) return;
    const r = await client.creer(documentNeuf(n), n);
    if (r.ok) ouvrir(r.valeur.id);
    else setErreurs(r.erreurs);
  }

  async function importer() {
    const r = await client.creer(documentLocal, 'Importée de ce navigateur');
    if (!r.ok) return setErreurs(r.erreurs);
    setImportee(true);
    await charger();
  }

  async function supprimer(id: string) {
    setASupprimer(null);
    const r = await client.supprimer(id);
    if (!r.ok) setErreurs(r.erreurs);
    await charger();
  }

  return (
    <main className="plateforme">
      {barre}
      <section className="contenu">
        <h1>Mes applications</h1>
        <form className="creation" onSubmit={creer}>
          <label>
            Nouvelle application
            <input type="text" placeholder="Nom (ex. Boutique Wax Awa)" maxLength={200} value={nom} onChange={(e) => setNom(e.target.value)} />
          </label>
          <button type="submit" className="principal" disabled={nom.trim().length === 0}>
            Créer
          </button>
        </form>
        {documentLocal !== null && !importee && (
          <p className="import-local">
            Une application est enregistrée dans ce navigateur (avant les comptes).{' '}
            <button type="button" onClick={importer}>
              L’importer dans mon compte
            </button>
          </p>
        )}
        {erreurs.length > 0 && (
          <div className="erreurs" role="alert">
            {erreurs.map((m) => (
              <p key={m}>{m}</p>
            ))}
          </div>
        )}
        {liste === null ? (
          <p className="aide">Chargement…</p>
        ) : liste.length === 0 ? (
          <p className="aide">Aucune application pour l’instant : créez la première ci-dessus.</p>
        ) : (
          <ul className="applications" aria-label="Mes applications">
            {liste.map((a) => (
              <li key={a.id}>
                <button type="button" className="ouvrir" onClick={() => ouvrir(a.id)}>
                  <strong>{a.nom}</strong>
                  <span className="aide">modifiée le {date(a.modifieLe)}</span>
                </button>
                {aSupprimer === a.id ? (
                  <span className="confirmation">
                    Supprimer définitivement « {a.nom} » ?{' '}
                    <button type="button" className="danger" onClick={() => supprimer(a.id)}>
                      Oui, supprimer
                    </button>{' '}
                    <button type="button" onClick={() => setASupprimer(null)}>
                      Non
                    </button>
                  </span>
                ) : (
                  <button type="button" aria-label={`Supprimer « ${a.nom} »`} onClick={() => setASupprimer(a.id)}>
                    Supprimer
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
