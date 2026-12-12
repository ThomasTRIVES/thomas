import { describe, expect, it } from 'vitest';
import {
  angle3, calibrateRect, calibrateSegment, circleArea, convAngle, convArea, convLen, convVol, edgeAngle, flatTilt, fmtLen, homography, applyH,
  measuresCSV, newMeasure, norm180, offPlane, paintLiters, parseNum, photoDistance, photoTolerance, rectArea, roomCalc, rectOutlinePts,
  roomFromSurvey, surveyFromMeasures, traverse, triAreaBH, triAreaSides, wallpaperRolls, withWaste, polygonArea, realAngles,
} from '../src/model/measure';
import { roomWalls, area } from '../src/model/geometry';

const site = { building: 'Appartement', floor: '1er', room: 'Chambre' };
const near = (a: number, b: number, e = 1e-6) => expect(Math.abs(a - b)).toBeLessThan(e);

describe('nombres et unités', () => {
  it('lit les nombres à la française', () => {
    expect(parseNum('4,20')).toBe(4.2); expect(parseNum('1 250')).toBe(1250); expect(parseNum('abc')).toBeNull(); expect(parseNum('')).toBeNull(); expect(parseNum('-3.5')).toBe(-3.5);
  });
  it('affiche les longueurs', () => { expect(fmtLen(420)).toBe('4,20 m'); expect(fmtLen(83)).toBe('83 cm'); expect(fmtLen(8.5)).toBe('8,5 cm'); expect(fmtLen(350)).toBe('3,50 m'); });
  it('convertit longueurs, surfaces, volumes, angles', () => {
    near(convLen(1, 'in', 'cm'), 2.54); near(convLen(1, 'ft', 'in'), 12); near(convLen(2500, 'mm', 'm'), 2.5);
    near(convArea(1, 'm2', 'cm2'), 10000); near(convArea(10.7639104, 'ft2', 'm2'), 1, 1e-6);
    near(convVol(1, 'm3', 'L'), 1000); near(convAngle(45, 'deg', 'pct')!, 100, 1e-9); near(convAngle(100, 'pct', 'deg')!, 45, 1e-9);
    expect(convAngle(90, 'deg', 'pct')).toBeNull(); near(convAngle(Math.PI, 'rad', 'deg')!, 180);
  });
});

describe('surfaces et volumes', () => {
  it('formes simples', () => {
    near(rectArea(420, 350), 14.7); near(triAreaBH(300, 200), 3); near(triAreaSides(300, 400, 500)!, 6); expect(triAreaSides(1, 2, 10)).toBeNull();
    near(circleArea(200), Math.PI); near(polygonArea([{ x: 0, z: 0 }, { x: 400, z: 0 }, { x: 400, z: 200 }, { x: 200, z: 200 }, { x: 200, z: 400 }, { x: 0, z: 400 }]), 12);
  });
  it('métré de la chambre de l’exemple (4,20 × 3,50 × 2,50, fenêtre 120×135, porte 83×204)', () => {
    const c = roomCalc(rectOutlinePts(350, 420), 250, [{ w: 120, h: 135 }, { w: 83, h: 204 }]);
    near(c.floor, 14.7); near(c.ceiling, 14.7); near(c.perimeter, 1540); near(c.wallsGross, 38.5); near(c.openings, 1.62 + 1.6932); near(c.wallsNet, 38.5 - 3.3132); near(c.volume, 36.75);
  });
  it('quantités', () => {
    near(paintLiters(35, 2, 10), 7); expect(paintLiters(35, 2, 0)).toBe(0); near(withWaste(14.7, 10), 16.17);
    expect(wallpaperRolls(1540 - 203, 250)).toEqual({ strips: 26, perRoll: 4, rolls: 7 }); expect(wallpaperRolls(1000, 2000)).toBeNull();
  });
});

