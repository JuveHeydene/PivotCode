// Tests d'intégration : la VRAIE interface React branchée sur le VRAI noyau,
// avec des adaptateurs de test (identifiants prévisibles, stockage en mémoire).
// Ils déroulent les scénarios d'acceptation S1 à S7 de l'étape 13.
import { describe, it, expect, afterEach, vi } from 'vitest';
import { cleanup, createEvent, render, screen, within, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Catalogue, EditeurApplicatif, composantsDeBase } from '@plateforme/noyau';
import type { DepotDocument, DocumentPivot, GenerateurIdentifiants } from '@plateforme/noyau';
import { documentSite } from '@plateforme/rendu-web';
import { Editeur } from './Editeur';
import { documentExemple } from './outils-editeur';

class GenerateurSequentiel implements GenerateurIdentifiants {
  #n = 0;
  nouveau() {
    return `n${++this.#n}`;
  }
}

class DepotMemoire implements DepotDocument {
  contenu: unknown;
  constructor(contenu: unknown = null) {
    this.contenu = contenu;
  }
  charger() {
    return this.contenu;
  }
  enregistrer(document: DocumentPivot) {
    // Comme localStorage : on garde une COPIE sérialisée.
    this.contenu = JSON.parse(JSON.stringify(document));
  }
}

const catalogue = new Catalogue(composantsDeBase);

/** « Nouveau document » demande deux identifiants (phase 8) : la racine, puis sa page. */
function identifiantsDeTest() {
  let k = 0;
  return () => ['nouvelle-racine', 'nouvelle-page'][k++] ?? `id-${k}`;
}

function monter(contenu: unknown = JSON.parse(JSON.stringify(documentExemple))) {
  const depot = new DepotMemoire(contenu);
  const service = new EditeurApplicatif(catalogue, new GenerateurSequentiel(), depot);
  const utilisateur = userEvent.setup();
  const telecharger = vi.fn();
  const telechargerUnFichier = vi.fn();
  const vue = render(
    <Editeur service={service} nouvelId={identifiantsDeTest()} telecharger={telecharger} telechargerUnFichier={telechargerUnFichier} />,
  );
  return { service, depot, utilisateur, vue, telecharger, telechargerUnFichier };
}

/** Le document tel qu'affiché dans le panneau JSON (mode lecture). */
function jsonAffiche(): DocumentPivot {
  return JSON.parse(screen.getByLabelText('Modèle pivot (JSON)').textContent ?? '') as DocumentPivot;
}

function canevas(): HTMLElement {
  return document.querySelector('.canevas') as HTMLElement;
}

function elementCanevas(id: string): HTMLElement {
  return canevas().querySelector(`[data-noeud-id="${id}"]`) as HTMLElement;
}

afterEach(cleanup);

describe('Affichage initial', () => {
  it('le canevas, l’arbre et le JSON montrent le même document', () => {
    monter();
    expect(jsonAffiche()).toEqual(documentExemple);
    expect(within(canevas()).getByText('Bienvenue').tagName).toBe('P');
    expect(within(canevas()).getByRole('button', { name: 'Valider' })).toBeTruthy();
    const arbre = screen.getByRole('list', { name: 'Arbre des composants' });
    expect(within(arbre).getByText('« Annuler »', { exact: false })).toBeTruthy();
  });

  it('la palette est construite à partir du catalogue', () => {
    monter();
    expect(screen.getByRole('button', { name: '+ Texte' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '+ Bouton' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '+ Conteneur' })).toBeTruthy();
  });

  it('un conteneur en ligne est rendu en flex « row »', () => {
    monter();
    expect(elementCanevas('c1').style.flexDirection).toBe('row');
    expect(elementCanevas('racine').style.flexDirection).toBe('column');
  });
});

