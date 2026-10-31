// Formulaire PILOTÉ PAR LES MÉTADONNÉES : il ne connaît ni « Bouton » ni
// « libellé ». Il lit la DefinitionComposant du nœud et choisit un champ
// selon le `type` de chaque DefinitionPropriete.
import { useId, useState } from 'react';
import { NOMS_COULEURS } from '@plateforme/noyau';
import { EditeurListe, EditeurTableau } from './EditeursDonnees';
import { ChampImage, EditeurCadrage } from './EditeursImage';
import { BarreMiseEnForme, ChampTexteRiche } from './EditeursTexte';
import { ChoixForme } from './ChoixForme';
import { EditeurActions, InsererVariable } from './EditeursLogique';
import { versListe } from '../outils-donnees';
import type { DefinitionComposant, DefinitionPropriete, Noeud, ValeurPropriete } from '@plateforme/noyau';

type Props = {
  noeud: Noeud;
  definition: DefinitionComposant | undefined;
  /**
   * Propriétés ATTACHÉES par le parent (phase 5) : x et y dans une Zone libre.
   * Elles sont rangées à part, sous le nom du parent qui les fournit.
   */
  attachees?: { readonly parent: string; readonly proprietes: readonly DefinitionPropriete[] } | undefined;
  estRacine: boolean;
  /** Phase 8 : on ne supprime pas la dernière page d'une application. */
  supprimable?: boolean;
  /** Phase 8 : les nœuds qu'une propriété RÉFÉRENCE peut viser (les pages, pour versPage). */
  cibles?: (composant: string) => readonly { id: string; libelle: string }[];
  onModifier: (nom: string, valeur: ValeurPropriete) => void;
  /** Phase 18 : les noms des variables de l'application (actions, liaisons). */
  variables?: readonly string[];
  /** Phase 21 : les noms des requêtes de l'application (action « appeler »). */
  requetes?: readonly string[];
  /** Phase 12 : plusieurs propriétés en une commande (l'éditeur de tableau). */
  onModifierPlusieurs?: (valeurs: Record<string, ValeurPropriete>) => void;
  onSupprimer: () => void;
  /** Déplacer d'un rang parmi les frères (−1 = monter, +1 = descendre) ; absent = impossible. */
  onMonter?: (() => void) | undefined;
  onDescendre?: (() => void) | undefined;
};

