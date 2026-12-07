import type { Project, Room, SpaceKind } from './types';
import { uid } from './catalog';
import { rectOutline } from './planOps';

export function newRoom(name: string, width: number, length: number, height: number, measured = { width: true, length: true, height: true }): Room {
  return {
    id: uid('room'), name, level: 0, width, length, height, measured,
    outline: rectOutline(width, length), wallThickness: 10, measuredWalls: {},
    wallColors: { '*': '#f1ede4' },
    ceilingColor: '#fbfaf7', floor: { material: 'parquet', color: '#c9a97c' },
    openings: [], items: [],
  };
}
export function newProject(name: string, space: SpaceKind, room: Room): Project {
  const now = Date.now();
  return {
    schema: 'room-design-studio.project', version: 2, id: uid('prj'), name, space,
    createdAt: now, updatedAt: now, rooms: [room], activeRoomId: room.id,
    photos: [], collection: { perso: 4, joueurs: 8, futurs: 1 }, versions: [], notes: '',
  };
}
export const activeRoom = (p: Project): Room => p.rooms.find((r) => r.id === p.activeRoomId) ?? p.rooms[0];
