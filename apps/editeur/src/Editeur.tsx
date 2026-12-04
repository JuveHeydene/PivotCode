// Adaptateur entrant : l'interface graphique. Elle LIT le document (useDocument)
// et ÉCRIT uniquement en envoyant des commandes au service (décision D2).
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import {
  analyserActions,
  Catalogue,
  COMPOSANT_PAGE,
  COMPOSANT_RACINE,
  COMPOSANT_REQUETE,
  COMPOSANT_VARIABLE,
  pageDuNoeud,
  pagesDuDocument,
  requetesDuDocument,
  trouverNoeud,
  valeursInitiales,
  variablesDuDocument,
} from '@plateforme/noyau';
import type { Action, Commande, ErreurModele, NoeudId, ServiceEditeur, ValeurPropriete } from '@plateforme/noyau';
import { appelerRequete, executerActions } from './logique-canevas';
import type { AccesLogique, Notification, Recuperer } from './logique-canevas';
import { nomDeVariableLibre } from './outils-logique';
import { genererProjetReact } from '@plateforme/generateur-react';
import { genererProjetVue } from '@plateforme/generateur-vue';
import { documentDemonstration, documentSite, documentVitrine, DUREE_NOTIFICATION } from '@plateforme/rendu-web';
import { genererSchemaJson } from '@plateforme/schema-json';
import { telechargerFichier, telechargerZip } from './adaptateurs/telechargement';
import { useGlisserDeposer } from './glisser-deposer/use-glisser-deposer';
import { estLibre, GRILLE } from './glisser-deposer/regles-depot';
import type { FichierAExporter, Telecharger, TelechargerFichier } from './adaptateurs/telechargement';
import { useDocument } from './adaptateurs/use-document';
import { Arbre } from './composants/Arbre';
import { BarrePages } from './composants/BarrePages';
import { Canevas } from './composants/Canevas';
import { PanneauProprietes } from './composants/PanneauProprietes';
import { PanneauAssistant } from './composants/PanneauAssistant';
import { PanneauConversation } from './composants/PanneauConversation';
import { PanneauVision } from './composants/PanneauVision';
import type { preparerImageVision as preparerImageVisionNavigateur } from './adaptateurs/preparer-image-vision';
import { SERVICE_IA } from './outils-assistant';
import type { Recuperer as RecupererIa } from './outils-assistant';
import { Separateur } from './composants/Separateur';
import { lireDisposition, ecrireDisposition } from './adaptateurs/disposition';
import type { Disposition } from './adaptateurs/disposition';
import { Palette } from './composants/Palette';
import { VueModelePivot } from './composants/VueModelePivot';
import { preparerImage } from './adaptateurs/preparer-image';
import { cibleAjout, documentExemple, documentVide, indexerCatalogue, nouvellePage } from './outils-editeur';

type Props = {
  service: ServiceEditeur;
  /** Fabrique l'identifiant de la racine d'un document vide (injecté pour les tests). */
  nouvelId?: () => NoeudId;
  /** Adaptateur de téléchargement des projets exportés (injecté pour les tests). */
  telecharger?: Telecharger;
  /** Adaptateur de téléchargement d'un fichier unique : JSON Schema, modèle pivot (injecté pour les tests). */
  telechargerUnFichier?: TelechargerFichier;
  /**
   * Phase 13 : prévient quand le document ne PEUT PLUS être enregistré dans le
   * navigateur (stockage plein, à cause d'images trop nombreuses). Renvoie le désabonnement.
   */
  surveillerStockage?: (ecouteur: (plein: boolean) => void) => () => void;
  /** Phase 21 : le réseau, pour les requêtes de l'aperçu (le fetch du navigateur ; une doublure en test). */
  recuperer?: Recuperer;
  /** Phase 22 : le réseau vers le service IA local (fetch ; une doublure en test). */
  recupererIa?: RecupererIa;
  /** Phase 22 : l'adresse du service IA (VITE_SERVICE_IA, sinon http://127.0.0.1:4300). */
  serviceIa?: string;
  /** Phase 23 : la préparation d'une image pour /vision (un <canvas> ; une doublure en test). */
  preparerImageVision?: typeof preparerImageVisionNavigateur;
  /** Phase 24 bis : ce que la plateforme affiche dans la barre (retour à « Mes applications », état de l'enregistrement). */
  enTete?: ReactNode;
  /** Phase 24, étape 2 : l'application ouverte sur la plateforme (ses fils de conversation). */
  application?: string;
};