export function PanneauProprietes({
  noeud,
  definition,
  attachees,
  estRacine,
  supprimable = true,
  cibles,
  variables = [],
  requetes = [],
  onModifier,
  onModifierPlusieurs,
  onSupprimer,
  onMonter,
  onDescendre,
}: Props) {
  // Phase 12 : la propriété « source » d'un tableau (ses en-têtes) est éditée PAR la grille.
  const editeesParTableau = new Set(
    (definition?.proprietes ?? []).flatMap((p) => (p.type === 'texte' && p.presentation === 'tableau' && p.source ? [p.source] : [])),
  );
  return (
    <div className="proprietes">
      <div className="proprietes-entete">
        <strong>{noeud.composant}</strong>
        <code title={noeud.id}>{noeud.id.length > 10 ? `${noeud.id.slice(0, 8)}…` : noeud.id}</code>
      </div>
      {definition === undefined ? (
        <p>Composant absent du catalogue.</p>
      ) : (
        // Phase 10 : les propriétés d'un même GROUPE (« Taille et fond ») sont réunies.
        groupes(definition.proprietes.filter((p) => !editeesParTableau.has(p.nom))).map(([groupe, liste]) => {
          // Phase 15 : les booléens qui déclarent un `bouton` forment une barre d'outils (G I S ab).
          const bascules = liste.filter((p) => p.type === 'booleen' && p.bouton !== undefined);
          const champs = liste.filter((p) => !bascules.includes(p)).map((p) =>
            p.type === 'texte' && p.presentation === 'tableau' && p.source !== undefined ? (
              <div key={`${noeud.id}/${p.nom}`} className="champ champ-tableau">
                <span className="libelle-champ">{p.libelle}</span>
                <EditeurTableau
                  entetes={String(noeud.proprietes[p.source] ?? '')}
                  lignes={String(noeud.proprietes[p.nom] ?? '')}
                  onModifier={({ entetes, lignes }) => onModifierPlusieurs?.({ [p.source as string]: entetes, [p.nom]: lignes })}
                />
              </div>
            ) : (
              <Champ
                key={`${noeud.id}/${p.nom}`}
                definition={p}
                valeur={noeud.proprietes[p.nom]}
                valeurs={noeud.proprietes}
                cibles={cibles}
                variables={variables}
                requetes={requetes}
                onModifier={(v) => onModifier(p.nom, v)}
              />
            ),
          );
          // Phase 13 : un groupe qui CADRE une image (point visible x / y, zoom) commence par
          // l'éditeur de cadrage, sur l'image de la propriété présentée comme « image ».
          const image = definition.proprietes.find((p) => p.type === 'texte' && p.presentation === 'image');
          const cadre = image !== undefined && liste.some((p) => p.nom === 'cadrageX') && liste.some((p) => p.nom === 'cadrageY');
          const nombre = (nom: string, defaut: number) => (typeof noeud.proprietes[nom] === 'number' ? (noeud.proprietes[nom] as number) : defaut);
          return groupe === '' ? (
            champs
          ) : (
            <fieldset key={groupe} className="groupe-proprietes">
              <legend>{groupe}</legend>
              {bascules.length > 0 && (
                <BarreMiseEnForme libelle={groupe} proprietes={bascules} valeurs={noeud.proprietes} onModifier={(nom, v) => onModifier(nom, v)} />
              )}
              {cadre && (
                <EditeurCadrage
                  key={`${noeud.id}/cadrage`}
                  source={String(noeud.proprietes[image.nom] ?? image.defaut)}
                  x={nombre('cadrageX', 50)}
                  y={nombre('cadrageY', 50)}
                  zoom={nombre('zoom', 100)}
                  onModifier={(valeurs) => onModifierPlusieurs?.(valeurs)}
                />
              )}
              {champs}
              <p className="indice">{INDICES_GROUPES[groupe] ?? ''}</p>
            </fieldset>
          );
        })
      )}
      {attachees !== undefined && attachees.proprietes.length > 0 && (
        <fieldset className="proprietes-attachees">
          <legend>Position dans : {attachees.parent}</legend>
          {attachees.proprietes.map((p) => (
            <Champ key={`${noeud.id}/@${p.nom}`} definition={p} valeur={noeud.proprietes[p.nom]} onModifier={(v) => onModifier(p.nom, v)} />
          ))}
          <p className="indice">Glisse l’élément (au pixel près) ou utilise les flèches : 1 px, Maj : 8 px. Tire les poignées du cadre pour changer la taille ; largeur ou hauteur 0 = taille automatique.</p>
        </fieldset>
      )}
      <div className="proprietes-actions">
        <button type="button" onClick={onMonter} disabled={onMonter === undefined} title="Placer avant l’élément précédent">
          ↑ Monter
        </button>
        <button type="button" onClick={onDescendre} disabled={onDescendre === undefined} title="Placer après l’élément suivant">
          ↓ Descendre
        </button>
        <button
          type="button"
          className="danger"
          onClick={onSupprimer}
          disabled={estRacine || !supprimable}
          title={estRacine ? 'La racine ne peut pas être supprimée' : !supprimable ? 'Une application garde au moins une page' : undefined}
        >
          Supprimer
        </button>
      </div>
    </div>
  );
}

/** L'aide affichée sous chaque groupe de propriétés. */
const INDICES_GROUPES: Readonly<Record<string, string>> = {
  'Taille et fond': 'Taille : 0 = automatique. Tire aussi les poignées du cadre dans le canevas.',
  Logique: 'Une expression : l’élément n’est affiché que si elle est vraie (par exemple : visites >= 3, onglet == "Profil"). En édition, il reste visible, estompé.',
  'Mise en forme du texte': 'S’applique à tout le texte de l’élément. Police, taille, interligne : 0 ou « défaut » = le style du composant.',
  Cadrage: 'Clique ou glisse dans l’image pour choisir le point qui reste visible ; le zoom agrandit autour de ce point. L’image elle-même n’est pas modifiée.',
};

type PropsChamp = {
  definition: DefinitionPropriete;
  valeur: ValeurPropriete | undefined;
  /** Toutes les valeurs du nœud (une « option » se choisit parmi les lignes de sa source). */
  valeurs?: Readonly<Record<string, ValeurPropriete>>;
  cibles?: ((composant: string) => readonly { id: string; libelle: string }[]) | undefined;
  variables?: readonly string[];
  requetes?: readonly string[];
  onModifier: (valeur: ValeurPropriete) => void;
};

