// Phase 18 : le JavaScript généré pour la logique a EXACTEMENT la sémantique de
// l'interprète du noyau. On exécute les aides et le code produit, et l'on compare.
import { describe, expect, it } from 'vitest';
import { analyserExpression, evaluer } from '@plateforme/noyau';
import { actionsJs, AIDES_LOGIQUE_JS, APPELS_JS, etatDeDepartJs, requetesJs, versJs } from '../src/logique-js';

/** Le module d'aides, chargé comme le ferait le projet (sans les « export »). */
const L = new Function(`${AIDES_LOGIQUE_JS.replaceAll('export ', '')}\nreturn { afficher, plus, lire, nb, fn, liste };`)() as Record<string, unknown>;
const executer = (source: string, etat: Record<string, unknown>) =>
  new Function('L', 'etat', `return ${versJs(analyserExpression(source), 'etat')};`)(L, etat) as unknown;

const ETAT = { compteur: 3, nom: 'Awa', vide: null, prix: '2,5', clients: [{ nom: 'Awa', age: 31 }, { nom: 'Koffi', age: 17 }], drapeau: true };
const EXPRESSIONS = [
  '1 + 2 * 3',
  '(compteur + 1) * 2',
  '"Bonjour " + nom + " !"',
  'compteur + " clics"',
  'nom + vide',
  'prix * 2',
  '-prix',
  '10 % 4',
  '7 / 2',
  'compteur >= 3 && !drapeau || nom == "Awa"',
  'compteur != 3 ? "non" : "oui"',
  'clients[1].nom',
  'clients[9].nom',
  // (Une variable INCONNUE n'est pas comparée : nul pour le noyau, undefined en JavaScript.
  //  Elle ne peut pas arriver jusqu'au code : R11 la refuse avant, test ci-dessous.)
  'longueur(clients) + longueur(nom)',
  'majuscules(nom) + minuscules("ÉTÉ")',
  'arrondi(3.14159, 2) + arrondi(2.5)',
  'nombre("4,5") + nombre(vrai)',
  'texte(clients[0].age)',
  'contient(nom, "w") && contient([1, 2], 2)',
  'joindre(["a", "b", 3], " / ") + joindre(nom)',
  'somme([1, "2,5", prix])',
  '[1, [2, 3]][1][0]',
  // Phase 20 : objets et listes construites.
  '{nom: nom, "n + 1": compteur + 1}',
  'ajouter(clients, {nom: "Fatou", age: 22})',
  'sans(clients, 0)',
  'sans([1, 2, 3], "1")',
  'longueur(ajouter(clients, 1))',
];

describe('phase 18 : la logique traduite en JavaScript', () => {
  it.each(EXPRESSIONS)('« %s » : même résultat que le noyau', (source) => {
    expect(executer(source, ETAT)).toEqual(evaluer(analyserExpression(source), ETAT));
  });

  it('afficher : même texte que le noyau (nul, liste, booléen, objet)', async () => {
    const { afficher } = await import('@plateforme/noyau');
    for (const v of [null, undefined, [1, 'a', null], true, false, { a: 1 }, 3.5, 'x']) {
      expect((L['afficher'] as (x: unknown) => string)(v)).toBe(afficher(v));
    }
  });

  it('une variable inconnue ne peut pas atteindre le générateur : R11 la refuse', async () => {
    const { Catalogue, composantsDeBase, validerDocument } = await import('@plateforme/noyau');
    const doc = {
      versionMetamodele: 3,
      racineId: 'a',
      noeuds: {
        a: { id: 'a', composant: 'Application', proprietes: { nom: 'x' }, parentId: null, enfants: ['p'] },
        p: { id: 'p', composant: 'Page', proprietes: { titre: 'A', chemin: '/' }, parentId: 'a', enfants: ['t'] },
        t: { id: 't', composant: 'Texte', proprietes: { contenu: '{{ inconnue }}' }, parentId: 'p', enfants: [] },
      },
    };
    expect(validerDocument(doc, new Catalogue(composantsDeBase)).map((e) => e.code)).toEqual(['VARIABLE_INCONNUE']);
  });

  it('phase 20 : « element » et « index » sont des noms LOCAUX (paramètres du .map / du v-for)', () => {
    expect(versJs(analyserExpression('element.nom + index'), 'etat')).toBe('L.plus(L.lire(element, "nom"), index)');
    const f = new Function('L', 'etat', 'element', 'index', `return ${versJs(analyserExpression('element.nom + " n°" + (index + 1)'), 'etat')};`);
    expect(f(L, {}, { nom: 'Awa' }, 0)).toBe(evaluer(analyserExpression('element.nom + " n°" + (index + 1)'), { element: { nom: 'Awa' }, index: 0 }));
  });

  it('le code produit est lisible : variables en « etat.nom », aides préfixées', () => {
    expect(versJs(analyserExpression('compteur + 1'), 'etat')).toBe('L.plus(etat.compteur, 1)');
    expect(versJs(analyserExpression('client.nom'), 'L.etat')).toBe('L.lire(L.etat.client, "nom")');
    expect(versJs(analyserExpression('a == 1 ? "x" : "y"'), 'etat')).toBe('((etat.a === 1) ? "x" : "y")');
  });

  it('les actions deviennent des instructions ; l’état de départ, un objet', () => {
    expect(actionsJs([{ type: 'definir', variable: 'compteur', expression: 'compteur + 1' }, { type: 'notifier', expression: '"Merci"' }], 'L.etatActuel()')).toEqual([
      'L.definir("compteur", L.plus(L.etatActuel().compteur, 1));',
      'L.notifier("Merci");',
    ]);
    expect(etatDeDepartJs({ compteur: 0, nom: 'Awa' })).toBe('{\n  compteur: 0,\n  nom: "Awa",\n}');
  });
});

