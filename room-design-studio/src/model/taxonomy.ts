// ─────────────────────────────────────────────────────────────────────────────
// Taxonomie de la bibliothèque universelle : catégories, groupes, sous-catégories,
// pièces et modèles de fiche technique. Ce sont des DONNÉES, pas des produits :
// aucune référence commerciale n'est codée ici. L'utilisateur ajoute ses propres
// catégories / sous-catégories (stockées dans la bibliothèque, sans toucher au code).
//
// `typical` = volume indicatif (cm) utilisé SEULEMENT quand un objet n'a pas encore
// ses cotes ; il est alors affiché en transparence et signalé « indicatif ».
// Les identifiants des sous-catégories historiques (v0.3) sont conservés.
// ─────────────────────────────────────────────────────────────────────────────

export type Mount = 'floor' | 'wall' | 'ceiling';
/**
 * Nature de la sous-catégorie :
 * - objet : se pose dans la pièce (2D + 3D) ;
 * - porte / fenetre : devient une vraie ouverture dans un mur (structure du bâtiment) ;
 * - sol / mur : revêtement appliqué à une surface de la pièce.
 */
export type SubKind = 'objet' | 'porte' | 'fenetre' | 'sol' | 'mur';

export interface SubCat {
  id: string; label: string; cat: string; shape: string; mount: Mount; round?: boolean;
  typical: [number, number, number]; color: string; custom?: boolean;
  group?: string;          // regroupement d'affichage (ex. « Salon et séjour »)
  rooms?: string[];        // pièces concernées (recherche par pièce)
  kind?: SubKind;          // défaut : objet
  spec?: string;           // modèle de fiche technique (SPEC_SETS)
  elev?: number;           // hauteur de pose par défaut du bas de l'objet (cm), ex. plan de travail
  surf?: string;           // texture de surface pour les revêtements (sol / mur)
  finish?: string;         // rendu par défaut
}
export interface TopCat { id: string; label: string; icon: string; custom?: boolean }

export const ROOMS: { id: string; label: string }[] = [
  { id: 'salon', label: 'Salon / séjour' }, { id: 'sam', label: 'Salle à manger' }, { id: 'chambre', label: 'Chambre' },
  { id: 'bureau', label: 'Bureau' }, { id: 'entree', label: 'Entrée / couloir' }, { id: 'sdb', label: 'Salle de bain' },
  { id: 'cuisine', label: 'Cuisine' }, { id: 'buanderie', label: 'Buanderie' }, { id: 'exterieur', label: 'Extérieur / jardin' },
  { id: 'garage', label: 'Garage / atelier' },
];

export const TOP_CATS: TopCat[] = [
  { id: 'mobilier', label: 'Mobilier intérieur', icon: 'sofa' },
  { id: 'deco', label: 'Décoration', icon: 'frame' },
  { id: 'collections', label: 'Collections personnelles', icon: 'star' },
  { id: 'plantes', label: 'Plantes et végétation', icon: 'leaf' },
  { id: 'textiles', label: 'Tapis, textiles et revêtements', icon: 'layers' },
  { id: 'luminaires', label: 'Luminaires', icon: 'light' },
  { id: 'equipements', label: 'Électroménager et multimédia', icon: 'tv' },
  { id: 'architecture', label: 'Portes, fenêtres et architecture', icon: 'home' },
  { id: 'exterieur', label: 'Extérieur', icon: 'sun' },
  { id: 'garage', label: 'Garage et loisirs', icon: 'box' },
  { id: 'quotidien', label: 'Objets du quotidien', icon: 'tag' },
];

// ── Modèles de fiche technique (champs propres à un type d'objet) ───────────
export interface SpecField { k: string; label: string; unit?: string; type: 'num' | 'text' | 'select'; options?: string[] }
const N = (k: string, label: string, unit?: string): SpecField => ({ k, label, unit, type: 'num' });
const T = (k: string, label: string): SpecField => ({ k, label, type: 'text' });
const C = (k: string, label: string, options: string[]): SpecField => ({ k, label, type: 'select', options });
export const SPEC_SETS: Record<string, { label: string; fields: SpecField[] }> = {
  lumiere: { label: 'Éclairage', fields: [N('puissance', 'Puissance', 'W'), N('kelvin', 'Température de couleur', 'K'), N('lumens', 'Flux lumineux', 'lm'),
    C('source', 'Type de source', ['LED intégrée', 'Ampoule E27', 'Ampoule E14', 'GU10', 'Ruban LED', 'Halogène', 'Autre']),
    C('orientation', 'Orientation', ['Fixe', 'Orientable', 'Vers le bas', 'Vers le haut (indirect)', 'Diffuse']), C('variateur', 'Variateur', ['Oui', 'Non']), C('connecte', 'Connecté', ['Oui', 'Non'])] },
  plante: { label: 'Plante', fields: [N('pot', 'Diamètre du pot', 'cm'), N('potH', 'Hauteur du pot', 'cm'), C('nature', 'Nature', ['Naturelle', 'Artificielle', 'Stabilisée', 'Séchée']),
    C('lumiere', 'Exposition', ['Plein soleil', 'Lumière vive', 'Mi-ombre', 'Ombre']), T('arrosage', 'Arrosage')] },
  assise: { label: 'Assise', fields: [N('places', 'Places'), N('hAssise', "Hauteur d'assise", 'cm'), N('pAssise', "Profondeur d'assise", 'cm'), C('convertible', 'Convertible', ['Oui', 'Non']), T('couchage', 'Couchage (si convertible)')] },
  table: { label: 'Table', fields: [N('places', 'Places'), N('ouverte', 'Longueur ouverte (rallonges)', 'cm'), N('hPlateau', 'Épaisseur du plateau', 'cm')] },
  lit: { label: 'Literie', fields: [T('couchage', 'Couchage (ex. 160 × 200)'), N('hCouchage', 'Hauteur de couchage', 'cm'), C('fermete', 'Fermeté', ['Souple', 'Équilibré', 'Ferme', 'Très ferme']), C('rangement', 'Rangement intégré', ['Oui', 'Non'])] },
  rangement: { label: 'Rangement', fields: [N('tiroirs', 'Tiroirs'), N('portes', 'Portes'), N('etageres', 'Étagères / tablettes'), N('charge', 'Charge max par tablette', 'kg')] },
  electro: { label: 'Appareil', fields: [N('puissance', 'Puissance', 'W'), C('energie', 'Classe énergétique', ['A', 'B', 'C', 'D', 'E', 'F', 'G']), N('volume', 'Volume / capacité', 'L'), N('bruit', 'Niveau sonore', 'dB'), C('pose', 'Pose', ['Pose libre', 'Encastrable', 'Murale'])] },
  ecran: { label: 'Écran', fields: [N('diagonale', 'Diagonale', '"'), T('resolution', 'Résolution'), N('vesa', 'Entraxe VESA', 'mm'), N('puissance', 'Consommation', 'W')] },
  revetement: { label: 'Revêtement', fields: [T('format', 'Format d\'un élément (ex. 120 × 20 cm)'), N('epaisseur', 'Épaisseur', 'mm'), N('m2Paquet', 'Surface par paquet', 'm²'), N('prixM2', 'Prix au m²', '€'), C('pose', 'Pose', ['Clipsée', 'Collée', 'Flottante', 'Scellée', 'Peinte', 'Autre'])] },
  ouverture: { label: 'Ouverture', fields: [N('allege', 'Hauteur d\'allège (bas de l\'ouverture)', 'cm'), C('sens', "Sens d'ouverture", ['Poussant gauche', 'Poussant droit', 'Tirant gauche', 'Tirant droit', 'Coulissant', 'Basculant', 'Fixe']), C('vitrage', 'Vitrage', ['Aucun', 'Simple', 'Double', 'Triple']), T('materiau', 'Matériau du cadre')] },
  textile: { label: 'Textile', fields: [T('composition', 'Composition'), C('entretien', 'Entretien', ['Lavable en machine', 'Nettoyage à sec', 'Déhoussable', 'Autre']), C('occultant', 'Occultant', ['Oui', 'Non'])] },
  collection: { label: 'Objet de collection', fields: [T('club', 'Club / équipe / origine'), T('joueur', 'Joueur / auteur'), N('numero', 'Numéro'), N('annee', 'Année'), C('signe', 'Signé', ['Oui', 'Non']), N('valeur', 'Valeur estimée', '€'), T('provenance', 'Provenance / souvenir')] },
  exterieur: { label: 'Extérieur', fields: [C('intemperies', 'Résiste aux intempéries', ['Oui', 'Non', 'À rentrer l\'hiver']), T('materiauExt', 'Traitement / matériau'), N('volume', 'Volume (eau)', 'L')] },
};

