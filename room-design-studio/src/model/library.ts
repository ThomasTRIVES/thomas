// ─────────────────────────────────────────────────────────────────────────────
// Bibliothèque personnelle de mobilier, décoration, plantes et accessoires.
// Stockée sur l'appareil (IndexedDB), indépendante des projets : un même objet
// peut être posé dans plusieurs pièces / projets sans être recréé.
// Unités : centimètres, kilogrammes, euros.
// ─────────────────────────────────────────────────────────────────────────────

/** Fiabilité des cotes d'une fiche. */
export type DimSource = 'fabricant' | 'manuel' | 'estime' | 'inconnu';
export const DIM_SOURCE: Record<DimSource, { label: string; short: string; cls: string }> = {
  fabricant: { label: 'Dimensions fabricant vérifiées', short: 'Fabricant', cls: 'ok' },
  manuel: { label: 'Dimensions renseignées manuellement', short: 'Manuel', cls: 'man' },
  estime: { label: 'Dimensions estimées', short: 'Estimé', cls: 'est' },
  inconnu: { label: 'Dimensions inconnues', short: 'Inconnues', cls: 'err' },
};

export type Mount = 'floor' | 'wall' | 'ceiling';
export type OwnStatus = '' | 'possede' | 'a-acheter' | 'inspiration' | 'repere';
export const STATUS_LABEL: Record<OwnStatus, string> = { '': 'Non classé', possede: 'Je le possède', 'a-acheter': 'À acheter', inspiration: 'Inspiration déco', repere: 'Repéré sur Internet' };
export type ModelFormat = 'glb' | 'gltf' | 'obj';

export interface LibObject {
  id: string; name: string;
  cat: string; sub: string;                 // catégorie et sous-catégorie
  brand: string; model: string;
  photos: string[];                         // identifiants de blobs (1re = photo principale)
  price: number | null; currency: string;
  url: string;                              // lien d'achat / lien original (toujours conservé)
  w: number | null; d: number | null; h: number | null; // largeur, profondeur, hauteur (cm)
  diameter: number | null;                  // objets ronds (cm)
  weight: number | null;                    // kg
  dimSource: DimSource; dimNote?: string;   // d'où viennent les cotes
  material: string; colorName: string; color: string; style: string;
  description: string; notes: string;
  addedAt: number; updatedAt: number;
  favorite: boolean; status: OwnStatus; lists: string[];
  shape: string; mount: Mount;              // représentation 3D géométrique
  finish?: string;
  model3d?: { blobId: string; name: string; format: ModelFormat };
  origin: 'manuel' | 'photo' | 'lien' | 'demo' | 'import';
  demo?: boolean;
}

export interface SubCat { id: string; label: string; cat: string; shape: string; mount: Mount; round?: boolean; typical: [number, number, number]; color: string; custom?: boolean }
export interface TopCat { id: string; label: string; icon: string; custom?: boolean }

export const TOP_CATS: TopCat[] = [
  { id: 'mobilier', label: 'Mobilier', icon: 'sofa' },
  { id: 'deco', label: 'Décoration', icon: 'frame' },
  { id: 'plantes', label: 'Plantes et végétation', icon: 'leaf' },
  { id: 'textiles', label: 'Textiles', icon: 'layers' },
  { id: 'equipements', label: 'Équipements', icon: 'tv' },
  { id: 'exterieur', label: 'Extérieur', icon: 'sun' },
];

