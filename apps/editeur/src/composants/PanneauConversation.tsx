// Phase 24, étape 2 : le panneau « Conversation ». L'auteur parle à l'IA en plusieurs messages
// (« fais une page… », « mets le bouton en vert », « annule ») ; chaque réponse qui change
// l'application est REVALIDÉE par le noyau puis appliquée en UNE commande (un Ctrl+Z la défait).
//
// Avec les comptes (phase 24 bis), les fils de l'application ouverte sont listés et se rouvrent :
// ils sont gardés dans PostgreSQL par le service IA. Sans comptes, le fil vit le temps de la page.
//
// Phase 24, étape 3 : l'auteur peut JOINDRE un cahier des charges (PDF, Word, texte, scan). Le
// service le lit et rend son texte, que le panneau MONTRE (ce que l'IA a compris, surtout d'un
// scan) ; il part avec le message suivant et reste dans le fil.
import { useEffect, useRef, useState } from 'react';
import type { Catalogue, DocumentPivot } from '@plateforme/noyau';
import type { Recuperer } from '../outils-assistant';
import { FORMATS_CAHIER, decrireCahier, deposerCahier, envoyerMessage, lireFil, lireProgression, listerFils, supprimerFil } from '../outils-conversation';
import type { CahierLu, MessageFil, Progression, ReponseConversation, ResumeFil } from '../outils-conversation';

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
  /** Le service lit le cahier déposé (un scan : environ une minute par page). */
  | { etape: 'lecture'; nom: string; depuis: number }
  /** Le document a changé PENDANT l'attente : on n'écrase pas le travail de l'auteur sans lui demander. */
  | { etape: 'conflit'; reponse: Reussie }
  | { etape: 'echec'; erreurs: readonly string[] };