// ── Sous-catégories ──────────────────────────────────────────────────────────
type O = Partial<Pick<SubCat, 'mount' | 'round' | 'rooms' | 'kind' | 'spec' | 'elev' | 'surf' | 'finish'>>;
const S = (cat: string, group: string, id: string, label: string, shape: string, typical: [number, number, number], color: string, o: O = {}): SubCat =>
  ({ id, label, cat, group, shape, typical, color, mount: o.mount ?? 'floor', ...o });
const W: O = { mount: 'wall' }, CEIL: O = { mount: 'ceiling' }, R: O = { round: true };
const r = (...rooms: string[]) => ({ rooms });

const BOIS = '#c9a97c', BLANC = '#e9e4da', NOIR = '#2b2b2d', GRIS = '#8f8a80', VERT = '#4f6b4a', INOX = '#c4c7ca';

const MOBILIER: SubCat[] = [
  // Salon et séjour
  ...[
    S('mobilier', 'Salon et séjour', 'canapes', 'Canapés droits', 'sofa', [200, 90, 80], GRIS, { ...r('salon'), spec: 'assise' }),
    S('mobilier', 'Salon et séjour', 'canapes-angle', "Canapés d'angle", 'cornersofa', [260, 170, 82], GRIS, { ...r('salon'), spec: 'assise' }),
    S('mobilier', 'Salon et séjour', 'canapes-convertibles', 'Canapés convertibles', 'sofa', [200, 95, 85], GRIS, { ...r('salon', 'bureau'), spec: 'assise' }),
    S('mobilier', 'Salon et séjour', 'canapes-modulables', 'Canapés modulables', 'cornersofa', [300, 160, 75], GRIS, { ...r('salon'), spec: 'assise' }),
    S('mobilier', 'Salon et séjour', 'fauteuils', 'Fauteuils', 'armchair', [80, 80, 80], GRIS, { ...r('salon', 'chambre'), spec: 'assise' }),
    S('mobilier', 'Salon et séjour', 'meridiennes', 'Méridiennes', 'chaiselongue', [170, 75, 80], GRIS, { ...r('salon', 'chambre'), spec: 'assise' }),
    S('mobilier', 'Salon et séjour', 'poufs', 'Poufs', 'pouf', [45, 45, 42], '#b8a98f', { ...R, ...r('salon', 'chambre') }),
    S('mobilier', 'Salon et séjour', 'tables-basses', 'Tables basses', 'coffeetable', [100, 55, 40], NOIR, r('salon')),
    S('mobilier', 'Salon et séjour', 'tables-gigognes', 'Tables gigognes', 'nesting', [55, 45, 50], BOIS, r('salon')),
    S('mobilier', 'Salon et séjour', 'meubles-tv', 'Meubles TV', 'tvstand', [160, 40, 50], BLANC, { ...r('salon', 'chambre'), spec: 'rangement' }),
    S('mobilier', 'Salon et séjour', 'meubles-multimedia', 'Meubles multimédias', 'sideboard', [180, 45, 60], BLANC, { ...r('salon'), spec: 'rangement' }),
    S('mobilier', 'Salon et séjour', 'bibliotheques', 'Bibliothèques', 'shelf', [80, 30, 180], BLANC, { ...r('salon', 'bureau', 'chambre'), spec: 'rangement' }),
    S('mobilier', 'Salon et séjour', 'etageres', 'Étagères', 'wallshelf', [80, 20, 4], BOIS, { ...W, ...r('salon', 'bureau', 'chambre', 'cuisine'), spec: 'rangement' }),
    S('mobilier', 'Salon et séjour', 'vitrines', 'Vitrines', 'vitrine', [80, 40, 180], BOIS, { ...r('salon', 'sam'), spec: 'rangement' }),
    S('mobilier', 'Salon et séjour', 'consoles', 'Consoles', 'console', [110, 35, 80], BOIS, r('salon', 'entree')),
    S('mobilier', 'Salon et séjour', 'buffets', 'Buffets et enfilades', 'sideboard', [160, 45, 80], BOIS, { ...r('salon', 'sam'), spec: 'rangement' }),
    S('mobilier', 'Salon et séjour', 'vaisseliers', 'Vaisseliers', 'vitrine', [100, 45, 190], BOIS, { ...r('sam', 'salon', 'cuisine'), spec: 'rangement' }),
    S('mobilier', 'Salon et séjour', 'rangements', 'Rangements', 'cubeshelf', [80, 40, 80], BLANC, { ...r('salon', 'chambre', 'bureau', 'entree'), spec: 'rangement' }),
    S('mobilier', 'Salon et séjour', 'tables-appoint', "Tables d'appoint", 'sidetable', [45, 45, 55], BOIS, { ...R, ...r('salon', 'chambre') }),
  ],
  // Salle à manger
  S('mobilier', 'Salle à manger', 'tables-manger', 'Tables rectangulaires', 'table', [160, 90, 75], BOIS, { ...r('sam', 'cuisine'), spec: 'table' }),
  S('mobilier', 'Salle à manger', 'tables-rondes', 'Tables rondes', 'roundtable', [120, 120, 75], BOIS, { ...R, ...r('sam', 'cuisine'), spec: 'table' }),
  S('mobilier', 'Salle à manger', 'tables-carrees', 'Tables carrées', 'table', [90, 90, 75], BOIS, { ...r('sam', 'cuisine'), spec: 'table' }),
  S('mobilier', 'Salle à manger', 'tables-extensibles', 'Tables extensibles', 'table', [160, 90, 75], BOIS, { ...r('sam'), spec: 'table' }),
  S('mobilier', 'Salle à manger', 'chaises', 'Chaises', 'chair', [45, 50, 85], NOIR, { ...r('sam', 'cuisine', 'bureau'), spec: 'assise' }),
  S('mobilier', 'Salle à manger', 'bancs', 'Bancs', 'bench', [140, 35, 45], BOIS, { ...r('sam', 'entree', 'chambre'), spec: 'assise' }),
  S('mobilier', 'Salle à manger', 'tabourets', 'Tabourets', 'stool', [35, 35, 45], BOIS, { ...R, ...r('sam', 'cuisine') }),
  S('mobilier', 'Salle à manger', 'dessertes', 'Dessertes', 'trolley', [60, 40, 80], NOIR, r('sam', 'cuisine', 'salon')),
  S('mobilier', 'Salle à manger', 'tables-hautes', 'Tables hautes et îlots', 'table', [140, 60, 105], BOIS, { ...r('sam', 'cuisine'), spec: 'table' }),
  // Chambre
  S('mobilier', 'Chambre', 'lits-simples', 'Lits simples', 'bed', [90, 190, 90], '#d8cfc0', { ...r('chambre'), spec: 'lit' }),
  S('mobilier', 'Chambre', 'lits', 'Lits doubles', 'bed', [160, 200, 95], '#d8cfc0', { ...r('chambre'), spec: 'lit' }),
  S('mobilier', 'Chambre', 'lits-king', 'Lits king size', 'bed', [180, 200, 95], '#d8cfc0', { ...r('chambre'), spec: 'lit' }),
  S('mobilier', 'Chambre', 'tetes-lit', 'Têtes de lit', 'headboard', [160, 8, 110], '#b8a98f', r('chambre')),
  S('mobilier', 'Chambre', 'sommiers', 'Sommiers', 'mattress', [160, 200, 20], '#cfc6b4', { ...r('chambre'), spec: 'lit' }),
  S('mobilier', 'Chambre', 'matelas', 'Matelas', 'mattress', [160, 200, 22], '#f1ece2', { ...r('chambre'), spec: 'lit' }),
  S('mobilier', 'Chambre', 'chevets', 'Tables de chevet', 'dresser', [40, 35, 45], BOIS, { ...r('chambre'), spec: 'rangement' }),
  S('mobilier', 'Chambre', 'commodes', 'Commodes', 'dresser', [100, 45, 85], BLANC, { ...r('chambre', 'entree'), spec: 'rangement' }),
  S('mobilier', 'Chambre', 'armoires', 'Armoires', 'wardrobe', [100, 55, 200], BLANC, { ...r('chambre', 'entree'), spec: 'rangement' }),
  S('mobilier', 'Chambre', 'dressings', 'Dressings', 'dressing', [200, 60, 230], BLANC, { ...r('chambre'), spec: 'rangement' }),
  S('mobilier', 'Chambre', 'penderies', 'Penderies et portants', 'clothesrack', [100, 45, 160], NOIR, r('chambre', 'entree')),
  S('mobilier', 'Chambre', 'bancs-lit', 'Bancs de lit', 'bench', [120, 40, 45], '#b8a98f', r('chambre')),
  S('mobilier', 'Chambre', 'coiffeuses', 'Coiffeuses', 'desk', [100, 45, 76], BLANC, r('chambre')),
  S('mobilier', 'Chambre', 'miroirs-pied', 'Miroirs sur pied', 'floormirror', [50, 40, 170], NOIR, r('chambre', 'entree')),
  S('mobilier', 'Chambre', 'rangements-sous-lit', 'Rangements sous lit', 'cube', [90, 60, 18], BLANC, r('chambre')),
  // Bureau
  S('mobilier', 'Bureau', 'bureaux', 'Bureaux droits', 'desk', [120, 60, 75], BOIS, r('bureau', 'chambre')),
  S('mobilier', 'Bureau', 'bureaux-angle', "Bureaux d'angle", 'cornerdesk', [160, 120, 75], BOIS, r('bureau')),
  S('mobilier', 'Bureau', 'bureaux-assis-debout', 'Bureaux assis-debout', 'desk', [140, 70, 72], BOIS, r('bureau')),
  S('mobilier', 'Bureau', 'fauteuils-bureau', 'Fauteuils ergonomiques', 'officechair', [65, 65, 115], NOIR, { ...r('bureau'), spec: 'assise' }),
  S('mobilier', 'Bureau', 'chaises-bureau', 'Chaises de bureau', 'officechair', [55, 55, 95], NOIR, { ...r('bureau'), spec: 'assise' }),
  S('mobilier', 'Bureau', 'caissons', 'Caissons', 'dresser', [40, 55, 60], BLANC, { ...r('bureau'), spec: 'rangement' }),
  S('mobilier', 'Bureau', 'rangements-muraux', 'Rangements muraux', 'wallcabinet', [80, 35, 70], BLANC, { ...W, ...r('bureau', 'cuisine', 'entree'), spec: 'rangement' }),
  S('mobilier', 'Bureau', 'supports-ecran', "Supports d'écran", 'riser', [55, 25, 12], NOIR, { ...r('bureau'), elev: 75 }),
  S('mobilier', 'Bureau', 'bras-articules', 'Bras articulés', 'monitorarm', [40, 25, 45], NOIR, { ...r('bureau'), elev: 75 }),
  S('mobilier', 'Bureau', 'tables-reunion', 'Tables de réunion', 'table', [240, 110, 75], BOIS, { ...r('bureau'), spec: 'table' }),
  // Entrée et couloir
  S('mobilier', 'Entrée et couloir', 'meubles-chaussures', 'Meubles à chaussures', 'dresser', [80, 30, 100], BLANC, { ...r('entree'), spec: 'rangement' }),
  S('mobilier', 'Entrée et couloir', 'porte-manteaux', 'Porte-manteaux', 'coatrack', [45, 45, 180], NOIR, { ...R, ...r('entree', 'chambre') }),
  S('mobilier', 'Entrée et couloir', 'pateres', 'Patères', 'hooks', [60, 8, 15], NOIR, { ...W, ...r('entree', 'sdb') }),
  S('mobilier', 'Entrée et couloir', 'bancs-entree', "Bancs d'entrée", 'bench', [100, 35, 48], BOIS, r('entree')),
  S('mobilier', 'Entrée et couloir', 'miroirs-entree', "Miroirs d'entrée", 'mirror', [50, 3, 120], NOIR, { ...W, ...r('entree') }),
  S('mobilier', 'Entrée et couloir', 'paravents', 'Paravents', 'screen', [150, 3, 170], BOIS, r('entree', 'chambre', 'salon')),
  // Salle de bain
  S('mobilier', 'Salle de bain', 'sous-vasques', 'Meubles sous-vasque', 'vanity', [80, 46, 85], BLANC, { ...r('sdb'), spec: 'rangement' }),
  S('mobilier', 'Salle de bain', 'colonnes-sdb', 'Colonnes de salle de bain', 'wardrobe', [40, 30, 170], BLANC, { ...r('sdb'), spec: 'rangement' }),
  S('mobilier', 'Salle de bain', 'armoires-toilette', 'Armoires de toilette', 'wallcabinet', [60, 15, 70], BLANC, { ...W, ...r('sdb') }),
  S('mobilier', 'Salle de bain', 'miroirs-sdb', 'Miroirs de salle de bain', 'mirror', [80, 3, 70], INOX, { ...W, ...r('sdb') }),
  S('mobilier', 'Salle de bain', 'vasques', 'Vasques et lavabos', 'basin', [60, 40, 15], '#f4f4f2', { ...r('sdb'), elev: 85, finish: 'ceramique' }),
  S('mobilier', 'Salle de bain', 'baignoires', 'Baignoires', 'bathtub', [170, 75, 58], '#f4f4f2', { ...r('sdb'), finish: 'ceramique' }),
  S('mobilier', 'Salle de bain', 'douches', 'Douches', 'shower', [90, 90, 200], '#f4f4f2', { ...r('sdb'), finish: 'ceramique' }),
  S('mobilier', 'Salle de bain', 'parois-douche', 'Parois de douche', 'glasspanel', [90, 1, 200], INOX, r('sdb')),
  S('mobilier', 'Salle de bain', 'toilettes', 'Toilettes', 'toilet', [38, 65, 80], '#f4f4f2', { ...r('sdb'), finish: 'ceramique' }),
  S('mobilier', 'Salle de bain', 'porte-serviettes', 'Porte-serviettes', 'towelrail', [50, 10, 90], INOX, { ...W, ...r('sdb') }),
  S('mobilier', 'Salle de bain', 'etageres-sdb', 'Étagères de salle de bain', 'wallshelf', [60, 15, 3], BLANC, { ...W, ...r('sdb') }),
  S('mobilier', 'Salle de bain', 'paniers-linge', 'Paniers à linge', 'basket', [40, 40, 60], '#b8a98f', { ...R, ...r('sdb', 'chambre', 'buanderie') }),
  S('mobilier', 'Salle de bain', 'accessoires-sdb', 'Accessoires de salle de bain', 'decor', [15, 10, 15], '#f4f4f2', r('sdb')),
  // Cuisine
  S('mobilier', 'Cuisine', 'meubles-bas', 'Meubles bas', 'kbase', [60, 60, 88], BLANC, { ...r('cuisine', 'buanderie'), spec: 'rangement' }),
  S('mobilier', 'Cuisine', 'meubles-hauts', 'Meubles hauts', 'kwall', [60, 35, 70], BLANC, { ...W, ...r('cuisine', 'buanderie'), spec: 'rangement' }),
  S('mobilier', 'Cuisine', 'colonnes-cuisine', 'Colonnes', 'kcolumn', [60, 60, 220], BLANC, { ...r('cuisine'), spec: 'rangement' }),
  S('mobilier', 'Cuisine', 'plans-travail', 'Plans de travail', 'slab', [240, 62, 4], BOIS, { ...r('cuisine', 'buanderie'), elev: 88, finish: 'bois' }),
  S('mobilier', 'Cuisine', 'ilots', 'Îlots', 'kbase', [180, 90, 92], BLANC, { ...r('cuisine'), spec: 'rangement' }),
  S('mobilier', 'Cuisine', 'credences', 'Crédences', 'slab', [240, 1, 60], '#d8d3c8', { ...W, ...r('cuisine'), finish: 'ceramique' }),
  S('mobilier', 'Cuisine', 'eviers', 'Éviers', 'sink', [80, 50, 20], INOX, { ...r('cuisine', 'buanderie'), elev: 72, finish: 'metal' }),
  S('mobilier', 'Cuisine', 'robinets', 'Robinets', 'faucet', [6, 22, 32], INOX, { ...r('cuisine', 'sdb'), elev: 92, finish: 'metal' }),
  S('mobilier', 'Cuisine', 'tables-cuisine', 'Tables de cuisine', 'table', [110, 70, 75], BOIS, { ...r('cuisine'), spec: 'table' }),
  S('mobilier', 'Cuisine', 'chaises-cuisine', 'Chaises de cuisine', 'chair', [45, 50, 85], BOIS, { ...r('cuisine'), spec: 'assise' }),
  S('mobilier', 'Cuisine', 'tabourets-bar', 'Tabourets de bar', 'barstool', [40, 40, 75], NOIR, { ...R, ...r('cuisine', 'sam') }),
  S('mobilier', 'Cuisine', 'rangements-cuisine', 'Rangements et accessoires de cuisine', 'cube', [30, 20, 20], BLANC, r('cuisine')),
];

