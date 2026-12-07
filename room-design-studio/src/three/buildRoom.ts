import * as THREE from 'three';
import type { Opening, Room, WallId } from '../model/types';
import { WALLS } from '../model/types';
import { placement, wallFrame, wallLength } from '../model/geometry';
import { buildItem, type BuildCtx } from './furniture';
import { floorTexture } from './textures';

const m = (cmv: number) => cmv / 100;
const T = 0.1; // épaisseur de mur (m)

export interface BuiltRoom { group: THREE.Group; walls: Record<WallId, THREE.Mesh>; itemGroups: Map<string, THREE.Group> }

function mat(color: string, rough = 0.9, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: rough, ...extra });
}
function bx(w: number, h: number, d: number, x: number, y: number, z: number, mt: THREE.Material) {
  const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mt); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; return o;
}

function openingObjects(o: Opening, len: number): THREE.Object3D[] {
  const x = m(o.u), y = m(o.v), w = m(o.w), h = m(o.h), cx = x + w / 2, cy = y + h / 2, out: THREE.Object3D[] = [];
  if (o.kind === 'door') {
    const fr = mat('#f4f1ea'), leaf = mat('#e4ddcf', 0.6), j = 0.04;
    out.push(bx(j, h, T, x - j / 2 + 0.0, cy, -T / 2, fr), bx(j, h, T, x + w + j / 2 - 0.0, cy, -T / 2, fr), bx(w + 2 * j, j, T, cx, y + h + j / 2, -T / 2, fr));
    out.push(bx(w, h, 0.04, cx, cy, -0.05, leaf));
    out.push(bx(0.012, 0.012, 0.08, x + w - 0.07, y + 0.95, -0.01, mat('#2b2b2d', 0.3, { metalness: 0.8 })));
  } else if (o.kind === 'window') {
    const fr = mat('#fbfaf7', 0.5), j = 0.04;
    out.push(bx(j, h + 2 * j, T, x - j / 2, cy, -T / 2, fr), bx(j, h + 2 * j, T, x + w + j / 2, cy, -T / 2, fr), bx(w, j, T, cx, y - j / 2, -T / 2, fr), bx(w, j, T, cx, y + h + j / 2, -T / 2, fr));
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ color: '#cfe3f2', transparent: true, opacity: 0.28, roughness: 0.05, side: THREE.DoubleSide, emissive: '#bcd8ee', emissiveIntensity: 0.35 }));
    glass.position.set(cx, cy, -0.05); out.push(glass);
    out.push(bx(0.03, h, 0.04, cx, cy, -0.05, fr));
  } else if (o.kind === 'radiator') {
    const rm = mat('#ece9e2', 0.5);
    out.push(bx(w, h, 0.07, cx, cy, 0.035, rm));
    const n = Math.max(3, Math.round(o.w / 8));
    for (let i = 1; i < n; i++) out.push(bx(0.004, h, 0.075, x + (w * i) / n, cy, 0.037, mat('#c8c4bb')));
  } else {
    const s = o.kind === 'outlet' ? 0.08 : 0.07;
    out.push(bx(s, s, 0.012, cx, cy, 0.006, mat('#ffffff', 0.4)));
    if (o.kind === 'outlet') out.push(bx(0.02, 0.02, 0.014, cx, cy, 0.007, mat('#222222')));
  }
  void len; return out;
}

function wallMesh(room: Room, id: WallId): THREE.Group {
  const len = m(wallLength(room, id)), H = m(room.height);
  const shape = new THREE.Shape();
  shape.moveTo(0, 0); shape.lineTo(len, 0); shape.lineTo(len, H); shape.lineTo(0, H); shape.closePath();
  const eps = 0.0008;
  const ops = room.openings.filter((o) => o.wall === id);
  for (const o of ops) {
    if (o.kind !== 'door' && o.kind !== 'window') continue;
    const x0 = Math.max(eps, m(o.u)), x1 = Math.min(len - eps, m(o.u + o.w)), y0 = Math.max(eps, m(o.v)), y1 = Math.min(H - eps, m(o.v + o.h));
    if (x1 <= x0 || y1 <= y0) continue;
    const p = new THREE.Path(); p.moveTo(x0, y0); p.lineTo(x1, y0); p.lineTo(x1, y1); p.lineTo(x0, y1); p.closePath(); shape.holes.push(p);
  }
  const geo = new THREE.ExtrudeGeometry(shape, { depth: T, bevelEnabled: false });
  geo.translate(0, 0, -T);
  const mesh = new THREE.Mesh(geo, mat(room.wallColors[id], 0.95));
  mesh.receiveShadow = true; mesh.userData.wall = id; mesh.name = `Mur ${id}`;
  const g = new THREE.Group(); g.add(mesh);
  for (const o of ops) for (const obj of openingObjects(o, len)) g.add(obj);
  const f = wallFrame(room, id);
  g.position.set(m(f.o[0]), 0, m(f.o[1])); g.rotation.y = f.rot; g.name = `Mur ${id} (ouvertures)`;
  g.userData.wallMesh = mesh;
  return g;
}

export function buildRoom(room: Room, ctx: BuildCtx): BuiltRoom {
  const group = new THREE.Group(); group.name = room.name;
  const W = m(room.width), L = m(room.length), H = m(room.height);
  const tex = floorTexture(room.floor.material, room.floor.color, room.width, room.length);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, L), new THREE.MeshStandardMaterial({ color: tex ? '#ffffff' : room.floor.color, map: tex, roughness: room.floor.material === 'carrelage' ? 0.35 : 0.8 }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(W / 2, 0, L / 2); floor.receiveShadow = true; floor.name = 'Sol'; group.add(floor);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, L), mat(room.ceilingColor, 1));
  ceil.rotation.x = Math.PI / 2; ceil.position.set(W / 2, H, L / 2); ceil.name = 'Plafond'; group.add(ceil);
  const walls = {} as Record<WallId, THREE.Mesh>;
  for (const id of WALLS) { const wg = wallMesh(room, id); group.add(wg); walls[id] = wg.userData.wallMesh; }
  const itemGroups = new Map<string, THREE.Group>();
  for (const it of room.items) {
    if (it.hidden) continue;
    const g = buildItem(it, ctx), p = placement(room, it);
    g.position.set(m(p.x), m(p.y), m(p.z)); g.rotation.y = (p.rotY * Math.PI) / 180;
    group.add(g); itemGroups.set(it.id, g);
  }
  return { group, walls, itemGroups };
}

export function disposeGroup(o: THREE.Object3D) {
  o.traverse((c) => {
    const mesh = c as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    const mt = mesh.material as THREE.Material | THREE.Material[] | undefined;
    if (mt) (Array.isArray(mt) ? mt : [mt]).forEach((x) => x.dispose());
  });
}
