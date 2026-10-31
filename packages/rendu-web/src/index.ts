// @plateforme/rendu-web : les règles de correspondance « modèle pivot → web »,
// communes au canevas de l'éditeur et à tous les générateurs web (React, Vue…).
export type { Balise, StyleWeb, ElementWeb, NoeudWeb, Attributs } from './element-web';
export { BALISES_VIDES } from './element-web';
export { ICONES_SVG } from './icones';
export { PALETTE, POLICE, CSS_DE_BASE } from './palette';
export { aUneRegle, decrireNoeud } from './regles';
export type { ContexteRendu } from './regles';
export { arbreWeb, arbreWebPage, ErreurRendu, utiliseNavigation } from './arbre-web';
export type { OptionsArbre } from './arbre-web';
export { versNomCss, styleEnLigne, nomDePaquet, echapperHtml, nomsDeComposantsPages } from './css';
export { documentDemonstration } from './document-demonstration';
export { documentVitrine } from './document-vitrine';
export { documentSite } from './document-site';
export { decoderAdresseData, extraireImages } from './images';
export { DESSINS_FORMES, dessinDeForme } from './formes';
export {
  actionsJs,
  AIDES_LOGIQUE_JS,
  APPELS_JS,
  requetesJs,
  DUREE_NOTIFICATION,
  etatDeDepartJs,
  expressionJs,
  partieJs,
  STYLE_NOTIFICATION,
  STYLE_ZONE_NOTIFICATIONS,
  utiliseLogique,
  versJs,
} from './logique-js';
export { analyserTexteRiche, estTexteRiche, texteSansMarques } from './texte-riche';
export type { Passage } from './texte-riche';
export type { ImageExtraite, RegistreImages } from './images';