const DECO: SubCat[] = [
  S('deco', 'Murs', 'tableaux', 'Tableaux', 'canvas', [60, 3, 80], '#d6c7b0', { ...W, rooms: [] }),
  S('deco', 'Murs', 'affiches', 'Affiches', 'canvas', [50, 1, 70], '#d6c7b0', W),
  S('deco', 'Murs', 'cadres', 'Cadres', 'art-frame', [50, 3, 70], '#1c1c1e', W),
  S('deco', 'Murs', 'miroirs', 'Miroirs décoratifs', 'mirror', [60, 3, 160], NOIR, W),
  S('deco', 'Murs', 'horloges', 'Horloges', 'clock', [35, 5, 35], NOIR, { ...W, ...R }),
  S('deco', 'Murs', 'deco-murale', 'Décoration murale', 'canvas', [80, 4, 60], '#b89f7e', W),
  S('deco', 'Objets', 'cadres-photo', 'Cadres photo à poser', 'photoframe', [15, 8, 20], NOIR),
  S('deco', 'Objets', 'vases', 'Vases', 'vase', [18, 18, 30], '#c4572b', R),
  S('deco', 'Objets', 'sculptures', 'Sculptures', 'sculpture', [20, 20, 40], '#b89f7e'),
  S('deco', 'Objets', 'figurines', 'Figurines', 'sculpture', [8, 8, 15], '#b89f7e'),
  S('deco', 'Objets', 'bougies', 'Bougies', 'candle', [8, 8, 12], '#efe7da', R),
  S('deco', 'Objets', 'photophores', 'Photophores et lanternes', 'lantern', [15, 15, 25], NOIR, R),
  S('deco', 'Objets', 'paniers-deco', 'Paniers', 'basket', [35, 35, 30], '#b8a98f', R),
  S('deco', 'Objets', 'boites', 'Boîtes', 'cube', [25, 18, 12], '#b8a98f'),
  S('deco', 'Objets', 'plateaux', 'Plateaux', 'tray', [40, 30, 4], BOIS),
  S('deco', 'Objets', 'livres-deco', 'Livres décoratifs', 'books', [25, 18, 20], '#8f8274'),
  S('deco', 'Objets', 'objets-deco', 'Objets décoratifs', 'decor', [20, 15, 15], '#b89f7e'),
  S('deco', 'Objets', 'objets-collection-deco', 'Objets de collection', 'decor', [15, 15, 20], '#b89f7e'),
  S('deco', 'Objets', 'souvenirs', 'Souvenirs', 'decor', [15, 10, 15], '#b89f7e'),
  S('deco', 'Objets', 'artisanat', 'Artisanat', 'vase', [20, 20, 25], '#a4462a', R),
  S('deco', 'Saisons et fêtes', 'deco-saison', 'Décoration saisonnière', 'decor', [25, 25, 30], '#c9a227'),
  S('deco', 'Saisons et fêtes', 'deco-noel', 'Décoration de Noël', 'xmastree', [100, 100, 180], '#2f4f3a', R),
];