describe('plan de mesure (murs + angles)', () => {
  it('rectangle exact', () => {
    const t = traverse([{ len: 420, angle: 90, precision: 'mesure' }, { len: 350, angle: 90, precision: 'mesure' }, { len: 420, angle: 90, precision: 'mesure' }, { len: 350, angle: 90, precision: 'mesure' }]);
    expect(t.error).toBeUndefined(); near(t.gap, 0, 1e-6); expect(t.adjusted).toBe(false); near(area(t.pts), 420 * 350, 1e-3);
  });
  it('pièce en L', () => {
    const W = (len: number, angle: number) => ({ len, angle, precision: 'mesure' as const });
    const t = traverse([W(400, 90), W(200, 90), W(200, 90), W(200, 270), W(200, 90), W(400, 90)]);
    expect(t.error).toBeUndefined(); near(area(t.pts), 400 * 200 + 200 * 200, 1e-3); realAngles(t.pts).forEach((a, i) => near(a, [90, 90, 90, 270, 90, 90][i], 1e-6));
  });
  it('calcule la longueur manquante (et son angle)', () => {
    const t = traverse([{ len: 420, angle: 90, precision: 'mesure' }, { len: 350, angle: 90, precision: 'mesure' }, { len: 420, angle: 90, precision: 'mesure' }, { len: null, angle: null, precision: 'mesure' }]);
    expect(t.error).toBeUndefined(); expect(t.computed!.wall).toBe(3); near(t.computed!.len, 350, 1e-6);
  });
  it('trapèze : mur calculé non perpendiculaire', () => {
    const t = traverse([{ len: 400, angle: 90, precision: 'mesure' }, { len: 300, angle: 90, precision: 'mesure' }, { len: 300, angle: 90, precision: 'mesure' }, { len: null, angle: null, precision: 'mesure' }]);
    near(t.computed!.len, Math.hypot(100, 300), 1e-6); expect(t.error).toBeUndefined();
  });
  it('petit écart réparti et signalé, gros écart refusé', () => {
    const W = (len: number) => ({ len, angle: 90, precision: 'mesure' as const });
    const a = traverse([W(420), W(350), W(423), W(350)]); expect(a.error).toBeUndefined(); expect(a.adjusted).toBe(true); near(a.gap, 3, 1e-6);
    const b = traverse([W(420), W(350), W(470), W(350)]); expect(b.error).toMatch(/ne se referme pas/); near(b.gap, 50, 1e-6);
  });
  it('signale les angles supposés et les cas impossibles', () => {
    const t = traverse([{ len: 300, angle: null, precision: 'mesure' }, { len: 300, angle: 90, precision: 'mesure' }, { len: 300, angle: 90, precision: 'mesure' }, { len: 300, angle: 90, precision: 'mesure' }]);
    expect(t.assumedAngles).toEqual([0]);
    expect(traverse([{ len: 1, angle: 90, precision: 'mesure' }, { len: 1, angle: 90, precision: 'mesure' }]).error).toMatch(/3 murs/);
    expect(traverse([{ len: null, angle: 90, precision: 'mesure' }, { len: null, angle: 90, precision: 'mesure' }, { len: 3, angle: 90, precision: 'mesure' }]).error).toMatch(/Une seule/);
  });
});

describe('mesure sur photo', () => {
  it('homographie exacte', () => {
    const src: [number, number][] = [[10, 20], [300, 40], [280, 400], [30, 380]], dst: [number, number][] = [[0, 0], [21, 0], [21, 29.7], [0, 29.7]];
    const H = homography(src, dst)!; src.forEach((p, i) => { const q = applyH(H, p); near(q[0], dst[i][0], 1e-6); near(q[1], dst[i][1], 1e-6); });
  });
  it('rectangle de référence en perspective → distances exactes dans le plan', () => {
    // plan réel (cm) projeté par une homographie connue (vue en biais)
    const P = (x: number, y: number): [number, number] => { const w = 1 + 0.002 * x + 0.001 * y; return [(100 + 8 * x + 1 * y) / w, (50 + 0.5 * x + 9 * y) / w]; };
    const cal = calibrateRect([P(21, 29.7), P(0, 0), P(0, 29.7), P(21, 0)], 21, 29.7); // coins dans le désordre
    expect(typeof cal).toBe('object');
    near(photoDistance(cal as any, P(0, 0), P(120, 0)), 120, 1e-6); near(photoDistance(cal as any, P(10, 50), P(10, 185)), 135, 1e-6);
    const tol = photoTolerance(cal as any, P(0, 0), P(120, 0)); expect(tol).toBeGreaterThan(0); expect(tol).toBeLessThan(15);
  });
  it('refuse les étalonnages incohérents', () => {
    expect(typeof calibrateRect([[0, 0], [10, 0], [0, 10]], 21, 29.7)).toBe('string');
    expect(typeof calibrateRect([[0, 0], [10, 0], [20, 0], [30, 0]], 21, 29.7)).toBe('string');
    expect(typeof calibrateSegment([0, 0], [2, 2], 10)).toBe('string');
    const s = calibrateSegment([0, 0], [100, 0], 50) as any; near(photoDistance(s, [0, 0], [300, 0]), 150);
  });
  it('angle sur image', () => { near(angle3([1, 0], [0, 0], [0, 1]), 90); near(angle3([1, 0], [0, 0], [-1, 0]), 180); });
});

describe('capteurs', () => {
  const G = 9.81;
  it('à plat : mêmes valeurs Android et iOS (signes inversés)', () => {
    const t = (d: number) => (d * Math.PI) / 180, a = { x: G * Math.sin(t(2)), y: 0, z: G * Math.cos(t(2)) }, ios = { x: -a.x / G, y: -a.y / G, z: -a.z / G };
    near(flatTilt(a).x, 2, 1e-9); near(flatTilt(ios).x, 2, 1e-9); near(flatTilt(a).total, 2, 1e-9); near(flatTilt({ x: 0, y: 0, z: G }).total, 0);
  });
  it('sur la tranche', () => {
    const t = (d: number) => (d * Math.PI) / 180, g = { x: G * Math.cos(t(30)), y: G * Math.sin(t(30)), z: 0 };
    near(edgeAngle(g), 30, 1e-9); near(edgeAngle({ x: -g.x, y: -g.y, z: 0 }), 30, 1e-9); near(edgeAngle({ x: 0, y: G, z: 0 }), 90);
    near(edgeAngle({ x: G * Math.sin(t(5)), y: G * Math.cos(t(5)), z: 0 }, false), 5, 1e-9);
    expect(offPlane({ x: 0, y: G, z: 0 })).toBe(0); expect(offPlane({ x: 0, y: 1, z: 1 })).toBeGreaterThan(0.5);
  });
  it('normalise les angles', () => { expect(norm180(190)).toBe(-170); expect(norm180(-190)).toBe(170); expect(norm180(540)).toBe(180); });
});