const secondes = (ms: number) => `${Math.round(ms / 1000)} s`;
const NOMS_OUTILS: Record<string, string> = {
  modifier_document: 'Modification',
  annuler_derniere_modification: 'Annulation',
  lire_cahier: 'Lecture du cahier',
  chercher_dans_cahier: 'Recherche dans le cahier',
  proposer_plan: 'Plan',
  construire_application: 'Construction',
};
/** Toutes les combien de millisecondes l'éditeur demande où en est une construction. */
export const INTERVALLE_PROGRESSION_MS = 3000;
const duree = (ms: number) => (ms < 60_000 ? secondes(ms) : `${Math.floor(ms / 60_000)} min ${Math.round((ms % 60_000) / 1000)} s`);
/** Le message envoyé avec un cahier quand l'auteur n'a rien écrit. */
const messageParDefaut = (nom: string) => `Lis le cahier des charges « ${nom} » et dis-moi ce qu’il demande.`;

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
  /** Le cahier des charges lu, qui partira avec le prochain message. */
  const [cahier, setCahier] = useState<CahierLu | null>(null);
  /** Phase 24, étape 4 : où en est la construction en cours (null : rien, ou pas encore commencée). */
  const [progression, setProgression] = useState<Progression | null>(null);
  const choixFichier = useRef<HTMLInputElement | null>(null);
  /** Le cahier parti avec le message en cours : il revient si l'auteur arrête la demande. */
  const cahierEnvoye = useRef<CahierLu | null>(null);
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
    if (etat.etape !== 'attente' && etat.etape !== 'lecture') return;
    const minuteur = setInterval(() => setMaintenant(Date.now()), 1000);
    return () => clearInterval(minuteur);
  }, [etat.etape]);
  useEffect(() => () => annulation.current?.abort(), []);
  // Pendant l'attente d'une réponse dans un fil existant : où en est une construction ? (une
  // construction de 4 pages dure 5 à 10 minutes ; l'auteur voit la page en cours).
  useEffect(() => {
    if (etat.etape !== 'attente' || fil === null) return;
    let actif = true;
    const minuteur = setInterval(() => {
      void lireProgression(recupererCourant.current, service, fil).then((p) => {
        if (actif) setProgression(p);
      });
    }, INTERVALLE_PROGRESSION_MS);
    return () => {
      actif = false;
      clearInterval(minuteur);
      setProgression(null);
    };
  }, [etat.etape, fil, service]);
  useEffect(() => {
    const l = liste.current;
    if (l !== null) l.scrollTop = l.scrollHeight;
    // La progression allonge la bulle d'attente : sans ce défilement, « page X sur N » restait coupé
    // en bas de la liste (recette Chrome, phase 24 étape 4).
  }, [messages.length, etat.etape, progression]);

  async function ouvrir(id: string | null) {
    annulation.current?.abort();
    annulation.current = null;
    setConfirmerSuppression(false);
    setFil(id);
    setMessages([]);
    setCahier(null);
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

  async function joindre(fichier: File) {
    const controleur = new AbortController();
    annulation.current = controleur;
    setMaintenant(Date.now());
    setEtat({ etape: 'lecture', nom: fichier.name, depuis: Date.now() });
    const r = await deposerCahier(recuperer, service, { nom: fichier.name, octets: new Uint8Array(await fichier.arrayBuffer()) }, controleur.signal);
    if (annulation.current !== controleur) return;
    annulation.current = null;
    if ('erreurs' in r) {
      setEtat({ etape: 'echec', erreurs: r.erreurs });
      return;
    }
    setCahier(r.cahier);
    setEtat({ etape: 'repos' });
  }

  async function envoyer() {
    const message = texte.trim() || (cahier === null ? '' : messageParDefaut(cahier.nom));
    if (message === '' || etat.etape === 'attente' || etat.etape === 'lecture') return;
    const envoye = document;
    const joint = cahier;
    cahierEnvoye.current = joint;
    const controleur = new AbortController();
    annulation.current = controleur;
    setMessages((m) => [...m, { role: 'auteur', texte: message, ...(joint === null ? {} : { cahier: joint.nom }) }]);
    setTexte('');
    setCahier(null);
    setMaintenant(Date.now());
    setEtat({ etape: 'attente', depuis: Date.now() });
    const r = await envoyerMessage(
      { message, fil, ...(application === undefined ? {} : { application }), ...(joint === null ? {} : { cahier: { nom: joint.nom, texte: joint.texte } }) },
      envoye,
      catalogue,
      recuperer,
      service,
      images.current,
      controleur.signal,
    );
    if (annulation.current !== controleur) return; // arrêtée, ou un autre fil a été ouvert
    annulation.current = null;
    if (!r.succes) {
      setCahier(joint); // le cahier aussi revient, pour renvoyer le message tel quel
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
    if (etat.etape === 'lecture') {
      setEtat({ etape: 'echec', erreurs: ['Lecture du cahier arrêtée.'] });
      return;
    }
    // Le message arrêté retourne dans la zone de saisie (pour le corriger ou le renvoyer), avec son cahier.
    const dernier = messages.at(-1);
    if (dernier?.role === 'auteur') setTexte(dernier.texte);
    setCahier(cahierEnvoye.current);
    setMessages((m) => m.slice(0, -1));
    setEtat({ etape: 'echec', erreurs: ['Demande arrêtée.'] });
    // Le service a pu ouvrir le fil avant l'arrêt : la liste le montrera.
    if (fil === null) void rafraichir();
  }

  const enAttente = etat.etape === 'attente' || etat.etape === 'lecture';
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
        // Avec un cahier joint, l'indice laisse sa place (la saisie doit rester visible).
        cahier === null && <p className="indice">Construis ton application en conversation : « Fais une page d’accueil… », puis « Mets le bouton en vert », « Annule ».</p>
      ) : (
        <ol ref={liste} className="conversation-messages" aria-label="Messages de la conversation">
          {messages.map((m, i) => (
            <li key={i} className={`message ${m.role}`}>
              <span className="qui">{m.role === 'auteur' ? 'Toi' : 'Assistant'}</span>
              <p>{m.texte}</p>
              {m.role === 'auteur' && m.cahier !== undefined && <span className="piece">📎 {m.cahier}</span>}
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
          {etat.etape === 'attente' && (
            <li className="message assistant attente" role="status">
              L’assistant travaille… {duree(maintenant - etat.depuis)}
              {progression !== null && ` — construction : page ${progression.page} sur ${progression.total} (« ${progression.titre} »)`}
            </li>
          )}
        </ol>
      )}

      {etat.etape === 'lecture' && (
        <p className="indice lecture-cahier" role="status">
          Lecture de « {etat.nom} »… {secondes(maintenant - etat.depuis)} (un scan : environ une minute par page)
        </p>
      )}
      {cahier !== null && (
        <div className="piece-jointe" aria-label="Cahier des charges joint">
          <div className="piece-entete">
            <span>
              📎 <strong>{cahier.nom}</strong> — {decrireCahier(cahier)}
            </span>
            <button type="button" aria-label="Retirer le cahier des charges" disabled={enAttente} onClick={() => setCahier(null)}>
              ✕
            </button>
          </div>
          {cahier.avertissements.map((a) => (
            <p key={a} className="avertissement">
              {a}
            </p>
          ))}
          <details>
            <summary>Voir le texte lu</summary>
            <pre>{cahier.texte}</pre>
          </details>
        </div>
      )}

      <textarea
        aria-label="Message à l’assistant"
        placeholder={cahier === null ? 'Ex. : ajoute un formulaire de contact' : messageParDefaut(cahier.nom)}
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
        <button type="button" className="principal" disabled={enAttente || (texte.trim() === '' && cahier === null)} onClick={() => void envoyer()}>
          Envoyer
        </button>
        <button type="button" disabled={enAttente} title="PDF, Word (.docx), texte, ou la photo d’une page" onClick={() => choixFichier.current?.click()}>
          Joindre un cahier des charges
        </button>
        <input
          ref={choixFichier}
          type="file"
          hidden
          aria-label="Fichier du cahier des charges"
          accept={FORMATS_CAHIER}
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = ''; // le même fichier pourra être choisi de nouveau
            if (f !== undefined) void joindre(f);
          }}
        />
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