const COLLECTIONS: SubCat[] = [
  S('collections', 'Sport', 'maillots-hand', 'Maillots de handball', 'jersey-frame', [70, 4, 90], '#1c1c1e', { ...W, spec: 'collection' }),
  S('collections', 'Sport', 'maillots-sport', 'Maillots (autres sports)', 'jersey-frame', [70, 4, 90], '#1c1c1e', { ...W, spec: 'collection' }),
  S('collections', 'Sport', 'trophees', 'Trophées et médailles', 'trophy', [15, 15, 30], '#c8a14a', { spec: 'collection' }),
  S('collections', 'Sport', 'souvenirs-sport', 'Souvenirs sportifs', 'decor', [25, 25, 25], '#b3261e', { spec: 'collection' }),
  S('collections', 'Sport', 'ballons', 'Ballons dédicacés', 'ball', [19, 19, 19], '#e8c547', { ...R, spec: 'collection' }),
  S('collections', 'Collections', 'objets-collection', 'Objets de collection', 'decor', [15, 15, 20], '#b89f7e', { spec: 'collection' }),
  S('collections', 'Collections', 'vitrines-collection', 'Vitrines de collection', 'vitrine', [80, 40, 180], BOIS, { spec: 'collection' }),
];

const P = { spec: 'plante', round: true } as O;
const PLANTES: SubCat[] = [
  S('plantes', "Plantes d'intérieur", 'interieur', 'Plantes vertes', 'plant', [45, 45, 90], VERT, P),
  S('plantes', "Plantes d'intérieur", 'tropicales', 'Plantes tropicales', 'plant', [70, 70, 130], '#3f7f4f', P),
  S('plantes', "Plantes d'intérieur", 'grandes', 'Grandes plantes', 'plant', [60, 60, 160], VERT, P),
  S('plantes', "Plantes d'intérieur", 'petites', 'Petites plantes', 'smallplant', [20, 20, 30], '#5e7f57', P),
  S('plantes', "Plantes d'intérieur", 'suspendues', 'Plantes suspendues', 'hangingplant', [30, 30, 60], '#5e7f57', { ...P, mount: 'ceiling' }),
  S('plantes', "Plantes d'intérieur", 'grimpantes', 'Plantes grimpantes', 'climber', [40, 30, 150], '#3f7f4f', { spec: 'plante' }),
  S('plantes', "Plantes d'intérieur", 'cactus', 'Cactus', 'cactus', [15, 15, 30], '#6d8a5b', P),
  S('plantes', "Plantes d'intérieur", 'succulentes', 'Succulentes', 'succulent', [15, 15, 12], '#7f9f7a', P),
  S('plantes', "Plantes d'intérieur", 'bonsais', 'Bonsaïs', 'bonsai', [30, 20, 30], '#4f6b4a', { spec: 'plante' }),
  S('plantes', "Plantes d'intérieur", 'arbres', 'Arbres décoratifs', 'tree', [80, 80, 200], VERT, P),
  S('plantes', "Plantes d'intérieur", 'artificielles', 'Plantes artificielles', 'plant', [45, 45, 90], '#5e7f57', P),
  S('plantes', 'Fleurs', 'fleurs-fraiches', 'Fleurs fraîches', 'bouquet', [25, 25, 50], '#d9b3ad', P),
  S('plantes', 'Fleurs', 'fleurs-sechees', 'Fleurs séchées', 'bouquet', [25, 25, 60], '#c8b28c', P),
  S('plantes', 'Fleurs', 'bouquets', 'Bouquets', 'bouquet', [30, 30, 45], '#e3a7b1', P),
  S('plantes', 'Contenants et supports', 'jardinieres', 'Jardinières', 'planter', [80, 25, 25], '#8a7a66', { spec: 'plante' }),
  S('plantes', 'Contenants et supports', 'pots', 'Pots de fleurs', 'pot', [30, 30, 30], '#b5651d', R),
  S('plantes', 'Contenants et supports', 'cache-pots', 'Cache-pots', 'pot', [25, 25, 25], '#efe7da', R),
  S('plantes', 'Contenants et supports', 'supports-plantes', 'Supports de plantes', 'plantstand', [30, 30, 60], NOIR, R),
  S('plantes', 'Contenants et supports', 'murs-vegetaux', 'Murs végétaux', 'greenwall', [100, 10, 150], '#3f7f4f', { ...W, spec: 'plante' }),
];

