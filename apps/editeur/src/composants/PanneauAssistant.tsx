// Phase 22 (étape 6) : le panneau « Assistant ». L'auteur écrit ce qu'il veut en français ;
// le service IA local propose un document complet ; l'éditeur le REVALIDE puis l'applique
// en UNE commande `remplacer-document` (donc un seul Ctrl+Z pour tout défaire).
import { useEffect, useRef, useState } from 'react';
import type { Catalogue, DocumentPivot, NoeudId } from '@plateforme/noyau';
import { demanderAssistant } from '../outils-assistant';
import type { Recuperer, ReponseAssistant } from '../outils-assistant';

type Props = {
  document: DocumentPivot;
  selectionId: NoeudId | null;
  /** Le libellé de l'élément sélectionné (« Titre », « Bouton »…), pour le rappeler à l'auteur. */
  libelleSelection: string | null;
  catalogue: Catalogue;
  recuperer: Recuperer;
  service: string;
  /** Applique le document proposé (une commande) ; renvoie faux si le noyau le refuse. */
  onAppliquer: (document: DocumentPivot, selection: NoeudId | null) => boolean;
};

type Etat =
  | { etape: 'repos' }
  | { etape: 'attente'; depuis: number }
  | { etape: 'fait'; reponse: Extract<ReponseAssistant, { succes: true }> }
  /** Le document a changé PENDANT l'attente : on n'écrase pas le travail de l'auteur sans lui demander. */
  | { etape: 'conflit'; reponse: Extract<ReponseAssistant, { succes: true }> }
  | { etape: 'echec'; erreurs: readonly string[] };

const secondes = (ms: number) => `${Math.round(ms / 1000)} s`;

export function PanneauAssistant({ document, selectionId, libelleSelection, catalogue, recuperer, service, onAppliquer }: Props) {
  const [instruction, setInstruction] = useState('');
  const [etat, setEtat] = useState<Etat>({ etape: 'repos' });
  const [maintenant, setMaintenant] = useState(() => Date.now());
  const annulation = useRef<AbortController | null>(null);
  // Le document LE PLUS RÉCENT : la réponse arrive des dizaines de secondes plus tard.
  const documentCourant = useRef(document);
  useEffect(() => {
    documentCourant.current = document;
  }, [document]);

  // Un chronomètre pendant l'attente : un appel local dure de 10 s à plus d'une minute.
  useEffect(() => {
    if (etat.etape !== 'attente') return;
    const minuteur = setInterval(() => setMaintenant(Date.now()), 1000);
    return () => clearInterval(minuteur);
  }, [etat.etape]);

  // Le panneau disparaît (autre onglet, démontage) : la demande en cours est abandonnée.
  useEffect(() => () => annulation.current?.abort(), []);

  async function envoyer() {
    const texte = instruction.trim();
    if (texte === '' || etat.etape === 'attente') return;
    const envoye = document;
    const controleur = new AbortController();
    annulation.current = controleur;
    setMaintenant(Date.now());
    setEtat({ etape: 'attente', depuis: Date.now() });
    const reponse = await demanderAssistant(texte, envoye, selectionId, catalogue, recuperer, service, controleur.signal);
    if (annulation.current !== controleur) return; // une autre demande a pris la place
    annulation.current = null;
    if (!reponse.succes) {
      setEtat({ etape: 'echec', erreurs: reponse.erreurs });
      return;
    }
    if (documentCourant.current !== envoye) {
      setEtat({ etape: 'conflit', reponse });
      return;
    }
    appliquer(reponse);
  }

  function appliquer(reponse: Extract<ReponseAssistant, { succes: true }>) {
    if (onAppliquer(reponse.document, reponse.selection)) {
      setEtat({ etape: 'fait', reponse });
      setInstruction('');
    } else setEtat({ etape: 'echec', erreurs: ['Le noyau a refusé le document proposé (voir les erreurs en haut).'] });
  }

  function annuler() {
    annulation.current?.abort();
    annulation.current = null;
    setEtat({ etape: 'echec', erreurs: ['Demande arrêtée.'] });
  }

  const enAttente = etat.etape === 'attente';
  return (
    <div className="assistant">
      <p className="indice">
        {libelleSelection === null ? 'Décris ce que tu veux : une page, un formulaire, des données d’une API…' : `La demande portera sur l’élément sélectionné : ${libelleSelection}.`}
      </p>
      <textarea
        aria-label="Demande à l’assistant"
        placeholder="Ex. : mets ce titre en rouge et centré"
        rows={3}
        value={instruction}
        disabled={enAttente}
        onChange={(e) => setInstruction(e.target.value)}
        onKeyDown={(e) => {
          // Ctrl+Entrée envoie (Entrée seule va à la ligne).
          if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            void envoyer();
          }
        }}
      />
      <div className="assistant-actions">
        <button type="button" className="principal" disabled={enAttente || instruction.trim() === ''} onClick={() => void envoyer()}>
          Envoyer
        </button>
        {enAttente && (
          <>
            <span className="assistant-attente" role="status">
              L’assistant travaille… {secondes(maintenant - etat.depuis)}
            </span>
            <button type="button" onClick={annuler}>
              Arrêter
            </button>
          </>
        )}
      </div>
      {etat.etape === 'fait' && (
        <div className="assistant-resultat" role="status">
          <p>✅ {etat.reponse.resume || 'Document modifié.'}</p>
          <p className="indice">
            {etat.reponse.tours} tour{etat.reponse.tours > 1 ? 's' : ''}, {secondes(etat.reponse.dureeMs)}
            {etat.reponse.reparations > 0 ? `, ${etat.reponse.reparations} réparation${etat.reponse.reparations > 1 ? 's' : ''} automatique${etat.reponse.reparations > 1 ? 's' : ''}` : ''}. Ctrl+Z
            pour tout défaire.
          </p>
          {etat.reponse.avertissements.length > 0 && (
            <ul className="assistant-avertissements">
              {etat.reponse.avertissements.map((a) => (
                <li key={a}>⚠ {a}</li>
              ))}
            </ul>
          )}
        </div>
      )}
      {etat.etape === 'conflit' && (
        <div className="assistant-resultat" role="alert">
          <p>Le document a changé pendant que l’assistant travaillait. Sa proposition remplacerait tes changements.</p>
          <p className="indice">Proposition : {etat.reponse.resume}</p>
          <div className="assistant-actions">
            <button type="button" onClick={() => appliquer(etat.reponse)}>
              Appliquer quand même
            </button>
            <button type="button" onClick={() => setEtat({ etape: 'repos' })}>
              Ignorer
            </button>
          </div>
        </div>
      )}
      {etat.etape === 'echec' && (
        <div className="erreurs" role="alert">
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
