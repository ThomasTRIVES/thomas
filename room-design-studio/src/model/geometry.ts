import type { Item, Room, Vertex, WallId } from './types';
import { DEFAULT_WALL_COLOR } from './types';

// ─── Murs d'une pièce polygonale ───────────────────────────────────────────
export interface Wall {
  id: WallId; index: number; label: string;
  p0: [number, number]; p1: [number, number]; len: number;
  d: [number, number]; n: [number, number]; rot: number;
}
export interface WallFrame { o: [number, number]; d: [number, number]; n: [number, number]; rot: number }
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
export const wallLetter = (i: number) => (i < 26 ? LETTERS[i] : 'M' + (i + 1));

export function roomWalls(room: Pick<Room, 'outline'>): Wall[] {
  const v = room.outline, out: Wall[] = [];
  for (let i = 0; i < v.length; i++) {
    const a = v[i], b = v[(i + 1) % v.length];
    const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz) || 1e-6;
    const d: [number, number] = [dx / len, dz / len];
    out.push({ id: a.id, index: i, label: 'Mur ' + wallLetter(i), p0: [a.x, a.z], p1: [b.x, b.z], len, d, n: [-d[1], d[0]], rot: Math.atan2(-d[1], d[0]) });
  }
  return out;
}
export const getWall = (room: Pick<Room, 'outline'>, id: WallId) => roomWalls(room).find((w) => w.id === id);
export function wallFrame(room: Pick<Room, 'outline'>, id: WallId): WallFrame {
  const w = getWall(room, id) ?? roomWalls(room)[0];
  return { o: w.p0, d: w.d, n: w.n, rot: w.rot };
}
export const wallLength = (room: Pick<Room, 'outline'>, id: WallId) => getWall(room, id)?.len ?? 0;
export const wallLabel = (room: Pick<Room, 'outline'>, id: WallId) => getWall(room, id)?.label ?? 'Mur ?';
export const wallColor = (room: Room, id: WallId) => room.wallColors[id] ?? room.wallColors['*'] ?? DEFAULT_WALL_COLOR;

// ─── Polygones ─────────────────────────────────────────────────────────────
export const signedArea = (v: { x: number; z: number }[]) => v.reduce((s, p, i) => { const q = v[(i + 1) % v.length]; return s + p.x * q.z - q.x * p.z; }, 0) / 2;
export const area = (v: { x: number; z: number }[]) => Math.abs(signedArea(v));
export const perimeter = (v: { x: number; z: number }[]) => v.reduce((s, p, i) => { const q = v[(i + 1) % v.length]; return s + Math.hypot(q.x - p.x, q.z - p.z); }, 0);
export function pointInPolygon(x: number, z: number, v: { x: number; z: number }[]) {
  let inside = false;
  for (let i = 0, j = v.length - 1; i < v.length; j = i++) {
    const a = v[i], b = v[j];
    if ((a.z > z) !== (b.z > z) && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) inside = !inside;
  }
  return inside;
}
export function distToSegment(px: number, pz: number, a: [number, number], b: [number, number]) {
  const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1e-9;
  const t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (pz - a[1]) * dz) / l2));
  return { d: Math.hypot(px - (a[0] + t * dx), pz - (a[1] + t * dz)), t };
}
export function distToOutline(room: Pick<Room, 'outline'>, x: number, z: number) {
  return Math.min(...roomWalls(room).map((w) => distToSegment(x, z, w.p0, w.p1).d));
}
/** Angle intérieur (degrés) au sommet i, entre le mur i-1 et le mur i. */
export function interiorAngle(v: Vertex[], i: number) {
  const p = v[(i - 1 + v.length) % v.length], c = v[i], nx = v[(i + 1) % v.length];
  const a = [p.x - c.x, p.z - c.z], b = [nx.x - c.x, nx.z - c.z];
  let ang = Math.atan2(b[0] * a[1] - b[1] * a[0], b[0] * a[0] + b[1] * a[1]) * 180 / Math.PI;
  if (ang < 0) ang += 360; return ang;
}
export const isRectangular = (room: Pick<Room, 'outline'>) => room.outline.length === 4 && room.outline.every((_, i) => Math.abs(interiorAngle(room.outline, i) - 90) < 0.01) && roomWalls(room).every((w) => Math.abs(w.d[0]) < 1e-9 || Math.abs(w.d[1]) < 1e-9);
export function bbox(v: { x: number; z: number }[]) {
  const xs = v.map((p) => p.x), zs = v.map((p) => p.z);
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) };
}
export function centroid(v: { x: number; z: number }[]) {
  const A = signedArea(v); if (Math.abs(A) < 1e-6) { const b = bbox(v); return { x: (b.minX + b.maxX) / 2, z: (b.minZ + b.maxZ) / 2 }; }
  let cx = 0, cz = 0; v.forEach((p, i) => { const q = v[(i + 1) % v.length], f = p.x * q.z - q.x * p.z; cx += (p.x + q.x) * f; cz += (p.z + q.z) * f; });
  return { x: cx / (6 * A), z: cz / (6 * A) };
}
/** Polygone simple (aucun mur ne se croise) ? */
export function isSimplePolygon(v: { x: number; z: number }[]) {
  const n = v.length; if (n < 3) return false;
  const inter = (a: any, b: any, c: any, d: any) => { const o = (p: any, q: any, r: any) => Math.sign((q.x - p.x) * (r.z - p.z) - (q.z - p.z) * (r.x - p.x)); return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0; };
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    if (Math.abs(i - j) <= 1 || (i === 0 && j === n - 1)) continue;
    if (inter(v[i], v[(i + 1) % n], v[j], v[(j + 1) % n])) return false;
  }
  return true;
}

