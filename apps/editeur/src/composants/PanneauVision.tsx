// Phase 23 (étape 3) : « Depuis une image… ». L'auteur choisit une capture, une maquette ou un
// croquis ; le service IA local la reproduit avec les composants du catalogue ; la page obtenue
// est AJOUTÉE au document (une commande `remplacer-document` : un seul Ctrl+Z pour la retirer).
import { useEffect, useRef, useState } from 'react';
import type { Catalogue, DocumentPivot, NoeudId } from '@plateforme/noyau';
import { preparerImageVision } from '../adaptateurs/preparer-image-vision';
import type { Recuperer } from '../outils-assistant';
import { demanderVision, integrerReproduction } from '../outils-vision';
import type { ReponseVision } from '../outils-vision';

type Props = {
  /** Le document À JOUR, lu au moment de la réponse (pas celui du dernier rendu). */
  lireDocument: () => DocumentPivot;
  catalogue: Catalogue;
  recuperer: Recuperer;
  service: string;
  /** Applique le document (une commande) et affiche la page ; renvoie faux si le noyau le refuse. */
  onAppliquer: (document: DocumentPivot, pageId: NoeudId) => boolean;
  /** Préparation de l'image (injectée : les tests n'ont pas de <canvas>). */
  preparer?: typeof preparerImageVision;
};

type Reussite = Extract<ReponseVision, { succes: true }> & { readonly mode: 'ajout' | 'remplacement'; readonly titre: string };

type Etat =
  | { etape: 'repos' }
  | { etape: 'attente'; depuis: number; nom: string }
  | { etape: 'fait'; reussite: Reussite }
  | { etape: 'echec'; erreurs: readonly string[] };

const secondes = (ms: number) => `${Math.round(ms / 1000)} s`;

export function PanneauVision({ lireDocument, catalogue, recuperer, service, onAppliquer, preparer = preparerImageVision }: Props) {
  const [consigne, setConsigne] = useState('');
  const [etat, setEtat] = useState<Etat>({ etape: 'repos' });
  const [maintenant, setMaintenant] = useState(() => Date.now());
  const champFichier = useRef<HTMLInputElement>(null);
  const annulation = useRef<AbortController | null>(null);
  const issue = useRef<HTMLDivElement>(null);

  // La section Assistant a une hauteur limitée et défile : le résultat (ou l'erreur) est amené
  // sous les yeux (vu dans l'essai réel : il restait caché sous le bas de la section).
  useEffect(() => {
    if (etat.etape === 'fait' || etat.etape === 'echec') issue.current?.scrollIntoView?.({ block: 'nearest' });
  }, [etat.etape]);

  useEffect(() => {
    if (etat.etape !== 'attente') return;
    const minuteur = setInterval(() => setMaintenant(Date.now()), 1000);
    return () => clearInterval(minuteur);
  }, [etat.etape]);

  useEffect(() => () => annulation.current?.abort(), []);

  async function envoyer(fichier: File) {
    if (etat.etape === 'attente') return;
    const preparee = await preparer(fichier);
    if ('erreur' in preparee) {
      setEtat({ etape: 'echec', erreurs: [preparee.erreur] });
      return;
    }
    const controleur = new AbortController();
    annulation.current = controleur;
    setMaintenant(Date.now());
    setEtat({ etape: 'attente', depuis: Date.now(), nom: fichier.name });
    const reponse = await demanderVision(preparee.image, consigne, catalogue, recuperer, service, controleur.signal);
    if (annulation.current !== controleur) return;
    annulation.current = null;
    if (!reponse.succes) {
      setEtat({ etape: 'echec', erreurs: reponse.erreurs });
      return;
    }
    // La page est ajoutée au document LE PLUS RÉCENT, lu dans le service à l'instant même :
    // l'auteur a pu travailler pendant l'attente (une à deux minutes), rien n'est écrasé.
    const integration = integrerReproduction(lireDocument(), reponse.document, catalogue);
    if (!integration.succes) {
      setEtat({ etape: 'echec', erreurs: integration.erreurs });
      return;
    }
    if (onAppliquer(integration.document, integration.pageId)) setEtat({ etape: 'fait', reussite: { ...reponse, mode: integration.mode, titre: integration.titre } });
    else setEtat({ etape: 'echec', erreurs: ['Le noyau a refusé le document reproduit (voir les erreurs en haut).'] });
  }

  function annuler() {
    annulation.current?.abort();
    annulation.current = null;
    setEtat({ etape: 'echec', erreurs: ['Demande arrêtée.'] });
  }

  const enAttente = etat.etape === 'attente';
  return (
    <div className="assistant vision">
      <p className="indice">Une capture d’écran, une maquette ou un croquis : l’assistant la reproduit dans une nouvelle page.</p>
      <input
        type="text"
        aria-label="Précision pour l’image"
        placeholder="Précision (facultative) : ex. « c’est une page de connexion »"
        value={consigne}
        disabled={enAttente}
        onChange={(e) => setConsigne(e.target.value)}
      />
      <input
        ref={champFichier}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
        aria-label="Capture à reproduire"
        hidden
        onChange={(e) => {
          const fichier = e.target.files?.[0];
          e.target.value = ''; // choisir deux fois le même fichier relance
          if (fichier !== undefined) void envoyer(fichier);
        }}
      />
      <div className="assistant-actions">
        <button type="button" className="principal" disabled={enAttente} onClick={() => champFichier.current?.click()}>
          Depuis une image…
        </button>
        {enAttente && (
          <>
            <span className="assistant-attente" role="status">
              Reproduction de « {etat.nom} »… {secondes(maintenant - etat.depuis)}
            </span>
            <button type="button" onClick={annuler}>
              Arrêter
            </button>
          </>
        )}
      </div>
      {enAttente && <p className="indice">Compter une à deux minutes. Tu peux continuer à travailler : la page sera ajoutée sans rien écraser.</p>}
      {etat.etape === 'fait' && (
        <div ref={issue} className="assistant-resultat" role="status">
          <p>
            ✅ {etat.reussite.mode === 'ajout' ? `Page « ${etat.reussite.titre} » ajoutée.` : `Page « ${etat.reussite.titre} » créée.`} {etat.reussite.resume}
          </p>
          <p className="indice">
            {etat.reussite.tours} tour{etat.reussite.tours > 1 ? 's' : ''}, {secondes(etat.reussite.dureeMs)}
            {etat.reussite.reparations > 0 ? `, ${etat.reussite.reparations} réparation${etat.reussite.reparations > 1 ? 's' : ''} automatique${etat.reussite.reparations > 1 ? 's' : ''}` : ''}
            {etat.reussite.imagesRemplacees > 0 ? `, ${etat.reussite.imagesRemplacees} image${etat.reussite.imagesRemplacees > 1 ? 's' : ''} à remplacer (une image par défaut est posée)` : ''}. Ctrl+Z pour tout défaire.
          </p>
        </div>
      )}
      {etat.etape === 'echec' && (
        <div ref={issue} className="erreurs" role="alert">
          <ul>
            {etat.erreurs.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
