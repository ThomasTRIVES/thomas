import type { Item, Room } from '../model/types';
import { type CatalogEntry, newItemFromCatalog, uid } from '../model/catalog';
import { halfExtent, itemRect, rectInsideRoom, rectsOverlap } from '../model/geometry';
import { useStore } from './store';

/** Cherche un emplacement libre au sol (grille 10 cm), le plus proche du centre de la pièce. */
export function findFreeSpot(room: Room, it: Item): { x: number; z: number } {
  const ext = halfExtent(it.w / 2, it.d / 2, (it.rotY * Math.PI) / 180);
  const solids = room.items.filter((i) => !i.mount && i.y < 1 && i.type !== 'rug');
  let best: { x: number; z: number; d: number } | null = null;
  for (let x = ext.ex; x <= room.width - ext.ex; x += 10) for (let z = ext.ez; z <= room.length - ext.ez; z += 10) {
    const test: Item = { ...it, x, z };
    const r = itemRect(room, test);
    if (!rectInsideRoom(room, r)) continue;
    if (it.type !== 'rug' && solids.some((s) => rectsOverlap(r, itemRect(room, s)))) continue;
    const d = Math.hypot(x - room.width / 2, z - room.length / 2);
    if (!best || d < best.d) best = { x, z, d };
  }
  return best ? { x: best.x, z: best.z } : { x: room.width / 2, z: room.length / 2 };
}

export function addFromCatalog(c: CatalogEntry) {
  const st = useStore.getState(); const p = st.project!; const room = p.rooms.find((r) => r.id === p.activeRoomId)!;
  const it = newItemFromCatalog(c, room);
  if (!it.mount) { const s = findFreeSpot(room, it); it.x = s.x; it.z = s.z; }
  else if (c.type === 'jersey-frame') it.jersey = { kind: 'joueur', index: room.items.filter((i) => i.jersey).length + 1 };
  st.updateRoom(`Ajout : ${c.label}`, (r) => { r.items.push(it); });
  st.select(it.id);
}
export function duplicateItem(id: string) {
  const st = useStore.getState(); const p = st.project!; const room = p.rooms.find((r) => r.id === p.activeRoomId)!;
  const src = room.items.find((i) => i.id === id); if (!src) return;
  const copy: Item = { ...JSON.parse(JSON.stringify(src)), id: uid('it'), name: src.name + ' (copie)' };
  if (copy.mount) copy.mount.u = Math.min(copy.mount.u + 20, 9999); else { const s = findFreeSpot(room, copy); copy.x = s.x; copy.z = s.z; }
  st.updateRoom('Duplication', (r) => { r.items.push(copy); }); st.select(copy.id);
}
export function deleteItem(id: string) {
  const st = useStore.getState();
  st.updateRoom('Suppression', (r) => { r.items = r.items.filter((i) => i.id !== id); }); st.select(null);
}
export function patchItem(id: string, label: string, fn: (it: Item) => void, coalesce?: string) {
  useStore.getState().updateRoom(label, (r) => { const it = r.items.find((i) => i.id === id); if (it) fn(it as Item); }, { coalesce: coalesce ?? `${label}:${id}` });
}
/** Garde les murs en cohérence : applique aussi aux objets muraux ou au sol après changement d'orientation. */
export function resizePhoto(file: Blob, max = 700): Promise<string> {
  return new Promise((res, rej) => {
    const img = new Image(); const url = URL.createObjectURL(file);
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height)); const c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); res(c.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => rej(new Error('Image illisible')); img.src = url;
  });
}

// ── Bibliothèque personnelle → pièce ───────────────────────────────────────
import { LIGHT_SHAPES, type LibMeta, type LibObject, sceneDims } from '../model/library';
import { roomWalls } from '../model/geometry';

/** Crée l'objet de scène correspondant à une fiche (cotes réelles ; volume indicatif signalé si inconnues). */
export function itemFromLibrary(o: LibObject, meta: LibMeta, room: Room): Item {
  const dm = sceneDims(o, meta);
  const it: Item = {
    id: uid('it'), type: o.shape, name: o.name || 'Objet', w: dm.w, d: dm.d, h: dm.h, x: room.width / 2, z: room.length / 2, y: 0, rotY: 0,
    color: o.color, finish: o.finish, libId: o.id,
  };
  if (dm.indicative) it.dimsUnknown = true;
  if (o.model3d) it.custom = { glbKey: o.model3d.blobId, format: o.model3d.format };
  if (o.shape === 'art-frame') { it.moulding = 2; it.color2 = '#d6c7b0'; it.d = Math.max(1, Math.min(it.d, 6)); }
  if (LIGHT_SHAPES.has(o.shape)) it.light = { on: true, level: 1, color: '#ffd9a8' };
  if (o.mount === 'ceiling') it.y = Math.max(0, room.height - it.h);
  if (o.mount === 'wall') { const w = roomWalls(room)[0]; it.mount = { wall: w.id, u: w.len / 2, v: Math.min(Math.max(it.h / 2 + 5, o.shape === 'curtain' ? room.height - 5 - it.h / 2 : 145), room.height - it.h / 2 - 1) }; }
  return it;
}

export function addFromLibrary(o: LibObject, meta: LibMeta, at?: { x: number; z: number } | { wall: string; u: number; v?: number }) {
  const st = useStore.getState(); const p = st.project!; const room = p.rooms.find((r) => r.id === p.activeRoomId)!;
  const it = itemFromLibrary(o, meta, room);
  if (at && 'wall' in at && it.mount) {
    const wl = roomWalls(room).find((w) => w.id === at.wall)?.len ?? 0;
    it.mount.wall = at.wall; it.mount.u = Math.min(Math.max(at.u, it.w / 2), Math.max(it.w / 2, wl - it.w / 2));
    if (at.v != null) it.mount.v = Math.min(Math.max(at.v, it.h / 2 + 1), Math.max(it.h / 2 + 1, room.height - it.h / 2 - 1));
  }
  else if (at && 'x' in at && !it.mount) { it.x = at.x; it.z = at.z; }
  else if (!it.mount) { const s = findFreeSpot(room, it); it.x = s.x; it.z = s.z; }
  st.updateRoom(`Ajout : ${it.name}`, (r) => { r.items.push(it); });
  st.select(it.id); return it.id;
}

/** Déplace un objet vers une autre pièce du projet (posé au centre / premier mur de la pièce cible). */
export function moveItemToRoom(id: string, roomId: string) {
  const st = useStore.getState(); const p = st.project!; const src = p.rooms.find((r) => r.id === p.activeRoomId)!; const dst = p.rooms.find((r) => r.id === roomId);
  const it = src.items.find((i) => i.id === id); if (!it || !dst || dst.id === src.id) return;
  const moved: Item = JSON.parse(JSON.stringify(it));
  if (moved.mount) { const w = roomWalls(dst)[0]; moved.mount = { wall: w.id, u: w.len / 2, v: Math.min(moved.mount.v, dst.height - moved.h / 2 - 1) }; }
  else { const s = findFreeSpot(dst, moved); moved.x = s.x; moved.z = s.z; if (moved.y > 0 && moved.y + moved.h > dst.height) moved.y = Math.max(0, dst.height - moved.h); }
  st.update(`Déplacer vers ${dst.name}`, (d) => {
    const a = d.rooms.find((r) => r.id === src.id)!; a.items = a.items.filter((i) => i.id !== id);
    d.rooms.find((r) => r.id === dst.id)!.items.push(moved);
  });
  st.select(null);
}
