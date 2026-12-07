import type { Item } from './types';

export type CatId = 'lits' | 'armoires' | 'dressings' | 'bureaux' | 'canapes' | 'tables' | 'chaises' | 'etageres' | 'commodes' | 'luminaires' | 'tapis' | 'cadres' | 'decorations' | 'rangements' | 'maillots';
export const CATEGORIES: { id: CatId; label: string }[] = [
  { id: 'maillots', label: 'Collection maillots' }, { id: 'lits', label: 'Lits' }, { id: 'armoires', label: 'Armoires' },
  { id: 'dressings', label: 'Dressings' }, { id: 'bureaux', label: 'Bureaux' }, { id: 'canapes', label: 'Canapés' },
  { id: 'tables', label: 'Tables' }, { id: 'chaises', label: 'Chaises' }, { id: 'etageres', label: 'Étagères' },
  { id: 'commodes', label: 'Commodes' }, { id: 'luminaires', label: 'Luminaires' }, { id: 'tapis', label: 'Tapis' },
  { id: 'cadres', label: 'Cadres' }, { id: 'decorations', label: 'Décorations' }, { id: 'rangements', label: 'Rangements' },
];

export interface CatalogEntry {
  key: string; type: string; cat: CatId; label: string;
  w: number; d: number; h: number; color: string; color2?: string;
  wall?: boolean;            // objet mural
  y?: number;                // élévation par défaut
  light?: boolean; moulding?: number; ceiling?: boolean;
  min: [number, number, number]; max: [number, number, number];
}
const R = (w: number, d: number, h: number): [[number, number, number], [number, number, number]] => [[w * 0.3, d * 0.3, h * 0.3], [w * 3, d * 3, h * 2.5]];
function e(key: string, type: string, cat: CatId, label: string, w: number, d: number, h: number, color: string, extra: Partial<CatalogEntry> = {}): CatalogEntry {
  const [min, max] = R(w, d, h);
  return { key, type, cat, label, w, d, h, color, min, max, ...extra };
}
// Cotes standard du marché ; toutes modifiables en cm dans l'inspecteur.
export const CATALOG: CatalogEntry[] = [
  e('jersey', 'jersey-frame', 'maillots', 'Cadre maillot 50 × 70', 50, 3, 70, '#1c1c1e', { wall: true, moulding: 2, min: [10, 1, 10], max: [200, 10, 200] }),
  e('bed140', 'bed', 'lits', 'Lit 140 × 190', 140, 190, 95, '#d8cfc0', { color2: '#efeae0' }),
  e('bed160', 'bed', 'lits', 'Lit 160 × 200', 160, 200, 95, '#d8cfc0', { color2: '#efeae0' }),
  e('bed90', 'bed', 'lits', 'Lit 90 × 190', 90, 190, 90, '#c9bfae', { color2: '#efeae0' }),
  e('ward100', 'wardrobe', 'armoires', 'Armoire 2 portes', 100, 55, 200, '#e9e4da'),
  e('ward200', 'wardrobe', 'armoires', 'Armoire 4 portes', 200, 55, 220, '#e9e4da'),
  e('dress', 'dressing', 'dressings', 'Dressing ouvert', 200, 55, 220, '#cbb89d'),
  e('desk', 'desk', 'bureaux', 'Bureau 140 × 60', 140, 60, 74, '#c9a97c'),
  e('desk120', 'desk', 'bureaux', 'Bureau 120 × 60', 120, 60, 74, '#e9e4da'),
  e('sofa2', 'sofa', 'canapes', 'Canapé 2 places', 160, 90, 80, '#8f8a80'),
  e('sofa3', 'sofa', 'canapes', 'Canapé 3 places', 220, 95, 80, '#8f8a80'),
  e('table', 'table', 'tables', 'Table 140 × 80', 140, 80, 75, '#c9a97c'),
  e('coffee', 'table', 'tables', 'Table basse', 100, 55, 40, '#2b2b2d'),
  e('chair', 'chair', 'chaises', 'Chaise', 45, 50, 85, '#2b2b2d'),
  e('shelf', 'shelf', 'etageres', 'Bibliothèque 80 × 30', 80, 30, 180, '#e9e4da'),
  e('shelfLow', 'shelf', 'etageres', 'Étagère basse', 120, 35, 80, '#c9a97c'),
  e('dresser', 'dresser', 'commodes', 'Commode 3 tiroirs', 100, 45, 85, '#e9e4da'),
  e('nightstand', 'dresser', 'commodes', 'Table de chevet', 40, 35, 45, '#c9a97c'),
  e('floorlamp', 'floorlamp', 'luminaires', 'Lampadaire', 35, 35, 165, '#2b2b2d', { light: true, color2: '#f1e6d0' }),
  e('bedlamp', 'bedlamp', 'luminaires', 'Lampe de chevet', 22, 22, 38, '#2b2b2d', { light: true, y: 45, color2: '#f1e6d0' }),
  e('rail', 'rail', 'luminaires', 'Rail de 3 spots', 120, 6, 12, '#1c1c1e', { light: true, ceiling: true, min: [30, 3, 6], max: [400, 12, 30] }),
  e('sconce', 'sconce', 'luminaires', 'Applique murale', 15, 12, 25, '#2b2b2d', { light: true, wall: true, y: 160, color2: '#f1e6d0' }),
  e('rug', 'rug', 'tapis', 'Tapis 200 × 140', 200, 140, 2, '#b8a98f'),
  e('artframe', 'art-frame', 'cadres', 'Cadre déco 40 × 50', 40, 2.5, 50, '#2b2b2d', { wall: true, color2: '#d6c7b0', moulding: 2, min: [10, 1, 10], max: [200, 8, 200] }),
  e('artframeL', 'art-frame', 'cadres', 'Cadre déco 70 × 100', 70, 2.5, 100, '#c9a97c', { wall: true, color2: '#8f9a8b', moulding: 2.5, min: [10, 1, 10], max: [200, 8, 200] }),
  e('mirror', 'mirror', 'decorations', 'Miroir 60 × 160', 60, 3, 160, '#2b2b2d', { wall: true, min: [20, 1, 20], max: [200, 8, 250] }),
  e('plant', 'plant', 'decorations', 'Plante en pot', 45, 45, 130, '#4f6b4a', { color2: '#d6c7b0' }),
  e('cube', 'cube', 'rangements', 'Caisson 40 × 40', 40, 40, 40, '#e9e4da'),
  e('cubeshelf', 'cubeshelf', 'rangements', 'Rangement cubes 4 × 4', 140, 35, 140, '#e9e4da'),
  e('box', 'cube', 'rangements', 'Volume libre', 60, 60, 60, '#cfc7b8'),
];
export const byKey = (k: string) => CATALOG.find((c) => c.key === k)!;

let n = 0;
export const uid = (p = 'id') => `${p}_${Date.now().toString(36)}${(n++).toString(36)}${Math.random().toString(36).slice(2, 5)}`;

export function newItemFromCatalog(c: CatalogEntry, room: { width: number; length: number; height: number; outline: { id: string; x: number; z: number }[] }): Item {
  const it: Item = {
    id: uid('it'), type: c.type, name: c.label, w: c.w, d: c.d, h: c.h,
    x: room.width / 2, z: room.length / 2, y: c.y ?? 0, rotY: 0, color: c.color, color2: c.color2, moulding: c.moulding,
  };
  if (c.ceiling) it.y = room.height - c.h;
  if (c.wall) { const a = room.outline[0], b = room.outline[1]; it.mount = { wall: a.id, u: Math.hypot(b.x - a.x, b.z - a.z) / 2, v: Math.min(c.y ? c.y + c.h / 2 : 145, room.height - 10) }; }
  if (c.light) it.light = { on: true, level: 1, color: '#ffd9a8' };
  if (c.type === 'jersey-frame') it.jersey = { kind: 'joueur', index: 0 };
  return it;
}