describe('relevé → pièce du projet', () => {
  const m = (kind: any, value: number, method: any = 'metre', extra: any = {}) => newMeasure({ kind, value, method, site, ...extra });
  it('chambre de l’exemple : géométrie, hauteur, porte et fenêtre posées, cotes « mesurées »', () => {
    const ms = [m('longueur', 420), m('largeur', 350), m('hauteur', 250),
      m('ouverture', 120, 'metre', { label: 'Fenêtre', opening: { type: 'fenetre', w: 120, h: 135, sill: 95, wall: 0, offset: 115 } }),
      m('ouverture', 83, 'metre', { label: 'Porte', opening: { type: 'porte', w: 83, h: 204, wall: 2, offset: 20 } })];
    const { survey, issues } = surveyFromMeasures('Chambre', ms); expect(survey).not.toBeNull(); expect(issues.some((i) => i.level === 'err')).toBe(false);
    const { room, skipped } = roomFromSurvey(survey!);
    expect(skipped).toEqual([]); expect(room.width).toBe(350); expect(room.length).toBe(420); expect(room.height).toBe(250);
    expect(room.measured).toEqual({ width: true, length: true, height: true });
    const walls = roomWalls(room); expect(walls.map((w) => Math.round(w.len))).toEqual([350, 420, 350, 420]);
    const win = room.openings.find((o) => o.kind === 'window')!, door = room.openings.find((o) => o.kind === 'door')!;
    expect(win).toMatchObject({ wall: 'N', u: 115, v: 95, w: 120, h: 135, measured: true }); expect(door).toMatchObject({ wall: 'S', u: 20, v: 0, w: 83, h: 204, measured: true });
  });
  it('valeurs estimées restent estimées ; hauteur manquante signalée', () => {
    const { survey, issues } = surveyFromMeasures('Salon', [m('longueur', 500, 'estimation'), m('largeur', 400, 'ar')]);
    expect(issues.some((i) => /Hauteur/.test(i.text))).toBe(true);
    const { room } = roomFromSurvey(survey!); expect(room.measured).toEqual({ width: false, length: false, height: false }); expect(room.height).toBe(250);
  });
  it('ouverture trop large : signalée et non posée ; position inconnue : centrée et estimée', () => {
    const ms = [m('longueur', 300), m('largeur', 200), m('hauteur', 250),
      m('ouverture', 250, 'metre', { label: 'Baie', opening: { type: 'baie', w: 250, h: 215, wall: 0 } }),
      m('ouverture', 80, 'metre', { label: 'Porte', opening: { type: 'porte', w: 80, h: 204, wall: 1 } })];
    const { survey, issues } = surveyFromMeasures('Bureau', ms); expect(issues.some((i) => i.level === 'err' && /Baie/.test(i.text))).toBe(true);
    const { room, skipped } = roomFromSurvey(survey!); expect(skipped).toEqual(['Baie']);
    expect(room.openings).toHaveLength(1); expect(room.openings[0]).toMatchObject({ u: 110, measured: false });
  });
  it('utilise le plan 2D quand il existe', () => {
    const plan = { id: 'p', name: 'L', site, height: 260, heightPrecision: 'mesure' as const, createdAt: 0, updatedAt: 0,
      walls: [400, 200, 200, 200, 200, 400].map((len, i) => ({ len, angle: [90, 90, 90, 270, 90, 90][i], precision: 'mesure' as const })) };
    const { survey } = surveyFromMeasures('L', [], plan); const { room } = roomFromSurvey(survey!);
    expect(room.outline).toHaveLength(6); expect(room.height).toBe(260); near(area(room.outline), 120000, 1e-3); expect(room.measured.height).toBe(true);
  });
  it('sans dimensions : erreur claire, pas de pièce inventée', () => {
    const r = surveyFromMeasures('Vide', [m('hauteur', 250)]); expect(r.survey).toBeNull(); expect(r.issues[0].text).toMatch(/largeur et la longueur/);
  });
});

describe('export', () => {
  it('CSV lisible par Excel FR', () => {
    const csv = measuresCSV([newMeasure({ kind: 'longueur', value: 420.5, method: 'laser', site, note: 'mur ; fenêtre' })]);
    expect(csv.startsWith('﻿')).toBe(true); expect(csv).toContain('420,5;cm'); expect(csv).toContain('"mur ; fenêtre"'); expect(csv).toContain('Télémètre laser;Mesuré');
  });
});