const S = (cat: string, id: string, label: string, shape: string, typical: [number, number, number], color: string, mount: Mount = 'floor', round = false): SubCat => ({ id, label, cat, shape, mount, round, typical, color });
// `typical` ne sert QUE de volume indicatif quand l'objet n'a pas de cotes (affiché comme tel).
export const SUB_CATS: SubCat[] = [
  S('mobilier', 'bureaux', 'Bureaux', 'desk', [120, 60, 75], '#c9a97c'),
  S('mobilier', 'tables-manger', 'Tables à manger', 'table', [160, 90, 75], '#c9a97c'),
  S('mobilier', 'tables-basses', 'Tables basses', 'coffeetable', [100, 55, 40], '#2b2b2d'),
  S('mobilier', 'chevets', 'Tables de chevet', 'dresser', [40, 35, 45], '#c9a97c'),
  S('mobilier', 'chaises', 'Chaises', 'chair', [45, 50, 85], '#2b2b2d'),
  S('mobilier', 'fauteuils', 'Fauteuils', 'armchair', [80, 80, 80], '#8f8a80'),
  S('mobilier', 'canapes', 'Canapés', 'sofa', [200, 90, 80], '#8f8a80'),
  S('mobilier', 'lits', 'Lits', 'bed', [160, 200, 95], '#d8cfc0'),
  S('mobilier', 'commodes', 'Commodes', 'dresser', [100, 45, 85], '#e9e4da'),
  S('mobilier', 'armoires', 'Armoires', 'wardrobe', [100, 55, 200], '#e9e4da'),
  S('mobilier', 'bibliotheques', 'Bibliothèques', 'shelf', [80, 30, 180], '#e9e4da'),
  S('mobilier', 'etageres', 'Étagères', 'wallshelf', [80, 20, 4], '#c9a97c', 'wall'),
  S('mobilier', 'meubles-tv', 'Meubles TV', 'tvstand', [160, 40, 50], '#e9e4da'),
  S('mobilier', 'rangements', 'Rangements', 'cubeshelf', [80, 40, 80], '#e9e4da'),
  S('deco', 'cadres', 'Cadres', 'art-frame', [50, 3, 70], '#1c1c1e', 'wall'),
  S('deco', 'tableaux', 'Tableaux', 'canvas', [60, 3, 80], '#d6c7b0', 'wall'),
  S('deco', 'miroirs', 'Miroirs', 'mirror', [60, 3, 160], '#2b2b2d', 'wall'),
  S('deco', 'luminaires', 'Luminaires', 'floorlamp', [35, 35, 165], '#2b2b2d'),
  S('deco', 'lampes', 'Lampes', 'bedlamp', [25, 25, 40], '#2b2b2d', 'floor', true),
  S('deco', 'suspensions', 'Suspensions', 'pendant', [40, 40, 30], '#2b2b2d', 'ceiling', true),
  S('deco', 'bougies', 'Bougies', 'candle', [8, 8, 12], '#efe7da', 'floor', true),
  S('deco', 'vases', 'Vases', 'vase', [18, 18, 30], '#c4572b', 'floor', true),
  S('deco', 'sculptures', 'Sculptures', 'sculpture', [20, 20, 40], '#b89f7e'),
  S('deco', 'objets-deco', 'Objets décoratifs', 'decor', [20, 15, 15], '#b89f7e'),
  S('plantes', 'interieur', "Plantes d'intérieur", 'plant', [45, 45, 90], '#4f6b4a', 'floor', true),
  S('plantes', 'grandes', 'Grandes plantes', 'plant', [60, 60, 160], '#4f6b4a', 'floor', true),
  S('plantes', 'petites', 'Petites plantes', 'smallplant', [20, 20, 30], '#5e7f57', 'floor', true),
  S('plantes', 'suspendues', 'Plantes suspendues', 'hangingplant', [30, 30, 60], '#5e7f57', 'ceiling', true),
  S('plantes', 'cactus', 'Cactus et succulentes', 'cactus', [15, 15, 30], '#6d8a5b', 'floor', true),
  S('plantes', 'arbres', 'Arbres décoratifs', 'tree', [80, 80, 200], '#4f6b4a', 'floor', true),
  S('plantes', 'jardinieres', 'Jardinières', 'planter', [80, 25, 25], '#8a7a66'),
  S('plantes', 'pots', 'Pots de fleurs', 'pot', [30, 30, 30], '#b5651d', 'floor', true),
  S('textiles', 'tapis', 'Tapis', 'rug', [200, 140, 1], '#b8a98f'),
  S('textiles', 'rideaux', 'Rideaux', 'curtain', [140, 6, 250], '#efe7da', 'wall'),
  S('textiles', 'coussins', 'Coussins', 'cushion', [45, 15, 45], '#c9b49a'),
  S('textiles', 'plaids', 'Plaids', 'plaid', [130, 40, 8], '#a89277'),
  S('textiles', 'linge-lit', 'Linge de lit', 'bedding', [220, 240, 5], '#f4f1ea'),
  S('equipements', 'televisions', 'Télévisions', 'tv', [123, 7, 71], '#111111', 'wall'),
  S('equipements', 'ordinateurs', 'Ordinateurs', 'computer', [20, 45, 45], '#2b2b2d'),
  S('equipements', 'ecrans', 'Écrans', 'monitor', [61, 20, 45], '#111111'),
  S('equipements', 'audio', 'Équipements audio', 'speaker', [20, 25, 35], '#2b2b2d'),
  S('equipements', 'electromenager', 'Électroménager', 'appliance', [60, 65, 85], '#e9e9e9'),
  S('exterieur', 'mobilier-jardin', 'Mobilier de jardin', 'sofa', [180, 80, 75], '#8a7a66'),
  S('exterieur', 'tables-ext', 'Tables extérieures', 'table', [160, 90, 74], '#8a7a66'),
  S('exterieur', 'chaises-ext', 'Chaises extérieures', 'chair', [55, 55, 85], '#8a7a66'),
  S('exterieur', 'parasols', 'Parasols', 'parasol', [300, 300, 250], '#efe7da', 'floor', true),
  S('exterieur', 'plantes-ext', 'Plantes extérieures', 'tree', [80, 80, 150], '#4f6b4a', 'floor', true),
  S('exterieur', 'eclairage-ext', 'Éclairage extérieur', 'bollard', [15, 15, 60], '#2b2b2d', 'floor', true),
];