const SOL: O = { kind: 'sol', spec: 'revetement' }, MUR: O = { kind: 'mur', spec: 'revetement', mount: 'wall' };
const TEXTILES: SubCat[] = [
  S('textiles', 'Tapis', 'tapis', 'Tapis de salon', 'rug', [200, 140, 1], '#b8a98f', r('salon')),
  S('textiles', 'Tapis', 'tapis-chambre', 'Tapis de chambre', 'rug', [160, 230, 1], '#d9c7a8', r('chambre')),
  S('textiles', 'Tapis', 'tapis-couloir', 'Tapis de couloir', 'rug', [80, 250, 1], '#8f8274', r('entree')),
  S('textiles', 'Tapis', 'tapis-ronds', 'Tapis ronds', 'roundrug', [160, 160, 1], '#b8a98f', { ...R, ...r('salon', 'chambre') }),
  S('textiles', 'Tapis', 'tapis-ext', 'Tapis extérieurs', 'rug', [180, 120, 1], '#6b7340', r('exterieur')),
  S('textiles', 'Textiles', 'rideaux', 'Rideaux', 'curtain', [140, 6, 250], '#efe7da', { ...W, spec: 'textile' }),
  S('textiles', 'Textiles', 'voilages', 'Voilages', 'curtain', [140, 4, 250], '#f4f4f2', { ...W, spec: 'textile' }),
  S('textiles', 'Textiles', 'stores', 'Stores', 'blind', [100, 5, 150], '#efe7da', { ...W, spec: 'textile' }),
  S('textiles', 'Textiles', 'coussins', 'Coussins', 'cushion', [45, 15, 45], '#c9b49a', { spec: 'textile' }),
  S('textiles', 'Textiles', 'plaids', 'Plaids', 'plaid', [130, 40, 8], '#a89277', { spec: 'textile' }),
  S('textiles', 'Textiles', 'couvertures', 'Couvertures', 'plaid', [180, 50, 10], '#a89277', { spec: 'textile' }),
  S('textiles', 'Textiles', 'housses', 'Housses', 'plaid', [200, 90, 10], '#c9b49a', { spec: 'textile' }),
  S('textiles', 'Textiles', 'linge-lit', 'Linge de lit', 'bedding', [220, 240, 5], '#f4f1ea', { ...r('chambre'), spec: 'textile' }),
  S('textiles', 'Textiles', 'tetes-lit-textiles', 'Têtes de lit textiles', 'headboard', [160, 8, 110], '#b8a98f', { ...r('chambre'), spec: 'textile' }),
  S('textiles', 'Revêtements de sol', 'parquets', 'Parquets', 'swatch', [120, 19, 1.4], BOIS, { ...SOL, surf: 'parquet' }),
  S('textiles', 'Revêtements de sol', 'carrelages-sol', 'Carrelage', 'swatch', [60, 60, 1], '#d8d3c8', { ...SOL, surf: 'carrelage' }),
  S('textiles', 'Revêtements de sol', 'betons-cires', 'Béton ciré', 'swatch', [100, 100, 0.3], '#a9a49b', { ...SOL, surf: 'beton' }),
  S('textiles', 'Revêtements de sol', 'vinyles', 'Vinyle / LVT', 'swatch', [122, 18, 0.5], '#b89f7e', { ...SOL, surf: 'vinyle' }),
  S('textiles', 'Revêtements de sol', 'moquettes', 'Moquette', 'swatch', [400, 100, 1], '#b9b2a4', { ...SOL, surf: 'moquette' }),
  S('textiles', 'Revêtements de sol', 'tomettes', 'Tomettes et carreaux de ciment', 'swatch', [20, 20, 1.5], '#a4462a', { ...SOL, surf: 'tomette' }),
  S('textiles', 'Revêtements muraux', 'papiers-peints', 'Papier peint', 'swatch', [53, 1000, 0.1], '#d9c7a8', { ...MUR, surf: 'papier' }),
  S('textiles', 'Revêtements muraux', 'peintures', 'Peinture', 'swatch', [30, 30, 0.1], '#f1ede4', { ...MUR, surf: 'peinture' }),
  S('textiles', 'Revêtements muraux', 'lambris', 'Lambris', 'swatch', [10, 260, 1.2], BOIS, { ...MUR, surf: 'lambris' }),
  S('textiles', 'Revêtements muraux', 'panneaux-deco', 'Panneaux décoratifs', 'swatch', [60, 120, 1.8], BLANC, { ...MUR, surf: 'panneaux' }),
  S('textiles', 'Revêtements muraux', 'panneaux-acoustiques', 'Panneaux acoustiques', 'swatch', [60, 240, 2.1], '#6b4a32', { ...MUR, surf: 'acoustique' }),
  S('textiles', 'Revêtements muraux', 'parements', 'Parements', 'swatch', [40, 10, 2], '#c8b28c', { ...MUR, surf: 'parement' }),
  S('textiles', 'Revêtements muraux', 'fausses-briques', 'Fausses briques', 'swatch', [22, 7, 1.5], '#a4462a', { ...MUR, surf: 'brique' }),
  S('textiles', 'Revêtements muraux', 'fausses-pierres', 'Fausses pierres', 'swatch', [40, 20, 2], '#b8ab98', { ...MUR, surf: 'pierre' }),
  S('textiles', 'Revêtements muraux', 'carrelages-muraux', 'Carrelage mural', 'swatch', [30, 60, 0.8], '#e9e4da', { ...MUR, surf: 'carrelage' }),
];

const L = { spec: 'lumiere' } as O;
const LUMINAIRES: SubCat[] = [
  S('luminaires', 'Plafond', 'suspensions', 'Suspensions', 'pendant', [40, 40, 30], NOIR, { ...L, ...CEIL, round: true }),
  S('luminaires', 'Plafond', 'lustres', 'Lustres', 'chandelier', [60, 60, 50], '#c8a14a', { ...L, ...CEIL, round: true }),
  S('luminaires', 'Plafond', 'plafonniers', 'Plafonniers', 'ceilinglight', [40, 40, 10], '#f4f4f2', { ...L, ...CEIL, round: true }),
  S('luminaires', 'Plafond', 'spots', 'Spots', 'spot', [9, 9, 8], '#f4f4f2', { ...L, ...CEIL, round: true }),
  S('luminaires', 'Plafond', 'rails', 'Rails et systèmes de spots', 'rail', [100, 6, 12], NOIR, { ...L, ...CEIL }),
  S('luminaires', 'Murs', 'appliques', 'Appliques', 'sconce', [15, 15, 25], NOIR, { ...L, ...W }),
  S('luminaires', 'Murs', 'rubans-led', 'Rubans LED', 'ledstrip', [200, 1, 1], '#f4f4f2', { ...L, ...W }),
  S('luminaires', 'Murs', 'indirect', 'Éclairage indirect', 'ledstrip', [150, 3, 3], '#f4f4f2', { ...L, ...W }),
  S('luminaires', 'À poser et au sol', 'luminaires', 'Lampadaires', 'floorlamp', [35, 35, 165], NOIR, L),
  S('luminaires', 'À poser et au sol', 'lampes', 'Lampes à poser', 'bedlamp', [25, 25, 40], NOIR, { ...L, round: true }),
  S('luminaires', 'À poser et au sol', 'lampes-chevet', 'Lampes de chevet', 'bedlamp', [20, 20, 35], '#efe7da', { ...L, round: true, rooms: ['chambre'] }),
  S('luminaires', 'À poser et au sol', 'lampes-bureau', 'Lampes de bureau', 'desklamp', [18, 40, 45], NOIR, { ...L, rooms: ['bureau'] }),
  S('luminaires', 'À poser et au sol', 'eclairage-connecte', 'Éclairage connecté', 'bedlamp', [15, 15, 25], '#f4f4f2', { ...L, round: true }),
  S('luminaires', 'Extérieur et festif', 'luminaires-ext', 'Luminaires extérieurs', 'sconce', [15, 15, 25], NOIR, { ...L, ...W, rooms: ['exterieur'] }),
  S('luminaires', 'Extérieur et festif', 'guirlandes', 'Guirlandes lumineuses', 'stringlights', [300, 5, 5], '#2b2b2d', { ...L, ...W }),
];

