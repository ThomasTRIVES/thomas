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
