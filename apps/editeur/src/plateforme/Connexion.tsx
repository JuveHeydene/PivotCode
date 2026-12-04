// Phase 24 bis : se connecter, ou créer son compte.
import { useState } from 'react';
import type { FormEvent } from 'react';
import type { ClientServeur, Utilisateur } from '../adaptateurs/client-serveur';

type Props = { client: ClientServeur; connecte: (utilisateur: Utilisateur) => void };

export function Connexion({ client, connecte }: Props) {
  const [mode, setMode] = useState<'connexion' | 'inscription'>('connexion');
  const [courriel, setCourriel] = useState('');
  const [nom, setNom] = useState('');
  const [motDePasse, setMotDePasse] = useState('');
  const [erreurs, setErreurs] = useState<readonly string[]>([]);
  const [envoi, setEnvoi] = useState(false);
  const inscription = mode === 'inscription';

  async function envoyer(e: FormEvent) {
    e.preventDefault();
    setEnvoi(true);
    setErreurs([]);
    const r = inscription ? await client.inscrire(courriel, nom, motDePasse) : await client.connecter(courriel, motDePasse);
    setEnvoi(false);
    if (r.ok) connecte(r.valeur);
    else setErreurs(r.erreurs);
  }

  function basculer() {
    setMode(inscription ? 'connexion' : 'inscription');
    setErreurs([]);
  }

  return (
    <main className="plateforme connexion">
      <form className="carte" onSubmit={envoyer} aria-labelledby="titre-connexion">
        <h1 id="titre-connexion">{inscription ? 'Créer un compte' : 'Se connecter'}</h1>
        <p className="sous-titre">PivotCode — plateforme low-code</p>
        <label>
          Courriel
          <input type="email" autoComplete="email" required value={courriel} onChange={(e) => setCourriel(e.target.value)} />
        </label>
        {inscription && (
          <label>
            Nom
            <input type="text" autoComplete="name" required maxLength={100} value={nom} onChange={(e) => setNom(e.target.value)} />
          </label>
        )}
        <label>
          Mot de passe
          <input
            type="password"
            autoComplete={inscription ? 'new-password' : 'current-password'}
            required
            minLength={inscription ? 8 : 1}
            maxLength={128}
            value={motDePasse}
            onChange={(e) => setMotDePasse(e.target.value)}
          />
        </label>
        {inscription && <p className="aide">8 caractères au moins.</p>}
        {erreurs.length > 0 && (
          <div className="erreurs" role="alert">
            {erreurs.map((m) => (
              <p key={m}>{m}</p>
            ))}
          </div>
        )}
        <button type="submit" className="principal" disabled={envoi}>
          {envoi ? '…' : inscription ? 'Créer mon compte' : 'Se connecter'}
        </button>
        <button type="button" className="lien" onClick={basculer}>
          {inscription ? 'J’ai déjà un compte : me connecter' : 'Pas encore de compte ? En créer un'}
        </button>
      </form>
    </main>
  );
}
