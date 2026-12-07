// Maison = projet contenant plusieurs pièces, réparties par niveau et positionnées les unes par rapport aux autres.
import type { Project, Room } from './types';
import { area, bbox } from './geometry';
import { uid } from './catalog';

export const levelName = (n: number) => (n === 0 ? 'Rez-de-chaussée' : n < 0 ? (n === -1 ? 'Sous-sol' : `Sous-sol ${-n}`) : `Étage ${n}`);
export const roomPos = (r: Room) => r.pos ?? { x: 0, z: 0 };
export const levels = (p: Project) => [...new Set(p.rooms.map((r) => r.level ?? 0))].sort((a, b) => a - b);
export const totalArea = (p: Project) => p.rooms.reduce((a, r) => a + area(r.outline), 0);

/** Emplacement libre à droite des pièces déjà présentes sur ce niveau (avec l'épaisseur d'un mur). */
export function freeSlot(p: Pick<Project, 'rooms'>, level: number, gap = 10) {
  const same = p.rooms.filter((r) => (r.level ?? 0) === level);
  if (!same.length) return { x: 0, z: 0 };
  let maxX = -Infinity, minZ = Infinity;
  for (const r of same) { const b = bbox(r.outline), o = roomPos(r); maxX = Math.max(maxX, o.x + b.maxX); minZ = Math.min(minZ, o.z + b.minZ); }
  return { x: maxX + gap, z: minZ };
}
/** Ajoute une copie indépendante d'une pièce (nouvel identifiant) dans un projet ; renvoie la copie. */
export function addRoomCopy(p: Project, src: Room, level = src.level ?? 0): Room {
  const r: Room = JSON.parse(JSON.stringify(src));
  r.id = uid('room'); r.level = level; r.pos = freeSlot(p, level, (src.wallThickness ?? 10));
  if (p.rooms.some((x) => x.name === r.name)) r.name = r.name + ' (2)';
  p.rooms.push(r); return r;
}
/** Rattache toutes les pièces d'un projet à une maison (copie : le projet d'origine n'est pas modifié). */
export function attachProjectToHouse(house: Project, src: Project, level = 0) {
  const added = src.rooms.map((r) => addRoomCopy(house, r, level));
  house.updatedAt = Date.now();
  return added;
}