const E = { spec: 'electro', finish: 'laque' } as O;
const EQUIPEMENTS: SubCat[] = [
  S('equipements', 'Cuisine', 'refrigerateurs', 'Réfrigérateurs', 'fridge', [60, 65, 185], '#e9e9e9', { ...E, rooms: ['cuisine'] }),
  S('equipements', 'Cuisine', 'congelateurs', 'Congélateurs', 'appliance', [60, 65, 85], '#e9e9e9', { ...E, rooms: ['cuisine', 'buanderie', 'garage'] }),
  S('equipements', 'Cuisine', 'fours', 'Fours', 'oven', [60, 55, 60], NOIR, { ...E, rooms: ['cuisine'] }),
  S('equipements', 'Cuisine', 'micro-ondes', 'Micro-ondes', 'oven', [50, 40, 30], NOIR, { ...E, rooms: ['cuisine'], elev: 90 }),
  S('equipements', 'Cuisine', 'plaques', 'Plaques de cuisson', 'hob', [60, 52, 5], '#151515', { ...E, rooms: ['cuisine'], elev: 88 }),
  S('equipements', 'Cuisine', 'hottes', 'Hottes', 'hood', [60, 50, 60], INOX, { ...E, ...W, rooms: ['cuisine'] }),
  S('equipements', 'Cuisine', 'lave-vaisselle', 'Lave-vaisselle', 'appliance', [60, 60, 85], '#e9e9e9', { ...E, rooms: ['cuisine'] }),
  S('equipements', 'Cuisine', 'machines-cafe', 'Machines à café', 'coffee', [20, 35, 35], NOIR, { ...E, rooms: ['cuisine'], elev: 90 }),
  S('equipements', 'Cuisine', 'robots', 'Robots de cuisine', 'coffee', [25, 30, 35], '#e9e9e9', { ...E, rooms: ['cuisine'], elev: 90 }),
  S('equipements', 'Cuisine', 'grille-pain', 'Grille-pain', 'appliance', [28, 18, 20], INOX, { ...E, rooms: ['cuisine'], elev: 90 }),
  S('equipements', 'Cuisine', 'bouilloires', 'Bouilloires', 'kettle', [20, 16, 25], INOX, { ...E, rooms: ['cuisine'], elev: 90, round: true }),
  S('equipements', 'Cuisine', 'electromenager', 'Autre électroménager', 'appliance', [60, 65, 85], '#e9e9e9', E),
  S('equipements', 'Buanderie', 'lave-linge', 'Lave-linge', 'washer', [60, 60, 85], '#f4f4f2', { ...E, rooms: ['buanderie', 'sdb', 'cuisine'] }),
  S('equipements', 'Buanderie', 'seche-linge', 'Sèche-linge', 'washer', [60, 65, 85], '#f4f4f2', { ...E, rooms: ['buanderie', 'sdb'] }),
  S('equipements', 'Buanderie', 'colonnes-lavage', 'Colonnes de lavage', 'washertower', [60, 65, 175], '#f4f4f2', { ...E, rooms: ['buanderie'] }),
  S('equipements', 'Buanderie', 'eviers-buanderie', 'Éviers de buanderie', 'vanity', [60, 50, 85], '#f4f4f2', { rooms: ['buanderie', 'garage'] }),
  S('equipements', 'Buanderie', 'etendoirs', 'Étendoirs', 'dryrack', [180, 55, 100], INOX, { rooms: ['buanderie', 'exterieur'] }),
  S('equipements', 'Buanderie', 'tables-repasser', 'Tables à repasser', 'ironing', [120, 38, 90], INOX, { rooms: ['buanderie'] }),
  S('equipements', 'Multimédia', 'televisions', 'Télévisions', 'tv', [123, 7, 71], '#111111', { ...W, spec: 'ecran', rooms: ['salon', 'chambre'] }),
  S('equipements', 'Multimédia', 'videoprojecteurs', 'Vidéoprojecteurs', 'projector', [30, 25, 10], '#e9e9e9', { spec: 'ecran', rooms: ['salon'] }),
  S('equipements', 'Multimédia', 'ecrans', 'Écrans', 'monitor', [61, 20, 45], '#111111', { spec: 'ecran', rooms: ['bureau'], elev: 75 }),
  S('equipements', 'Multimédia', 'ordinateurs', 'Ordinateurs', 'computer', [20, 45, 45], NOIR, { spec: 'electro', rooms: ['bureau'] }),
  S('equipements', 'Multimédia', 'imprimantes', 'Imprimantes', 'appliance', [45, 40, 25], NOIR, { spec: 'electro', rooms: ['bureau'] }),
  S('equipements', 'Multimédia', 'audio', 'Enceintes', 'speaker', [20, 25, 35], NOIR, { spec: 'electro' }),
  S('equipements', 'Multimédia', 'barres-son', 'Barres de son', 'soundbar', [90, 10, 7], NOIR, { spec: 'electro', rooms: ['salon'] }),
  S('equipements', 'Multimédia', 'consoles-jeux', 'Consoles de jeux', 'computer', [30, 25, 8], NOIR, { spec: 'electro', rooms: ['salon'] }),
  S('equipements', 'Multimédia', 'home-cinema', 'Home cinéma', 'speaker', [25, 30, 100], NOIR, { spec: 'electro', rooms: ['salon'] }),
  S('equipements', 'Multimédia', 'supports-tv', 'Supports TV et muraux', 'tvbracket', [40, 8, 40], NOIR, W),
  S('equipements', 'Confort', 'ventilateurs', 'Ventilateurs', 'fan', [40, 40, 120], '#f4f4f2', { ...E, round: true }),
  S('equipements', 'Confort', 'climatiseurs', 'Climatiseurs', 'aircon', [80, 25, 30], '#f4f4f2', { ...E, ...W }),
  S('equipements', 'Confort', 'radiateurs', 'Radiateurs', 'radiator', [80, 10, 60], '#f4f4f2', { ...E, ...W }),
  S('equipements', 'Confort', 'seche-serviettes', 'Sèche-serviettes', 'towelrail', [50, 10, 110], '#f4f4f2', { ...E, ...W, rooms: ['sdb'] }),
  S('equipements', 'Confort', 'purificateurs', 'Purificateurs d’air', 'cylinder', [30, 30, 60], '#f4f4f2', { ...E, round: true }),
  S('equipements', 'Confort', 'humidificateurs', 'Humidificateurs', 'cylinder', [20, 20, 30], '#f4f4f2', { ...E, round: true }),
  S('equipements', 'Confort', 'deshumidificateurs', 'Déshumidificateurs', 'appliance', [35, 25, 55], '#f4f4f2', E),
  S('equipements', 'Confort', 'cheminees', 'Cheminées', 'fireplace', [120, 40, 110], '#e9e4da', { spec: 'electro', rooms: ['salon'] }),
  S('equipements', 'Confort', 'poeles', 'Poêles', 'stove', [50, 45, 100], NOIR, { spec: 'electro', rooms: ['salon'] }),
];

