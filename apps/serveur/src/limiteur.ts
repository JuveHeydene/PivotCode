// Contre l'essai de mots de passe en série : après 5 échecs de connexion en 15 minutes pour un
// même courriel, les tentatives suivantes sont refusées (429) jusqu'à ce que la fenêtre passe.
// Une connexion réussie remet le compteur à zéro.
//
// En mémoire : suffisant pour un seul serveur. Plusieurs serveurs derrière un répartiteur
// devraient partager ce compteur (dans la base, par exemple).

export type Limiteur = {
  /** Millisecondes à attendre avant de pouvoir réessayer, ou 0. */
  attente(cle: string): number;
  echec(cle: string): void;
  reussite(cle: string): void;
};

export function creerLimiteur(options: { max?: number; fenetreMs?: number; maintenant?: () => number } = {}): Limiteur {
  const max = options.max ?? 5;
  const fenetre = options.fenetreMs ?? 15 * 60 * 1000;
  const maintenant = options.maintenant ?? Date.now;
  const echecs = new Map<string, number[]>();
  const recents = (cle: string) => (echecs.get(cle) ?? []).filter((t) => t > maintenant() - fenetre);
  return {
    attente(cle) {
      const r = recents(cle);
      return r.length < max ? 0 : (r[r.length - max] as number) + fenetre - maintenant();
    },
    echec(cle) {
      // La table ne grossit pas sans fin : les entrées périmées sont retirées de temps en temps.
      if (echecs.size > 10_000) for (const k of echecs.keys()) if (recents(k).length === 0) echecs.delete(k);
      echecs.set(cle, [...recents(cle), maintenant()]);
    },
    reussite(cle) {
      echecs.delete(cle);
    },
  };
}