/** Formes 3D disponibles (représentations géométriques, pas des reproductions exactes). */
export const SHAPES: { id: string; label: string }[] = [
  ['cube', 'Volume simple'], ['cylinder', 'Cylindre'], ['desk', 'Bureau'], ['table', 'Table rectangulaire'], ['roundtable', 'Table ronde'], ['coffeetable', 'Table basse'],
  ['chair', 'Chaise'], ['armchair', 'Fauteuil'], ['sofa', 'Canapé'], ['bed', 'Lit'], ['dresser', 'Commode / chevet'], ['wardrobe', 'Armoire'],
  ['shelf', 'Bibliothèque'], ['wallshelf', 'Étagère murale'], ['tvstand', 'Meuble bas / TV'], ['cubeshelf', 'Rangement à cases'], ['dressing', 'Dressing ouvert'],
  ['art-frame', 'Cadre'], ['canvas', 'Toile / tableau'], ['mirror', 'Miroir'], ['floorlamp', 'Lampadaire'], ['bedlamp', 'Lampe à poser'], ['pendant', 'Suspension'], ['sconce', 'Applique'],
  ['candle', 'Bougie'], ['vase', 'Vase'], ['sculpture', 'Sculpture'], ['decor', 'Objet déco'],
  ['plant', 'Plante en pot'], ['smallplant', 'Petite plante'], ['hangingplant', 'Plante suspendue'], ['cactus', 'Cactus'], ['tree', 'Arbre / grande plante'], ['planter', 'Jardinière'], ['pot', 'Pot'],
  ['rug', 'Tapis'], ['curtain', 'Rideau'], ['cushion', 'Coussin'], ['plaid', 'Plaid'], ['bedding', 'Linge de lit'],
  ['tv', 'Télévision'], ['monitor', 'Écran'], ['computer', 'Ordinateur'], ['speaker', 'Enceinte'], ['appliance', 'Électroménager'],
  ['parasol', 'Parasol'], ['bollard', 'Borne lumineuse'],
].map(([id, label]) => ({ id, label }));
export const LIGHT_SHAPES = new Set(['floorlamp', 'bedlamp', 'pendant', 'sconce', 'bollard', 'rail']);

