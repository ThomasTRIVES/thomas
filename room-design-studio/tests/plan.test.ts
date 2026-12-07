import { describe, expect, it } from 'vitest';
import { area, interiorAngle, isRectangular, isSimplePolygon, perimeter, rectInsideRoom, roomWalls, signedArea, validateRoom } from '../src/model/geometry';
import { deleteVertex, migrateProject, normalize, replaceOutline, setRect, setWallAngle, setWallLength, splitWall } from '../src/model/planOps';
import { newRoom } from '../src/model/defaults';

const L = (pts: [number, number][]) => pts.map(([x, z]) => ({ x, z }));

describe('contour polygonal', () => {
  it('pièce rectangulaire : 4 murs, aire et périmètre exacts', () => {
    const r = newRoom('t', 446, 350, 200);
    expect(roomWalls(r).map((w) => Math.round(w.len))).toEqual([446, 350, 446, 350]);
    expect(area(r.outline)).toBe(446 * 350); expect(perimeter(r.outline)).toBe(2 * (446 + 350));
    expect(isRectangular(r)).toBe(true);
  });
  it('les normales des murs pointent vers l’intérieur', () => {
    const r = newRoom('t', 300, 400, 250);
    for (const w of roomWalls(r)) { const mx = (w.p0[0] + w.p1[0]) / 2 + w.n[0] * 10, mz = (w.p0[1] + w.p1[1]) / 2 + w.n[1] * 10; expect(mx > 0 && mx < 300 && mz > 0 && mz < 400).toBe(true); }
  });
  it('un contour dessiné dans le mauvais sens est retourné, sans perdre les ouvertures', () => {
    const r = newRoom('t', 300, 400, 250);
    replaceOutline(r, L([[0, 0], [0, 400], [300, 400], [300, 0]]));
    expect(signedArea(r.outline)).toBeGreaterThan(0); expect(area(r.outline)).toBe(120000);
  });
  it('pièce en L : 6 murs, angle rentrant de 270°', () => {
    const r = newRoom('t', 400, 400, 250);
    replaceOutline(r, L([[0, 0], [400, 0], [400, 200], [200, 200], [200, 400], [0, 400]]));
    expect(roomWalls(r)).toHaveLength(6); expect(area(r.outline)).toBe(400 * 400 - 200 * 200);
    expect(Math.round(interiorAngle(r.outline, 3))).toBe(270); expect(isRectangular(r)).toBe(false);
    // un meuble dans la partie « vide » du L n'est pas dans la pièce
    expect(rectInsideRoom(r, { cx: 300, cz: 300, hw: 20, hd: 20, rot: 0 })).toBe(false);
    expect(rectInsideRoom(r, { cx: 100, cz: 300, hw: 20, hd: 20, rot: 0 })).toBe(true);
  });
  it('setWallLength étire la pièce et conserve les autres murs', () => {
    const r = newRoom('t', 300, 400, 250); setWallLength(r, 'N', 446);
    expect(roomWalls(r).map((w) => Math.round(w.len))).toEqual([446, 400, 446, 400]);
  });
  it('setWallAngle : 90° → 120° garde la longueur du mur', () => {
    const r = newRoom('t', 300, 300, 250); setWallAngle(r, 'E', 120);
    const w = roomWalls(r).find((x) => x.id === 'E')!; expect(Math.round(w.len)).toBe(300);
    expect(Math.round(interiorAngle(r.outline, r.outline.findIndex((v) => v.id === 'E')))).toBe(120);
  });
  it('couper un mur déplace les ouvertures situées après la coupe', () => {
    const r = newRoom('t', 400, 300, 250);
    r.openings.push({ id: 'o', kind: 'window', wall: 'N', u: 300, v: 100, w: 60, h: 100, measured: true });
    splitWall(r, 'N', 200); const o = r.openings[0];
    expect(o.wall).not.toBe('N'); expect(o.u).toBe(100); expect(roomWalls(r)).toHaveLength(5);
    expect(deleteVertex(r, o.wall)).toBe(true); expect(roomWalls(r)).toHaveLength(4);
  });
  it('détecte un contour qui se croise', () => {
    expect(isSimplePolygon(L([[0, 0], [100, 100], [100, 0], [0, 100]]))).toBe(false);
    const r = newRoom('t', 300, 300, 250); r.outline = [{ id: 'a', x: 0, z: 0 }, { id: 'b', x: 100, z: 100 }, { id: 'c', x: 100, z: 0 }, { id: 'd', x: 0, z: 100 }];
    expect(validateRoom(r).some((w) => /croise/i.test(w.text))).toBe(true);
  });
  it('setRect garde les identifiants N/E/S/W', () => {
    const r = newRoom('t', 300, 300, 250); setRect(r, 446, 350); normalize(r);
    expect(r.outline.map((v) => v.id)).toEqual(['N', 'E', 'S', 'W']); expect(r.width).toBe(446);
  });
});
describe('migration v1 → v2', () => {
  it('un projet rectangulaire v1 reçoit un contour équivalent sans perte', () => {
    const v1: any = { version: 1, rooms: [{ id: 'r', name: 'c', width: 446, length: 350, height: 200, wallColors: { N: '#fff', E: '#fff', S: '#fff', W: '#fff' }, openings: [{ id: 'o', kind: 'door', wall: 'S', u: 10, v: 0, w: 83, h: 196 }], items: [] }], versions: [] };
    const p = migrateProject(v1);
    expect(p.version).toBe(2); expect(p.rooms[0].outline).toHaveLength(4);
    expect(roomWalls(p.rooms[0]).find((w) => w.id === 'S')!.len).toBe(446);
    expect(p.rooms[0].openings[0].wall).toBe('S'); expect(v1.rooms[0].outline).toBeUndefined();
  });
});
