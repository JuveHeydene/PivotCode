// Phase 13 : les champs d'une IMAGE dans le panneau. Le modèle ne change pas de forme :
// une image téléversée est rangée dans la propriété, en adresse `data:` ; son cadrage
// est fait de trois nombres (point visible x / y en %, zoom en %).
import { useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent, ReactNode } from 'react';
import { preparerImage } from '../adaptateurs/preparer-image';
import { estImageIntegree, poidsAdresse, tailleLisible } from '../outils-images';
import { borner } from '../outils-donnees';

type PropsImage = {
  /** Identifiant du sélecteur de fichier (relié au libellé du champ). */
  id: string;
  valeur: string;
  /** La valeur par défaut du catalogue (le dessin d'exemple, lui aussi en adresse `data:`). */
  defaut: string;
  /** Propriété facultative (la photo d'un avatar) : on peut la retirer. */
  facultative: boolean;
  onModifier: (valeur: string) => void;
  /** Le champ texte de l'adresse web (fourni par le panneau : un champ à brouillon). */
  champAdresse: ReactNode;
};

/**
 * Une image : miniature, « Téléverser une image… » (ou un fichier glissé sur le champ),
 * ou une adresse web. Une image téléversée n'affiche pas son adresse `data:` (des
 * centaines de milliers de caractères), mais son poids.
 */
export function ChampImage({ id, valeur, defaut, facultative, onModifier, champAdresse }: PropsImage) {
  const [erreur, setErreur] = useState<string | null>(null);
  const [survol, setSurvol] = useState(false);
  const integree = estImageIntegree(valeur);
  const exemple = integree && valeur === defaut; // le dessin d'exemple n'a pas été « téléversé »
  const charger = async (fichier: File | undefined) => {
    if (fichier === undefined) return;
    const resultat = await preparerImage(fichier);
    if ('erreur' in resultat) setErreur(resultat.erreur);
    else {
      setErreur(null);
      onModifier(resultat.adresse);
    }
  };
  return (
    <div
      className={`champ-image${survol ? ' survol-fichier' : ''}`}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes('Files')) return;
        e.preventDefault();
        setSurvol(true);
      }}
      onDragLeave={() => setSurvol(false)}
      onDrop={(e) => {
        if (!e.dataTransfer.types.includes('Files')) return;
        e.preventDefault();
        setSurvol(false);
        void charger(e.dataTransfer.files[0]);
      }}
    >
      {valeur !== '' && <img className="miniature" src={valeur} alt="" />}
      {exemple ? (
        <span className="indice">Image d’exemple : téléversez la vôtre, ou donnez une adresse.</span>
      ) : integree ? (
        <span className="indice">Image téléversée · {tailleLisible(poidsAdresse(valeur))}</span>
      ) : (
        champAdresse
      )}
      <span className="actions-image">
        <label className="bouton-fichier">
          ⤒ Téléverser une image…
          <input
            id={id}
            type="file"
            accept="image/*"
            onChange={(e) => {
              void charger(e.target.files?.[0]);
              e.target.value = ''; // pour pouvoir choisir à nouveau le même fichier
            }}
          />
        </label>
        {integree && (
          <button type="button" onClick={() => onModifier('')} title="Saisir l’adresse web d’une image">
            Utiliser une adresse
          </button>
        )}
        {facultative && !integree && valeur !== '' && (
          <button type="button" onClick={() => onModifier('')}>
            Retirer
          </button>
        )}
      </span>
      {erreur !== null && (
        <span className="erreur-champ" role="alert">
          {erreur}
        </span>
      )}
    </div>
  );
}

type PropsCadrage = {
  source: string;
  x: number;
  y: number;
  zoom: number;
  /** Une commande par geste (D101) : au lâcher de la souris, ou à chaque touche. */
  onModifier: (valeurs: { cadrageX?: number; cadrageY?: number; zoom?: number }) => void;
};

/**
 * Le CADRAGE : l'image entière, et le point qui doit rester visible quand le cadre la
 * coupe. On le place à la souris (clic ou glisser) ou aux flèches (1 %, Maj : 10 %).
 * Le zoom agrandit l'image autour de ce point. Le résultat se voit dans le canevas.
 */
export function EditeurCadrage({ source, x, y, zoom, onModifier }: PropsCadrage) {
  const zone = useRef<HTMLDivElement>(null);
  // Pendant un geste, le point et le zoom sont LOCAUX ; la commande part au lâcher.
  const [geste, setGeste] = useState<{ x: number; y: number } | null>(null);
  const [zoomLocal, setZoomLocal] = useState<number | null>(null);
  const point = geste ?? { x, y };
  const versPourcents = (e: PointerEvent) => {
    const r = zone.current?.getBoundingClientRect();
    if (r === undefined || r.width === 0 || r.height === 0) return { x, y };
    return { x: borner(((e.clientX - r.left) / r.width) * 100, 0, 100), y: borner(((e.clientY - r.top) / r.height) * 100, 0, 100) };
  };
  const clavier = (e: KeyboardEvent) => {
    const pas = e.shiftKey ? 10 : 1;
    const dx = e.key === 'ArrowRight' ? pas : e.key === 'ArrowLeft' ? -pas : 0;
    const dy = e.key === 'ArrowDown' ? pas : e.key === 'ArrowUp' ? -pas : 0;
    if (dx === 0 && dy === 0) return;
    e.preventDefault();
    onModifier({ ...(dx !== 0 ? { cadrageX: borner(x + dx, 0, 100) } : {}), ...(dy !== 0 ? { cadrageY: borner(y + dy, 0, 100) } : {}) });
  };
  const validerZoom = () => {
    if (zoomLocal !== null && zoomLocal !== zoom) onModifier({ zoom: zoomLocal });
    setZoomLocal(null);
  };
  return (
    <div className="editeur-cadrage">
      <div
        ref={zone}
        className="cadrage-zone"
        role="group"
        tabIndex={0}
        aria-label={`Point visible de l’image : ${point.x} %, ${point.y} %. Flèches pour le déplacer.`}
        onKeyDown={clavier}
        onPointerDown={(e) => {
          e.preventDefault();
          (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
          setGeste(versPourcents(e));
        }}
        onPointerMove={(e) => {
          if (geste !== null) setGeste(versPourcents(e));
        }}
        onPointerUp={(e) => {
          if (geste === null) return;
          const fin = versPourcents(e);
          setGeste(null);
          if (fin.x !== x || fin.y !== y) onModifier({ cadrageX: fin.x, cadrageY: fin.y });
        }}
      >
        <img src={source} alt="" draggable={false} />
        <span className="cadrage-point" style={{ left: `${point.x}%`, top: `${point.y}%` }} aria-hidden="true" />
      </div>
      <label className="cadrage-zoom">
        Zoom
        <input
          type="range"
          min={100}
          max={400}
          step={5}
          value={zoomLocal ?? zoom}
          onChange={(e) => setZoomLocal(Number(e.target.value))}
          onPointerUp={validerZoom}
          onKeyUp={validerZoom}
          onBlur={validerZoom}
        />
        <output>{zoomLocal ?? zoom} %</output>
      </label>
    </div>
  );
}
