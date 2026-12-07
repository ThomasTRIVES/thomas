import { describe, expect, it } from 'vitest';
import { gridOptions, rectsOverlap, wallFrame, placement, validateRoom } from '../src/model/geometry';
import { rectOutline } from '../src/model/planOps';
import { buildJerseyWall, defaultJerseyParams } from '../src/model/jerseyLayout';
import { newRoom } from '../src/model/defaults';

describe('capacité du mur de la chambre (243 × 200, cadre 50×70)', () => {
  const base = { wallW: 243, wallH: 200, gap: 6, minTop: 15, minBottom: 15 };
  it('baguette 1,5 cm + marges 8 cm : 6 cadres seulement (4 colonnes = 246 cm > 243)', () => {
    const o = gridOptions({ ...base, outerW: 53, outerH: 73, minSide: 8 });
    expect(o[0].count).toBe(6); expect(o[0].cols).toBe(3);
  });
  it('baguette 1 cm + marges 5 cm : 8 cadres (4×2)', () => {
    const o = gridOptions({ ...base, outerW: 52, outerH: 72, minSide: 5 });
    expect(o[0].count).toBe(8); expect(o[0].cols).toBe(4); expect(o[0].rows).toBe(2);
  });
  it('jamais 3 rangées de 70 cm sous 200 cm', () => {
    expect(gridOptions({ ...base, outerW: 52, outerH: 72, minSide: 5 }).every((x) => x.rows <= 2)).toBe(true);
  });
});
describe('repères de murs', () => {
  const r = { outline: rectOutline(300, 400) };
  it('la normale pointe vers l\'intérieur', () => {
    for (const w of ['N', 'E', 'S', 'W'] as const) { const f = wallFrame(r, w); const mid = [150 - f.o[0], 200 - f.o[1]]; expect(mid[0] * f.n[0] + mid[1] * f.n[1]).toBeGreaterThan(0); }
  });
  it('un cadre mural affleure le mur', () => {
    const room = newRoom('t', 300, 400, 250);
    room.items.push({ id: 'a', type: 'art-frame', name: 'a', w: 40, d: 3, h: 50, x: 0, y: 0, z: 0, rotY: 0, color: '#000', moulding: 0, mount: { wall: 'E', u: 100, v: 150 } });
    const p = placement(room, room.items[0]); expect(p.x).toBeCloseTo(300 - 1.5); expect(p.z).toBeCloseTo(100);
  });
});
describe('rectangles et validation', () => {
  it('chevauchement et séparation', () => {
    expect(rectsOverlap({ cx: 0, cz: 0, hw: 10, hd: 10, rot: 0 }, { cx: 15, cz: 0, hw: 10, hd: 10, rot: 0 })).toBe(true);
    expect(rectsOverlap({ cx: 0, cz: 0, hw: 10, hd: 10, rot: 0 }, { cx: 25, cz: 0, hw: 10, hd: 10, rot: 0 })).toBe(false);
  });
  it('un meuble plus large que la pièce est signalé', () => {
    const room = newRoom('t', 200, 200, 250);
    room.items.push({ id: 'b', type: 'bed', name: 'Lit', w: 300, d: 100, h: 50, x: 100, y: 0, z: 100, rotY: 0, color: '#fff' });
    expect(validateRoom(room).some((w) => w.level === 'error')).toBe(true);
  });
});
describe('composition de maillots', () => {
  it('perso en bas : les 4 perso occupent la rangée du bas', () => {
    const room = newRoom('t', 243, 400, 200); const p = { ...defaultJerseyParams('N'), moulding: 1, minSide: 5, cols: 4, rows: 2 };
    const res = buildJerseyWall(room, p, { perso: 4, joueurs: 8, futurs: 1 }, []);
    expect(res.items.length).toBe(8); expect(res.unplaced).toBe(4);
    const perso = res.items.filter((i) => i.jersey!.kind === 'perso'); const joueurs = res.items.filter((i) => i.jersey!.kind === 'joueur');
    expect(Math.max(...perso.map((i) => i.mount!.v))).toBeLessThan(Math.min(...joueurs.map((i) => i.mount!.v)));
  });
});
