// RACINE DE COMPOSITION : le seul fichier qui choisit les implémentations
// concrètes et fait des `new`. Tout le reste ne connaît que des interfaces.
//
// Phase 24 bis : par défaut, la PLATEFORME (comptes, applications sur le serveur, via /api).
// VITE_SANS_COMPTE=oui : l'éditeur seul, le document dans ce navigateur (localStorage), comme
// avant les comptes — pour les recettes et les démonstrations hors ligne.
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Catalogue, EditeurApplicatif, composantsDeBase } from '@plateforme/noyau';
import { creerClient } from './adaptateurs/client-serveur';
import { DepotLocalStorage } from './adaptateurs/depot-local-storage';
import { GenerateurUuid } from './adaptateurs/generateur-uuid';
import { Editeur } from './Editeur';
import { Plateforme } from './plateforme/Plateforme';
import './editeur.css';
import './plateforme/plateforme.css';

const CLE_STOCKAGE = 'plateforme.document';
const SANS_COMPTE = import.meta.env['VITE_SANS_COMPTE'] === 'oui';

const catalogue = new Catalogue(composantsDeBase);

const racine = document.getElementById('root');
if (racine === null) throw new Error('Élément #root introuvable dans index.html');

if (SANS_COMPTE) {
  const depot = new DepotLocalStorage(CLE_STOCKAGE);
  const service = new EditeurApplicatif(catalogue, new GenerateurUuid(), depot);
  const surveillerStockage = (ecouteur: (plein: boolean) => void) => depot.surveiller(ecouteur);
  createRoot(racine).render(
    <StrictMode>
      <Editeur service={service} surveillerStockage={surveillerStockage} />
    </StrictMode>,
  );
} else {
  const client = creerClient((import.meta.env['VITE_SERVEUR'] as string | undefined) ?? undefined);
  // L'assistant passe par le proxy /ia (même origine) : le cookie de session l'accompagne.
  // L'application gardée dans ce navigateur avant les comptes : proposée à l'import.
  const lireDocumentLocal = () => new DepotLocalStorage(CLE_STOCKAGE).charger();
  createRoot(racine).render(
    <StrictMode>
      <Plateforme client={client} catalogue={catalogue} lireDocumentLocal={lireDocumentLocal} editeur={{ serviceIa: (import.meta.env['VITE_SERVICE_IA'] as string | undefined) ?? '/ia' }} />
    </StrictMode>,
  );
}
