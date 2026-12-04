// Phase 24 bis : l'espace administrateur — les comptes, leur rôle, leur état.
// (Le serveur vérifie le rôle à chaque requête : cette page n'est qu'une interface.)
import { useCallback, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import type { ClientServeur, Role, Utilisateur } from '../adaptateurs/client-serveur';

type Props = { client: ClientServeur; barre: ReactNode; moi: Utilisateur };

export function Administration({ client, barre, moi }: Props) {
  const [comptes, setComptes] = useState<readonly Utilisateur[] | null>(null);
  const [erreurs, setErreurs] = useState<readonly string[]>([]);

  const charger = useCallback(async () => {
    const r = await client.utilisateurs();
    if (r.ok) setComptes(r.valeur);
    else setErreurs(r.erreurs);
  }, [client]);
  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- chargement initial depuis le serveur
    void charger();
  }, [charger]);

  async function modifier(u: Utilisateur, changement: { role?: Role; actif?: boolean }) {
    setErreurs([]);
    const r = await client.modifierUtilisateur(u.id, changement);
    if (!r.ok) setErreurs(r.erreurs);
    await charger();
  }

  return (
    <main className="plateforme">
      {barre}
      <section className="contenu">
        <h1>Administration — les comptes</h1>
        {erreurs.length > 0 && (
          <div className="erreurs" role="alert">
            {erreurs.map((m) => (
              <p key={m}>{m}</p>
            ))}
          </div>
        )}
        {comptes === null ? (
          <p className="aide">Chargement…</p>
        ) : (
          <table className="comptes">
            <thead>
              <tr>
                <th>Nom</th>
                <th>Courriel</th>
                <th>Rôle</th>
                <th>État</th>
                <th>Créé le</th>
              </tr>
            </thead>
            <tbody>
              {comptes.map((u) => (
                <tr key={u.id} className={u.actif ? '' : 'inactif'}>
                  <td>
                    {u.nom}
                    {u.id === moi.id && <span className="aide"> (vous)</span>}
                  </td>
                  <td>{u.courriel}</td>
                  <td>
                    <select aria-label={`Rôle de ${u.nom}`} value={u.role} onChange={(e) => modifier(u, { role: e.target.value as Role })}>
                      <option value="utilisateur">utilisateur</option>
                      <option value="administrateur">administrateur</option>
                    </select>
                  </td>
                  <td>
                    {u.actif ? 'actif' : 'désactivé'}{' '}
                    <button type="button" className={u.actif ? 'danger' : ''} onClick={() => modifier(u, { actif: !u.actif })}>
                      {u.actif ? 'Désactiver' : 'Réactiver'}
                    </button>
                  </td>
                  <td>{new Date(u.creeLe).toLocaleDateString('fr-FR')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </main>
  );
}