const PO = { kind: 'porte', spec: 'ouverture', mount: 'wall' } as O, FE = { kind: 'fenetre', spec: 'ouverture', mount: 'wall' } as O;
const ARCHITECTURE: SubCat[] = [
  S('architecture', 'Portes', 'portes-interieures', 'Portes intérieures', 'door', [83, 4, 204], '#f4f4f2', PO),
  S('architecture', 'Portes', 'portes-coulissantes', 'Portes coulissantes', 'door', [83, 4, 204], '#f4f4f2', PO),
  S('architecture', 'Portes', 'portes-galandage', 'Portes à galandage', 'door', [83, 4, 204], '#f4f4f2', PO),
  S('architecture', 'Portes', 'portes-entree', "Portes d'entrée", 'door', [90, 7, 215], '#3b3d40', PO),
  S('architecture', 'Portes', 'portes-vitrees', 'Portes vitrées', 'door', [83, 4, 204], '#2b2b2d', PO),
  S('architecture', 'Fenêtres', 'fenetres', 'Fenêtres simples', 'window', [60, 7, 75], '#f4f4f2', FE),
  S('architecture', 'Fenêtres', 'fenetres-doubles', 'Fenêtres doubles', 'window', [120, 7, 125], '#f4f4f2', FE),
  S('architecture', 'Fenêtres', 'fenetres-coulissantes', 'Fenêtres coulissantes', 'window', [150, 7, 125], '#f4f4f2', FE),
  S('architecture', 'Fenêtres', 'baies-vitrees', 'Baies vitrées', 'window', [240, 7, 215], '#3b3d40', FE),
  S('architecture', 'Fenêtres', 'fenetres-toit', 'Fenêtres de toit (type Velux)', 'skylight', [78, 98, 20], '#3b3d40', { ...CEIL, spec: 'ouverture' }),
  S('architecture', 'Fenêtres', 'verrieres', 'Verrières', 'glasspanel', [150, 4, 200], '#151515', { spec: 'ouverture' }),
  S('architecture', 'Cloisons et parois', 'cloisons', 'Cloisons', 'partition', [200, 7, 250], '#f1ede4'),
  S('architecture', 'Cloisons et parois', 'cloisons-vitrees', 'Cloisons vitrées', 'glasspanel', [200, 5, 250], '#151515'),
  S('architecture', 'Cloisons et parois', 'parois', 'Parois et claustras', 'screen', [120, 4, 220], BOIS),
  S('architecture', 'Escaliers et garde-corps', 'escaliers-droits', 'Escaliers droits', 'stairs', [90, 300, 270], BOIS),
  S('architecture', 'Escaliers et garde-corps', 'escaliers-tournants', 'Escaliers tournants', 'stairsturn', [200, 220, 270], BOIS),
  S('architecture', 'Escaliers et garde-corps', 'escaliers-helicoidaux', 'Escaliers hélicoïdaux', 'spiralstairs', [160, 160, 270], NOIR, { round: true }),
  S('architecture', 'Escaliers et garde-corps', 'garde-corps', 'Garde-corps', 'railing', [200, 5, 100], NOIR),
  S('architecture', 'Escaliers et garde-corps', 'rampes', 'Rampes et mains courantes', 'handrail', [200, 8, 90], NOIR, W),
  S('architecture', 'Structure et finitions', 'colonnes', 'Colonnes et poteaux', 'column', [30, 30, 250], '#f1ede4', { round: true }),
  S('architecture', 'Structure et finitions', 'poutres', 'Poutres', 'slab', [300, 20, 25], '#8a6a4a', { ...CEIL, finish: 'bois' }),
  S('architecture', 'Structure et finitions', 'faux-plafonds', 'Faux plafonds', 'slab', [300, 300, 5], '#fbfaf7', CEIL),
  S('architecture', 'Structure et finitions', 'moulures', 'Moulures', 'slab', [200, 5, 8], '#fbfaf7', W),
  S('architecture', 'Structure et finitions', 'plinthes', 'Plinthes', 'slab', [200, 1.5, 8], '#fbfaf7', W),
  S('architecture', 'Structure et finitions', 'niches', 'Niches', 'niche', [60, 20, 80], '#f1ede4', W),
  S('architecture', 'Structure et finitions', 'cheminees-deco', 'Cheminées décoratives', 'fireplace', [120, 30, 110], '#e9e4da'),
];

const X = { rooms: ['exterieur'], spec: 'exterieur' } as O;
const EXTERIEUR: SubCat[] = [
  S('exterieur', 'Mobilier extérieur', 'mobilier-jardin', 'Salons de jardin', 'sofa', [180, 80, 75], '#8a7a66', X),
  S('exterieur', 'Mobilier extérieur', 'canapes-ext', 'Canapés extérieurs', 'sofa', [200, 85, 75], '#8a7a66', X),
  S('exterieur', 'Mobilier extérieur', 'fauteuils-ext', 'Fauteuils extérieurs', 'armchair', [75, 80, 80], '#8a7a66', X),
  S('exterieur', 'Mobilier extérieur', 'tables-ext', 'Tables extérieures', 'table', [160, 90, 74], '#8a7a66', X),
  S('exterieur', 'Mobilier extérieur', 'chaises-ext', 'Chaises extérieures', 'chair', [55, 55, 85], '#8a7a66', X),
  S('exterieur', 'Mobilier extérieur', 'bains-soleil', 'Bains de soleil', 'lounger', [195, 65, 35], '#efe7da', X),
  S('exterieur', 'Mobilier extérieur', 'transats', 'Transats', 'lounger', [60, 115, 90], '#c4572b', X),
  S('exterieur', 'Mobilier extérieur', 'hamacs', 'Hamacs', 'hammock', [300, 100, 150], '#efe7da', X),
  S('exterieur', 'Mobilier extérieur', 'pergolas', 'Pergolas', 'pergola', [300, 300, 240], NOIR, X),
  S('exterieur', 'Mobilier extérieur', 'parasols', 'Parasols', 'parasol', [300, 300, 250], '#efe7da', { ...X, round: true }),
  S('exterieur', 'Mobilier extérieur', 'cuisines-ext', 'Cuisines extérieures', 'kbase', [200, 60, 90], INOX, X),
  S('exterieur', 'Jardin', 'plantes-ext', 'Plantes extérieures', 'tree', [80, 80, 150], VERT, { ...X, spec: 'plante', round: true }),
  S('exterieur', 'Jardin', 'arbres-ext', 'Arbres', 'tree', [250, 250, 450], VERT, { ...X, spec: 'plante', round: true }),
  S('exterieur', 'Jardin', 'haies', 'Haies', 'hedge', [300, 60, 150], '#3f6b3f', { ...X, spec: 'plante' }),
  S('exterieur', 'Jardin', 'arbustes', 'Arbustes', 'shrub', [80, 80, 100], '#4f6b4a', { ...X, spec: 'plante', round: true }),
  S('exterieur', 'Jardin', 'fleurs-ext', 'Fleurs et massifs', 'bouquet', [60, 60, 40], '#e3a7b1', { ...X, spec: 'plante' }),
  S('exterieur', 'Jardin', 'pelouses', 'Pelouses', 'slab', [500, 400, 2], '#6f9a4f', X),
  S('exterieur', 'Jardin', 'potagers', 'Potagers et carrés potagers', 'planter', [120, 80, 40], BOIS, X),
  S('exterieur', 'Jardin', 'jardinieres-ext', 'Jardinières extérieures', 'planter', [80, 30, 30], '#8a7a66', X),
  S('exterieur', 'Jardin', 'bacs', 'Bacs', 'planter', [60, 60, 50], '#3b3d40', X),
  S('exterieur', 'Jardin', 'fontaines', 'Fontaines', 'fountain', [60, 60, 90], '#b8ab98', { ...X, round: true }),
  S('exterieur', 'Jardin', 'bassins', 'Bassins', 'pool', [200, 150, 40], '#1f5f63', X),
  S('exterieur', 'Jardin', 'deco-jardin', 'Décoration de jardin', 'sculpture', [30, 30, 50], '#b8ab98', X),
  S('exterieur', 'Équipements extérieurs', 'piscines', 'Piscines', 'pool', [800, 400, 140], '#2f7f9f', X),
  S('exterieur', 'Équipements extérieurs', 'spas', 'Spas', 'spa', [200, 200, 90], '#5a3e2b', X),
  S('exterieur', 'Équipements extérieurs', 'douches-ext', 'Douches extérieures', 'outshower', [40, 40, 220], INOX, X),
  S('exterieur', 'Équipements extérieurs', 'barbecues', 'Barbecues', 'bbq', [120, 55, 110], NOIR, X),
  S('exterieur', 'Équipements extérieurs', 'planchas', 'Planchas', 'hob', [70, 45, 20], INOX, { ...X, elev: 70 }),
  S('exterieur', 'Équipements extérieurs', 'abris', 'Abris de jardin', 'shed', [250, 200, 220], '#8a7a66', X),
  S('exterieur', 'Équipements extérieurs', 'cabanons', 'Cabanons', 'shed', [300, 250, 250], '#6b4a32', X),
  S('exterieur', 'Équipements extérieurs', 'coffres-jardin', 'Coffres de jardin', 'chest', [130, 60, 65], '#3b3d40', X),
  S('exterieur', 'Équipements extérieurs', 'portails', 'Portails', 'gate', [350, 5, 150], NOIR, X),
  S('exterieur', 'Équipements extérieurs', 'clotures', 'Clôtures', 'fence', [200, 5, 150], '#8a7a66', X),
  S('exterieur', 'Équipements extérieurs', 'murets', 'Murets', 'slab', [200, 20, 80], '#b8ab98', X),
  S('exterieur', 'Équipements extérieurs', 'eclairage-ext', 'Éclairage extérieur', 'bollard', [15, 15, 60], NOIR, { rooms: ['exterieur'], spec: 'lumiere', round: true }),
];

