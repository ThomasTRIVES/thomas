import type { Item, Opening, Room, WallId } from './types';

export interface WallFrame { o: [number, number]; d: [number, number]; n: [number, number]; rot: number }
/** Repère d'un mur vu de l'intérieur : o=origine (gauche), d=direction, n=normale vers l'intérieur. cm. */
export function wallFrame(room: Pick<Room, 'width' | 'length'>, w: WallId): WallFrame {
  const W = room.width, L = room.length;
  switch (w) {
    case 'N': return { o: [0, 0], d: [1, 0], n: [0, 1], rot: 0 };
    case 'E': return { o: [W, 0], d: [0, 1], n: [-1, 0], rot: -Math.PI / 2 };
    case 'S': return { o: [W, L], d: [-1, 0], n: [0, -1], rot: Math.PI };
    default:  return { o: [0, L], d: [0, -1], n: [1, 0], rot: Math.PI / 2 };
  }
}
export const wallLength = (r: Pick<Room, 'width' | 'length'>, w: WallId) => (w === 'N' || w === 'S' ? r.width : r.length);

export function frameOuter(it: Item) {
  const m = it.moulding ?? 0;
  return { w: it.w + 2 * m, h: it.h + 2 * m };
}
export const isFrame = (it: Item) => it.type === 'jersey-frame' || it.type === 'art-frame';

/** Emprise réelle (cm) d'un objet : pour un cadre, dimensions extérieures. */
export function outerSize(it: Item) {
  return isFrame(it) ? { w: frameOuter(it).w, h: frameOuter(it).h, d: it.d } : { w: it.w, h: it.h, d: it.d };
}

/** Position monde (cm) + rotation (deg) d'un objet, murale ou au sol. */
export function placement(room: Room, it: Item) {
  if (it.mount) {
    const f = wallFrame(room, it.mount.wall);
    const o = outerSize(it);
    const off = it.d / 2;
    return {
      x: f.o[0] + f.d[0] * it.mount.u + f.n[0] * off,
      z: f.o[1] + f.d[1] * it.mount.u + f.n[1] * off,
      y: it.mount.v - o.h / 2,
      rotY: (f.rot * 180) / Math.PI,
    };
  }
  return { x: it.x, y: it.y, z: it.z, rotY: it.rotY };
}

export type Rect = { cx: number; cz: number; hw: number; hd: number; rot: number };
export function itemRect(room: Room, it: Item): Rect {
  const p = placement(room, it), o = outerSize(it);
  return { cx: p.x, cz: p.z, hw: o.w / 2, hd: o.d / 2, rot: (p.rotY * Math.PI) / 180 };
}
function corners(r: Rect): [number, number][] {
  const c = Math.cos(r.rot), s = Math.sin(r.rot);
  // rotation autour de Y : x' = x cos + z sin ; z' = -x sin + z cos
  return ([[-r.hw, -r.hd], [r.hw, -r.hd], [r.hw, r.hd], [-r.hw, r.hd]] as [number, number][])
    .map(([x, z]) => [r.cx + x * c + z * s, r.cz - x * s + z * c]);
}
export function rectsOverlap(a: Rect, b: Rect, eps = 0.01): boolean {
  const pa = corners(a), pb = corners(b);
  for (const poly of [pa, pb]) {
    for (let i = 0; i < 4; i++) {
      const [x1, z1] = poly[i], [x2, z2] = poly[(i + 1) % 4];
      const ax = -(z2 - z1), az = x2 - x1;
      const pr = (P: [number, number][]) => P.map(([x, z]) => x * ax + z * az);
      const A = pr(pa), B = pr(pb);
      if (Math.max(...A) <= Math.min(...B) + eps || Math.max(...B) <= Math.min(...A) + eps) return false;
    }
  }
  return true;
}
export function rectInsideRoom(room: Room, r: Rect, eps = 0.5): boolean {
  return corners(r).every(([x, z]) => x >= -eps && x <= room.width + eps && z >= -eps && z <= room.length + eps);
}

/** Demi-étendue d'un rectangle tourné sur chaque axe (pour borner un déplacement). */
export function halfExtent(hw: number, hd: number, rot: number) {
  const c = Math.abs(Math.cos(rot)), s = Math.abs(Math.sin(rot));
  return { ex: hw * c + hd * s, ez: hw * s + hd * c };
}

// ─── Contrôles de cohérence (jamais de meuble qui ne rentre pas) ───────────
export interface Warning { itemId?: string; level: 'error' | 'warn'; text: string }
export function validateRoom(room: Room): Warning[] {
  const out: Warning[] = [];
  const floorItems = room.items.filter((i) => !i.mount && !i.hidden);
  for (const it of room.items) {
    if (it.hidden) continue;
    const o = outerSize(it);
    if (it.mount) {
      const len = wallLength(room, it.mount.wall);
      if (it.mount.u - o.w / 2 < -0.5 || it.mount.u + o.w / 2 > len + 0.5 || it.mount.v - o.h / 2 < -0.5 || it.mount.v + o.h / 2 > room.height + 0.5)
        out.push({ itemId: it.id, level: 'error', text: `« ${it.name} » dépasse du mur.` });
      for (const op of room.openings.filter((p) => p.wall === it.mount!.wall && (p.kind === 'door' || p.kind === 'window' || p.kind === 'radiator'))) {
        if (it.mount.u + o.w / 2 > op.u && it.mount.u - o.w / 2 < op.u + op.w && it.mount.v + o.h / 2 > op.v && it.mount.v - o.h / 2 < op.v + op.h)
          out.push({ itemId: it.id, level: 'error', text: `« ${it.name} » chevauche ${op.kind === 'door' ? 'une porte' : op.kind === 'window' ? 'une fenêtre' : 'un radiateur'}.` });
      }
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
  // dégagement devant les portes (≈ largeur de porte)
  for (const d of room.openings.filter((o) => o.kind === 'door')) {
    const f = wallFrame(room, d.wall), c = d.u + d.w / 2;
    const zone: Rect = {
      cx: f.o[0] + f.d[0] * c + f.n[0] * d.w / 2, cz: f.o[1] + f.d[1] * c + f.n[1] * d.w / 2,
      hw: d.w / 2, hd: d.w / 2, rot: (f.rot * 180 / Math.PI) * Math.PI / 180,
    };
    for (const it of solid) if (it.type !== 'rug' && rectsOverlap(zone, itemRect(room, it)))
      out.push({ itemId: it.id, level: 'warn', text: `« ${it.name} » gêne le passage/débattement de la porte (${WALL_NAME[d.wall]}).` });
  }
  return out;
}
const WALL_NAME: Record<WallId, string> = { N: 'mur A', E: 'mur B', S: 'mur C', W: 'mur D' };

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
/** Position verticale du bloc : centré sur `centerV` mais borné par les marges. Retourne le bas du bloc. */
export function blockBottom(p: GridParams, bh: number, centerV: number) {
  const lo = p.minBottom, hi = p.wallH - p.minTop - bh;
  return Math.min(Math.max(centerV - bh / 2, lo), Math.max(lo, hi));
}