/** Les champs où l'on tape du texte (ils ont leur propre Ctrl+Z). */
const CHAMP_DE_FRAPPE = 'textarea, input:not([type="range"], [type="checkbox"], [type="radio"], [type="color"], [type="file"])';

/** Nom du dossier des projets exportés. */
const NOM_EXPORT = 'application-generee';

export function Editeur({
  service,
  nouvelId = () => crypto.randomUUID(),
  telecharger = telechargerZip,
  telechargerUnFichier = telechargerFichier,
  surveillerStockage,
  recuperer = (adresse, options) => fetch(adresse, options),
  recupererIa = (adresse, options) => fetch(adresse, options),
  serviceIa = (import.meta.env['VITE_SERVICE_IA'] as string | undefined) ?? SERVICE_IA,
  preparerImageVision,
  enTete,
  application,
}: Props) {
  // Phase 24, étape 2 : la conversation (par défaut) ou une seule demande (phase 22).
  const [modeAssistant, setModeAssistant] = useState<'conversation' | 'demande'>('conversation');
  const document = useDocument(service);
  const definitions = useMemo(() => service.lireCatalogue(), [service]);
  const index = useMemo(() => indexerCatalogue(definitions), [definitions]);
  // Les règles de rendu lisent les valeurs par défaut dans le catalogue (métamodèle).
  const catalogue = useMemo(() => new Catalogue(definitions), [definitions]);
  const [apercu, setApercuBrut] = useState(false);
  // Phase 18 : l'ÉTAT de l'application pendant l'aperçu (les valeurs des variables) ;
  // en édition, les liaisons montrent les valeurs de départ. Chaque aperçu repart du départ.
  const depart = useMemo(() => valeursInitiales(document), [document]);
  const [etatApercu, setEtatApercu] = useState<Record<string, unknown> | null>(null);
  const [notifications, setNotifications] = useState<readonly Notification[]>([]);
  const suivante = useRef(1);
  // Phase 21 : l'état LE PLUS RÉCENT, lu par les actions (une réponse d'API arrive plus tard,
  // et doit voir l'état de ce moment-là, pas celui du clic).
  const etatCourant = useRef<Record<string, unknown>>(depart);
  function setApercu(actif: boolean) {
    setApercuBrut(actif);
    setEtatApercu(null);
    setNotifications([]);
    etatCourant.current = depart;
  }
  // Un AUTRE document (chargé pendant l'aperçu) : l'état repart de SES valeurs de départ,
  // sinon les actions liraient les variables de l'ancien document (P21-01).
  useEffect(() => {
    etatCourant.current = depart;
    // oxlint-disable-next-line react/set-state-in-effect
    setEtatApercu(null);
  }, [depart]);
  const valeursAffichees = apercu && etatApercu !== null ? etatApercu : depart;
  function definirApercu(variable: string, valeur: unknown) {
    etatCourant.current = { ...etatCourant.current, [variable]: valeur };
    setEtatApercu(etatCourant.current);
  }
  function notifierApercu(message: string) {
    const id = suivante.current++;
    setNotifications((n) => [...n, { id, message }]);
    setTimeout(() => setNotifications((n) => n.filter((x) => x.id !== id)), DUREE_NOTIFICATION);
  }
  const accesApercu: AccesLogique = {
    lire: () => etatCourant.current,
    definir: definirApercu,
    notifier: notifierApercu,
    appeler: async (nom) => {
      const requete = requetesDuDocument(document).get(nom);
      if (requete !== undefined) await appelerRequete(nom, requete.proprietes, accesApercu, recuperer);
    },
  };
  function executerApercu(actions: readonly Action[]) {
    void executerActions(actions, accesApercu);
  }
  const nomsVariables = useMemo(() => [...variablesDuDocument(document).keys()], [document]);
  // Phase 12 : la largeur des panneaux et la hauteur du JSON, réglables et retenues.
  const [disposition, setDisposition] = useState<Disposition>(lireDisposition);
  function changerDisposition(changement: Partial<Disposition>) {
    const nouvelle = { ...disposition, ...changement };
    setDisposition(nouvelle);
    ecrireDisposition(nouvelle);
  }

  // État DE L'ÉDITEUR, pas du modèle : la sélection et les messages ne sont
  // pas dans le document pivot (ils ne font pas partie de l'application conçue).
  const [selectionBrute, setSelection] = useState<NoeudId | null>(null);
  const [erreurs, setErreurs] = useState<readonly ErreurModele[]>([]);
  const [erreurExport, setErreurExport] = useState<string | null>(null);
  // Phase 13 : une image refusée (format, poids) ; le stockage du navigateur plein.
  const [erreurImage, setErreurImage] = useState<string | null>(null);
  const [stockagePlein, setStockagePlein] = useState(false);
  useEffect(() => surveillerStockage?.(setStockagePlein), [surveillerStockage]);
  // Un fichier lâché HORS d'une image ne doit pas faire quitter l'éditeur (le navigateur l'ouvrirait).
  useEffect(() => {
    const retenir = (e: DragEvent) => {
      if (e.dataTransfer?.types.includes('Files')) e.preventDefault();
    };
    window.addEventListener('dragover', retenir);
    window.addEventListener('drop', retenir);
    return () => {
      window.removeEventListener('dragover', retenir);
      window.removeEventListener('drop', retenir);
    };
  }, []);

  // Si le nœud sélectionné a disparu (suppression, annuler, JSON), plus de sélection.
  const selectionId = selectionBrute !== null && trouverNoeud(document, selectionBrute) ? selectionBrute : null;
  const selection = selectionId === null ? undefined : trouverNoeud(document, selectionId);

  // Phase 8 : la PAGE affichée. C'est celle qui contient la sélection (sélectionner
  // un élément d'une autre page dans l'arbre l'affiche), sinon la page choisie dans
  // la barre, sinon la première. Un document sans pages (racine Conteneur…) s'affiche entier.
  const [pageChoisie, setPageChoisie] = useState<NoeudId | null>(null);
  const pages = pagesDuDocument(document);
  const pageDeLaSelection = selectionId === null ? undefined : pageDuNoeud(document, selectionId);
  // (Sélectionner l'Application, pour son thème, garde la page affichée.)
  const pageCourante =
    pages.length === 0
      ? undefined
      : (pageDeLaSelection ?? (pages.some((p) => p.id === pageChoisie) ? (pageChoisie as NoeudId) : pages[0]?.id));

  // Phase 21 : en aperçu, les actions « au chargement » de la page qui s'affiche (une fois par
  // affichage : en entrant en aperçu, puis à chaque changement de page).
  useEffect(() => {
    if (!apercu || pageCourante === undefined) return;
    const source = trouverNoeud(document, pageCourante)?.proprietes['auChargement'];
    if (typeof source !== 'string' || source.trim() === '') return;
    try {
      executerApercu(analyserActions(source));
    } catch {
      // une action incorrecte est refusée par le noyau (R11) : elle ne peut pas arriver ici
    }
    // Seulement quand la page affichée ou le mode changent (pas à chaque frappe dans le modèle).
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [apercu, pageCourante]);

  /** Phase 21 : une nouvelle requête (API) de l'application, sélectionnée pour la régler. */
  function ajouterRequete() {
    const pris = [...requetesDuDocument(document).keys()];
    let i = 1;
    while (pris.includes(`requete${i}`)) i++;
    const r = executer({ type: 'ajouter-noeud', parentId: document.racineId, composant: COMPOSANT_REQUETE, proprietes: { nom: `requete${i}` } });
    const ajout = r.succes ? r.evenements.find((e) => e.type === 'noeud-ajoute') : undefined;
    if (ajout !== undefined) setSelection(ajout.id);
  }

  function choisirPage(id: NoeudId) {
    setPageChoisie(id);
    setSelection(id); // le panneau montre la page : titre, chemin, suppression
  }

  /** Phase 18 : une nouvelle variable de l'application (sélectionnée : on lui donne un nom, un type, une valeur). */
  function ajouterVariable() {
    const r = executer({ type: 'ajouter-noeud', parentId: document.racineId, composant: COMPOSANT_VARIABLE, proprietes: { nom: nomDeVariableLibre(nomsVariables) } });
    const ajout = r.succes ? r.evenements.find((e) => e.type === 'noeud-ajoute') : undefined;
    if (ajout !== undefined) setSelection(ajout.id);
  }

  function ajouterPage() {
    const r = executer({ type: 'ajouter-noeud', parentId: document.racineId, composant: COMPOSANT_PAGE, proprietes: nouvellePage(document) });
    const ajout = r.succes ? r.evenements.find((e) => e.type === 'noeud-ajoute') : undefined;
    if (ajout !== undefined) choisirPage(ajout.id);
  }

  // En aperçu, un bouton ou un lien vers une page affiche cette page.
  function naviguer(chemin: string) {
    const page = pages.find((p) => p.proprietes['chemin'] === chemin);
    if (page === undefined) return;
    setPageChoisie(page.id);
    setSelection(null);
  }

  /** Les nœuds qu'une référence peut viser (les pages, avec leur titre et leur chemin). */
  function cibles(composant: string) {
    return Object.values(document.noeuds)
      .filter((n) => n.composant === composant)
      .map((n) => ({ id: n.id, libelle: `${String(n.proprietes['titre'] ?? n.id)} (${String(n.proprietes['chemin'] ?? '')})` }));
  }

  function executer(commande: Commande) {
    const resultat = service.executer(commande);
    setErreurs(resultat.succes ? [] : resultat.erreurs);
    return resultat;
  }

  /** Phase 13 : un fichier lâché sur une image du canevas devient sa source (propriété « image » du catalogue). */
  async function deposerImage(id: NoeudId, fichier: File) {
    const noeud = trouverNoeud(document, id);
    const propriete = noeud && index.get(noeud.composant)?.proprietes.find((p) => p.type === 'texte' && p.presentation === 'image');
    if (propriete === undefined) return;
    const resultat = await preparerImage(fichier);
    if ('erreur' in resultat) {
      setErreurImage(resultat.erreur);
      return;
    }
    setErreurImage(null);
    if (executer({ type: 'modifier-propriete', id, nom: propriete.nom, valeur: resultat.adresse }).succes) setSelection(id);
  }

  // Grille magnétique de la zone libre : un réglage de l'ÉDITEUR, pas du modèle (D97).
  const [grille, setGrille] = useState(false);
  const glisser = useGlisserDeposer(document, index, executer, setSelection, grille);

  // Monter / descendre : la même commande deplacer-noeud, dans le même parent.
  const parentSelection = selection?.parentId ? trouverNoeud(document, selection.parentId) : undefined;
  const rangSelection = selection && parentSelection ? parentSelection.enfants.indexOf(selection.id) : -1;
  function deplacerDe(decalage: number) {
    if (selection === undefined || parentSelection === undefined) return;
    executer({ type: 'deplacer-noeud', id: selection.id, nouveauParentId: parentSelection.id, position: rangSelection + decalage });
  }

  // Ajout par un clic dans la palette. Une variante (« Ligne ») apporte ses valeurs
  // de départ ; dans une zone libre, la cible ajoute une position en cascade.
  function ajouter(composant: string, depart: Readonly<Record<string, ValeurPropriete>> = {}) {
    const { proprietes: placement, ...cible } = cibleAjout(document, selectionId, index, { composant, ...(pageCourante === undefined ? {} : { racine: pageCourante }) });
    const proprietes = { ...depart, ...placement };
    const resultat = executer({ type: 'ajouter-noeud', composant, ...cible, ...(Object.keys(proprietes).length > 0 ? { proprietes } : {}) });
    if (resultat.succes) {
      const ajout = resultat.evenements.find((e) => e.type === 'noeud-ajoute');
      if (ajout !== undefined) setSelection(ajout.id);
    }
  }

  // Les générateurs sont des fonctions pures : document → fichiers. Le téléchargement
  // est un détail du navigateur, délégué à l'adaptateur `telecharger`.
  function exporter(cible: 'react' | 'vue') {
    let fichiers: FichierAExporter[];
    try {
      fichiers =
        cible === 'react'
          ? genererProjetReact(document, catalogue, { nom: 'Application générée' })
          : genererProjetVue(document, catalogue, { nom: 'Application générée' });
    } catch (e) {
      setErreurExport(e instanceof Error ? e.message : String(e));
      return;
    }
    setErreurExport(null);
    telecharger(`${NOM_EXPORT}-${cible}`, fichiers);
  }

  function annuler() {
    setErreurs([]);
    service.annuler();
  }

  function retablir() {
    setErreurs([]);
    service.retablir();
  }

  // Phase 5 : les flèches déplacent l'élément sélectionné dans une zone libre.
  // C'est l'alternative au glisser-déposer (comme D61). Phase 6 (D98) : 1 px,
  // ou un pas de grille (8 px) avec Maj, comme dans les outils de dessin.
  const selectionLibre = selection !== undefined && parentSelection !== undefined && estLibre(index, parentSelection.composant) ? selection : undefined;
  useEffect(() => {
    if (selectionLibre === undefined) return;
    const noeud = selectionLibre;
    function surFleche(e: KeyboardEvent) {
      const cible = e.target as HTMLElement | null;
      if (cible?.closest('input, textarea, select') || e.ctrlKey || e.metaKey || e.altKey) return;
      const pas = e.shiftKey ? GRILLE : 1;
      const lire = (nom: string) => (typeof noeud.proprietes[nom] === 'number' ? (noeud.proprietes[nom] as number) : 0);
      const mouvements: Record<string, [string, number]> = {
        ArrowLeft: ['x', -pas],
        ArrowRight: ['x', pas],
        ArrowUp: ['y', -pas],
        ArrowDown: ['y', pas],
      };
      const mouvement = mouvements[e.key];
      if (mouvement === undefined) return;
      e.preventDefault();
      const [nom, delta] = mouvement;
      executer({ type: 'modifier-propriete', id: noeud.id, nom, valeur: Math.max(0, lire(nom) + delta) });
    }
    window.addEventListener('keydown', surFleche);
    return () => window.removeEventListener('keydown', surFleche);
  });

  // Raccourcis Ctrl+Z / Ctrl+Y (ou Ctrl+Maj+Z), sauf dans un champ où l'on TAPE du texte,
  // où ils gardent leur sens habituel (annuler la frappe). Phase 13 : un curseur, une case,
  // un sélecteur de couleur n'ont pas d'« annuler » à eux : le raccourci y annule la commande.
  useEffect(() => {
    function surTouche(e: KeyboardEvent) {
      const cible = e.target as HTMLElement | null;
      if (cible?.closest(CHAMP_DE_FRAPPE) || !(e.ctrlKey || e.metaKey)) return;
      const touche = e.key.toLowerCase();
      if (touche === 'z' && !e.shiftKey) {
        e.preventDefault();
        service.annuler();
      } else if (touche === 'y' || (touche === 'z' && e.shiftKey)) {
        e.preventDefault();
        service.retablir();
      }
    }
    window.addEventListener('keydown', surTouche);
    return () => window.removeEventListener('keydown', surTouche);
  }, [service]);

  return (
    <div className="editeur" style={{ gridTemplateColumns: `${disposition.gauche}px minmax(0, 1fr) ${disposition.droite}px` }}>
      <header className="barre">
        {enTete ?? <h1>Plateforme low-code — éditeur</h1>}
        <div className="barre-actions">
          <button type="button" onClick={annuler} disabled={!service.peutAnnuler()} title="Ctrl+Z">
            ↶ Annuler
          </button>
          <button type="button" onClick={retablir} disabled={!service.peutRetablir()} title="Ctrl+Y">
            ↷ Rétablir
          </button>
          <button type="button" onClick={() => executer({ type: 'remplacer-document', document: documentExemple })}>
            Charger l’exemple
          </button>
          <button type="button" onClick={() => executer({ type: 'remplacer-document', document: documentVide(index, nouvelId(), nouvelId()) })}>
            Nouveau document
          </button>
          <button type="button" onClick={() => executer({ type: 'remplacer-document', document: documentDemonstration })}>
            Charger la démo
          </button>
          <button
            type="button"
            title="Une page qui utilise les 23 composants"
            onClick={() => executer({ type: 'remplacer-document', document: documentVitrine })}
          >
            Charger la vitrine
          </button>
          <button
            type="button"
            title="Une application de trois pages reliées par des boutons et des liens"
            onClick={() => executer({ type: 'remplacer-document', document: documentSite })}
          >
            Charger le site
          </button>
          <span className="separateur" aria-hidden="true" />
          <button type="button" className="principal" onClick={() => exporter('react')}>
            ⤓ Exporter React
          </button>
          <button type="button" className="principal" onClick={() => exporter('vue')}>
            ⤓ Exporter Vue
          </button>
          <button
            type="button"
            title="Le métamodèle au format standard JSON Schema, produit à partir du catalogue"
            onClick={() =>
              telechargerUnFichier(
                'document-pivot.v1.schema.json',
                `${JSON.stringify(genererSchemaJson(catalogue), null, 2)}\n`,
                'application/schema+json',
              )
            }
          >
            ⤓ JSON Schema
          </button>
        </div>
      </header>

      {(erreurExport !== null || erreurs.length > 0 || erreurImage !== null || stockagePlein) && (
        <div className="messages">
          {stockagePlein && (
            <div className="erreurs" role="alert">
              <p>
                <code>STOCKAGE_PLEIN</code> Le document est trop lourd pour être enregistré dans ce navigateur (trop d’images ?). Il reste ouvert : téléchargez le
                modèle pivot (⤓ du panneau JSON) ou exportez l’application avant de fermer la page.
              </p>
            </div>
          )}
          {erreurImage !== null && (
            <div className="erreurs" role="alert">
              <p>
                <code>IMAGE_REFUSEE</code> {erreurImage}
              </p>
            </div>
          )}
          {erreurExport !== null && (
            <div className="erreurs" role="alert">
              <p>
                <code>EXPORT_IMPOSSIBLE</code> {erreurExport}
              </p>
            </div>
          )}
          {erreurs.length > 0 && (
            <div className="erreurs" role="alert">
              {erreurs.map((e, i) => (
                <p key={i}>
                  <code>{e.code}</code> {e.message}
                </p>
              ))}
            </div>
          )}
        </div>
      )}

      <aside className="colonne gauche">
        <Separateur orientation="vertical" valeur={disposition.gauche} min={160} max={560} sens={1} libelle="Largeur de la palette et de l’arbre" onChanger={(gauche) => changerDisposition({ gauche })} />
        <section>
          <h2>Palette</h2>
          <Palette definitions={definitions} onAjouter={ajouter} glisser={glisser} />
        </section>
        <section>
          <h2>Arbre</h2>
          <Arbre document={document} index={index} selectionId={selectionId} onSelectionner={setSelection} glisser={glisser} />
        </section>
      </aside>

      <main className="colonne centre">
        <div className="entete-canevas">
          <h2>Canevas</h2>
          {!apercu && (
            <button
              type="button"
              className="bouton-grille"
              aria-pressed={grille}
              title="Zone libre : aligner les éléments sur une grille de 8 px (Alt inverse le réglage pendant un glissement)"
              onClick={() => setGrille(!grille)}
            >
              ⌗ Grille 8 px
            </button>
          )}
          <button type="button" aria-pressed={apercu} onClick={() => setApercu(!apercu)}>
            {apercu ? '✎ Revenir à l’édition' : '👁 Aperçu'}
          </button>
        </div>
        {pages.length > 0 && (
          <BarrePages
            pages={pages}
            pageCourante={pageCourante}
            onChoisir={choisirPage}
            onAjouter={ajouterPage}
            onTheme={() => setSelection(document.racineId)}
            onAjouterVariable={trouverNoeud(document, document.racineId)?.composant === COMPOSANT_RACINE ? ajouterVariable : undefined}
            onAjouterRequete={trouverNoeud(document, document.racineId)?.composant === COMPOSANT_RACINE ? ajouterRequete : undefined}
          />
        )}
        <Canevas
          document={document}
          catalogue={catalogue}
          selectionId={selectionId}
          onSelectionner={setSelection}
          apercu={apercu}
          glisser={apercu ? undefined : glisser}
          grille={grille}
          onRedimensionner={(id, valeurs) => executer({ type: 'modifier-proprietes', id, valeurs })}
          pageId={pageCourante}
          onNaviguer={naviguer}
          logique={
            apercu
              ? { valeurs: valeursAffichees, executer: executerApercu, definir: definirApercu }
              : { valeurs: valeursAffichees }
          }
          notifications={notifications}
          onDeposerImage={(id, fichier) => void deposerImage(id, fichier)}
        />
      </main>

      <aside className="colonne droite">
        <Separateur orientation="vertical" valeur={disposition.droite} min={260} max={760} sens={-1} libelle="Largeur du panneau des propriétés" onChanger={(droite) => changerDisposition({ droite })} />
        <section className="section-assistant">
          <h2>Assistant (IA locale)</h2>
          <div className="onglets-assistant" role="tablist" aria-label="Façon de parler à l’assistant">
            {(
              [
                ['conversation', 'Conversation'],
                ['demande', 'Une seule demande'],
              ] as const
            ).map(([mode, libelle]) => (
              <button key={mode} type="button" role="tab" id={`onglet-${mode}`} aria-selected={modeAssistant === mode} aria-controls={`panneau-${mode}`} onClick={() => setModeAssistant(mode)}>
                {libelle}
              </button>
            ))}
          </div>
          {/* Les deux restent montés : changer d'onglet ne perd ni la conversation ni une demande en cours. */}
          <div id="panneau-conversation" role="tabpanel" aria-labelledby="onglet-conversation" className="panneau-conversation" hidden={modeAssistant !== 'conversation'}>
            <PanneauConversation
              document={document}
              catalogue={catalogue}
              recuperer={recupererIa}
              service={serviceIa}
              {...(application === undefined ? {} : { application })}
              onAppliquer={(nouveau) => executer({ type: 'remplacer-document', document: nouveau }).succes}
            />
          </div>
          <div id="panneau-demande" role="tabpanel" aria-labelledby="onglet-demande" className="panneau-demande" hidden={modeAssistant !== 'demande'}>
          <PanneauAssistant
            document={document}
            selectionId={selectionId}
            libelleSelection={selection === undefined ? null : (index.get(selection.composant)?.libelle ?? selection.composant)}
            catalogue={catalogue}
            recuperer={recupererIa}
            service={serviceIa}
            onAppliquer={(nouveau, nouvelleSelection) => {
              const resultat = executer({ type: 'remplacer-document', document: nouveau });
              if (resultat.succes) setSelection(nouvelleSelection);
              return resultat.succes;
            }}
          />
          </div>
          <PanneauVision
            lireDocument={() => service.lireDocument()}
            catalogue={catalogue}
            recuperer={recupererIa}
            service={serviceIa}
            {...(preparerImageVision === undefined ? {} : { preparer: preparerImageVision })}
            onAppliquer={(nouveau, pageId) => {
              const resultat = executer({ type: 'remplacer-document', document: nouveau });
              if (resultat.succes) choisirPage(pageId);
              return resultat.succes;
            }}
          />
        </section>
        <section className="section-proprietes">
          <h2>Propriétés</h2>
          {selection === undefined ? (
            <p className="indice">Sélectionne un élément dans le canevas ou dans l’arbre.</p>
          ) : (
            <PanneauProprietes
              noeud={selection}
              definition={index.get(selection.composant)}
              attachees={
                parentSelection === undefined
                  ? undefined
                  : { parent: index.get(parentSelection.composant)?.libelle ?? parentSelection.composant, proprietes: catalogue.proprietesAttachees(parentSelection.composant) }
              }
              estRacine={selection.id === document.racineId}
              supprimable={!(selection.composant === COMPOSANT_PAGE && pages.length <= 1)}
              cibles={cibles}
              variables={nomsVariables}
              requetes={[...requetesDuDocument(document).keys()]}
              onModifier={(nom, valeur) => executer({ type: 'modifier-propriete', id: selection.id, nom, valeur })}
              onModifierPlusieurs={(valeurs) => executer({ type: 'modifier-proprietes', id: selection.id, valeurs })}
              onSupprimer={() => executer({ type: 'supprimer-noeud', id: selection.id })}
              onMonter={rangSelection > 0 ? () => deplacerDe(-1) : undefined}
              onDescendre={parentSelection && rangSelection < parentSelection.enfants.length - 1 ? () => deplacerDe(1) : undefined}
            />
          )}
        </section>
        <Separateur orientation="horizontal" valeur={disposition.json} min={120} max={1200} sens={-1} libelle="Hauteur du modèle pivot (JSON)" onChanger={(json) => changerDisposition({ json })} />
        <section className="section-json" style={{ flex: `0 0 ${disposition.json}px` }}>
          <h2>Modèle pivot (JSON)</h2>
          <VueModelePivot
            document={document}
            service={service}
            catalogue={catalogue}
            onSelectionner={setSelection}
            telechargerUnFichier={telechargerUnFichier}
          />
        </section>
      </aside>
    </div>
  );
}
