// Phase 24, étape 2 : le panneau « Conversation ». L'auteur parle à l'IA en plusieurs messages
// (« fais une page… », « mets le bouton en vert », « annule ») ; chaque réponse qui change
// l'application est REVALIDÉE par le noyau puis appliquée en UNE commande (un Ctrl+Z la défait).
//
// Avec les comptes (phase 24 bis), les fils de l'application ouverte sont listés et se rouvrent :
// ils sont gardés dans PostgreSQL par le service IA. Sans comptes, le fil vit le temps de la page.
import { useEffect, useRef, useState } from 'react';
import type { Catalogue, DocumentPivot } from '@plateforme/noyau';
import type { Recuperer } from '../outils-assistant';
import { envoyerMessage, lireFil, listerFils, supprimerFil } from '../outils-conversation';
import type { MessageFil, ReponseConversation, ResumeFil } from '../outils-conversation';

type Props = {
  document: DocumentPivot;
  catalogue: Catalogue;
  recuperer: Recuperer;
  service: string;
  /** L'application ouverte (plateforme) : ses fils sont listés, un nouveau fil lui est rattaché. */
  application?: string;
  /** Applique le document proposé (une commande) ; renvoie faux si le noyau le refuse. */
  onAppliquer: (document: DocumentPivot) => boolean;
};

type Reussie = Extract<ReponseConversation, { succes: true }>;
type Etat =
  | { etape: 'repos' }
  | { etape: 'attente'; depuis: number }
  /** Le document a changé PENDANT l'attente : on n'écrase pas le travail de l'auteur sans lui demander. */
  | { etape: 'conflit'; reponse: Reussie }
  | { etape: 'echec'; erreurs: readonly string[] };

const secondes = (ms: number) => `${Math.round(ms / 1000)} s`;
const NOMS_OUTILS: Record<string, string> = { modifier_document: 'Modification', annuler_derniere_modification: 'Annulation' };