describe('phase 21 : requêtes et enchaînement', () => {
  it('un appel : les actions s’enchaînent dans L.suite, chacune lit l’état au moment de s’exécuter', () => {
    expect(actionsJs([{ type: 'appeler', requete: 'meteo' }, { type: 'notifier', expression: 'temps' }], 'L.etatActuel()')).toEqual([
      'L.suite([() => L.appeler("meteo"), () => L.notifier(L.etatActuel().temps)]);',
    ]);
  });

  it('la table des requêtes : adresse avec liaisons, corps, extraire avec « reponse », variables', () => {
    const js = requetesJs([{ nom: 'meteo', methode: 'POST', adresse: 'https://api/{{ ville }}?u=1', corps: '{ville: ville}', extraire: 'reponse.temp', resultat: 'temps', chargement: '', erreur: 'erreur' }]);
    expect(js).toContain('preparer: () => ({ adresse: "https://api/" + afficher(etat.ville) + "?u=1", corps: { "ville": etat.ville } }),');
    expect(js).toContain('extraire: (reponse) => lire(reponse, "temp"),');
    expect(js).toContain('resultat: "temps",\n    chargement: null,\n    erreur: "erreur",');
  });

  it('les aides d’appel s’exécutent : réponse extraite dans la variable, « en cours », erreur HTTP', async () => {
    const etat: Record<string, unknown> = { ville: 'Dakar' };
    const notifications: string[] = [];
    const fabriquer = (reponse: { ok: boolean; status: number; corps: string }) =>
      new Function(
        'fetch',
        'definir',
        'notifier',
        'etat',
        `${AIDES_LOGIQUE_JS.replaceAll('export ', '')}\n${requetesJs([{ nom: 'meteo', methode: 'GET', adresse: 'https://api/{{ ville }}', extraire: 'reponse.temp', resultat: 'temps', chargement: 'charge', erreur: 'erreur' }])}\n${APPELS_JS.replaceAll('export ', '')}\nreturn appeler;`,
      )(
        async (adresse: string) => {
          etat['adresseVue'] = adresse;
          return { ok: reponse.ok, status: reponse.status, text: async () => reponse.corps };
        },
        (n: string, v: unknown) => {
          etat[n] = v;
          (etat['historique'] as unknown[] | undefined)?.push([n, v]);
        },
        (m: string) => notifications.push(m),
        etat,
      ) as (nom: string) => Promise<void>;
    etat['historique'] = [];
    await fabriquer({ ok: true, status: 200, corps: '{"temp": 31}' })('meteo');
    expect(etat).toMatchObject({ adresseVue: 'https://api/Dakar', temps: 31, charge: false, erreur: '' });
    expect(etat['historique']).toEqual([['charge', true], ['erreur', ''], ['temps', 31], ['charge', false]]);
    await fabriquer({ ok: false, status: 404, corps: '' })('meteo');
    expect(etat['erreur']).toBe('Erreur HTTP 404');
  });
});