const G = { rooms: ['garage'] } as O;
const GARAGE: SubCat[] = [
  S('garage', 'Rangement', 'etablis', 'Établis', 'workbench', [150, 60, 90], BOIS, G),
  S('garage', 'Rangement', 'etageres-garage', 'Étagères de garage', 'shelf', [100, 40, 180], '#8a8a8a', { ...G, spec: 'rangement' }),
  S('garage', 'Rangement', 'armoires-garage', 'Armoires de garage', 'wardrobe', [90, 45, 180], '#8a8a8a', { ...G, spec: 'rangement' }),
  S('garage', 'Rangement', 'rangements-muraux-garage', 'Rangements muraux (panneaux à outils)', 'pegboard', [120, 3, 60], '#8a8a8a', { ...G, ...W }),
  S('garage', 'Rangement', 'coffres', 'Coffres', 'chest', [80, 45, 45], '#3b3d40', G),
  S('garage', 'Rangement', 'outillage', 'Outillage', 'cube', [50, 25, 25], '#b3261e', G),
  S('garage', 'Vélos et mobilité', 'supports-velos', 'Supports et porte-vélos', 'bikerack', [60, 35, 30], NOIR, G),
  S('garage', 'Vélos et mobilité', 'velos', 'Vélos', 'bike', [175, 60, 105], '#2f5fa3', G),
  S('garage', 'Vélos et mobilité', 'trottinettes', 'Trottinettes', 'scooter', [110, 45, 115], NOIR, G),
  S('garage', 'Sport et loisirs', 'materiel-sport', 'Matériel de sport', 'cube', [60, 40, 40], NOIR, G),
  S('garage', 'Sport et loisirs', 'tapis-sport', 'Tapis de sport', 'rug', [180, 60, 1], '#2f4f3a', G),
  S('garage', 'Sport et loisirs', 'loisirs', 'Équipements de loisirs', 'cube', [50, 50, 50], '#c9a227', G),
];

const QUOTIDIEN: SubCat[] = [
  S('quotidien', 'Lecture et écrans', 'livres', 'Livres', 'books', [20, 15, 24], '#6b4a32'),
  S('quotidien', 'Lecture et écrans', 'magazines', 'Magazines', 'books', [21, 28, 2], '#c4572b'),
  S('quotidien', 'Lecture et écrans', 'portables', 'Ordinateurs portables', 'laptop', [32, 22, 2], '#b8bcc2'),
  S('quotidien', 'Lecture et écrans', 'claviers', 'Claviers', 'keyboard', [44, 13, 3], NOIR),
  S('quotidien', 'Lecture et écrans', 'souris', 'Souris', 'cube', [6, 11, 4], NOIR),
  S('quotidien', 'Lecture et écrans', 'telephones', 'Téléphones et tablettes', 'phone', [7, 1, 15], NOIR),
  S('quotidien', 'Lecture et écrans', 'accessoires-bureau', 'Accessoires de bureau', 'decor', [15, 10, 12], NOIR),
  S('quotidien', 'Vêtements et sacs', 'sacs', 'Sacs', 'bag', [40, 15, 30], '#6b4a32'),
  S('quotidien', 'Vêtements et sacs', 'chaussures', 'Chaussures', 'cube', [30, 11, 12], NOIR),
  S('quotidien', 'Vêtements et sacs', 'vetements', 'Vêtements', 'cube', [30, 25, 10], '#2f5fa3'),
  S('quotidien', 'Cuisine et table', 'vaisselle', 'Vaisselle', 'cylinder', [27, 27, 10], '#f4f4f2', { round: true, finish: 'ceramique' }),
  S('quotidien', 'Cuisine et table', 'verres', 'Verres', 'cylinder', [8, 8, 12], '#f4f4f2', { round: true, finish: 'verre' }),
  S('quotidien', 'Cuisine et table', 'tasses', 'Tasses', 'cylinder', [8, 8, 10], '#f4f4f2', { round: true, finish: 'ceramique' }),
  S('quotidien', 'Cuisine et table', 'assiettes', 'Assiettes', 'cylinder', [27, 27, 2], '#f4f4f2', { round: true, finish: 'ceramique' }),
  S('quotidien', 'Cuisine et table', 'ustensiles', 'Ustensiles', 'cube', [30, 10, 10], INOX),
  S('quotidien', 'Linge et rangement', 'serviettes', 'Serviettes', 'plaid', [50, 30, 10], '#efe7da'),
  S('quotidien', 'Linge et rangement', 'paniers', 'Paniers', 'basket', [35, 35, 30], '#b8a98f', { round: true }),
  S('quotidien', 'Linge et rangement', 'corbeilles', 'Corbeilles', 'basket', [28, 28, 30], '#3b3d40', { round: true }),
];

export const SUB_CATS: SubCat[] = [...MOBILIER, ...DECO, ...COLLECTIONS, ...PLANTES, ...TEXTILES, ...LUMINAIRES, ...EQUIPEMENTS, ...ARCHITECTURE, ...EXTERIEUR, ...GARAGE, ...QUOTIDIEN];

/** Température de couleur (K) → teinte RVB approchée (pour la lumière 3D). */
export function kelvinToHex(k: number): string {
  const t = Math.min(40000, Math.max(1000, k)) / 100;
  const cl = (v: number) => Math.round(Math.min(255, Math.max(0, v)));
  const r = t <= 66 ? 255 : 329.698727446 * Math.pow(t - 60, -0.1332047592);
  const g = t <= 66 ? 99.4708025861 * Math.log(t) - 161.1195681661 : 288.1221695283 * Math.pow(t - 60, -0.0755148492);
  const b = t >= 66 ? 255 : t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
  return '#' + [r, g, b].map((v) => cl(v).toString(16).padStart(2, '0')).join('');
}