// ─── Objets ────────────────────────────────────────────────────────────────
export function frameOuter(it: Item) { const m = it.moulding ?? 0; return { w: it.w + 2 * m, h: it.h + 2 * m }; }
export const isFrame = (it: Item) => it.type === 'jersey-frame' || it.type === 'art-frame';
export function outerSize(it: Item) { return isFrame(it) ? { w: frameOuter(it).w, h: frameOuter(it).h, d: it.d } : { w: it.w, h: it.h, d: it.d }; }

export function placement(room: Room, it: Item) {
  if (it.mount) {
    const f = wallFrame(room, it.mount.wall), o = outerSize(it), off = it.d / 2;
    return { x: f.o[0] + f.d[0] * it.mount.u + f.n[0] * off, z: f.o[1] + f.d[1] * it.mount.u + f.n[1] * off, y: it.mount.v - o.h / 2, rotY: (f.rot * 180) / Math.PI };
  }
  return { x: it.x, y: it.y, z: it.z, rotY: it.rotY };
}
export type Rect = { cx: number; cz: number; hw: number; hd: number; rot: number };
export function itemRect(room: Room, it: Item): Rect {
  const p = placement(room, it), o = outerSize(it);
  return { cx: p.x, cz: p.z, hw: o.w / 2, hd: o.d / 2, rot: (p.rotY * Math.PI) / 180 };
}
export function corners(r: Rect): [number, number][] {
  const c = Math.cos(r.rot), s = Math.sin(r.rot);
  return ([[-r.hw, -r.hd], [r.hw, -r.hd], [r.hw, r.hd], [-r.hw, r.hd]] as [number, number][]).map(([x, z]) => [r.cx + x * c + z * s, r.cz - x * s + z * c]);
}
export function rectsOverlap(a: Rect, b: Rect, eps = 0.01): boolean {
  const pa = corners(a), pb = corners(b);
  for (const poly of [pa, pb]) for (let i = 0; i < 4; i++) {
    const [x1, z1] = poly[i], [x2, z2] = poly[(i + 1) % 4], ax = -(z2 - z1), az = x2 - x1;
    const pr = (P: [number, number][]) => P.map(([x, z]) => x * ax + z * az), A = pr(pa), B = pr(pb);
    if (Math.max(...A) <= Math.min(...B) + eps || Math.max(...B) <= Math.min(...A) + eps) return false;
  }
  return true;
}
export function rectInsideRoom(room: Room, r: Rect, eps = 0.5): boolean {
  const pts = corners(r);
  if (!pts.every(([x, z]) => pointInPolygon(x, z, room.outline) || distToOutline(room, x, z) <= eps)) return false;
  // aucun sommet de la pièce (angle rentrant) ne doit se trouver à l'intérieur du meuble
  const shrink = { ...r, hw: Math.max(0, r.hw - eps), hd: Math.max(0, r.hd - eps) };
  const poly = corners(shrink).map(([x, z]) => ({ x, z }));
  return !room.outline.some((v) => pointInPolygon(v.x, v.z, poly));
}
export function halfExtent(hw: number, hd: number, rot: number) {
  const c = Math.abs(Math.cos(rot)), s = Math.abs(Math.sin(rot));
  return { ex: hw * c + hd * s, ez: hw * s + hd * c };
}