function Champ({ definition, valeur, valeurs, cibles, variables = [], requetes = [], onModifier }: PropsChamp) {
  const id = useId();
  let champ;
  switch (definition.type) {
    case 'texte':
      // Phase 9 : une couleur du thème se choisit avec le sélecteur de couleur du navigateur.
      champ =
        definition.presentation === 'liste' ? (
          <EditeurListe id={id} valeur={typeof valeur === 'string' ? valeur : ''} onModifier={onModifier} />
        ) : definition.presentation === 'option' ? (
          <select id={id} value={typeof valeur === 'string' ? valeur : ''} onChange={(e) => onModifier(e.target.value)}>
            <option value="">(aucune)</option>
            {versListe(String(valeurs?.[definition.source ?? ''] ?? '')).map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
          </select>
        ) : definition.presentation === 'variable' ? (
          // Phase 19 : le NOM d'une variable de l'application (champ relié, modale, onglets).
          <select id={id} value={typeof valeur === 'string' ? valeur : ''} onChange={(e) => onModifier(e.target.value)}>
            <option value="">(aucune)</option>
            {variables.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
        ) : definition.presentation === 'actions' ? (
          <EditeurActions id={id} valeur={typeof valeur === 'string' ? valeur : ''} variables={variables} requetes={requetes} onModifier={onModifier} />
        ) : definition.presentation === 'texte-riche' ? (
          <ChampTexteRiche id={id} valeur={typeof valeur === 'string' ? valeur : ''} onModifier={onModifier} />
        ) : definition.presentation === 'image' ? (
          <ChampImage
            id={id}
            valeur={typeof valeur === 'string' ? valeur : ''}
            defaut={definition.defaut}
            facultative={!definition.obligatoire}
            onModifier={onModifier}
            champAdresse={<ChampTexte id={`${id}-adresse`} libelle="Adresse web de l’image (URL)" multiligne={false} valeur={typeof valeur === 'string' ? valeur : ''} onModifier={onModifier} />}
          />
        ) : definition.presentation === 'couleur' ? (
          <span className="champ-couleur">
            <input id={id} type="color" value={typeof valeur === 'string' ? valeur.toLowerCase() : definition.defaut} onChange={(e) => onModifier(e.target.value)} />
            <code>{typeof valeur === 'string' ? valeur : definition.defaut}</code>
          </span>
        ) : (
          <ChampTexte id={id} multiligne={definition.multiligne === true} valeur={typeof valeur === 'string' ? valeur : ''} onModifier={onModifier} />
        );
      // Phase 18 : un texte à liaisons propose d'insérer une variable « {{ nom }} ».
      if (definition.liaison === true) {
        const texte = typeof valeur === 'string' ? valeur : '';
        champ = (
          <span className="champ-avec-liaison">
            {champ}
            <InsererVariable variables={variables} onInserer={(nom) => onModifier(`${texte}${texte === '' || texte.endsWith(' ') ? '' : ' '}{{ ${nom} }}`)} />
          </span>
        );
      }
      break;
    case 'nombre':
      champ = <ChampNombre id={id} valeur={typeof valeur === 'number' ? valeur : definition.defaut} onModifier={onModifier} />;
      break;
    case 'booleen':
      champ = <input id={id} type="checkbox" checked={valeur === true} onChange={(e) => onModifier(e.target.checked)} />;
      break;
    case 'couleur':
      champ = <ChampCouleur id={id} valeur={typeof valeur === 'string' ? valeur : definition.defaut} aucun={definition.aucunPermis === true} onModifier={onModifier} />;
      break;
    case 'reference':
      // Phase 8 : une liste des nœuds visables (les pages), et « (aucune) ».
      champ = (
        <select id={id} value={typeof valeur === 'string' ? valeur : ''} onChange={(e) => onModifier(e.target.value)}>
          <option value="">(aucune)</option>
          {(cibles?.(definition.cible) ?? []).map((c) => (
            <option key={c.id} value={c.id}>
              {c.libelle}
            </option>
          ))}
        </select>
      );
      break;
    case 'choix':
      // Phase 16 : un choix de FORMES se fait sur des aperçus, et non dans une liste de noms.
      if (definition.presentation === 'formes') {
        champ = <ChoixForme id={id} choix={definition.choix} valeur={typeof valeur === 'string' ? valeur : definition.defaut} onModifier={onModifier} />;
        break;
      }
      champ = (
        <select id={id} value={typeof valeur === 'string' ? valeur : definition.defaut} onChange={(e) => onModifier(e.target.value)}>
          {definition.choix.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      );
      break;
  }
  return (
    <div className={`champ champ-${definition.type}`}>
      <label htmlFor={id}>
        {definition.libelle}
        {definition.obligatoire && <span aria-hidden="true"> *</span>}
      </label>
      {champ}
    </div>
  );
}

/**
 * Champ nombre avec un brouillon local : pendant la saisie, le texte peut être
 * provisoirement vide ou incomplet (« - »). On n'envoie la commande que lorsque
 * le texte est un nombre fini ; le métamodèle refuserait NaN.
 */
function ChampNombre({ id, valeur, onModifier }: { id: string; valeur: number; onModifier: (v: number) => void }) {
  const [brouillon, setBrouillon] = useState(String(valeur));
  const [valeurConnue, setValeurConnue] = useState(valeur);
  // Le document a changé ailleurs (annuler, JSON…) : on resynchronise le brouillon.
  if (valeur !== valeurConnue) {
    setValeurConnue(valeur);
    setBrouillon(String(valeur));
  }
  return (
    <input
      id={id}
      type="number"
      value={brouillon}
      onChange={(e) => {
        setBrouillon(e.target.value);
        const nombre = e.target.value.trim() === '' ? Number.NaN : Number(e.target.value);
        if (Number.isFinite(nombre)) {
          setValeurConnue(nombre);
          onModifier(nombre);
        }
      }}
    />
  );
}

/**
 * Phase 8 : champ texte avec un BROUILLON local, comme ChampNombre. Chaque frappe
 * envoie la commande ; si elle est refusée (chemin déjà pris, forme invalide), le
 * brouillon RESTE affiché avec le message d'erreur, au lieu de revenir en arrière :
 * sinon on ne pourrait pas passer par une valeur intermédiaire invalide (« / »
 * pendant qu'on tape « /aide »). En quittant le champ, il reprend la valeur du modèle.
 */
function ChampTexte({ id, libelle, multiligne, valeur, onModifier }: { id: string; libelle?: string; multiligne: boolean; valeur: string; onModifier: (v: string) => void }) {
  const [brouillon, setBrouillon] = useState(valeur);
  const [valeurConnue, setValeurConnue] = useState(valeur);
  // Le document a changé ailleurs (commande acceptée, annuler, JSON) : on resynchronise.
  if (valeur !== valeurConnue) {
    setValeurConnue(valeur);
    setBrouillon(valeur);
  }
  const changer = (v: string) => {
    setBrouillon(v);
    onModifier(v);
  };
  const quitter = () => setBrouillon(valeur);
  return multiligne ? (
    <textarea id={id} rows={4} value={brouillon} onChange={(e) => changer(e.target.value)} onBlur={quitter} />
  ) : (
    <input id={id} type="text" aria-label={libelle} placeholder={libelle === undefined ? undefined : 'https://…'} value={brouillon} onChange={(e) => changer(e.target.value)} onBlur={quitter} />
  );
}

/** Les propriétés rangées par groupe, dans l'ordre : d'abord celles sans groupe. */
function groupes(proprietes: readonly DefinitionPropriete[]): [string, DefinitionPropriete[]][] {
  const ordre = new Map<string, DefinitionPropriete[]>([['', []]]);
  for (const p of proprietes) {
    const g = p.groupe ?? '';
    if (!ordre.has(g)) ordre.set(g, []);
    ordre.get(g)!.push(p);
  }
  return [...ordre.entries()].filter(([, liste]) => liste.length > 0);
}

/**
 * Phase 10 : une COULEUR. Une liste propose les couleurs de la palette (qui suivent
 * le thème de l'application) et « Personnalisée… » ; une couleur personnalisée se
 * choisit avec le sélecteur du navigateur et s'enregistre en #rrggbb.
 */
function ChampCouleur({ id, valeur, aucun, onModifier }: { id: string; valeur: string; aucun: boolean; onModifier: (v: string) => void }) {
  const libre = valeur.startsWith('#');
  return (
    <span className="champ-couleur">
      <select
        id={id}
        value={libre ? 'personnalisee' : valeur}
        onChange={(e) => onModifier(e.target.value === 'personnalisee' ? '#ffcc00' : e.target.value)}
      >
        {aucun && <option value="aucun">aucun</option>}
        {NOMS_COULEURS.map((c) => (
          <option key={c} value={c}>
            {c}
          </option>
        ))}
        <option value="personnalisee">Personnalisée…</option>
      </select>
      {libre && <input type="color" aria-label="Couleur personnalisée" value={valeur.toLowerCase()} onChange={(e) => onModifier(e.target.value)} />}
    </span>
  );
}