describe('Sens éditeur → modèle', () => {
  it('S1 — ajouter un Bouton dans la racine met à jour le JSON', async () => {
    const { utilisateur } = monter();
    await utilisateur.click(screen.getByRole('button', { name: '+ Bouton' }));
    const doc = jsonAffiche();
    expect(doc.noeuds['n1']).toMatchObject({ composant: 'Bouton', parentId: 'racine', enfants: [] });
    expect(doc.noeuds['racine']?.enfants).toEqual(['t1', 'c1', 'n1']);
    expect(elementCanevas('n1').textContent).toBe('Bouton');
  });

  it('S2 — modifier le libellé dans le panneau met à jour le JSON à chaque frappe', async () => {
    const { utilisateur } = monter();
    await utilisateur.click(elementCanevas('b1'));
    const champ = screen.getByLabelText(/Libellé/);
    await utilisateur.clear(champ);
    await utilisateur.type(champ, 'Env');
    expect(jsonAffiche().noeuds['b1']?.proprietes['libelle']).toBe('Env');
    expect(elementCanevas('b1').textContent).toBe('Env');
  });

  it('ajouter dans un conteneur sélectionné, puis le supprimer avec ses descendants (S7)', async () => {
    const { utilisateur } = monter();
    await utilisateur.click(screen.getByRole('button', { name: '+ Conteneur' })); // n1, sélectionné
    await utilisateur.click(screen.getByRole('button', { name: '+ Texte' })); // n2 dans n1, sélectionné
    await utilisateur.click(screen.getByRole('button', { name: '+ Texte' })); // n3 à côté de n2
    let doc = jsonAffiche();
    expect(doc.noeuds['n1']?.enfants).toEqual(['n2', 'n3']);
    expect(doc.noeuds['n3']?.parentId).toBe('n1');

    await utilisateur.click(elementCanevas('n1'));
    await utilisateur.click(screen.getByRole('button', { name: 'Supprimer' }));
    doc = jsonAffiche();
    expect(Object.keys(doc.noeuds).sort()).toEqual(['b1', 'b2', 'c1', 'racine', 't1']);
    expect(doc.noeuds['racine']?.enfants).toEqual(['t1', 'c1']);
  });

  it('le bouton Supprimer est désactivé pour la racine', async () => {
    const { utilisateur } = monter();
    await utilisateur.click(elementCanevas('racine'));
    expect((screen.getByRole('button', { name: 'Supprimer' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('le formulaire est généré : un select pour un choix, un nombre, une case à cocher', async () => {
    const { utilisateur } = monter();
    await utilisateur.click(elementCanevas('c1'));
    await utilisateur.selectOptions(screen.getByLabelText('Direction'), 'colonne');
    expect(jsonAffiche().noeuds['c1']?.proprietes['direction']).toBe('colonne');

    const espacement = screen.getByLabelText('Espacement (px)');
    await utilisateur.clear(espacement); // champ vide : aucune commande envoyée
    expect(jsonAffiche().noeuds['c1']?.proprietes['espacement']).toBe(8);
    await utilisateur.type(espacement, '24');
    expect(jsonAffiche().noeuds['c1']?.proprietes['espacement']).toBe(24);

    await utilisateur.click(elementCanevas('b2'));
    await utilisateur.click(screen.getByLabelText('Désactivé'));
    expect(jsonAffiche().noeuds['b2']?.proprietes['desactive']).toBe(true);
  });

  it('l’arbre et le canevas partagent la sélection', async () => {
    const { utilisateur } = monter();
    const arbre = screen.getByRole('list', { name: 'Arbre des composants' });
    await utilisateur.click(within(arbre).getByText('« Valider »', { exact: false }));
    expect(elementCanevas('b1').classList.contains('selectionne')).toBe(true);
    await utilisateur.click(elementCanevas('t1'));
    expect(within(arbre).getByText('« Bienvenue »', { exact: false }).closest('button')?.getAttribute('aria-current')).toBe('true');
  });
});

describe('Sens modèle → éditeur', () => {
  async function editerJson(utilisateur: ReturnType<typeof userEvent.setup>, transformer: (json: string) => string) {
    await utilisateur.click(screen.getByRole('button', { name: 'Modifier' }));
    const zone = screen.getByLabelText('Modèle pivot (JSON) en édition') as HTMLTextAreaElement;
    // fireEvent.change : userEvent.type interpréterait les accolades comme des touches spéciales.
    fireEvent.change(zone, { target: { value: transformer(zone.value) } });
    await utilisateur.click(screen.getByRole('button', { name: 'Appliquer' }));
  }

  it('S3 — modifier un libellé dans le JSON met à jour le canevas et l’arbre', async () => {
    const { utilisateur } = monter();
    await editerJson(utilisateur, (json) => json.replace('"Valider"', '"Envoyer"'));
    expect(elementCanevas('b1').textContent).toBe('Envoyer');
    expect(screen.getByRole('list', { name: 'Arbre des composants' }).textContent).toContain('Envoyer');
    expect(screen.queryByLabelText('Modèle pivot (JSON) en édition')).toBeNull(); // retour en lecture
  });

  it('S4 — ajouter un Texte à la main dans le JSON le fait apparaître dans le canevas', async () => {
    const { utilisateur } = monter();
    await editerJson(utilisateur, (json) => {
      const doc = JSON.parse(json) as { noeuds: Record<string, { enfants: string[] }> };
      doc.noeuds['racine']!.enfants.push('t2');
      (doc.noeuds as Record<string, unknown>)['t2'] = { id: 't2', composant: 'Texte', proprietes: { contenu: 'Ajouté à la main' }, parentId: 'racine', enfants: [] };
      return JSON.stringify(doc);
    });
    expect(elementCanevas('t2').textContent).toBe('Ajouté à la main');
  });

  it('S5a — une règle du métamodèle violée : erreurs affichées, document inchangé', async () => {
    const { utilisateur, service } = monter();
    const avant = service.lireDocument();
    await editerJson(utilisateur, (json) => {
      const doc = JSON.parse(json) as { noeuds: Record<string, { enfants: string[] }> };
      doc.noeuds['t1']!.enfants.push('b1');
      return JSON.stringify(doc);
    });
    const alerte = screen.getByRole('alert');
    expect(alerte.textContent).toContain('ENFANTS_INTERDITS');
    expect(service.lireDocument()).toBe(avant);
    expect(screen.getByLabelText('Modèle pivot (JSON) en édition')).toBeTruthy(); // reste en édition
  });

  it('S5b — une erreur de syntaxe JSON : message affiché, document inchangé', async () => {
    const { utilisateur, service } = monter();
    const avant = service.lireDocument();
    await editerJson(utilisateur, (json) => json.replace('"t1",', '"t1"'));
    expect(screen.getByRole('alert').textContent).toContain('JSON invalide');
    expect(service.lireDocument()).toBe(avant);
  });

  it('Abandonner le brouillon revient au mode lecture sans rien changer', async () => {
    const { utilisateur, service } = monter();
    const avant = service.lireDocument();
    await utilisateur.click(screen.getByRole('button', { name: 'Modifier' }));
    await utilisateur.click(screen.getByRole('button', { name: 'Abandonner' }));
    expect(service.lireDocument()).toBe(avant);
    expect(jsonAffiche()).toEqual(documentExemple);
  });
});

describe('Persistance et historique', () => {
  it('S6 — après « rechargement », le document est conservé', async () => {
    const { utilisateur, depot } = monter();
    await utilisateur.click(screen.getByRole('button', { name: '+ Bouton' }));
    cleanup();
    // Nouveau service sur le même dépôt = rechargement de la page.
    const service = new EditeurApplicatif(catalogue, new GenerateurSequentiel(), depot);
    render(<Editeur service={service} />);
    expect(jsonAffiche().noeuds['n1']?.composant).toBe('Bouton');
  });

  it('annuler / rétablir par boutons et par Ctrl+Z / Ctrl+Y', async () => {
    const { utilisateur } = monter();
    await utilisateur.click(screen.getByRole('button', { name: '+ Texte' }));
    expect(jsonAffiche().noeuds['n1']).toBeDefined();
    await utilisateur.click(screen.getByRole('button', { name: '↶ Annuler' }));
    expect(jsonAffiche().noeuds['n1']).toBeUndefined();
    await utilisateur.click(screen.getByRole('button', { name: '↷ Rétablir' }));
    expect(jsonAffiche().noeuds['n1']).toBeDefined();
    await utilisateur.keyboard('{Control>}z{/Control}');
    expect(jsonAffiche().noeuds['n1']).toBeUndefined();
    await utilisateur.keyboard('{Control>}y{/Control}');
    expect(jsonAffiche().noeuds['n1']).toBeDefined();
  });

  it('un document corrompu dans le stockage est ignoré au démarrage', () => {
    monter({ versionMetamodele: 3, racineId: 'x', noeuds: { x: 'cassé' } });
    expect(Object.keys(jsonAffiche().noeuds)).toEqual(['n1', 'n2']); // une Application et sa page (phase 8)
  });

  it('« Nouveau document » et « Charger l’exemple » passent par la commande remplacer-document', async () => {
    const { utilisateur, service } = monter();
    await utilisateur.click(screen.getByRole('button', { name: 'Nouveau document' }));
    expect(Object.keys(jsonAffiche().noeuds)).toEqual(['nouvelle-racine', 'nouvelle-page']);
    await utilisateur.click(screen.getByRole('button', { name: 'Charger l’exemple' }));
    expect(jsonAffiche()).toEqual(documentExemple);
    expect(service.peutAnnuler()).toBe(true);
  });
});

describe('Phase 2 — aperçu et export', () => {
  it('le mode aperçu retire les repères d’édition et désactive vraiment les boutons', async () => {
    const { utilisateur } = monter();
    await utilisateur.click(screen.getByRole('button', { name: 'Charger la démo' }));
    expect(elementCanevas('page').className).toContain('apercu');
    expect(elementCanevas('bloque').hasAttribute('disabled')).toBe(false); // édition : sélectionnable
    expect(elementCanevas('bloque').getAttribute('aria-disabled')).toBe('true');

    await utilisateur.click(screen.getByRole('button', { name: '👁 Aperçu' }));
    expect(elementCanevas('page').className).toBe('');
    expect(elementCanevas('bloque').hasAttribute('disabled')).toBe(true);
    await utilisateur.click(elementCanevas('titre'));
    expect(screen.getByText('Sélectionne un élément dans le canevas ou dans l’arbre.')).toBeTruthy(); // aucune sélection
  });

  it('le canevas applique les nouvelles propriétés de mise en page et de style', async () => {
    const { utilisateur } = monter();
    await utilisateur.click(screen.getByRole('button', { name: 'Charger la démo' }));
    const page = elementCanevas('page');
    expect(page.style.alignItems).toBe('stretch');
    expect(page.style.padding).toBe('24px');
    expect(page.style.borderRadius).toBe('12px');
    expect(elementCanevas('actions').style.justifyContent).toBe('flex-end');
    expect(elementCanevas('titre').style.fontWeight).toBe('700');
  });

  it('les nouvelles propriétés apparaissent dans le panneau, sans code d’interface dédié', async () => {
    const { utilisateur } = monter();
    await utilisateur.click(elementCanevas('c1'));
    await utilisateur.selectOptions(screen.getByLabelText('Alignement des enfants'), 'centre');
    await utilisateur.selectOptions(screen.getByLabelText('Couleur de fond'), 'clair'); // propriété commune (phase 10)
    expect(jsonAffiche().noeuds['c1']?.proprietes).toMatchObject({ alignement: 'centre', fond: 'clair' });
    expect(elementCanevas('c1').style.alignItems).toBe('center');
  });

  it('« Exporter React » transmet un projet React complet à l’adaptateur de téléchargement', async () => {
    const { utilisateur, telecharger } = monter();
    await utilisateur.click(screen.getByRole('button', { name: '⤓ Exporter React' }));
    expect(telecharger).toHaveBeenCalledTimes(1);
    const [dossier, fichiers] = telecharger.mock.calls[0] as [string, { chemin: string; contenu: string }[]];
    expect(dossier).toBe('application-generee-react');
    const app = fichiers.find((f) => f.chemin === 'src/App.jsx')?.contenu ?? '';
    expect(app).toContain('Bienvenue');
    expect(app).toContain('Valider');
  });

  it('« Exporter Vue » transmet un projet Vue complet', async () => {
    const { utilisateur, telecharger } = monter();
    await utilisateur.click(screen.getByRole('button', { name: '⤓ Exporter Vue' }));
    const [dossier, fichiers] = telecharger.mock.calls[0] as [string, { chemin: string; contenu: string }[]];
    expect(dossier).toBe('application-generee-vue');
    expect(fichiers.map((f) => f.chemin)).toContain('src/App.vue');
  });
});

describe('Phase 3 — déplacer et glisser-déposer', () => {
  it('« Descendre » puis « Monter » réordonnent les frères', async () => {
    const { utilisateur } = monter();
    await utilisateur.click(elementCanevas('b1'));
    await utilisateur.click(screen.getByRole('button', { name: '↓ Descendre' }));
    expect(jsonAffiche().noeuds['c1']?.enfants).toEqual(['b2', 'b1']);
    expect((screen.getByRole('button', { name: '↓ Descendre' }) as HTMLButtonElement).disabled).toBe(true); // déjà dernier
    await utilisateur.click(screen.getByRole('button', { name: '↑ Monter' }));
    expect(jsonAffiche().noeuds['c1']?.enfants).toEqual(['b1', 'b2']);
  });

  it('glisser un composant de la palette DANS un conteneur du canevas', () => {
    monter();
    fireEvent.dragStart(screen.getByRole('button', { name: '+ Texte' }));
    fireEvent.dragOver(elementCanevas('c1'));
    expect(elementCanevas('c1').className).toContain('depot-dedans'); // retour visuel
    fireEvent.drop(elementCanevas('c1'));
    expect(jsonAffiche().noeuds['c1']?.enfants).toEqual(['b1', 'b2', 'n1']);
    expect(jsonAffiche().noeuds['n1']?.composant).toBe('Texte');
  });

  it('glisser un élément du canevas vers un autre conteneur', () => {
    monter();
    fireEvent.dragStart(elementCanevas('t1'));
    fireEvent.dragOver(elementCanevas('c1'));
    fireEvent.drop(elementCanevas('c1'));
    expect(jsonAffiche().noeuds['racine']?.enfants).toEqual(['c1']);
    expect(jsonAffiche().noeuds['c1']?.enfants).toEqual(['b1', 'b2', 't1']);
    expect(jsonAffiche().noeuds['t1']?.parentId).toBe('c1');
  });

  it('glisser dans l’ARBRE : après un frère', () => {
    monter();
    const ligne = (id: string) => document.querySelector(`[data-arbre-id="${id}"]`) as HTMLElement;
    fireEvent.dragStart(ligne('b1'));
    fireEvent.dragOver(ligne('b2')); // élément sans taille dans jsdom : « après »
    fireEvent.drop(ligne('b2'));
    expect(jsonAffiche().noeuds['c1']?.enfants).toEqual(['b2', 'b1']);
  });

  it('dépôt interdit (un conteneur dans lui-même) : aucun retour visuel, aucun changement', () => {
    const { service } = monter();
    const avant = service.lireDocument();
    fireEvent.dragStart(elementCanevas('c1'));
    fireEvent.dragOver(elementCanevas('c1'));
    expect(elementCanevas('c1').className).not.toContain('depot-');
    fireEvent.drop(elementCanevas('c1'));
    expect(service.lireDocument()).toBe(avant);
  });

  it('un déplacement s’annule avec Ctrl+Z, sans code spécial', async () => {
    const { utilisateur } = monter();
    fireEvent.dragStart(elementCanevas('t1'));
    fireEvent.dragOver(elementCanevas('c1'));
    fireEvent.drop(elementCanevas('c1'));
    await utilisateur.click(screen.getByRole('heading', { name: 'Plateforme low-code — éditeur' }));
    await utilisateur.keyboard('{Control>}z{/Control}');
    expect(jsonAffiche().noeuds['racine']?.enfants).toEqual(['t1', 'c1']);
  });

  it('la racine ne se glisse pas ; en aperçu, rien ne se glisse', async () => {
    const { utilisateur } = monter();
    expect(elementCanevas('racine').getAttribute('draggable')).toBe('false');
    expect(elementCanevas('c1').getAttribute('draggable')).toBe('true');
    await utilisateur.click(screen.getByRole('button', { name: '👁 Aperçu' }));
    expect(elementCanevas('c1').hasAttribute('draggable')).toBe(false);
  });
});

describe('Phase 3 — JSON Schema', () => {
  it('« ⤓ JSON Schema » télécharge le schéma produit à partir du catalogue', async () => {
    const { utilisateur, telechargerUnFichier } = monter();
    await utilisateur.click(screen.getByRole('button', { name: '⤓ JSON Schema' }));
    const [nom, contenu, type] = telechargerUnFichier.mock.calls[0] as [string, string, string];
    expect(nom).toBe('document-pivot.v1.schema.json');
    expect(type).toBe('application/schema+json');
    const schema = JSON.parse(contenu) as { $schema: string; $defs: Record<string, unknown> };
    expect(schema.$schema).toBe('https://json-schema.org/draft/2020-12/schema');
    expect(Object.keys(schema.$defs)).toContain('Bouton');
  });
});

describe('Phase 4 — format d’échange imbriqué', () => {
  it('« Imbriqué » affiche le même document en poupées russes ; « À plat » revient au format interne', async () => {
    const { utilisateur } = monter();
    await utilisateur.click(screen.getByRole('button', { name: 'Imbriqué' }));
    expect(screen.getByRole('button', { name: 'Imbriqué' }).getAttribute('aria-pressed')).toBe('true');
    const imbrique = JSON.parse(screen.getByLabelText('Modèle pivot (JSON)').textContent ?? '') as {
      format: string;
      racine: { id: string; enfants: { id: string; enfants?: { id: string }[] }[] };
    };
    expect(imbrique.format).toBe('pivot-imbrique');
    expect(imbrique.racine.enfants.map((e) => e.id)).toEqual(['t1', 'c1']);
    expect(imbrique.racine.enfants[1]!.enfants!.map((e) => e.id)).toEqual(['b1', 'b2']);
    expect(screen.getByLabelText('Modèle pivot (JSON)').textContent).not.toContain('parentId');
    await utilisateur.click(screen.getByRole('button', { name: 'À plat' }));
    expect(jsonAffiche()).toEqual(documentExemple);
  });

  it('⤓ télécharge le JSON dans le format affiché', async () => {
    const { utilisateur, telechargerUnFichier } = monter();
    await utilisateur.click(screen.getByRole('button', { name: 'Télécharger interface.pivot.json' }));
    await utilisateur.click(screen.getByRole('button', { name: 'Imbriqué' }));
    await utilisateur.click(screen.getByRole('button', { name: 'Télécharger interface.imbrique.json' }));
    const appels = telechargerUnFichier.mock.calls as [string, string, string][];
    expect(appels.map(([nom, , type]) => [nom, type])).toEqual([
      ['interface.pivot.json', 'application/json'],
      ['interface.imbrique.json', 'application/json'],
    ]);
    expect(JSON.parse(appels[0]![1])).toEqual(documentExemple);
    expect(JSON.parse(appels[1]![1])).toMatchObject({ format: 'pivot-imbrique', racine: { id: 'racine' } });
  });

  it('un document imbriqué SANS identifiants, collé dans l’éditeur JSON, remplace le document', async () => {
    const { utilisateur, service } = monter();
    await utilisateur.click(screen.getByRole('button', { name: 'Modifier' }));
    const imbrique = {
      format: 'pivot-imbrique',
      versionMetamodele: 3,
      racine: { composant: 'Conteneur', proprietes: {}, enfants: [{ composant: 'Bouton', proprietes: { libelle: 'Collé' } }] },
    };
    fireEvent.change(screen.getByLabelText('Modèle pivot (JSON) en édition'), { target: { value: JSON.stringify(imbrique) } });
    await utilisateur.click(screen.getByRole('button', { name: 'Appliquer' }));
    const doc = service.lireDocument();
    expect(Object.values(doc.noeuds).map((n) => n.composant).sort()).toEqual(['Bouton', 'Conteneur']);
    expect(screen.getByRole('button', { name: 'Collé' })).toBeTruthy();
    // Comme tout remplacement : annulable.
    await utilisateur.keyboard('{Control>}z{/Control}');
    expect(service.lireDocument()).toEqual(documentExemple);
  });

  it('un document imbriqué invalide est refusé, et l’erreur dit OÙ', async () => {
    const { utilisateur, service } = monter();
    await utilisateur.click(screen.getByRole('button', { name: 'Imbriqué' }));
    await utilisateur.click(screen.getByRole('button', { name: 'Modifier' }));
    const zone = screen.getByLabelText('Modèle pivot (JSON) en édition') as HTMLTextAreaElement;
    expect(JSON.parse(zone.value)).toMatchObject({ format: 'pivot-imbrique' }); // le brouillon suit le format affiché
    fireEvent.change(zone, { target: { value: zone.value.replace('"Bouton"', '"Carrousel"') } });
    await utilisateur.click(screen.getByRole('button', { name: 'Appliquer' }));
    const alerte = screen.getByRole('alert');
    expect(alerte.textContent).toContain('COMPOSANT_INCONNU');
    expect(alerte.textContent).toContain('racine.enfants[1].enfants[0]');
    expect(service.lireDocument()).toEqual(documentExemple);
  });
});

// ---------------------------------------------------------------------------
// Phase 5 : 23 composants, palette par rubriques, zone libre.
// ---------------------------------------------------------------------------

/** Une zone libre (z) avec un Bouton (b) en (16, 16) : le document de départ des tests de placement. */
const documentLibre: DocumentPivot = {
  versionMetamodele: 3,
  racineId: 'z',
  noeuds: {
    z: { id: 'z', composant: 'ZoneLibre', proprietes: { hauteur: 400 }, parentId: null, enfants: ['b'] },
    b: { id: 'b', composant: 'Bouton', proprietes: { libelle: 'Bouger', x: 16, y: 16 }, parentId: 'z', enfants: [] },
  },
};

/** Événement de glissement avec une position de souris (jsdom ne la transmet pas seul). */
function glisserA(element: Element, type: 'dragOver' | 'drop', x: number, y: number) {
  const evenement = createEvent[type](element);
  Object.defineProperty(evenement, 'clientX', { value: x });
  Object.defineProperty(evenement, 'clientY', { value: y });
  fireEvent(element, evenement);
}

describe('Phase 5 — palette par rubriques et nouveaux composants', () => {
  it('la palette est rangée en 7 rubriques et propose 39 entrées (26 composants + Ligne + Colonne + 11 formes ; phase 19 : Modale, Onglets)', () => {
    monter();
    const rubriques = screen.getAllByRole('group').filter((g) => g.closest('.palette'));
    expect(rubriques.map((g) => g.getAttribute('aria-label'))).toEqual([
      'Conteneurs', 'Typographie', 'Formulaires', 'Actions', 'Affichage de données', 'Formes', 'Structure',
    ]);
    expect(rubriques.flatMap((g) => within(g).getAllByRole('button'))).toHaveLength(39);
  });

  it('« + Ligne » ajoute un Conteneur DÉJÀ en ligne, en une seule étape (un seul Ctrl+Z)', async () => {
    const { utilisateur, service } = monter();
    await utilisateur.click(screen.getByRole('button', { name: '+ Ligne' }));
    expect(jsonAffiche().noeuds['n1']).toMatchObject({ composant: 'Conteneur', proprietes: { direction: 'ligne' } });
    service.annuler();
    expect(service.lireDocument()).toEqual(documentExemple);
  });

  it('chaque composant de la palette s’ajoute et s’affiche dans le canevas', async () => {
    const { utilisateur } = monter();
    const boutons = within(document.querySelector('.palette') as HTMLElement).getAllByRole('button');
    for (const bouton of boutons) await utilisateur.click(bouton);
    // Les conteneurs reçoivent les ajouts suivants : on compte simplement les nœuds créés.
    expect(Object.keys(jsonAffiche().noeuds)).toHaveLength(5 + 39);
    expect(screen.queryByText(/Composant inconnu/)).toBeNull();
  });

  it('en édition, un champ est inerte : cliquer dessus SÉLECTIONNE le champ', async () => {
    const { utilisateur } = monter();
    await utilisateur.click(screen.getByRole('button', { name: '+ Case à cocher' }));
    await utilisateur.click(elementCanevas('racine'));
    const caseACocher = elementCanevas('n1').querySelector('input') as HTMLInputElement;
    fireEvent.click(caseACocher);
    expect(caseACocher.checked).toBe(false); // l'étiquette n'a pas coché la case
    expect(screen.getByText('CaseACocher', { selector: '.proprietes-entete strong' })).toBeTruthy();
  });

  it('un lien ne fait jamais quitter l’éditeur', async () => {
    const { utilisateur } = monter();
    await utilisateur.click(screen.getByRole('button', { name: '+ Lien' }));
    const lien = elementCanevas('n1');
    expect(lien.tagName).toBe('A');
    expect(fireEvent.click(lien)).toBe(false); // false = navigation empêchée (preventDefault)
  });

  it('« Charger la vitrine » : les 25 composants, sans erreur, et l’export React fonctionne', async () => {
    const { utilisateur, telecharger } = monter();
    await utilisateur.click(screen.getByRole('button', { name: 'Charger la vitrine' }));
    const composants = new Set(Object.values(jsonAffiche().noeuds).map((n) => n.composant));
    expect(composants.size).toBe(25);
    expect(elementCanevas('v-tableau').querySelectorAll('tbody tr')).toHaveLength(3);
    expect(elementCanevas('v-liste').querySelectorAll(':scope > li')).toHaveLength(2);
    await utilisateur.click(screen.getByRole('button', { name: '⤓ Exporter React' }));
    expect(telecharger).toHaveBeenCalledTimes(1);
  });

  it('en aperçu, les champs sont de vrais champs (valeur de départ, case cochée)', async () => {
    const { utilisateur } = monter();
    await utilisateur.click(screen.getByRole('button', { name: 'Charger la vitrine' }));
    await utilisateur.click(screen.getByRole('button', { name: '👁 Aperçu' }));
    expect((elementCanevas('v-courriel').querySelector('input') as HTMLInputElement).value).toBe('awa@example.com');
    expect((elementCanevas('v-cgu').querySelector('input') as HTMLInputElement).checked).toBe(true);
    expect((elementCanevas('v-pays').querySelector('select') as HTMLSelectElement).value).toBe('Cameroun');
    expect((elementCanevas('v-message').querySelector('textarea') as HTMLTextAreaElement).value).toBe('Bonjour,\nje vous écris…');
  });
});

describe('Phase 5 — zone libre : on pose les éléments où l’on veut', () => {
  it('« Nouveau document » : une Application et sa page d’accueil, qui place librement (phase 8)', async () => {
    const { utilisateur } = monter();
    await utilisateur.click(screen.getByRole('button', { name: 'Nouveau document' }));
    expect(jsonAffiche().noeuds['nouvelle-racine']?.composant).toBe('Application');
    expect(jsonAffiche().noeuds['nouvelle-page']?.composant).toBe('Page');
  });

  it('un clic dans la palette ajoute en cascade (16, 16), puis (16, 60)…', async () => {
    const { utilisateur } = monter(JSON.parse(JSON.stringify(documentLibre)));
    await utilisateur.click(screen.getByRole('button', { name: '+ Texte' }));
    await utilisateur.click(elementCanevas('z'));
    await utilisateur.click(screen.getByRole('button', { name: '+ Texte' }));
    expect(jsonAffiche().noeuds['n1']?.proprietes).toMatchObject({ x: 16, y: 60 }); // 1 enfant avant lui
    expect(jsonAffiche().noeuds['n2']?.proprietes).toMatchObject({ x: 16, y: 104 });
  });

  it('glisser un élément DÉJÀ posé : il reste EXACTEMENT là où on le lâche (au pixel), et Ctrl+Z le remet', () => {
    const { service } = monter(JSON.parse(JSON.stringify(documentLibre)));
    fireEvent.dragStart(elementCanevas('b'));
    glisserA(elementCanevas('z'), 'dragOver', 203, 118);
    expect(elementCanevas('z').className).toContain('depot-libre');
    expect(elementCanevas('z').querySelector('.marqueur-libre')?.textContent).toBe('203, 118');
    glisserA(elementCanevas('z'), 'drop', 203, 118);
    expect(jsonAffiche().noeuds['b']?.proprietes).toEqual({ libelle: 'Bouger', x: 203, y: 118 });
    expect(elementCanevas('b').style.left).toBe('203px');
    service.annuler();
    expect(service.lireDocument().noeuds['b']?.proprietes).toMatchObject({ x: 16, y: 16 });
  });

  it('glisser depuis la palette vers un point de la zone libre', () => {
    monter(JSON.parse(JSON.stringify(documentLibre)));
    fireEvent.dragStart(screen.getByRole('button', { name: '+ Image' }));
    glisserA(elementCanevas('z'), 'drop', 64, 300);
    expect(jsonAffiche().noeuds['n1']).toMatchObject({ composant: 'Image', parentId: 'z', proprietes: { x: 64, y: 300 } });
  });

  it('la position ne peut pas être négative', () => {
    monter(JSON.parse(JSON.stringify(documentLibre)));
    fireEvent.dragStart(screen.getByRole('button', { name: '+ Texte' }));
    glisserA(elementCanevas('z'), 'drop', -40, -10);
    expect(jsonAffiche().noeuds['n1']?.proprietes).toMatchObject({ x: 0, y: 0 });
  });

  it('le panneau montre la position (propriétés attachées) ; on peut la saisir', async () => {
    const { utilisateur } = monter(JSON.parse(JSON.stringify(documentLibre)));
    await utilisateur.click(elementCanevas('b'));
    expect(screen.getByText('Position dans : Zone libre')).toBeTruthy();
    const champX = screen.getByLabelText('Position X (px)');
    await utilisateur.clear(champX);
    await utilisateur.type(champX, '48');
    expect(jsonAffiche().noeuds['b']?.proprietes['x']).toBe(48);
  });

  it('les flèches du clavier déplacent l’élément sélectionné (1 px, Maj : 8 px)', async () => {
    const { utilisateur } = monter(JSON.parse(JSON.stringify(documentLibre)));
    await utilisateur.click(elementCanevas('b'));
    await utilisateur.keyboard('{ArrowRight}{ArrowRight}{ArrowDown}{Shift>}{ArrowLeft}{/Shift}');
    expect(jsonAffiche().noeuds['b']?.proprietes).toMatchObject({ x: 10, y: 17 }); // 16 + 1 + 1 − 8 ; 16 + 1
  });

  it('phase 6 : un tout petit glissement (3 px) déplace de 3 px', () => {
    monter(JSON.parse(JSON.stringify(documentLibre)));
    fireEvent.dragStart(elementCanevas('b'));
    glisserA(elementCanevas('z'), 'drop', 19, 18);
    expect(jsonAffiche().noeuds['b']?.proprietes).toMatchObject({ x: 19, y: 18 });
  });

  it('phase 6 : « Grille 8 px » active le magnétisme ; Alt l’inverse le temps d’un geste', async () => {
    const { utilisateur } = monter(JSON.parse(JSON.stringify(documentLibre)));
    const bouton = screen.getByRole('button', { name: '⌗ Grille 8 px' });
    expect(bouton.getAttribute('aria-pressed')).toBe('false');
    await utilisateur.click(bouton);
    expect(bouton.getAttribute('aria-pressed')).toBe('true');
    expect(canevas().className).toContain('avec-grille');
    fireEvent.dragStart(elementCanevas('b'));
    glisserA(elementCanevas('z'), 'drop', 203, 118);
    expect(jsonAffiche().noeuds['b']?.proprietes).toMatchObject({ x: 200, y: 120 });
    // Avec Alt : au pixel, malgré la grille.
    fireEvent.dragStart(elementCanevas('b'));
    const lacher = createEvent.drop(elementCanevas('z'));
    Object.defineProperties(lacher, { clientX: { value: 205 }, clientY: { value: 117 }, altKey: { value: true } });
    fireEvent(elementCanevas('z'), lacher);
    expect(jsonAffiche().noeuds['b']?.proprietes).toMatchObject({ x: 205, y: 117 });
  });

  it('sortir un élément de la zone libre (vers un conteneur) lui retire x et y', () => {
    const doc: DocumentPivot = {
      ...documentLibre,
      noeuds: {
        ...documentLibre.noeuds,
        z: { id: 'z', composant: 'ZoneLibre', proprietes: { hauteur: 400 }, parentId: null, enfants: ['b', 'c'] },
        c: { id: 'c', composant: 'Conteneur', proprietes: { x: 300, y: 16 }, parentId: 'z', enfants: [] },
      },
    };
    monter(JSON.parse(JSON.stringify(doc)));
    const ligneArbre = (id: string) => document.querySelector(`[data-arbre-id="${id}"]`) as HTMLElement;
    fireEvent.dragStart(ligneArbre('b'));
    fireEvent.dragOver(ligneArbre('c'));
    fireEvent.drop(ligneArbre('c'));
    expect(jsonAffiche().noeuds['b']?.parentId).toBe('c');
    expect(jsonAffiche().noeuds['b']?.proprietes).toEqual({ libelle: 'Bouger' });
  });
});

describe('Phase 7 — redimensionner en tirant', () => {
  /** Tire une poignée de (dx, dy) : pointerdown, pointermove, pointerup, avec positions. */
  function tirer(poignee: Element, dx: number, dy: number, alt = false) {
    const evenement = (type: 'pointerDown' | 'pointerMove' | 'pointerUp', x: number, y: number) => {
      const ev = createEvent[type](poignee);
      Object.defineProperties(ev, { clientX: { value: x }, clientY: { value: y }, altKey: { value: alt }, pointerId: { value: 1 } });
      fireEvent(poignee, ev);
    };
    evenement('pointerDown', 0, 0);
    evenement('pointerMove', dx / 2, dy / 2);
    evenement('pointerMove', dx, dy);
    evenement('pointerUp', dx, dy);
  }
  const poignee = (sens: string) => canevas().querySelector(`[data-poignee="${sens}"]`) as HTMLElement;

  it('un élément sélectionné dans une zone libre a un cadre avec 8 poignées (phase 14 : bords et coins)', async () => {
    const { utilisateur } = monter(JSON.parse(JSON.stringify(documentLibre)));
    expect(canevas().querySelector('.cadre-redimensionnement')).toBeNull();
    await utilisateur.click(elementCanevas('b'));
    expect([...canevas().querySelectorAll('.poignee')].map((p) => p.getAttribute('data-poignee'))).toEqual(['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']);
  });

  it('phase 14 : tirer le bord GAUCHE ou le coin haut gauche d’un élément placé : le bord opposé reste, x / y suivent', async () => {
    const { utilisateur, service } = monter(JSON.parse(JSON.stringify(documentLibre)));
    await utilisateur.click(elementCanevas('b')); // placé en (16, 16) ; jsdom : taille de départ 0
    tirer(poignee('nw'), -12, -10);
    expect(service.lireDocument().noeuds['b']?.proprietes).toMatchObject({ largeur: 12, hauteur: 10, x: 4, y: 6 });
    expect(elementCanevas('b').style.left).toBe('4px');
    await utilisateur.click(screen.getByRole('button', { name: '↶ Annuler' })); // un seul pour la taille ET la position
    expect(service.lireDocument().noeuds['b']?.proprietes).toMatchObject({ x: 16, y: 16 });
    // Le bord gauche ne sort pas de la zone : x s'arrête à 0.
    tirer(poignee('w'), -40, 0);
    expect(service.lireDocument().noeuds['b']?.proprietes).toMatchObject({ largeur: 16, x: 0, y: 16 });
  });

  it('phase 17 : la poignée de rotation fait tourner l’élément, en UNE commande ; Maj par 15°', async () => {
    const { utilisateur, service } = monter(JSON.parse(JSON.stringify(documentLibre)));
    await utilisateur.click(elementCanevas('b'));
    const rot = poignee('rotation');
    expect(rot).toBeTruthy();
    // jsdom : l'élément mesure 0 × 0 en (0, 0) ; tirer vers la droite et un peu en dessous ≈ 100°.
    tirer(rot, 100, 18);
    expect(service.lireDocument().noeuds['b']?.proprietes['rotation']).toBe(100);
    expect(elementCanevas('b').style.transform).toBe('rotate(100deg)');
    expect((canevas().querySelector('.cadre-redimensionnement') as HTMLElement).style.transform).toBe('rotate(100deg)'); // le cadre tourne aussi
    await utilisateur.click(screen.getByRole('button', { name: '↶ Annuler' }));
    expect(service.lireDocument().noeuds['b']?.proprietes['rotation'] ?? 0).toBe(0);
    // Le panneau aussi : « Rotation (°) ».
    const champ = screen.getByLabelText('Rotation (°)');
    await utilisateur.clear(champ);
    await utilisateur.type(champ, '-15');
    expect(elementCanevas('b').style.transform).toBe('rotate(-15deg)');
  });

  it('phase 17 : une page ne tourne pas (pas de poignée de rotation)', async () => {
    const { utilisateur } = monter(JSON.parse(JSON.stringify(documentSite)));
    await utilisateur.click(elementCanevas('a-titre'));
    expect(poignee('rotation')).toBeTruthy();
    expect(catalogue.trouverPropriete('Page', 'rotation')).toBeUndefined();
  });

  it('phase 14 : en flux, le bord gauche change la largeur, sans position', async () => {
    const { utilisateur, service } = monter();
    await utilisateur.click(elementCanevas('b1'));
    tirer(poignee('w'), -20, 5);
    const p = service.lireDocument().noeuds['b1']?.proprietes ?? {};
    expect(p['largeur']).toBe(20);
    expect(p['x']).toBeUndefined();
  });

  it('phase 10 : un cadre pour TOUT élément (ici dans un Conteneur), mais pas pour la racine affichée', async () => {
    const { utilisateur } = monter();
    await utilisateur.click(elementCanevas('b1')); // dans un Conteneur, en flux
    expect(canevas().querySelectorAll('.poignee')).toHaveLength(8);
    await utilisateur.click(elementCanevas('racine'));
    expect(canevas().querySelector('.cadre-redimensionnement')).toBeNull();
  });

  it('phase 10 : redimensionner un élément EN FLUX, puis saisir sa taille au clavier', async () => {
    const { utilisateur } = monter();
    await utilisateur.click(elementCanevas('b1'));
    tirer(poignee('se'), 150, 44);
    expect(jsonAffiche().noeuds['b1']?.proprietes).toMatchObject({ largeur: 150, hauteur: 44 });
    expect(elementCanevas('b1').style.width).toBe('150px');
    const champ = screen.getByLabelText('Largeur (px)');
    await utilisateur.clear(champ);
    await utilisateur.type(champ, '90');
    expect(elementCanevas('b1').style.width).toBe('90px');
  });

  it('phase 10 : une couleur de fond sur n’importe quel élément, de la palette ou personnalisée', async () => {
    const { utilisateur } = monter();
    await utilisateur.click(elementCanevas('t1'));
    await utilisateur.selectOptions(screen.getByLabelText('Couleur de fond'), 'Personnalisée…');
    fireEvent.change(screen.getByLabelText('Couleur personnalisée'), { target: { value: '#ffcc00' } });
    expect(jsonAffiche().noeuds['t1']?.proprietes['fond']).toBe('#ffcc00');
    expect(elementCanevas('t1').style.backgroundColor).toBe('rgb(255, 204, 0)');
  });

  it('tirer le coin : largeur ET hauteur en UNE commande (un seul Ctrl+Z)', async () => {
    const { utilisateur, service } = monter(JSON.parse(JSON.stringify(documentLibre)));
    await utilisateur.click(elementCanevas('b'));
    tirer(poignee('se'), 123, 41); // jsdom : taille de départ 0
    expect(jsonAffiche().noeuds['b']?.proprietes).toMatchObject({ largeur: 123, hauteur: 41 });
    expect(elementCanevas('b').style.width).toBe('123px');
    service.annuler();
    expect(service.lireDocument().noeuds['b']?.proprietes['largeur']).toBeUndefined(); // comme avant le geste
  });

  it('le bord droit ne change que la largeur ; la grille arrondit à 8 px', async () => {
    const { utilisateur } = monter(JSON.parse(JSON.stringify(documentLibre)));
    await utilisateur.click(screen.getByRole('button', { name: '⌗ Grille 8 px' }));
    await utilisateur.click(elementCanevas('b'));
    tirer(poignee('e'), 123, 41);
    expect(jsonAffiche().noeuds['b']?.proprietes).toMatchObject({ largeur: 120 });
    expect(jsonAffiche().noeuds['b']?.proprietes['hauteur']).toBeUndefined(); // seule la largeur est écrite
  });

  it('le panneau montre la taille ; 0 = taille automatique', async () => {
    const { utilisateur } = monter(JSON.parse(JSON.stringify(documentLibre)));
    await utilisateur.click(elementCanevas('b'));
    expect(screen.getByLabelText('Largeur (px)')).toBeTruthy();
    expect(screen.getByLabelText('Hauteur (px)')).toBeTruthy();
    expect(screen.getByText(/0 = taille automatique/)).toBeTruthy();
  });
});

describe('Phase 8 — plusieurs pages et navigation', () => {
  const site = () => JSON.parse(JSON.stringify(documentSite)) as DocumentPivot;
  const onglet = (nom: RegExp) => within(screen.getByRole('tablist', { name: 'Pages de l’application' })).getByRole('tab', { name: nom });

  it('un document sans pages n’a pas de barre de pages', () => {
    monter();
    expect(screen.queryByRole('tablist', { name: 'Pages de l’application' })).toBeNull();
  });

  it('le site : un onglet par page ; le canevas n’affiche QUE la page courante', () => {
    monter(site());
    expect(within(screen.getByRole('tablist', { name: 'Pages de l’application' })).getAllByRole('tab').map((t) => t.textContent)).toEqual(['Accueil/', 'Services/services', 'Contact/contact']);
    expect(onglet(/Accueil/).getAttribute('aria-selected')).toBe('true');
    expect(elementCanevas('a-bouton')).not.toBeNull();
    expect(elementCanevas('c-champ')).toBeNull(); // sur la page Contact
  });

  it('cliquer un onglet affiche la page et la sélectionne (titre, chemin dans le panneau)', async () => {
    const { utilisateur } = monter(site());
    await utilisateur.click(onglet(/Contact/));
    expect(elementCanevas('c-champ')).not.toBeNull();
    expect(elementCanevas('a-bouton')).toBeNull();
    expect((screen.getByLabelText(/^Chemin \(adresse\)/) as HTMLInputElement).value).toBe('/contact');
  });

  it('« + Page » ajoute une page au chemin libre et l’affiche', async () => {
    const { utilisateur } = monter(site());
    await utilisateur.click(screen.getByRole('button', { name: '+ Page' }));
    const nouvelle = Object.values(jsonAffiche().noeuds).find((n) => n.proprietes['chemin'] === '/page-2');
    expect(nouvelle).toMatchObject({ composant: 'Page', parentId: 'site', proprietes: { titre: 'Page 2' } });
    expect(onglet(/Page 2/).getAttribute('aria-selected')).toBe('true');
  });

  it('la palette ajoute dans la PAGE affichée (jamais dans l’Application) ; ni Page ni Application dans la palette', async () => {
    const { utilisateur } = monter(site());
    expect(screen.queryByRole('button', { name: '+ Page' })).not.toBeNull(); // c'est le bouton de la barre
    expect(within(document.querySelector('.palette') as HTMLElement).queryByRole('button', { name: /Application|^\+ Page$/ })).toBeNull();
    await utilisateur.click(onglet(/Services/));
    await utilisateur.click(canevas()); // désélectionner
    await utilisateur.click(screen.getByRole('button', { name: '+ Badge' }));
    const badge = Object.values(jsonAffiche().noeuds).find((n) => n.composant === 'Badge' && n.id !== 'a-fidele'); // le site a déjà un badge (phase 19)
    expect(badge?.parentId).toBe('p-services');
  });

  it('sélectionner dans l’arbre un élément d’une autre page affiche cette page', async () => {
    const { utilisateur } = monter(site());
    await utilisateur.click(document.querySelector('[data-arbre-id="c-retour"]') as HTMLElement);
    expect(onglet(/Contact/).getAttribute('aria-selected')).toBe('true');
    expect(elementCanevas('c-retour')).not.toBeNull();
  });

  it('en APERÇU, un bouton vers une page l’affiche ; un lien aussi', async () => {
    const { utilisateur } = monter(site());
    await utilisateur.click(screen.getByRole('button', { name: '👁 Aperçu' }));
    await utilisateur.click(screen.getByRole('button', { name: 'Découvrir nos services' }));
    expect(elementCanevas('s-titre')).not.toBeNull();
    await utilisateur.click(within(canevas()).getByRole('link', { name: 'Contact' }));
    expect(elementCanevas('c-champ')).not.toBeNull();
  });

  it('en ÉDITION, cliquer un bouton le sélectionne, sans changer de page', async () => {
    const { utilisateur } = monter(site());
    await utilisateur.click(elementCanevas('a-bouton'));
    expect(elementCanevas('a-bouton')).not.toBeNull();
    expect(screen.getByLabelText('Aller à la page (au clic)')).toBeTruthy();
  });

  it('le panneau propose les pages pour « Aller à la page »', async () => {
    const { utilisateur } = monter(site());
    await utilisateur.click(elementCanevas('a-bouton'));
    const liste = screen.getByLabelText('Aller à la page (au clic)') as HTMLSelectElement;
    expect([...liste.options].map((o) => o.textContent)).toEqual(['(aucune)', 'Accueil (/)', 'Services (/services)', 'Contact (/contact)']);
    await utilisateur.selectOptions(liste, 'p-contact');
    expect(jsonAffiche().noeuds['a-bouton']?.proprietes['versPage']).toBe('p-contact');
  });

  it('supprimer une page vide les références vers elle ; la dernière page ne se supprime pas', async () => {
    const { utilisateur } = monter(site());
    await utilisateur.click(onglet(/Services/));
    await utilisateur.click(screen.getByRole('button', { name: 'Supprimer' }));
    expect(jsonAffiche().noeuds['a-bouton']?.proprietes['versPage']).toBe('');
    await utilisateur.click(onglet(/Contact/));
    await utilisateur.click(screen.getByRole('button', { name: 'Supprimer' }));
    await utilisateur.click(onglet(/Accueil/));
    expect((screen.getByRole('button', { name: 'Supprimer' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('chemin déjà pris : refusé, avec un message clair', async () => {
    const { utilisateur } = monter(site());
    await utilisateur.click(onglet(/Contact/));
    fireEvent.change(screen.getByLabelText(/^Chemin \(adresse\)/), { target: { value: '/services' } });
    expect(screen.getByRole('alert').textContent).toContain('VALEUR_EN_DOUBLE');
    expect(jsonAffiche().noeuds['p-contact']?.proprietes['chemin']).toBe('/contact'); // inchangé
  });
});

describe('Phase 8 — saisie d’un chemin (brouillon)', () => {
  it('on peut TAPER un nouveau chemin en passant par des valeurs intermédiaires invalides', async () => {
    const { utilisateur } = monter(JSON.parse(JSON.stringify(documentSite)));
    await utilisateur.click(within(screen.getByRole('tablist', { name: 'Pages de l’application' })).getByRole('tab', { name: /Contact/ }));
    const chemin = screen.getByLabelText(/^Chemin \(adresse\)/) as HTMLInputElement;
    await utilisateur.clear(chemin); // « » : forme invalide, refusée… mais le champ reste vide
    expect(chemin.value).toBe('');
    await utilisateur.type(chemin, '/aide'); // « / » est pris par l'accueil : refusé, puis « /a »… accepté
    expect(chemin.value).toBe('/aide');
    expect(jsonAffiche().noeuds['p-contact']?.proprietes['chemin']).toBe('/aide');
  });

  it('en quittant le champ sur une valeur refusée, il reprend la valeur du modèle', async () => {
    const { utilisateur } = monter(JSON.parse(JSON.stringify(documentSite)));
    await utilisateur.click(within(screen.getByRole('tablist', { name: 'Pages de l’application' })).getByRole('tab', { name: /Contact/ }));
    const chemin = screen.getByLabelText(/^Chemin \(adresse\)/) as HTMLInputElement;
    await utilisateur.clear(chemin);
    await utilisateur.type(chemin, '/');
    expect(screen.getByRole('alert').textContent).toContain('VALEUR_EN_DOUBLE');
    await utilisateur.tab();
    expect(chemin.value).toBe('/contact');
  });
});

describe('Phase 9 — le thème de l’application', () => {
  it('« 🎨 Thème » sélectionne l’application : son nom et 8 sélecteurs de couleur', async () => {
    const { utilisateur } = monter(JSON.parse(JSON.stringify(documentSite)));
    await utilisateur.click(screen.getByRole('button', { name: '🎨 Thème' }));
    expect(screen.getByText('Application', { selector: '.proprietes-entete strong' })).toBeTruthy();
    expect(document.querySelectorAll('.proprietes input[type="color"]')).toHaveLength(8);
    expect(within(screen.getByRole('tablist', { name: 'Pages de l’application' })).getByRole('tab', { name: /Accueil/ }).getAttribute('aria-selected')).toBe('true'); // la page reste affichée
  });

  it('changer la couleur primaire change TOUS les boutons primaires du canevas', async () => {
    const { utilisateur } = monter(JSON.parse(JSON.stringify(documentSite)));
    await utilisateur.click(screen.getByRole('button', { name: '🎨 Thème' }));
    fireEvent.change(screen.getByLabelText('Couleur primaire'), { target: { value: '#0f766e' } });
    expect(jsonAffiche().noeuds['site']?.proprietes['couleurPrimaire']).toBe('#0f766e');
    expect(elementCanevas('a-bouton').style.backgroundColor).toBe('rgb(15, 118, 110)');
  });
});

describe('Phase 12 — ergonomie : listes, tableaux, panneaux', () => {
  it('les options se gèrent ligne par ligne : ajouter, modifier, déplacer, supprimer', async () => {
    const { utilisateur } = monter();
    await utilisateur.click(screen.getByRole('button', { name: '+ Liste déroulante' }));
    expect(screen.getAllByLabelText(/^Option \d$/)).toHaveLength(3);
    await utilisateur.click(screen.getByRole('button', { name: '+ Ajouter une option' }));
    const quatre = screen.getByLabelText('Option 4');
    await utilisateur.clear(quatre);
    await utilisateur.type(quatre, 'Côte d’Ivoire'); // l'espace au milieu reste (brouillon)
    expect(jsonAffiche().noeuds['n1']?.proprietes['options']).toBe('Option 1\nOption 2\nOption 3\nCôte d’Ivoire');
    await utilisateur.click(screen.getByRole('button', { name: 'Monter l’option 4' }));
    await utilisateur.click(screen.getByRole('button', { name: 'Supprimer l’option 1' }));
    expect(jsonAffiche().noeuds['n1']?.proprietes['options']).toBe('Option 2\nCôte d’Ivoire\nOption 3');
  });

  it('l’option choisie se prend dans la liste des options', async () => {
    const { utilisateur } = monter();
    await utilisateur.click(screen.getByRole('button', { name: '+ Boutons radio' }));
    const choix = screen.getByLabelText('Option choisie au départ') as HTMLSelectElement;
    expect([...choix.options].map((o) => o.textContent)).toEqual(['(aucune)', 'Option 1', 'Option 2', 'Option 3']);
    await utilisateur.selectOptions(choix, 'Option 3');
    expect(jsonAffiche().noeuds['n1']?.proprietes['selection']).toBe('Option 3');
  });

  it('le tableau s’édite comme une grille : ajouter une ligne, une colonne, une cellule ; un seul Ctrl+Z par action', async () => {
    const { utilisateur, service } = monter();
    await utilisateur.click(screen.getByRole('button', { name: '+ Tableau' }));
    await utilisateur.click(screen.getByRole('button', { name: '+ Ajouter une ligne' }));
    await utilisateur.click(screen.getByRole('button', { name: '+ Ajouter une colonne' }));
    const n1 = () => jsonAffiche().noeuds['n1']!.proprietes;
    expect(n1()['entetes']).toBe('Nom;Rôle;Ville;Colonne 4');
    expect(String(n1()['lignes']).split('\n')).toHaveLength(3);
    await utilisateur.type(screen.getByLabelText('Ligne 3, colonne 1'), 'Nadia');
    expect(String(n1()['lignes']).split('\n')[2]).toBe('Nadia;;;');
    expect(elementCanevas('n1').querySelectorAll('tbody tr')).toHaveLength(3);
    expect(elementCanevas('n1').querySelectorAll('th')).toHaveLength(4);
    service.annuler(); // la dernière lettre
    expect(String(service.lireDocument().noeuds['n1']!.proprietes['lignes']).split('\n')[2]).toBe('Nadi;;;');
  });

  it('les panneaux se redimensionnent (ici au clavier : flèches de 16 px), et c’est retenu', async () => {
    const { utilisateur } = monter();
    const separateur = screen.getByRole('separator', { name: 'Largeur de la palette et de l’arbre' });
    separateur.focus();
    await utilisateur.keyboard('{ArrowRight}{ArrowRight}');
    expect((document.querySelector('.editeur') as HTMLElement).style.gridTemplateColumns).toBe('272px minmax(0, 1fr) 360px');
    expect(JSON.parse(localStorage.getItem('plateforme.disposition') ?? '{}')).toMatchObject({ gauche: 272 });
    const json = screen.getByRole('separator', { name: 'Hauteur du modèle pivot (JSON)' });
    json.focus();
    await utilisateur.keyboard('{ArrowUp}'); // vers le haut : le JSON grandit
    expect((document.querySelector('.section-json') as HTMLElement).style.flex).toBe('0 0 336px');
  });
});

describe('Phase 13 — images : téléverser, cadrer', () => {
  // Une vraie image PNG de 1 × 1 pixel.
  const OCTETS_PNG = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0));
  const png = (nom = 'photo.png', octets: Uint8Array = OCTETS_PNG) => new File([octets as Uint8Array<ArrayBuffer>], nom, { type: 'image/png' });
  const source = (service: EditeurApplicatif, id = 'n1') => String(service.lireDocument().noeuds[id]?.proprietes['source']);

  it('« Téléverser une image… » range l’image DANS le modèle (adresse data:) ; le canevas l’affiche', async () => {
    const { service, utilisateur } = monter();
    await utilisateur.click(screen.getByRole('button', { name: '+ Image' }));
    expect(screen.getByText(/Image d’exemple/)).toBeTruthy(); // le dessin par défaut n'est pas « téléversé »
    await utilisateur.upload(screen.getByLabelText(/^Image/), png());
    await screen.findByText(/Image téléversée · 70 o/);
    expect(source(service)).toMatch(/^data:image\/png;base64,iVBORw0KGgo/);
    expect(elementCanevas('n1').querySelector('img')?.getAttribute('src')).toBe(source(service));
    // « Utiliser une adresse » revient au champ d'adresse web.
    await utilisateur.click(screen.getByRole('button', { name: 'Utiliser une adresse' }));
    await utilisateur.type(screen.getByLabelText('Adresse web de l’image (URL)'), 'https://exemple.org/a.png');
    expect(source(service)).toBe('https://exemple.org/a.png');
  });

  it('un fichier qui n’est pas une image est refusé avec un message ; le modèle ne change pas', async () => {
    const { service, utilisateur } = monter();
    await utilisateur.click(screen.getByRole('button', { name: '+ Image' }));
    const avant = source(service);
    fireEvent.change(screen.getByLabelText(/^Image/), { target: { files: [new File(['bonjour'], 'notes.txt', { type: 'text/plain' })] } });
    expect(await screen.findByText(/« notes\.txt » n’est pas une image prise en charge/)).toBeTruthy();
    expect(source(service)).toBe(avant);
  });

  it('un fichier lâché SUR une image du canevas la remplace', async () => {
    const { service, utilisateur } = monter();
    await utilisateur.click(screen.getByRole('button', { name: '+ Image' }));
    const cible = elementCanevas('n1');
    const transfert = { types: ['Files'], files: [png()], dropEffect: 'none' };
    fireEvent.dragOver(cible, { dataTransfer: transfert });
    fireEvent.drop(cible, { dataTransfer: transfert });
    await vi.waitFor(() => expect(source(service)).toMatch(/^data:image\/png;base64,/));
  });

  it('cadrer : le point visible aux flèches (Maj : 10 %), le zoom ; une commande par geste ; rien ne touche l’image', async () => {
    const { service, utilisateur } = monter();
    await utilisateur.click(screen.getByRole('button', { name: '+ Image' }));
    const avant = source(service);
    const zone = screen.getByRole('group', { name: /Point visible de l’image/ });
    zone.focus();
    await utilisateur.keyboard('{Shift>}{ArrowRight}{/Shift}{ArrowUp}');
    const proprietes = () => service.lireDocument().noeuds['n1']!.proprietes;
    expect(proprietes()).toMatchObject({ cadrageX: 60, cadrageY: 49 });
    const zoom = screen.getByRole('slider');
    fireEvent.change(zoom, { target: { value: '150' } });
    expect(proprietes()['zoom']).toBe(100); // pas encore : la commande part au lâcher
    fireEvent.keyUp(zoom);
    expect(proprietes()['zoom']).toBe(150);
    expect(source(service)).toBe(avant);
    // Le canevas montre le cadrage : l'image grandit autour du point choisi.
    expect(elementCanevas('n1').querySelector('img')?.style.transform).toBe('scale(1.5)');
    expect(elementCanevas('n1').querySelector('img')?.style.objectPosition).toBe('60% 49%');
    // Un Ctrl+Z, tapé DANS le curseur (il n'a pas d'« annuler » à lui), annule le zoom seul.
    zoom.focus();
    await utilisateur.keyboard('{Control>}z{/Control}');
    expect(proprietes()['zoom']).toBe(100);
    expect(proprietes()['cadrageX']).toBe(60);
  });

  it('le panneau JSON abrège une grande image à l’affichage, mais « ⤓ » donne le JSON complet', async () => {
    const { service, utilisateur, telechargerUnFichier } = monter();
    await utilisateur.click(screen.getByRole('button', { name: '+ Image' }));
    await utilisateur.upload(screen.getByLabelText(/^Image/), png('grande.png', new Uint8Array(3000)));
    await vi.waitFor(() => expect(source(service).length).toBeGreaterThan(4000));
    const affiche = screen.getByLabelText('Modèle pivot (JSON)').textContent ?? '';
    expect(affiche).toContain('data:image/png;base64,AAAAAAAAAAAA… (3 Ko)');
    expect(affiche.length).toBeLessThan(source(service).length);
    await utilisateur.click(screen.getByRole('button', { name: 'Télécharger interface.pivot.json' }));
    expect(String(telechargerUnFichier.mock.calls[0]?.[1])).toContain(source(service));
  });

  it('stockage du navigateur plein : un avertissement, le document reste ouvert', () => {
    const service = new EditeurApplicatif(catalogue, new GenerateurSequentiel(), new DepotMemoire(documentExemple));
    render(<Editeur service={service} surveillerStockage={(ecouteur) => (ecouteur(true), () => {})} />);
    expect(screen.getByText('STOCKAGE_PLEIN')).toBeTruthy();
  });
});

describe('Phase 15 — mise en forme du texte', () => {
  it('la barre G I S ab met en forme TOUT l’élément ; les boutons disent leur état', async () => {
    const { service, utilisateur } = monter();
    await utilisateur.click(elementCanevas('b1'));
    const barre = screen.getByRole('toolbar', { name: 'Mise en forme du texte' });
    const gras = within(barre).getByRole('button', { name: 'Gras' });
    expect(gras.getAttribute('aria-pressed')).toBe('false');
    await utilisateur.click(gras);
    await utilisateur.click(within(barre).getByRole('button', { name: 'Italique' }));
    expect(service.lireDocument().noeuds['b1']?.proprietes).toMatchObject({ gras: true, italique: true });
    expect(gras.getAttribute('aria-pressed')).toBe('true');
    expect(elementCanevas('b1').style.fontWeight).toBe('700');
    expect(elementCanevas('b1').style.fontStyle).toBe('italic');
    await utilisateur.selectOptions(screen.getByLabelText('Police'), 'Georgia');
    expect(elementCanevas('b1').style.fontFamily).toContain('Georgia');
  });

  it('un PASSAGE d’un texte : sélectionner un mot, puis G (ou Ctrl+I) ; le canevas montre <strong>, <em>', async () => {
    const { service, utilisateur } = monter();
    await utilisateur.click(screen.getByRole('button', { name: '+ Texte' }));
    const zone = screen.getByLabelText(/^Contenu/) as HTMLTextAreaElement;
    await utilisateur.clear(zone);
    await utilisateur.type(zone, 'Un mot important');
    zone.setSelectionRange(7, 16);
    await utilisateur.click(screen.getByRole('button', { name: 'Gras (sélection)' }));
    expect(service.lireDocument().noeuds['n1']?.proprietes['contenu']).toBe('Un mot **important**');
    expect(elementCanevas('n1').querySelector('strong')?.textContent).toBe('important');
    zone.setSelectionRange(3, 6);
    await utilisateur.keyboard('{Control>}i{/Control}');
    expect(service.lireDocument().noeuds['n1']?.proprietes['contenu']).toBe('Un *mot* **important**');
    expect(elementCanevas('n1').querySelector('em')?.textContent).toBe('mot');
    // L'arbre montre le texte, sans les marqueurs.
    expect(screen.getByText('« Un mot important »')).toBeTruthy();
  });
});

describe('Phase 16 — les formes', () => {
  it('« + Cercle », « + Étoile »… : une Forme déjà réglée ; on change de forme sur les aperçus', async () => {
    const { service, utilisateur } = monter();
    await utilisateur.click(screen.getByRole('button', { name: '+ Étoile' }));
    const forme = () => service.lireDocument().noeuds['n1']!;
    expect(forme()).toMatchObject({ composant: 'Forme', proprietes: { forme: 'étoile' } });
    const choix = screen.getByRole('radiogroup', { name: 'Forme' });
    expect(within(choix).getAllByRole('radio').length).toBeGreaterThanOrEqual(25);
    expect(within(choix).getByRole('radio', { name: 'étoile' }).getAttribute('aria-checked')).toBe('true');
    await utilisateur.click(within(choix).getByRole('radio', { name: 'trapèze' }));
    expect(forme().proprietes['forme']).toBe('trapèze');
    const dessin = (elementCanevas('n1').firstElementChild as HTMLElement).style.clipPath;
    expect(dessin).toBe('polygon(22% 0%, 78% 0%, 100% 100%, 0% 100%)');
  });

  it('remplissage conique, contour : visibles dans le canevas', async () => {
    const { service, utilisateur } = monter();
    await utilisateur.click(screen.getByRole('button', { name: '+ Disque conique' }));
    expect((elementCanevas('n1').firstElementChild as HTMLElement).style.backgroundImage).toContain('conic-gradient');
    const contour = screen.getByLabelText('Contour (px)');
    await utilisateur.clear(contour);
    await utilisateur.type(contour, '3');
    expect(service.lireDocument().noeuds['n1']?.proprietes['contour']).toBe(3);
    expect(elementCanevas('n1').style.filter).toContain('drop-shadow(3px 0 0');
  });
});


describe('Phase 18 — la logique : variables, liaisons, actions', () => {
  it('le site : « Compter » en aperçu change la variable, les liaisons suivent, une notification s’affiche', async () => {
    const { utilisateur } = monter(JSON.parse(JSON.stringify(documentSite)));
    // En édition : les liaisons montrent les valeurs de DÉPART.
    expect(elementCanevas('a-compter').textContent).toBe('Compter (0)');
    expect(elementCanevas('a-compteur').textContent).toBe('Bonjour Awa, vous avez compté 0 fois.');
    await utilisateur.click(screen.getByRole('button', { name: '👁 Aperçu' }));
    await utilisateur.click(elementCanevas('a-compter'));
    await utilisateur.click(elementCanevas('a-compter'));
    expect(elementCanevas('a-compter').textContent).toBe('Compter (2)');
    expect(elementCanevas('a-compteur').textContent).toContain('compté 2 fois');
    expect(screen.getAllByText('Merci Awa !')).toHaveLength(2);
    // Revenir à l'édition, puis à l'aperçu : on repart des valeurs de départ.
    await utilisateur.click(screen.getByRole('button', { name: '✎ Revenir à l’édition' }));
    expect(elementCanevas('a-compter').textContent).toBe('Compter (0)');
  });

  it('« + Variable », puis un texte qui l’affiche et un bouton qui la change, sans écrire de syntaxe', async () => {
    const { utilisateur, service } = monter(JSON.parse(JSON.stringify(documentSite)));
    await utilisateur.click(screen.getByRole('button', { name: '+ Variable' }));
    const idVariable = Object.values(service.lireDocument().noeuds).find((n) => n.proprietes['nom'] === 'variable1')!.id;
    await utilisateur.selectOptions(screen.getByLabelText('Type'), 'nombre');
    await utilisateur.type(screen.getByLabelText('Valeur de départ'), '5');
    expect(service.lireDocument().noeuds[idVariable]?.proprietes).toMatchObject({ type: 'nombre', valeur: '5' });
    // Le texte de l'accueil : « Insérer une variable ».
    await utilisateur.click(elementCanevas('a-texte'));
    await utilisateur.selectOptions(screen.getByLabelText('Insérer une variable'), 'variable1');
    expect(service.lireDocument().noeuds['a-texte']?.proprietes['contenu']).toBe('Couture, retouches et créations sur mesure. {{ variable1 }}');
    expect(elementCanevas('a-texte').textContent).toBe('Couture, retouches et créations sur mesure. 5');
    // Le bouton « Découvrir » : une action « Modifier une variable ».
    await utilisateur.click(elementCanevas('a-bouton'));
    await utilisateur.click(screen.getByRole('button', { name: '+ Ajouter une action' }));
    await utilisateur.selectOptions(screen.getByLabelText('Variable de l’action 1'), 'variable1');
    const valeur = screen.getByLabelText('Nouvelle valeur de l’action 1');
    await utilisateur.clear(valeur);
    await utilisateur.type(valeur, 'variable1 * 2');
    expect(service.lireDocument().noeuds['a-bouton']?.proprietes['actions']).toBe('définir variable1 = variable1 * 2');
  });

  it('une expression fausse est refusée avec un message ; une variable utilisée ne se supprime pas', async () => {
    const { utilisateur, service } = monter(JSON.parse(JSON.stringify(documentSite)));
    await utilisateur.click(elementCanevas('a-texte'));
    const zone = screen.getByLabelText(/^Contenu/);
    await utilisateur.clear(zone);
    await utilisateur.type(zone, '{{{{ age }}'); // (« {{ » tape une accolade avec user-event)
    expect(screen.getByText(/la variable « age » n'existe pas/)).toBeTruthy();
    // Le modèle garde le dernier état ACCEPTÉ : « {{ age } » (sans la seconde accolade) n'était que du texte.
    expect(service.lireDocument().noeuds['a-texte']?.proprietes['contenu']).toBe('{{ age }');
    // La variable « visites » est utilisée par le compteur : la supprimer est refusé, avec la raison.
    const r = service.executer({ type: 'supprimer-noeud', id: 'v-visites' as never });
    expect(r.succes ? '' : r.erreurs[0]?.message).toMatch(/« visites » est encore utilisée \(par a-compter, a-compteur, a-fidele\)/);
  });
});

describe('Phase 19 — formulaire relié, affichage conditionnel, modale, onglets', () => {
  it('en aperçu : la modale s’ouvre, le champ relié change le prénom PARTOUT, « Valider » la ferme ; les onglets ; le badge à 3 visites', async () => {
    const { utilisateur } = monter(JSON.parse(JSON.stringify(documentSite)));
    // En édition : la modale fermée n'est pas affichée ; le badge (0 visite) est estompé.
    expect(elementCanevas('a-modale')).toBeNull();
    expect(elementCanevas('a-fidele').classList.contains('masque-condition')).toBe(true);
    expect(elementCanevas('a-o2').classList.contains('masque-condition')).toBe(true); // onglet « Retouches » non choisi
    await utilisateur.click(screen.getByRole('button', { name: '👁 Aperçu' }));
    expect(elementCanevas('a-fidele')).toBeNull(); // en aperçu : retiré
    expect(elementCanevas('a-o2')).toBeNull();
    // La modale.
    await utilisateur.click(elementCanevas('a-rdv'));
    const prenom = screen.getByLabelText('Votre prénom') as HTMLInputElement;
    expect(prenom.value).toBe('Awa');
    await utilisateur.clear(prenom);
    await utilisateur.type(prenom, 'Fatou');
    expect(screen.getByRole('heading', { name: 'Rendez-vous de Fatou' })).toBeTruthy();
    expect(elementCanevas('a-compteur').textContent).toContain('Bonjour Fatou');
    await utilisateur.click(screen.getByLabelText('Me rappeler la veille'));
    expect(elementCanevas('a-m-resume').textContent).toBe('Rappel : oui');
    await utilisateur.click(elementCanevas('a-m-valider'));
    expect(elementCanevas('a-modale')).toBeNull();
    expect(screen.getByText('Rendez-vous noté pour Fatou')).toBeTruthy();
    // Les onglets.
    await utilisateur.click(screen.getByRole('tab', { name: 'Retouches' }));
    expect(elementCanevas('a-o1')).toBeNull();
    expect(elementCanevas('a-o2').textContent).toContain('Ourlets');
    // Le badge apparaît à la 3e visite.
    for (let i = 0; i < 3; i++) await utilisateur.click(elementCanevas('a-compter'));
    expect(elementCanevas('a-fidele').textContent).toBe('Cliente fidèle');
  });

  it('en édition : sélectionner la modale dans l’arbre l’affiche (pour la modifier) ; « Relié à la variable » propose les variables', async () => {
    const { utilisateur, service } = monter(JSON.parse(JSON.stringify(documentSite)));
    await utilisateur.click(document.querySelector('[data-arbre-id="a-m-prenom"]') as HTMLElement);
    expect(elementCanevas('a-modale')).not.toBeNull();
    expect(elementCanevas('a-modale').style.position).toBe('absolute'); // dans le canevas, en édition
    const lie = screen.getByLabelText('Relié à la variable') as HTMLSelectElement;
    expect([...lie.options].map((o) => o.value)).toEqual(['', 'prenom', 'visites', 'rdv', 'rappel', 'onglet', 'prestations', 'nouvelle']);
    await utilisateur.selectOptions(lie, '');
    expect(service.lireDocument().noeuds['a-m-prenom']?.proprietes['lieA']).toBe('');
  });
});

describe('Phase 20 — listes répétées et données', () => {
  it('en aperçu : le tableau et la liste suivent les données ; « Ajouter » et « Retirer » changent la liste', async () => {
    const { utilisateur } = monter(JSON.parse(JSON.stringify(documentSite)));
    const lignes = () => elementCanevas('a-tarifs').querySelectorAll('tbody tr');
    expect(lignes()).toHaveLength(2);
    expect(lignes()[1]?.textContent).toBe('Robe sur mesure120');
    expect(elementCanevas('a-puces').querySelectorAll(':scope > li')).toHaveLength(2);
    await utilisateur.click(screen.getByRole('button', { name: '👁 Aperçu' }));
    await utilisateur.type(screen.getByLabelText('Nouvelle prestation'), 'Broderie');
    await utilisateur.click(screen.getByRole('button', { name: 'Ajouter' }));
    expect(lignes()).toHaveLength(3);
    expect(screen.getByRole('heading', { name: 'Nos tarifs (3)' })).toBeTruthy();
    expect((screen.getByLabelText('Nouvelle prestation') as HTMLInputElement).value).toBe(''); // remis à vide par l'action
    const puces = () => [...elementCanevas('a-puces').querySelectorAll(':scope > li')].map((li) => li.textContent);
    expect(puces()).toEqual(['1. Ourlet : 15 €Retirer', '2. Robe sur mesure : 120 €Retirer', '3. Broderie : 0 €Retirer']);
    // « Retirer » sur la PREMIÈRE puce : index = 0.
    await utilisateur.click(screen.getAllByRole('button', { name: 'Retirer' })[0]!);
    expect(puces()).toEqual(['1. Robe sur mesure : 120 €Retirer', '2. Broderie : 0 €Retirer']);
    expect(lignes()).toHaveLength(2);
  });
});


describe('Phase 21 — requêtes (API)', () => {
  /** Un petit site : une requête appelée « au chargement » de la page, et par un bouton (POST). */
  const documentApi = (): DocumentPivot =>
    ({
      versionMetamodele: 3,
      racineId: 'app',
      noeuds: {
        app: { id: 'app', composant: 'Application', proprietes: { nom: 'Météo' }, parentId: null, enfants: ['p', 'v-temps', 'v-charge', 'r-meteo', 'r-avis'] },
        'v-temps': { id: 'v-temps', composant: 'Variable', proprietes: { nom: 'temps', type: 'nombre', valeur: '0' }, parentId: 'app', enfants: [] },
        'v-charge': { id: 'v-charge', composant: 'Variable', proprietes: { nom: 'charge', type: 'booléen', valeur: 'faux' }, parentId: 'app', enfants: [] },
        'r-meteo': {
          id: 'r-meteo',
          composant: 'Requete',
          proprietes: { nom: 'meteo', adresse: 'https://api.test/meteo', extraire: 'reponse.temp', resultat: 'temps', chargement: 'charge' },
          parentId: 'app',
          enfants: [],
        },
        'r-avis': { id: 'r-avis', composant: 'Requete', proprietes: { nom: 'avis', methode: 'POST', adresse: 'https://api.test/avis', corps: '{note: temps}' }, parentId: 'app', enfants: [] },
        p: { id: 'p', composant: 'Page', proprietes: { titre: 'Accueil', chemin: '/', auChargement: 'appeler meteo' }, parentId: 'app', enfants: ['t', 'b'] },
        t: { id: 't', composant: 'Texte', proprietes: { contenu: '{{ charge ? "…" : temps + " °C" }}' }, parentId: 'p', enfants: [] },
        b: { id: 'b', composant: 'Bouton', proprietes: { libelle: 'Envoyer', actions: 'appeler avis\nnotifier "Envoyé : " + temps' }, parentId: 'p', enfants: [] },
      },
    }) as unknown as DocumentPivot;

  it('en aperçu : « au chargement » appelle l’API, la réponse extraite s’affiche ; un bouton envoie un POST puis notifie', async () => {
    const appels: [string, unknown][] = [];
    const recuperer = vi.fn(async (adresse: string, options: unknown) => {
      appels.push([adresse, options]);
      return { ok: true, status: 200, text: async () => (adresse.endsWith('meteo') ? '{"temp": 31}' : '') };
    });
    const service = new EditeurApplicatif(catalogue, new GenerateurSequentiel(), new DepotMemoire(documentApi()));
    const utilisateur = userEvent.setup();
    render(<Editeur service={service} recuperer={recuperer} />);
    expect(elementCanevas('t').textContent).toBe('0 °C'); // en édition : aucune requête
    expect(recuperer).not.toHaveBeenCalled();
    await utilisateur.click(screen.getByRole('button', { name: '👁 Aperçu' }));
    await vi.waitFor(() => expect(elementCanevas('t').textContent).toBe('31 °C'));
    await utilisateur.click(elementCanevas('b'));
    await screen.findByText('Envoyé : 31');
    expect(appels).toEqual([
      ['https://api.test/meteo', { method: 'GET' }],
      ['https://api.test/avis', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"note":31}' }],
    ]);
  });

  it('l’éditeur d’actions propose « Appeler une requête » avec la liste des requêtes ; « + Requête » en crée une', async () => {
    const { utilisateur, service } = monter(documentApi());
    await utilisateur.click(elementCanevas('b'));
    expect((screen.getByLabelText('Requête de l’action 1') as HTMLSelectElement).value).toBe('avis');
    await utilisateur.click(screen.getByRole('button', { name: '+ Requête' }));
    expect(Object.values(service.lireDocument().noeuds).filter((n) => n.composant === 'Requete').map((n) => n.proprietes['nom'])).toEqual(['meteo', 'avis', 'requete1']);
  });
});