// ─── Contrôles de cohérence ────────────────────────────────────────────────
export interface Warning { itemId?: string; level: 'error' | 'warn'; text: string }
export function validateRoom(room: Room): Warning[] {
  const out: Warning[] = [];
  if (!isSimplePolygon(room.outline)) out.push({ level: 'error', text: 'Le contour de la pièce se croise : corrige le plan 2D.' });
  const walls = roomWalls(room), lab = (id: string) => walls.find((w) => w.id === id)?.label.toLowerCase() ?? 'mur supprimé';
  for (const o of room.openings) {
    const w = walls.find((x) => x.id === o.wall);
    if (!w) out.push({ level: 'error', text: `Une ouverture est rattachée à un mur supprimé.` });
    else if (o.u < -0.5 || o.u + o.w > w.len + 0.5) out.push({ level: 'error', text: `${o.kind === 'door' ? 'Porte' : o.kind === 'window' ? 'Fenêtre' : 'Élément'} hors du ${lab(o.wall)} (${Math.round(w.len)} cm).` });
    if (o.v + o.h > room.height + 0.5) out.push({ level: 'error', text: `${o.kind === 'door' ? 'Porte' : 'Ouverture'} plus haute que le plafond (${room.height} cm).` });
  }
  const floorItems = room.items.filter((i) => !i.mount && !i.hidden);
  for (const it of room.items) {
    if (it.hidden) continue;
    const o = outerSize(it);
    if (it.mount) {
      const w = walls.find((x) => x.id === it.mount!.wall);
      if (!w) { out.push({ itemId: it.id, level: 'error', text: `« ${it.name} » est fixé à un mur supprimé.` }); continue; }
      if (it.mount.u - o.w / 2 < -0.5 || it.mount.u + o.w / 2 > w.len + 0.5 || it.mount.v - o.h / 2 < -0.5 || it.mount.v + o.h / 2 > room.height + 0.5)
        out.push({ itemId: it.id, level: 'error', text: `« ${it.name} » dépasse du mur.` });
      for (const op of room.openings.filter((p) => p.wall === it.mount!.wall && (p.kind === 'door' || p.kind === 'window' || p.kind === 'radiator')))
        if (it.mount.u + o.w / 2 > op.u && it.mount.u - o.w / 2 < op.u + op.w && it.mount.v + o.h / 2 > op.v && it.mount.v - o.h / 2 < op.v + op.h)
          out.push({ itemId: it.id, level: 'error', text: `« ${it.name} » chevauche ${op.kind === 'door' ? 'une porte' : op.kind === 'window' ? 'une fenêtre' : 'un radiateur'}.` });
      for (const other of room.items) {
        if (other.id <= it.id || !other.mount || other.mount.wall !== it.mount.wall || other.hidden) continue;
        const p = outerSize(other);
        if (Math.abs(other.mount.u - it.mount.u) < (o.w + p.w) / 2 - 0.05 && Math.abs(other.mount.v - it.mount.v) < (o.h + p.h) / 2 - 0.05)
          out.push({ itemId: it.id, level: 'error', text: `« ${it.name} » chevauche « ${other.name} ».` });
      }
    } else {
      if (!rectInsideRoom(room, itemRect(room, it))) out.push({ itemId: it.id, level: 'error', text: `« ${it.name} » sort de la pièce.` });
      if (it.y + it.h > room.height + 0.5) out.push({ itemId: it.id, level: 'error', text: `« ${it.name} » dépasse la hauteur sous plafond (${room.height} cm).` });
    }
  }
  const solid = floorItems.filter((i) => i.type !== 'rug' && i.type !== 'rail' && i.y < 1);
  for (let a = 0; a < solid.length; a++) for (let b = a + 1; b < solid.length; b++)
    if (rectsOverlap(itemRect(room, solid[a]), itemRect(room, solid[b])))
      out.push({ itemId: solid[a].id, level: 'error', text: `« ${solid[a].name} » chevauche « ${solid[b].name} ».` });
  for (const d of room.openings.filter((o) => o.kind === 'door')) {
    const w = walls.find((x) => x.id === d.wall); if (!w) continue;
    const c = d.u + d.w / 2;
    const zone: Rect = { cx: w.p0[0] + w.d[0] * c + w.n[0] * d.w / 2, cz: w.p0[1] + w.d[1] * c + w.n[1] * d.w / 2, hw: d.w / 2, hd: d.w / 2, rot: w.rot };
    for (const it of solid) if (rectsOverlap(zone, itemRect(room, it)))
      out.push({ itemId: it.id, level: 'warn', text: `« ${it.name} » gêne le passage/débattement de la porte (${lab(d.wall)}).` });
  }
  return out;
}

// ─── Capacité d'un mur en cadres ───────────────────────────────────────────
export interface GridOption { cols: number; rows: number; count: number; blockW: number; blockH: number; marginSide: number; marginTop: number; marginBottom: number }
export interface GridParams { wallW: number; wallH: number; outerW: number; outerH: number; gap: number; minSide: number; minTop: number; minBottom: number }
export function gridOptions(p: GridParams): GridOption[] {
  const out: GridOption[] = [];
  const maxC = Math.max(0, Math.floor((p.wallW - 2 * p.minSide + p.gap) / (p.outerW + p.gap)));
  const maxR = Math.max(0, Math.floor((p.wallH - p.minTop - p.minBottom + p.gap) / (p.outerH + p.gap)));
  for (let c = 1; c <= maxC; c++) for (let r = 1; r <= maxR; r++) {
    const bw = c * p.outerW + (c - 1) * p.gap, bh = r * p.outerH + (r - 1) * p.gap;
    out.push({ cols: c, rows: r, count: c * r, blockW: bw, blockH: bh, marginSide: (p.wallW - bw) / 2, marginTop: 0, marginBottom: 0 });
  }
  return out.sort((a, b) => b.count - a.count || a.rows - b.rows);
}
export function blockBottom(p: GridParams, bh: number, centerV: number) {
  const lo = p.minBottom, hi = p.wallH - p.minTop - bh;
  return Math.min(Math.max(centerV - bh / 2, lo), Math.max(lo, hi));
}
