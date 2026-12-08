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

import { type Mount, type SubCat, type TopCat, ROOMS, SUB_CATS, TOP_CATS } from './taxonomy';
import { SHAPES_2_LABELS } from '../three/shapes2';
export { type Mount, type SubCat, type TopCat, type SubKind, ROOMS, SUB_CATS, TOP_CATS, SPEC_SETS, kelvinToHex } from './taxonomy';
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
  specs?: Record<string, string>;           // fiche technique propre au type (puissance, K, diamètre du pot…)
  repr?: Repr;                              // niveau de représentation 3D choisi (défaut : automatique)
  rooms?: string[];                         // pièces où l'objet peut aller (défaut : celles de sa sous-catégorie)
  materialId?: string;                      // matériau de la bibliothèque de matériaux
  lastUsedAt?: number;                      // dernière pose dans un projet (historique)
}
/** Niveaux de représentation 3D. */
export type Repr = 'simple' | 'detaille' | 'fidele';
export const REPR_LABEL: Record<Repr, { label: string; short: string; help: string }> = {
  simple: { label: 'Niveau 1 — volume simple', short: 'Volume', help: 'Boîte aux cotes exactes, très légère : idéale pour vérifier l’encombrement.' },
  detaille: { label: 'Niveau 2 — forme détaillée', short: 'Détaillé', help: 'Forme géométrique du type d’objet aux cotes de la fiche, avec matériau et couleur. Ce n’est pas une reproduction exacte du produit.' },
  fidele: { label: 'Niveau 3 — modèle fidèle', short: 'Fidèle', help: 'Modèle 3D du produit réel (fichier .glb/.gltf/.obj importé), mis aux cotes de la fiche.' },
};
/** Niveau effectivement affiché pour un objet. */
export function reprOf(o: Pick<LibObject, 'repr' | 'model3d'>): Repr {
  if (o.repr === 'simple') return 'simple';
  if (o.model3d && o.repr !== 'detaille') return 'fidele';
  return 'detaille';
}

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
  ['parasol', 'Parasol'], ['bollard', 'Borne lumineuse'], ['rail', 'Rail de spots'], ['jersey-frame', 'Cadre maillot'],
  ...SHAPES_2_LABELS,
].map(([id, label]) => ({ id, label }));
export const LIGHT_SHAPES = new Set(['floorlamp', 'bedlamp', 'pendant', 'sconce', 'bollard', 'rail', 'chandelier', 'ceilinglight', 'spot', 'desklamp', 'ledstrip', 'stringlights', 'lantern']);

export interface LibMeta { customTops: TopCat[]; customSubs: SubCat[]; lists: string[]; seeded: boolean; customMaterials?: Material[]; renamed?: Record<string, string> }
import type { Material } from './materials';
export const DEFAULT_LISTS = ['Chambre', 'Salon', 'Future maison', 'À acheter'];
export const emptyMeta = (): LibMeta => ({ customTops: [], customSubs: [], lists: [...DEFAULT_LISTS], seeded: false });

const lbl = <T extends { id: string; label: string }>(m: LibMeta, x: T): T => (m.renamed?.[x.id] ? { ...x, label: m.renamed[x.id] } : x);
export const allTops = (m: LibMeta) => [...TOP_CATS, ...m.customTops].map((t) => lbl(m, t));
export const allSubs = (m: LibMeta) => [...SUB_CATS, ...m.customSubs].map((s) => lbl(m, s));
/** Pièces d'un objet (les siennes, sinon celles de sa sous-catégorie). */
export const roomsOf = (o: LibObject, m: LibMeta) => (o.rooms?.length ? o.rooms : subOf(m, o.sub)?.rooms ?? []);
export const roomLabel = (id: string) => ROOMS.find((r) => r.id === id)?.label ?? id;
/** Remet chaque objet dans la catégorie principale de sa sous-catégorie (après réorganisation de la taxonomie). */
export function migrateObject(o: LibObject, m: LibMeta): LibObject {
  const s = subOf(m, o.sub);
  return s && s.cat !== o.cat ? { ...o, cat: s.cat } : o;
}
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