export interface LibMeta { customTops: TopCat[]; customSubs: SubCat[]; lists: string[]; seeded: boolean }
export const DEFAULT_LISTS = ['Chambre', 'Salon', 'Future maison', 'À acheter'];
export const emptyMeta = (): LibMeta => ({ customTops: [], customSubs: [], lists: [...DEFAULT_LISTS], seeded: false });

export const allTops = (m: LibMeta) => [...TOP_CATS, ...m.customTops];
export const allSubs = (m: LibMeta) => [...SUB_CATS, ...m.customSubs];
export const subOf = (m: LibMeta, id: string) => allSubs(m).find((s) => s.id === id);
export const topOf = (m: LibMeta, id: string) => allTops(m).find((t) => t.id === id);

let n = 0;
export const libId = (p = 'lo') => `${p}_${Date.now().toString(36)}${(n++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;
export const slug = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'cat';

export function newObject(meta: LibMeta, sub = 'bureaux', patch: Partial<LibObject> = {}): LibObject {
  const s = subOf(meta, sub) ?? SUB_CATS[0];
  const now = Date.now();
  return {
    id: libId(), name: '', cat: s.cat, sub: s.id, brand: '', model: '', photos: [], price: null, currency: 'EUR', url: '',
    w: null, d: null, h: null, diameter: null, weight: null, dimSource: 'inconnu', material: '', colorName: '', color: s.color, style: '',
    description: '', notes: '', addedAt: now, updatedAt: now, favorite: false, status: '', lists: [], shape: s.shape, mount: s.mount, origin: 'manuel', ...patch,
  };
}

/** L'objet a-t-il des cotes exploitables pour la 3D ? */
export function hasDims(o: Pick<LibObject, 'w' | 'd' | 'h' | 'diameter'>) {
  const w = o.w ?? o.diameter, d = o.d ?? o.diameter;
  return !!(w && d && o.h);
}
/** Cotes à utiliser dans la scène : réelles si connues, sinon volume indicatif de la sous-catégorie (signalé). */
export function sceneDims(o: LibObject, meta: LibMeta): { w: number; d: number; h: number; indicative: boolean } {
  const s = subOf(meta, o.sub);
  const t = s?.typical ?? [50, 50, 50];
  const w = o.w ?? o.diameter, d = o.d ?? o.diameter;
  if (w && d && o.h) return { w, d, h: o.h, indicative: false };
  return { w: w ?? t[0], d: d ?? t[1], h: o.h ?? t[2], indicative: true };
}

export function dimsLabel(o: Pick<LibObject, 'w' | 'd' | 'h' | 'diameter'>) {
  const f = (v: number | null) => (v == null ? '?' : String(Math.round(v * 10) / 10));
  if (o.diameter && o.w == null && o.d == null) return o.h ? `Ø ${f(o.diameter)} × H ${f(o.h)} cm` : `Ø ${f(o.diameter)} cm`;
  if (o.w == null && o.d == null && o.h == null && !o.diameter) return 'Dimensions à renseigner';
  return `${f(o.w)} × ${f(o.d)} × ${f(o.h)} cm`;
}

// ── Couleurs nommées (analyse locale des photos) ───────────────────────────
export const COLOR_NAMES: [string, string][] = [
  ['Blanc', '#f4f4f2'], ['Crème', '#efe7d6'], ['Beige', '#d9c7a8'], ['Sable', '#c8b28c'], ['Taupe', '#8f8274'], ['Gris clair', '#c8c8c6'],
  ['Gris', '#8a8a8a'], ['Anthracite', '#3b3d40'], ['Noir', '#151515'], ['Marron', '#6b4a32'], ['Chêne clair', '#c9a97c'], ['Noyer', '#5a3e2b'],
  ['Terracotta', '#c4572b'], ['Rouille', '#a4462a'], ['Rouge', '#b3261e'], ['Rose', '#e3a7b1'], ['Rose poudré', '#d9b3ad'], ['Orange', '#e07b28'],
  ['Moutarde', '#c9a227'], ['Jaune', '#e8c547'], ['Vert sauge', '#9caf88'], ['Vert olive', '#6b7340'], ['Vert', '#3f7f4f'], ['Vert foncé', '#2f4f3a'],
  ['Bleu ciel', '#9cc3e0'], ['Bleu', '#2f5fa3'], ['Bleu marine', '#1f2f4f'], ['Bleu canard', '#1f5f63'], ['Violet', '#6b4f8f'], ['Doré', '#c8a14a'], ['Argenté', '#b8bcc2'],
];
const hex2rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export function nearestColorName(hex: string): string {
  const [r, g, b] = hex2rgb(hex); let best = COLOR_NAMES[0][0], bd = Infinity;
  for (const [n, c] of COLOR_NAMES) { const [R, G, B] = hex2rgb(c); const d = 2 * (r - R) ** 2 + 4 * (g - G) ** 2 + 3 * (b - B) ** 2; if (d < bd) { bd = d; best = n; } }
  return best;
}
/** Famille de couleur (pour le filtre). */
export function colorFamily(hex: string): string {
  const n = nearestColorName(hex);
  if (/Blanc|Crème/.test(n)) return 'Blanc / crème';
  if (/Beige|Sable|Taupe|Chêne/.test(n)) return 'Beige / bois clair';
  if (/Gris|Anthracite|Argenté/.test(n)) return 'Gris';
  if (/Noir/.test(n)) return 'Noir';
  if (/Marron|Noyer|Rouille|Terracotta/.test(n)) return 'Marron / terracotta';
  if (/Rouge|Rose/.test(n)) return 'Rouge / rose';
  if (/Orange|Moutarde|Jaune|Doré/.test(n)) return 'Jaune / orange';
  if (/Vert/.test(n)) return 'Vert';
  if (/Bleu/.test(n)) return 'Bleu';
  return 'Violet';
}
export const COLOR_FAMILIES = ['Blanc / crème', 'Beige / bois clair', 'Gris', 'Noir', 'Marron / terracotta', 'Rouge / rose', 'Jaune / orange', 'Vert', 'Bleu', 'Violet'];

// ── Recherche / filtres ────────────────────────────────────────────────────
export interface LibFilter {
  q: string; cat: string; sub: string; maxW?: number; maxD?: number; maxH?: number; minPrice?: number; maxPrice?: number;
  color: string; material: string; style: string; brand: string; favorites: boolean; used: boolean; status: OwnStatus | 'all'; list: string; dims: DimSource | 'all';
}
export const emptyFilter = (): LibFilter => ({ q: '', cat: 'all', sub: 'all', color: '', material: '', style: '', brand: '', favorites: false, used: false, status: 'all', list: '', dims: 'all' });
const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function filterObjects(list: LibObject[], f: LibFilter, meta: LibMeta, usedIds: Set<string> = new Set()): LibObject[] {
  const words = norm(f.q).split(/\s+/).filter(Boolean);
  return list.filter((o) => {
    if (f.cat !== 'all' && o.cat !== f.cat) return false;
    if (f.sub !== 'all' && o.sub !== f.sub) return false;
    if (words.length) {
      const hay = norm([o.name, o.brand, o.model, o.material, o.colorName, o.style, o.description, o.notes, subOf(meta, o.sub)?.label ?? '', topOf(meta, o.cat)?.label ?? '', o.lists.join(' ')].join(' '));
      if (!words.every((w) => hay.includes(w))) return false;
    }
    const w = o.w ?? o.diameter, d = o.d ?? o.diameter;
    if (f.maxW != null && (w == null || w > f.maxW)) return false;
    if (f.maxD != null && (d == null || d > f.maxD)) return false;
    if (f.maxH != null && (o.h == null || o.h > f.maxH)) return false;
    if (f.minPrice != null && (o.price == null || o.price < f.minPrice)) return false;
    if (f.maxPrice != null && (o.price == null || o.price > f.maxPrice)) return false;
    if (f.color && colorFamily(o.color) !== f.color) return false;
    if (f.material && !norm(o.material).includes(norm(f.material))) return false;
    if (f.style && !norm(o.style).includes(norm(f.style))) return false;
    if (f.brand && norm(o.brand) !== norm(f.brand)) return false;
    if (f.favorites && !o.favorite) return false;
    if (f.used && !usedIds.has(o.id)) return false;
    if (f.status !== 'all' && o.status !== f.status) return false;
    if (f.list && !o.lists.includes(f.list)) return false;
    if (f.dims !== 'all' && o.dimSource !== f.dims) return false;
    return true;
  });
}
export const uniq = (a: string[]) => [...new Set(a.map((s) => s.trim()).filter(Boolean))].sort((x, y) => x.localeCompare(y, 'fr'));

// ── Objets de démonstration (clairement identifiés, pas des produits réels) ──
export function demoObjects(meta: LibMeta): LibObject[] {
  const D = (sub: string, name: string, dims: Partial<LibObject>, extra: Partial<LibObject> = {}) => newObject(meta, sub, {
    id: 'demo-' + sub, addedAt: 0, updatedAt: 0, // identifiant stable : fusion sans doublon d'un appareil à l'autre
    name, ...dims, dimSource: 'manuel', dimNote: "Valeurs d'exemple (objet de démonstration).", demo: true, origin: 'demo',
    notes: "Objet de démonstration : ce n'est pas un produit du commerce. Tu peux le modifier ou le supprimer.", ...extra,
  });
  return [
    D('bureaux', 'Bureau 140 × 60 (démo)', { w: 140, d: 60, h: 75 }, { material: 'Bois', colorName: 'Chêne clair', color: '#c9a97c', style: 'Scandinave' }),
    D('tables-manger', 'Table 180 × 90 (démo)', { w: 180, d: 90, h: 75 }, { material: 'Bois', colorName: 'Noyer', color: '#5a3e2b', style: 'Contemporain' }),
    D('tapis', 'Tapis 200 × 300 (démo)', { w: 200, d: 300, h: 1 }, { material: 'Laine', colorName: 'Beige', color: '#d9c7a8', style: 'Naturel' }),
    D('grandes', 'Plante haute 150 cm (démo)', { diameter: 50, h: 150 }, { material: 'Céramique', colorName: 'Vert', color: '#3f7f4f', style: 'Naturel' }),
    D('cadres', 'Cadre 50 × 70 (démo)', { w: 50, d: 3, h: 70 }, { material: 'Aluminium', colorName: 'Noir', color: '#151515', style: 'Minimaliste' }),
    D('canapes', 'Canapé 3 places (démo)', { w: 220, d: 95, h: 80 }, { material: 'Tissu', colorName: 'Gris', color: '#8a8a8a', style: 'Contemporain' }),
    D('suspensions', 'Suspension Ø 40 (démo)', { diameter: 40, h: 30 }, { material: 'Métal', colorName: 'Noir', color: '#151515', style: 'Industriel' }),
    D('televisions', 'Télévision 55" (démo)', { w: 123, d: 7, h: 71 }, { material: 'Plastique', colorName: 'Noir', color: '#111111', style: 'Contemporain' }),
  ];
}

// ── Export / import ────────────────────────────────────────────────────────
export interface LibExport {
  schema: 'room-design-studio.library'; version: 1; exportedAt: number;
  meta: LibMeta; objects: LibObject[]; blobs: Record<string, { type: string; data: string }>; // data = base64
}
export function isLibExport(x: unknown): x is LibExport {
  return !!x && typeof x === 'object' && (x as LibExport).schema === 'room-design-studio.library' && Array.isArray((x as LibExport).objects);
}
