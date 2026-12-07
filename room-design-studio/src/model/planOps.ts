// Opérations sur le contour d'une pièce. Toutes mutent la pièce (utilisées dans immer) puis normalisent.
import type { Project, Room, Vertex } from './types';
import { bbox, interiorAngle, roomWalls, signedArea } from './geometry';
import { uid } from './catalog';

export function rectOutline(w: number, l: number): Vertex[] {
  // ids N/E/S/W : compatibilité avec les projets v1 (mur A = N, B = E, C = S, D = W)
  return [{ id: 'N', x: 0, z: 0 }, { id: 'E', x: w, z: 0 }, { id: 'S', x: w, z: l }, { id: 'W', x: 0, z: l }];
}
let lastShift = { dx: 0, dz: 0 };
/** Translation appliquée par le dernier `normalize` (l'éditeur de plan s'en sert pour garder la vue immobile). */
export function takeShift() { const s = lastShift; lastShift = { dx: 0, dz: 0 }; return s; }
/** Remet le contour dans le bon sens, à l'origine (0,0), et recalcule l'emprise. Les objets suivent. */
export function normalize(room: Room) {
  const v = room.outline;
  if (v.length >= 3 && signedArea(v) < 0) {
    // inverse le sens : chaque mur garde son identifiant, ses ouvertures et objets sont re-positionnés
    const n = v.length, lens = roomWalls(room).map((w) => w.len), byId = new Map(v.map((p, i) => [p.id, lens[i]]));
    const rev = v.map((_, k) => ({ id: v[(2 * n - 2 - k) % n].id, x: v[n - 1 - k].x, z: v[n - 1 - k].z }));
    room.outline = rev;
    for (const o of room.openings) { const L = byId.get(o.wall); if (L != null) o.u = L - o.u - o.w; }
    for (const it of room.items) if (it.mount) { const L = byId.get(it.mount.wall); if (L != null) it.mount.u = L - it.mount.u; }
  }
  const b = bbox(room.outline), dx = b.minX, dz = b.minZ;
  if (Math.abs(dx) > 1e-9 || Math.abs(dz) > 1e-9) {
    for (const p of room.outline) { p.x -= dx; p.z -= dz; }
    for (const it of room.items) if (!it.mount) { it.x -= dx; it.z -= dz; }
    if (room.underlay) { room.underlay.x -= dx; room.underlay.z -= dz; }
    lastShift = { dx: lastShift.dx + dx, dz: lastShift.dz + dz };
  }
  for (const p of room.outline) { p.x = Math.round(p.x * 100) / 100; p.z = Math.round(p.z * 100) / 100; }
  room.width = Math.round((b.maxX - b.minX) * 100) / 100; room.length = Math.round((b.maxZ - b.minZ) * 100) / 100;
}
export function setRect(room: Room, w: number, l: number) {
  room.outline = rectOutline(w, l); normalize(room);
}
/** Change la longueur d'un mur en étirant la pièce dans la direction du mur (les sommets situés au-delà de son extrémité se déplacent). */
export function setWallLength(room: Room, wallId: string, len: number) {
  const w = roomWalls(room).find((x) => x.id === wallId); if (!w || len <= 1) return;
  const delta = len - w.len, endProj = w.p1[0] * w.d[0] + w.p1[1] * w.d[1];
  const i1 = (w.index + 1) % room.outline.length;
  room.outline.forEach((p, i) => {
    const proj = p.x * w.d[0] + p.z * w.d[1];
    if (i === i1 || (i !== w.index && proj >= endProj - 0.5)) { p.x += w.d[0] * delta; p.z += w.d[1] * delta; }
  });
  normalize(room);
}
/** Fixe l'angle intérieur au début du mur (entre le mur précédent et celui-ci), longueur conservée. */
export function setWallAngle(room: Room, wallId: string, deg: number) {
  const v = room.outline, i = v.findIndex((p) => p.id === wallId); if (i < 0) return;
  const prev = v[(i - 1 + v.length) % v.length], c = v[i], next = v[(i + 1) % v.length];
  const len = Math.hypot(next.x - c.x, next.z - c.z), al = Math.hypot(prev.x - c.x, prev.z - c.z) || 1;
  const a = [(prev.x - c.x) / al, (prev.z - c.z) / al], t = (-deg * Math.PI) / 180;
  const b = [a[0] * Math.cos(t) - a[1] * Math.sin(t), a[0] * Math.sin(t) + a[1] * Math.cos(t)];
  next.x = c.x + b[0] * len; next.z = c.z + b[1] * len; normalize(room);
}
export function moveVertex(room: Room, vid: string, x: number, z: number) {
  const p = room.outline.find((q) => q.id === vid); if (!p) return; p.x = x; p.z = z;
}
/** Translate un mur parallèlement à lui-même (les deux sommets). */
export function offsetWall(room: Room, wallId: string, dist: number, base?: Vertex[]) {
  const src = base ?? room.outline, i = src.findIndex((p) => p.id === wallId); if (i < 0) return;
  const w = roomWalls({ outline: src })[i], j = (i + 1) % src.length;
  room.outline[i].x = src[i].x + w.n[0] * dist; room.outline[i].z = src[i].z + w.n[1] * dist;
  room.outline[j].x = src[j].x + w.n[0] * dist; room.outline[j].z = src[j].z + w.n[1] * dist;
}
/** Coupe un mur en deux (nouveau sommet). Les ouvertures et objets muraux situés après la coupe passent sur le nouveau mur. */
export function splitWall(room: Room, wallId: string, at?: number) {
  const walls = roomWalls(room), w = walls.find((x) => x.id === wallId); if (!w) return;
  const u = at ?? w.len / 2, nv: Vertex = { id: uid('v'), x: w.p0[0] + w.d[0] * u, z: w.p0[1] + w.d[1] * u };
  room.outline.splice(w.index + 1, 0, nv);
  for (const o of room.openings) if (o.wall === wallId && o.u >= u) { o.wall = nv.id; o.u -= u; }
  for (const it of room.items) if (it.mount?.wall === wallId && it.mount.u >= u) { it.mount.wall = nv.id; it.mount.u -= u; }
  if (room.wallColors[wallId]) room.wallColors[nv.id] = room.wallColors[wallId];
  normalize(room);
}
/** Supprime un sommet (fusionne deux murs). Minimum 3 sommets. */
export function deleteVertex(room: Room, vid: string) {
  if (room.outline.length <= 3) return false;
  const i = room.outline.findIndex((p) => p.id === vid); if (i < 0) return false;
  const prevId = room.outline[(i - 1 + room.outline.length) % room.outline.length].id;
  room.outline.splice(i, 1);
  for (const o of room.openings) if (o.wall === vid) o.wall = prevId;
  for (const it of room.items) if (it.mount?.wall === vid) it.mount.wall = prevId;
  normalize(room); return true;
}
export function replaceOutline(room: Room, pts: { x: number; z: number }[]) {
  const old = roomWalls(room);
  room.outline = pts.map((p, i) => ({ id: i < 4 && pts.length === 4 && old.length === 4 ? old[i].id : uid('v'), x: p.x, z: p.z }));
  const ids = new Set(room.outline.map((v) => v.id)), first = room.outline[0].id;
  for (const o of room.openings) if (!ids.has(o.wall)) o.wall = first;
  for (const it of room.items) if (it.mount && !ids.has(it.mount.wall)) it.mount.wall = first;
  normalize(room);
}
export const angleAt = (room: Room, wallId: string) => { const i = room.outline.findIndex((p) => p.id === wallId); return i < 0 ? 90 : interiorAngle(room.outline, i); };

// ─── Migration des projets ─────────────────────────────────────────────────
export function migrateRoom(r: any): Room {
  if (!r.outline || r.outline.length < 3) r.outline = rectOutline(r.width, r.length);
  if (r.wallThickness == null) r.wallThickness = 10;
  if (!r.wallColors) r.wallColors = {};
  if (!r.measuredWalls) r.measuredWalls = {};
  return r as Room;
}
/** v1 (pièce rectangulaire) → v2 (contour polygonal). Ne perd aucune donnée. */
export function migrateProject(p: any): Project {
  const q = JSON.parse(JSON.stringify(p));
  q.rooms = q.rooms.map(migrateRoom);
  q.versions = (q.versions ?? []).map((v: any) => ({ ...v, rooms: v.rooms.map(migrateRoom) }));
  q.version = 2;
  return q as Project;
}