/**
 * Modèle générique d'une sous-catégorie : un volume aux cotes standard INDICATIVES (clairement
 * signalées « estimées »), pour voir et poser un type d'objet avant d'avoir le produit réel.
 * Il n'est pas enregistré dans la bibliothèque tant que l'utilisateur n'en fait pas sa fiche.
 */
export function genericObject(meta: LibMeta, sub: string): LibObject {
  const s = subOf(meta, sub) ?? SUB_CATS[0]; const [w, d, h] = s.typical;
  return newObject(meta, s.id, {
    id: 'gen-' + s.id, name: s.label + ' — modèle générique', addedAt: 0, updatedAt: 0,
    ...(s.round && Math.abs(w - d) < 1 ? { diameter: w, h } : { w, d, h }), dimSource: 'estime', finish: s.finish,
    dimNote: 'Cotes standard indicatives de la catégorie (pas un produit réel) : remplace-les par les cotes mesurées ou celles du fabricant.',
  });
}
export const isGeneric = (o: Pick<LibObject, 'id'>) => o.id.startsWith('gen-');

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
/** Couleur → espace Lab (perceptuel, D65) : la distance correspond mieux à ce que l'œil perçoit. */
function lab(hex: string): [number, number, number] {
  const [r, g, b] = hex2rgb(hex).map((v) => { const c = v / 255; return c > 0.04045 ? ((c + 0.055) / 1.055) ** 2.4 : c / 12.92; });
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const X = f((r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047), Y = f(r * 0.2126 + g * 0.7152 + b * 0.0722), Z = f((r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883);
  return [116 * Y - 16, 500 * (X - Y), 200 * (Y - Z)];
}
const LABS = COLOR_NAMES.map(([n, c]) => [n, lab(c)] as const);
export function nearestColorName(hex: string): string {
  const [L, A, B] = lab(hex); let best = COLOR_NAMES[0][0], bd = Infinity;
  for (const [n, [l, a, b]] of LABS) { const d = (L - l) ** 2 + (A - a) ** 2 + (B - b) ** 2; if (d < bd) { bd = d; best = n; } }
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
  q: string; cat: string; sub: string; maxW?: number; maxD?: number; maxH?: number; minW?: number; minD?: number; minH?: number; minDiam?: number; maxDiam?: number; minPrice?: number; maxPrice?: number; room?: string; recent?: boolean;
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
      const sc = subOf(meta, o.sub);
      const hay = norm([o.name, o.brand, o.model, o.material, o.colorName, o.style, o.description, o.notes, sc?.label ?? '', sc?.group ?? '', topOf(meta, o.cat)?.label ?? '', o.lists.join(' '), roomsOf(o, meta).map(roomLabel).join(' '), Object.values(o.specs ?? {}).join(' ')].join(' '));
      if (!words.every((w) => hay.includes(w))) return false;
    }
    const w = o.w ?? o.diameter, d = o.d ?? o.diameter;
    if (f.maxW != null && (w == null || w > f.maxW)) return false;
    if (f.maxD != null && (d == null || d > f.maxD)) return false;
    if (f.maxH != null && (o.h == null || o.h > f.maxH)) return false;
    if (f.minW != null && (w == null || w < f.minW)) return false;
    if (f.minD != null && (d == null || d < f.minD)) return false;
    if (f.minH != null && (o.h == null || o.h < f.minH)) return false;
    if (f.minDiam != null && (o.diameter == null || o.diameter < f.minDiam)) return false;
    if (f.maxDiam != null && (o.diameter == null || o.diameter > f.maxDiam)) return false;
    if (f.room && !roomsOf(o, meta).includes(f.room)) return false;
    if (f.recent && !o.lastUsedAt) return false;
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