export function PanneauConversation({ document, catalogue, recuperer, service, application, onAppliquer }: Props) {
  // undefined : liste en chargement ; null : rien à lister (hors plateforme, ou service sans comptes).
  // Hors plateforme, le service IA n'est donc pas appelé au chargement de l'éditeur.
  const [fils, setFils] = useState<ResumeFil[] | null | undefined>(application === undefined ? null : undefined);
  const [fil, setFil] = useState<string | null>(null);
  const [messages, setMessages] = useState<MessageFil[]>([]);
  const [texte, setTexte] = useState('');
  const [etat, setEtat] = useState<Etat>({ etape: 'repos' });
  const [confirmerSuppression, setConfirmerSuppression] = useState(false);
  const [maintenant, setMaintenant] = useState(() => Date.now());
  const annulation = useRef<AbortController | null>(null);
  // Les images derrière leurs jetons, d'un message à l'autre (voir jetonImage).
  const images = useRef(new Map<string, string>());
  // Le document LE PLUS RÉCENT : la réponse arrive des dizaines de secondes plus tard.
  const documentCourant = useRef(document);
  useEffect(() => {
    documentCourant.current = document;
  }, [document]);
  // La liste défile seule jusqu'au dernier message (scrollIntoView ferait aussi défiler le panneau).
  const liste = useRef<HTMLOListElement | null>(null);

  async function rafraichir() {
    if (application === undefined) return;
    const r = await listerFils(recuperer, service, application);
    setFils('fils' in r ? r.fils : null);
  }
  // La liste, une fois par application ouverte. `recuperer` est lu par une référence : l'éditeur
  // en crée un nouveau à chaque rendu, l'effet se relancerait sans fin.
  const recupererCourant = useRef(recuperer);
  useEffect(() => {
    recupererCourant.current = recuperer;
  }, [recuperer]);
  useEffect(() => {
    if (application === undefined) return;
    let actif = true;
    void listerFils(recupererCourant.current, service, application).then((r) => {
      if (actif) setFils('fils' in r ? r.fils : null);
    });
    return () => {
      actif = false;
    };
  }, [service, application]);

  useEffect(() => {
    if (etat.etape !== 'attente') return;
    const minuteur = setInterval(() => setMaintenant(Date.now()), 1000);
    return () => clearInterval(minuteur);
  }, [etat.etape]);
  useEffect(() => () => annulation.current?.abort(), []);
  useEffect(() => {
    const l = liste.current;
    if (l !== null) l.scrollTop = l.scrollHeight;
  }, [messages.length, etat.etape]);

  async function ouvrir(id: string | null) {
    annulation.current?.abort();
    annulation.current = null;
    setConfirmerSuppression(false);
    setFil(id);
    setMessages([]);
    setEtat({ etape: 'repos' });
    if (id === null) return;
    const r = await lireFil(recuperer, service, id);
    if ('messages' in r) setMessages(r.messages);
    else setEtat({ etape: 'echec', erreurs: r.erreurs });
  }

  async function supprimer() {
    if (fil === null) return;
    const r = await supprimerFil(recuperer, service, fil);
    if ('erreurs' in r) {
      setEtat({ etape: 'echec', erreurs: r.erreurs });
      return;
    }
    await ouvrir(null);
    await rafraichir();
  }

  async function envoyer() {
    const message = texte.trim();
    if (message === '' || etat.etape === 'attente') return;
    const envoye = document;
    const controleur = new AbortController();
    annulation.current = controleur;
    setMessages((m) => [...m, { role: 'auteur', texte: message }]);
    setTexte('');
    setMaintenant(Date.now());
    setEtat({ etape: 'attente', depuis: Date.now() });
    const r = await envoyerMessage({ message, fil, ...(application === undefined ? {} : { application }) }, envoye, catalogue, recuperer, service, images.current, controleur.signal);
    if (annulation.current !== controleur) return; // arrêtée, ou un autre fil a été ouvert
    annulation.current = null;
    if (!r.succes) {
      // Le message n'a pas abouti : il retourne dans la zone de saisie, pour le renvoyer tel quel.
      setMessages((m) => m.slice(0, -1));
      setTexte(message);
      setEtat({ etape: 'echec', erreurs: r.erreurs });
      return;
    }
    if (fil === null) {
      setFil(r.fil);
      void rafraichir();
    }
    setMessages((m) => [...m, { role: 'assistant', texte: r.reponse, outils: r.outils }]);
    if (r.document !== null && documentCourant.current !== envoye) {
      setEtat({ etape: 'conflit', reponse: r });
      return;
    }
    appliquer(r);
  }

  function appliquer(r: Reussie) {
    if (r.document === null || onAppliquer(r.document)) setEtat({ etape: 'repos' });
    else setEtat({ etape: 'echec', erreurs: ['Le noyau a refusé le document proposé (voir les erreurs en haut).'] });
  }

  function arreter() {
    annulation.current?.abort();
    annulation.current = null;
    // Le message arrêté retourne dans la zone de saisie (pour le corriger ou le renvoyer).
    const dernier = messages.at(-1);
    if (dernier?.role === 'auteur') setTexte(dernier.texte);
    setMessages((m) => m.slice(0, -1));
    setEtat({ etape: 'echec', erreurs: ['Demande arrêtée.'] });
    // Le service a pu ouvrir le fil avant l'arrêt : la liste le montrera.
    if (fil === null) void rafraichir();
  }

  const enAttente = etat.etape === 'attente';
  return (
    <div className="assistant conversation">
      {fils !== null && (
        <div className="conversation-fils">
          <select aria-label="Conversation" value={fil ?? ''} disabled={enAttente} onChange={(e) => void ouvrir(e.target.value === '' ? null : e.target.value)}>
            <option value="">Nouvelle conversation</option>
            {(fils ?? []).map((f) => (
              <option key={f.id} value={f.id}>
                {f.titre || 'Sans titre'}
              </option>
            ))}
            {fil !== null && fils !== undefined && !fils.some((f) => f.id === fil) && <option value={fil}>{messages[0]?.texte.slice(0, 80) ?? 'Conversation en cours'}</option>}
          </select>
          {fil !== null &&
            (confirmerSuppression ? (
              <>
                <span>Supprimer cette conversation ?</span>
                <button type="button" onClick={() => void supprimer()}>
                  Oui, supprimer
                </button>
                <button type="button" onClick={() => setConfirmerSuppression(false)}>
                  Non
                </button>
              </>
            ) : (
              <button type="button" disabled={enAttente} onClick={() => setConfirmerSuppression(true)}>
                Supprimer
              </button>
            ))}
        </div>
      )}
      {fils === null && fil !== null && (
        <div className="conversation-fils">
          <button type="button" disabled={enAttente} onClick={() => void ouvrir(null)}>
            Nouvelle conversation
          </button>
        </div>
      )}

      {messages.length === 0 && !enAttente ? (
        <p className="indice">Construis ton application en conversation : « Fais une page d’accueil… », puis « Mets le bouton en vert », « Annule ».</p>
      ) : (
        <ol ref={liste} className="conversation-messages" aria-label="Messages de la conversation">
          {messages.map((m, i) => (
            <li key={i} className={`message ${m.role}`}>
              <span className="qui">{m.role === 'auteur' ? 'Toi' : 'Assistant'}</span>
              <p>{m.texte}</p>
              {m.role === 'assistant' && m.outils.length > 0 && (
                <ul className="outils">
                  {m.outils.map((o, j) => (
                    <li key={j} className={o.succes ? 'reussi' : 'rate'}>
                      {o.succes ? '✓' : '✗'} {NOMS_OUTILS[o.outil] ?? o.outil}
                      {o.resume === '' ? '' : ` : ${o.resume}`}
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
          {enAttente && (
            <li className="message assistant attente" role="status">
              L’assistant travaille… {secondes(maintenant - etat.depuis)}
            </li>
          )}
        </ol>
      )}

      <textarea
        aria-label="Message à l’assistant"
        placeholder="Ex. : ajoute un formulaire de contact"
        rows={2}
        value={texte}
        disabled={enAttente}
        onChange={(e) => setTexte(e.target.value)}
        onKeyDown={(e) => {
          // Ctrl+Entrée envoie (Entrée seule va à la ligne).
          if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            void envoyer();
          }
        }}
      />
      <div className="assistant-actions">
        <button type="button" className="principal" disabled={enAttente || texte.trim() === ''} onClick={() => void envoyer()}>
          Envoyer
        </button>
        {enAttente && (
          <button type="button" onClick={arreter}>
            Arrêter
          </button>
        )}
        {!enAttente && messages.some((m) => m.role === 'assistant' && m.outils.some((o) => o.succes)) && <span className="indice">Ctrl+Z défait la dernière réponse appliquée.</span>}
      </div>

      {etat.etape === 'conflit' && (
        <div className="assistant-resultat" role="alert">
          <p>L’application a changé pendant que l’assistant travaillait. Sa réponse remplacerait tes changements.</p>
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
