import * as THREE from 'three';
import type { Opening, Room, WallId } from '../model/types';
import { interiorAngle, placement, roomWalls, wallColor, type Wall } from '../model/geometry';
import { buildItem, type BuildCtx } from './furniture';
import { floorTexture, wallTexture } from './textures';

const m = (cmv: number) => cmv / 100;

export interface BuiltRoom { group: THREE.Group; walls: Record<WallId, THREE.Mesh>; wallInfo: Wall[]; itemGroups: Map<string, THREE.Group>; ceiling: THREE.Mesh }

function mat(color: string, rough = 0.9, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: rough, ...extra });
}
function bx(w: number, h: number, d: number, x: number, y: number, z: number, mt: THREE.Material) {
  const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mt); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; return o;
}

function openingObjects(o: Opening, T: number): THREE.Object3D[] {
  const x = m(o.u), y = m(o.v), w = m(o.w), h = m(o.h), cx = x + w / 2, cy = y + h / 2, out: THREE.Object3D[] = [];
  if (o.kind === 'door') {
    const fr = mat('#f4f1ea'), leaf = mat('#e4ddcf', 0.6), j = 0.04;
    out.push(bx(j, h, T, x - j / 2, cy, -T / 2, fr), bx(j, h, T, x + w + j / 2, cy, -T / 2, fr), bx(w + 2 * j, j, T, cx, y + h + j / 2, -T / 2, fr));
    // porte entrouverte (pivot côté droit) pour la lisibilité ; débattement indiqué sur le plan 2D
    const leafG = new THREE.Group(); leafG.position.set(x + w, 0, 0); leafG.rotation.y = -0.35;
    const lf = bx(w, h, 0.04, -w / 2, cy, 0.02, leaf); leafG.add(lf);
    leafG.add(bx(0.012, 0.012, 0.08, -w + 0.07, y + 0.95, 0.07, mat('#2b2b2d', 0.3, { metalness: 0.8 })));
    out.push(leafG);
  } else if (o.kind === 'window') {
    const fr = mat('#fbfaf7', 0.5), j = 0.04;
    out.push(bx(j, h + 2 * j, T, x - j / 2, cy, -T / 2, fr), bx(j, h + 2 * j, T, x + w + j / 2, cy, -T / 2, fr), bx(w, j, T, cx, y - j / 2, -T / 2, fr), bx(w, j, T, cx, y + h + j / 2, -T / 2, fr));
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshPhysicalMaterial({ color: '#e6f0f6', transparent: true, opacity: 0.14, roughness: 0.02, metalness: 0, side: THREE.DoubleSide, clearcoat: 1 }));
    glass.position.set(cx, cy, -T / 2); glass.userData.glass = true; out.push(glass);
    out.push(bx(0.03, h, 0.04, cx, cy, -T / 2, fr));
    out.push(bx(w + 0.1, 0.025, 0.2, cx, y - 0.0125, 0.06, mat('#f4f1ea', 0.6))); // appui de fenêtre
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
  return out;
}

function wallGroup(room: Room, w: Wall, convexStart: boolean, convexEnd: boolean): THREE.Group {
  const T = m(room.wallThickness || 10), len = m(w.len), H = m(room.height);
  const e0 = convexStart ? T : 0, e1 = convexEnd ? T : 0;
  const shape = new THREE.Shape();
  shape.moveTo(-e0, 0); shape.lineTo(len + e1, 0); shape.lineTo(len + e1, H); shape.lineTo(-e0, H); shape.closePath();
  const eps = 0.0008, ops = room.openings.filter((o) => o.wall === w.id);
  for (const o of ops) {
    if (o.kind !== 'door' && o.kind !== 'window') continue;
    const x0 = Math.max(eps, m(o.u)), x1 = Math.min(len - eps, m(o.u + o.w)), y0 = Math.max(eps, m(o.v)), y1 = Math.min(H - eps, m(o.v + o.h));
    if (x1 <= x0 || y1 <= y0) continue;
    const p = new THREE.Path(); p.moveTo(x0, y0); p.lineTo(x1, y0); p.lineTo(x1, y1); p.lineTo(x0, y1); p.closePath(); shape.holes.push(p);
  }
  const geo = new THREE.ExtrudeGeometry(shape, { depth: T, bevelEnabled: false });
  geo.translate(0, 0, -T);
  const fin = room.wallFinish?.[w.id] ?? room.wallFinish?.['*'] ?? '', wt = wallTexture(fin, wallColor(room, w.id));
  const material = mat(wt ? '#ffffff' : wallColor(room, w.id), fin === 'carrelage' ? 0.35 : 0.95, wt ? { map: wt } : {}); material.shadowSide = THREE.DoubleSide;
  const mesh = new THREE.Mesh(geo, material);
  mesh.receiveShadow = true; mesh.castShadow = true; mesh.userData.wall = w.id; mesh.name = w.label;
  const g = new THREE.Group(); g.add(mesh);
  for (const o of ops) for (const obj of openingObjects(o, T)) g.add(obj);
  g.position.set(m(w.p0[0]), 0, m(w.p0[1])); g.rotation.y = w.rot; g.name = `${w.label} (ouvertures)`;
  g.userData.wallMesh = mesh;
  return g;
}

export function buildRoom(room: Room, ctx: BuildCtx): BuiltRoom {
  const group = new THREE.Group(); group.name = room.name;
  const H = m(room.height);
  const tex = floorTexture(room.floor.material, room.floor.color, 100, 100);
  const floorShape = new THREE.Shape(room.outline.map((p) => new THREE.Vector2(m(p.x), -m(p.z))));
  const floor = new THREE.Mesh(new THREE.ShapeGeometry(floorShape), new THREE.MeshStandardMaterial({ color: tex ? '#ffffff' : room.floor.color, map: tex, roughness: room.floor.material === 'carrelage' ? 0.3 : room.floor.material === 'vinyle' ? 0.55 : 0.75 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; floor.name = 'Sol'; group.add(floor);
  const ceilShape = new THREE.Shape(room.outline.map((p) => new THREE.Vector2(m(p.x), m(p.z))));
  const cm = mat(room.ceilingColor, 1); cm.shadowSide = THREE.DoubleSide;
  const ceil = new THREE.Mesh(new THREE.ShapeGeometry(ceilShape), cm);
  ceil.rotation.x = Math.PI / 2; ceil.position.y = H; ceil.name = 'Plafond'; ceil.castShadow = true; group.add(ceil);
  const walls = {} as Record<WallId, THREE.Mesh>, info = roomWalls(room), n = room.outline.length;
  info.forEach((w, i) => {
    const convexStart = interiorAngle(room.outline, i) < 179.9, convexEnd = interiorAngle(room.outline, (i + 1) % n) < 179.9;
    const wg = wallGroup(room, w, convexStart, convexEnd); group.add(wg); walls[w.id] = wg.userData.wallMesh;
  });
  const itemGroups = new Map<string, THREE.Group>();
  for (const it of room.items) {
    if (it.hidden) continue;
    const g = buildItem(it, ctx), p = placement(room, it);
    g.position.set(m(p.x), m(p.y), m(p.z)); g.rotation.y = (p.rotY * Math.PI) / 180;
    group.add(g); itemGroups.set(it.id, g);
  }
  return { group, walls, wallInfo: info, itemGroups, ceiling: ceil };
}

export function disposeGroup(o: THREE.Object3D) {
  o.traverse((c) => {
    const mesh = c as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    const mt = mesh.material as THREE.Material | THREE.Material[] | undefined;
    if (mt) (Array.isArray(mt) ? mt : [mt]).forEach((x) => x.dispose());
  });
}
