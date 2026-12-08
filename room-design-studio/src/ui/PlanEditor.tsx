// Éditeur de plan 2D coté (SVG, unités = cm). Toute modification passe par le store : la 3D suit automatiquement.
import { useEffect, useMemo, useRef, useState } from 'react';
import { PLAN_COLORS, useTheme } from './theme';
import { LIB_MIME, placeLibObject } from './library/util';
import { useLibrary } from '../store/library';
import { useStore } from '../store/store';
import { activeRoom } from '../model/defaults';
import type { Opening, OpeningKind, Room } from '../model/types';
import { area, bbox, corners, distToSegment, interiorAngle, isSimplePolygon, itemRect, outerSize, perimeter, roomWalls, wallLength, type Wall } from '../model/geometry';
import { deleteVertex, moveVertex, normalize, offsetWall, replaceOutline, setWallAngle, setWallLength, splitWall, takeShift } from '../model/planOps';
import { OPENING_DEFAULT, OPENING_LABEL } from '../model/openings';
import { uid } from '../model/catalog';
import { roomPos } from '../model/house';
import { getBlob } from '../store/storage';
import { fileToUnderlay, isPdf } from '../model/underlay';
import { Icon, Num } from './common';

export type Tool = 'select' | 'draw' | 'rect' | 'calibrate' | 'underlay' | 'place' | OpeningKind;
type Sel = { k: 'wall' | 'vertex' | 'opening'; id: string } | null;
type P = { x: number; z: number };
interface VB { x: number; z: number; w: number }
type Drag =
  | { k: 'pan'; sx: number; sy: number; vb: VB; moved: boolean }
  | { k: 'vertex'; id: string; moved: boolean; sx: number; sy: number }
  | { k: 'wall'; id: string; start: P; base: Room['outline']; moved: boolean; sx: number; sy: number }
  | { k: 'opening'; id: string; off: number; moved: boolean; sx: number; sy: number }
  | { k: 'item'; id: string; off: P; moved: boolean; sx: number; sy: number }
  | { k: 'rect'; a: P; b: P }
  | { k: 'underlay'; start: P; ux: number; uz: number }
  | { k: 'place'; sx: number; sy: number; pos0: P; vb0: VB }
  | { k: 'room'; id: string; sx: number; sy: number; moved: boolean };

const TOOLS: { t: Tool; label: string; icon: string; tip: string }[] = [
  { t: 'select', label: 'Sélection', icon: 'arrow', tip: 'Sélectionner / déplacer murs, angles, ouvertures et meubles' },
  { t: 'draw', label: 'Dessiner', icon: 'ruler', tip: 'Dessiner le contour mur par mur (longueurs au clavier)' },
  { t: 'rect', label: 'Rectangle', icon: 'top', tip: 'Tracer une pièce rectangulaire' },
  { t: 'door', label: 'Porte', icon: 'door', tip: 'Cliquer sur un mur pour poser une porte' },
  { t: 'window', label: 'Fenêtre', icon: 'frame', tip: 'Cliquer sur un mur pour poser une fenêtre' },
  { t: 'radiator', label: 'Radiateur', icon: 'cols', tip: 'Cliquer sur un mur pour poser un radiateur' },
  { t: 'outlet', label: 'Prise', icon: 'pin', tip: 'Cliquer sur un mur pour poser une prise' },
  { t: 'switch', label: 'Inter.', icon: 'light', tip: 'Cliquer sur un mur pour poser un interrupteur' },
];
const ANG = 15; // aimantation angulaire (°)
const SEL = '#0a84ff';
let C: (typeof PLAN_COLORS)['light'] = PLAN_COLORS.light; // palette du thème courant (mise à jour à chaque rendu)

export function PlanEditor({ snap, initialTool }: { snap: number; initialTool?: Tool }) {
  C = PLAN_COLORS[useTheme()];
  const p = useStore((s) => s.project)!; const room = activeRoom(p);
  const update = useStore((s) => s.update), updateRoom = useStore((s) => s.updateRoom), itemSel = useStore((s) => s.selection), select = useStore((s) => s.select);
  const wrap = useRef<HTMLDivElement>(null), svg = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState({ W: 800, H: 600 });
  const [vb, setVb] = useState<VB>({ x: -60, z: -60, w: 600 });
  const [tool, setTool] = useState<Tool>(initialTool ?? 'select');
  const [sel, setSel] = useState<Sel>(null);
  const [pts, setPts] = useState<P[]>([]);           // dessin en cours
  const [cur, setCur] = useState<P | null>(null);     // curseur (cm)
  const [typed, setTyped] = useState('');
  const [free, setFree] = useState(false);             // Alt : sans aimantation
  const [cal, setCal] = useState<P[]>([]); const [calLen, setCalLen] = useState('');
  const [msg, setMsg] = useState<string | null>(initialTool === 'calibrate' ? 'Croquis importé, échelle NON étalonnée. Clique 2 points dont tu connais la distance réelle (ex. une cote écrite sur le croquis), puis saisis-la.' : null);
  const [ulUrl, setUlUrl] = useState<string | null>(null);
  const drag = useRef<Drag | null>(null), pointers = useRef(new Map<number, { x: number; y: number }>()), pinch = useRef<{ d: number; vb: VB; c: P } | null>(null);
  const walls = useMemo(() => roomWalls(room), [room.outline]); // eslint-disable-line
  const here = roomPos(room), others = p.rooms.filter((r) => r.id !== room.id && (r.level ?? 0) === (room.level ?? 0))
    .map((r) => { const o = roomPos(r), dx = o.x - here.x, dz = o.z - here.z; return { r, dx, dz, pts: r.outline.map((v) => ({ x: v.x + dx, z: v.z + dz })) }; });
  const k = vb.w / Math.max(1, size.W);              // cm par pixel écran
  const vh = vb.w * size.H / Math.max(1, size.W);
  const t = room.wallThickness || 10;
  const step = snap > 0 ? Math.max(snap, 1) : 0;

  // ── dimensions du conteneur, ajustement de la vue ───────────────────────
  useEffect(() => {
    const el = wrap.current!; const ro = new ResizeObserver(() => setSize({ W: el.clientWidth || 1, H: el.clientHeight || 1 })); ro.observe(el);
    setSize({ W: el.clientWidth || 1, H: el.clientHeight || 1 }); return () => ro.disconnect();
  }, []);
  const fit = (r: Room = room, S = size, all = false) => {
    // zone utile = conteneur moins la barre d'outils (haut) et la barre d'état (bas) ; all = toutes les pièces du niveau
    const b = bbox(all ? [...r.outline, ...others.flatMap((o) => o.pts)] : r.outline), m = t + 55, bw = b.maxX - b.minX + 2 * m, bh = b.maxZ - b.minZ + 2 * m, top = 52, bot = 48, Hu = Math.max(80, S.H - top - bot);
    const w = Math.max(bw, bh * S.W / Hu) * 1.04, k2 = w / S.W;
    setVb({ x: (b.minX + b.maxX) / 2 - w / 2, z: (b.minZ + b.maxZ) / 2 - (Hu / 2 + top) * k2, w });
  };
  const fitted = useRef('');
  useEffect(() => { const key = room.id + ':' + size.W + 'x' + size.H; if (fitted.current.split(':')[0] !== room.id || !fitted.current) { fitted.current = key; fit(); } }, [room.id, size]); // eslint-disable-line
  useEffect(() => { if (fitted.current) fit(); }, [size.W > 0 && size.H > 0 ? Math.round(size.W / 50) + 'x' + Math.round(size.H / 50) : '']); // eslint-disable-line

  // ── fond de plan ─────────────────────────────────────────────────────────
  useEffect(() => {
    let url: string | null = null, alive = true; const id = room.underlay?.blobId;
    if (!id) { setUlUrl(null); return; }
    void getBlob(id).then((b) => { if (alive && b) { url = URL.createObjectURL(b); setUlUrl(url); } });
    return () => { alive = false; if (url) URL.revokeObjectURL(url); };
  }, [room.underlay?.blobId]);

  // ── conversions ──────────────────────────────────────────────────────────
  const toCm = (e: { clientX: number; clientY: number }): P => {
    const r = svg.current!.getBoundingClientRect();
    return { x: vb.x + (e.clientX - r.left) * k, z: vb.z + (e.clientY - r.top) * k };
  };
  const g = (v: number) => (step && !free ? Math.round(v / step) * step : Math.round(v * 10) / 10);
  const snapPt = (q: P, extra: P[] = []): P => {
    const tol = 10 * k;
    for (const v of [...room.outline, ...extra]) if (Math.hypot(v.x - q.x, v.z - q.z) < tol) return { x: v.x, z: v.z };
    return { x: g(q.x), z: g(q.z) };
  };
  /** Point de dessin : angle aimanté à 15°, longueur arrondie au pas ou tapée au clavier. */
  const drawPoint = (q: P): P => {
    if (!pts.length) return snapPt(q);
    const a = pts[pts.length - 1], first = pts[0];
    if (pts.length >= 3 && Math.hypot(q.x - first.x, q.z - first.z) < 12 * k && !typed) return { ...first };
    let ang = Math.atan2(q.z - a.z, q.x - a.x); if (!free) ang = Math.round(ang / (ANG * Math.PI / 180)) * (ANG * Math.PI / 180);
    const L = typed ? parseFloat(typed.replace(',', '.')) || 0 : g(Math.hypot(q.x - a.x, q.z - a.z));
    return { x: Math.round((a.x + Math.cos(ang) * L) * 100) / 100, z: Math.round((a.z + Math.sin(ang) * L) * 100) / 100 };
  };
  const shiftView = () => { const s = takeShift(); if (s.dx || s.dz) setVb((v) => ({ ...v, x: v.x - s.dx, z: v.z - s.dz })); };
  const roomOp = (label: string, fn: (r: Room) => void, opts?: { coalesce?: string }) => { takeShift(); updateRoom(label, fn as any, opts); shiftView(); };
  const nearestWall = (q: P) => {
    let best: { w: Wall; d: number; u: number } | null = null;
    for (const w of walls) { const r = distToSegment(q.x, q.z, w.p0, w.p1); if (!best || r.d < best.d) best = { w, d: r.d, u: r.t * w.len }; }
    return best;
  };

  // ── actions ──────────────────────────────────────────────────────────────
  const finishDraw = (P0: P[]) => {
    if (P0.length < 3) return;
    if (!isSimplePolygon(P0)) { setMsg('Contour refusé : deux murs se croisent. Corrige le tracé.'); return; }
    roomOp('Contour dessiné', (r) => replaceOutline(r, P0));
    setPts([]); setTyped(''); setTool('select'); setMsg(null);
    setTimeout(() => fit(activeRoom(useStore.getState().project!)), 0);
  };
  const addOpening = (kind: OpeningKind, q: P) => {
    const n = nearestWall(q); if (!n || n.d > Math.max(45, 24 * k)) { setMsg('Clique sur (ou tout près d’) un mur.'); return; }
    const d = OPENING_DEFAULT[kind], w = Math.min(d[2], n.w.len), id = uid('op');
    const u = Math.max(0, Math.min(n.w.len - w, g(n.u - w / 2)));
    updateRoom('Ajout ' + OPENING_LABEL[kind], (r) => { r.openings.push({ id, kind, wall: n.w.id, u, v: d[1], w, h: Math.min(d[3], r.height - 4), measured: false }); });
    setSel({ k: 'opening', id }); select(null); setTool('select'); setMsg(`${OPENING_LABEL[kind]} posée — dimensions par défaut ESTIMÉES : saisis tes mesures.`);
  };
  const applyCalibration = () => {
    const L = parseFloat(calLen.replace(',', '.')); if (cal.length < 2 || !(L > 0) || !room.underlay) return;
    const [a, b] = cal, d = Math.hypot(b.x - a.x, b.z - a.z); if (d < 1e-6) return;
    const f = L / d;
    updateRoom('Étalonnage du fond de plan', (r) => { const u = r.underlay!; u.cmPerPx *= f; u.x = a.x + (u.x - a.x) * f; u.z = a.z + (u.z - a.z) * f; u.calibrated = true; });
    setCal([]); setCalLen(''); setTool('draw'); setMsg(`Échelle calée : ${L} cm entre les 2 points. Tu peux décalquer le plan avec « Dessiner ».`);
  };
  const importUnderlay = async (f: File) => {
    try {
      if (isPdf(f)) setMsg('Lecture du PDF…');
      const u = await fileToUnderlay(f, room);
      updateRoom('Fond de plan', (r) => { r.underlay = u; });
      setTool('calibrate'); setCal([]); setMsg('Fond importé, échelle NON étalonnée. Clique 2 points dont tu connais la distance réelle (ex. une cote écrite), puis saisis-la.');
    } catch (e) { setMsg('Import impossible : ' + (e as Error).message); }
  };

  // ── clavier ──────────────────────────────────────────────────────────────
  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      const tg = e.target as HTMLElement; if (tg && (tg.tagName === 'INPUT' || tg.tagName === 'TEXTAREA' || tg.tagName === 'SELECT')) return;
      if (e.key === 'Alt') setFree(true);
      if (tool === 'draw') {
        if (/^[0-9.,]$/.test(e.key) && pts.length) { e.preventDefault(); e.stopImmediatePropagation(); setTyped((s) => s + e.key); return; }
        if (e.key === 'Backspace') { e.preventDefault(); e.stopImmediatePropagation(); if (typed) setTyped((s) => s.slice(0, -1)); else setPts((a) => a.slice(0, -1)); return; }
        if (e.key === 'Enter') {
          e.preventDefault();
          if (typed && pts.length && cur) { const q = drawPoint(cur); setPts((a) => [...a, q]); setTyped(''); }
          else if (pts.length >= 3) finishDraw(pts);
          return;
        }
        if (e.key === 'Escape') { setPts([]); setTyped(''); return; }
      }
      if (e.key === 'Escape') { setSel(null); setCal([]); setTool('select'); return; }
      if ((e.key === 'Delete' || e.key === 'Backspace') && sel && !useStore.getState().selection) {
        e.preventDefault(); e.stopImmediatePropagation();
        if (sel.k === 'opening') updateRoom('Suppression ouverture', (r) => { r.openings = r.openings.filter((o) => o.id !== sel.id); });
        if (sel.k === 'vertex') roomOp('Suppression d’un angle', (r) => { deleteVertex(r, sel.id); });
        setSel(null);
      }
    };
    const ku = (e: KeyboardEvent) => { if (e.key === 'Alt') setFree(false); };
    window.addEventListener('keydown', kd, true); window.addEventListener('keyup', ku);
    return () => { window.removeEventListener('keydown', kd, true); window.removeEventListener('keyup', ku); };
  }); // eslint-disable-line

  // ── molette = zoom autour du curseur ─────────────────────────────────────
  useEffect(() => {
    const el = svg.current!; const wh = (e: WheelEvent) => {
      e.preventDefault(); const r = el.getBoundingClientRect();
      setVb((v) => { const kk = v.w / Math.max(1, r.width), cx = v.x + (e.clientX - r.left) * kk, cz = v.z + (e.clientY - r.top) * kk;
        const f = Math.exp(e.deltaY * 0.0015), w = Math.min(20000, Math.max(40, v.w * f)), s = w / v.w; return { x: cx - (cx - v.x) * s, z: cz - (cz - v.z) * s, w }; });
    };
    el.addEventListener('wheel', wh, { passive: false }); return () => el.removeEventListener('wheel', wh);
  }, []);
  const zoom = (f: number) => setVb((v) => { const h = v.w * size.H / size.W, cx = v.x + v.w / 2, cz = v.z + h / 2, w = Math.min(20000, Math.max(40, v.w * f)); return { x: cx - w / 2, z: cz - (w * size.H / size.W) / 2, w }; });

  // ── pointeur ─────────────────────────────────────────────────────────────
  const hitOf = (e: React.PointerEvent) => { const el = (e.target as Element).closest('[data-hit]'); return el ? (el.getAttribute('data-hit') as string).split(':') as [string, string] : null; };
  const onDown = (e: React.PointerEvent<SVGSVGElement>) => {
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { (e.currentTarget as Element).setPointerCapture(e.pointerId); } catch { /* */ }
    if (pointers.current.size === 2) { // pincement
      const [a, b] = [...pointers.current.values()]; drag.current = null;
      pinch.current = { d: Math.hypot(a.x - b.x, a.y - b.y), vb, c: toCm({ clientX: (a.x + b.x) / 2, clientY: (a.y + b.y) / 2 }) }; return;
    }
    if (e.button === 1 || e.button === 2) { drag.current = { k: 'pan', sx: e.clientX, sy: e.clientY, vb, moved: false }; return; }
    const q = toCm(e); setMsg(null);
    if (tool === 'draw') { const pt = drawPoint(q); if (pts.length >= 3 && pt.x === pts[0].x && pt.z === pts[0].z) finishDraw(pts); else { setPts((a) => [...a, pt]); setTyped(''); } return; }
    if (tool === 'rect') { const a = snapPt(q); drag.current = { k: 'rect', a, b: a }; return; }
    if (tool === 'calibrate') { if (!room.underlay) { setMsg('Importe d’abord un fond de plan.'); return; } setCal((c) => (c.length >= 2 ? [q] : [...c, q])); return; }
    if (tool === 'underlay') { if (room.underlay) { useStore.getState().beginDrag(); drag.current = { k: 'underlay', start: q, ux: room.underlay.x, uz: room.underlay.z }; } return; }
    if (tool === 'place') { useStore.getState().beginDrag(); drag.current = { k: 'place', sx: e.clientX, sy: e.clientY, pos0: { ...here }, vb0: vb }; return; }
    if (tool !== 'select') { addOpening(tool, q); return; }
    const h = hitOf(e), base = { moved: false, sx: e.clientX, sy: e.clientY };
    if (h?.[0] === 'vertex') { setSel({ k: 'vertex', id: h[1] }); select(null); drag.current = { k: 'vertex', id: h[1], ...base }; return; }
    if (h?.[0] === 'opening') {
      const o = room.openings.find((x) => x.id === h[1])!, w = walls.find((x) => x.id === o.wall)!;
      const u = (q.x - w.p0[0]) * w.d[0] + (q.z - w.p0[1]) * w.d[1];
      setSel({ k: 'opening', id: o.id }); select(null); drag.current = { k: 'opening', id: o.id, off: u - o.u, ...base }; return;
    }
    if (h?.[0] === 'wall') { setSel({ k: 'wall', id: h[1] }); select(null); drag.current = { k: 'wall', id: h[1], start: q, base: room.outline.map((v) => ({ ...v })), ...base }; return; }
    if (h?.[0] === 'room') { drag.current = { k: 'room', id: h[1], sx: e.clientX, sy: e.clientY, moved: false }; return; }
    if (h?.[0] === 'item') {
      const it = room.items.find((i) => i.id === h[1])!; select(it.id); setSel(null);
      if (!it.locked) drag.current = { k: 'item', id: it.id, off: it.mount ? { x: 0, z: 0 } : { x: q.x - it.x, z: q.z - it.z }, ...base };
      return;
    }
    drag.current = { k: 'pan', sx: e.clientX, sy: e.clientY, vb, moved: false };
  };
  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (pointers.current.has(e.pointerId)) pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch.current && pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()], pc = pinch.current, s = pc.d / Math.max(10, Math.hypot(a.x - b.x, a.y - b.y));
      const w = Math.min(20000, Math.max(40, pc.vb.w * s)), r = svg.current!.getBoundingClientRect(), kk = w / r.width;
      setVb({ x: pc.c.x - ((a.x + b.x) / 2 - r.left) * kk, z: pc.c.z - ((a.y + b.y) / 2 - r.top) * kk, w }); return;
    }
    const q = toCm(e); setCur(q);
    const d = drag.current; if (!d) return;
    if (d.k === 'place') {
      const T = t, b = bbox(room.outline), bw = b.maxX - b.minX, bl = b.maxZ - b.minZ, tol = 14 * k;
      let x = g(d.pos0.x + (e.clientX - d.sx) * k), z = g(d.pos0.z + (e.clientY - d.sy) * k);
      // aimantation : accoler (mur commun d'épaisseur T) ou aligner sur les pièces voisines
      let bx = tol, bz = tol;
      for (const o of p.rooms) { if (o.id === room.id || (o.level ?? 0) !== (room.level ?? 0)) continue; const ob = bbox(o.outline), op = roomPos(o);
        const gx0 = op.x + ob.minX, gx1 = op.x + ob.maxX, gz0 = op.z + ob.minZ, gz1 = op.z + ob.maxZ;
        for (const c of [gx1 + T, gx0 - T - bw, gx0, gx1 - bw]) if (Math.abs(c - (x + b.minX)) < bx) { bx = Math.abs(c - (x + b.minX)); x = c - b.minX; }
        for (const c of [gz1 + T, gz0 - T - bl, gz0, gz1 - bl]) if (Math.abs(c - (z + b.minZ)) < bz) { bz = Math.abs(c - (z + b.minZ)); z = c - b.minZ; } }
      update('Placer la pièce', (pp) => { const r = pp.rooms.find((y) => y.id === pp.activeRoomId)!; r.pos = { x, z }; }, { history: false });
      setVb({ ...d.vb0, x: d.vb0.x - (x - d.pos0.x), z: d.vb0.z - (z - d.pos0.z) }); return;
    }
    if (d.k === 'room') { if (Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 4) drag.current = { k: 'pan', sx: d.sx, sy: d.sy, vb, moved: true }; return; }
    if ('sx' in d && !d.moved) { if (Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 4) return; d.moved = true; if (d.k !== 'pan') useStore.getState().beginDrag(); }
    const upd = (label: string, fn: (r: Room) => void) => update(label, (pp) => { const r = pp.rooms.find((x) => x.id === pp.activeRoomId)!; fn(r as Room); }, { history: false });
    if (d.k === 'pan') { setVb({ ...d.vb, x: d.vb.x - (e.clientX - d.sx) * k, z: d.vb.z - (e.clientY - d.sy) * k }); return; }
    if (d.k === 'rect') { d.b = snapPt(q); setCur(q); drag.current = { ...d }; return; }
    if (d.k === 'underlay') { upd('Fond de plan', (r) => { r.underlay!.x = d.ux + q.x - d.start.x; r.underlay!.z = d.uz + q.z - d.start.z; }); return; }
    if (d.k === 'vertex') {
      const i = room.outline.findIndex((v) => v.id === d.id), n = room.outline.length, a = room.outline[(i - 1 + n) % n], b = room.outline[(i + 1) % n];
      let x = g(q.x), z = g(q.z); const tol = 8 * k;
      for (const nb of [a, b]) { if (Math.abs(q.x - nb.x) < tol) x = nb.x; if (Math.abs(q.z - nb.z) < tol) z = nb.z; } // alignement sur les voisins
      upd('Déplacement d’un angle', (r) => moveVertex(r, d.id, x, z)); return;
    }
    if (d.k === 'wall') {
      const w = roomWalls({ outline: d.base }).find((x) => x.id === d.id)!; const dist = g((q.x - d.start.x) * w.n[0] + (q.z - d.start.z) * w.n[1]);
      upd('Déplacement d’un mur', (r) => offsetWall(r, d.id, dist, d.base)); return;
    }
    if (d.k === 'opening') {
      upd('Déplacement ouverture', (r) => { const o = r.openings.find((x) => x.id === d.id)!, w = roomWalls(r).find((x) => x.id === o.wall)!;
        o.u = Math.max(0, Math.min(w.len - o.w, g((q.x - w.p0[0]) * w.d[0] + (q.z - w.p0[1]) * w.d[1] - d.off))); }); return;
    }
    if (d.k === 'item') {
      upd('Déplacement', (r) => { const it = r.items.find((i) => i.id === d.id)!;
        if (it.mount) { const L = wallLength(r, it.mount.wall), w = roomWalls(r).find((x) => x.id === it.mount!.wall)!, o = outerSize(it);
          it.mount.u = Math.max(o.w / 2, Math.min(L - o.w / 2, g((q.x - w.p0[0]) * w.d[0] + (q.z - w.p0[1]) * w.d[1])));
        } else { it.x = g(q.x - d.off.x); it.z = g(q.z - d.off.z); } });
    }
  };
  const onUp = (e: React.PointerEvent<SVGSVGElement>) => {
    pointers.current.delete(e.pointerId); if (pinch.current) { if (pointers.current.size < 2) pinch.current = null; return; }
    const d = drag.current; drag.current = null; if (!d) return;
    if (d.k === 'pan') { if (!d.moved) { setSel(null); select(null); } return; }
    if (d.k === 'place') { useStore.getState().endDrag('Placer la pièce'); return; }
    if (d.k === 'room') { const o = others.find((x) => x.r.id === d.id); select(null); setSel(null); if (o) { update('Changer de pièce', (pp) => { pp.activeRoomId = d.id; }, { history: false }); setVb((v) => ({ ...v, x: v.x - o.dx, z: v.z - o.dz })); } return; }
    if (d.k === 'rect') {
      const x0 = Math.min(d.a.x, d.b.x), x1 = Math.max(d.a.x, d.b.x), z0 = Math.min(d.a.z, d.b.z), z1 = Math.max(d.a.z, d.b.z);
      if (x1 - x0 < 50 || z1 - z0 < 50) { setMsg('Rectangle trop petit (minimum 50 × 50 cm).'); return; }
      roomOp('Pièce rectangulaire', (r) => replaceOutline(r, [{ x: x0, z: z0 }, { x: x1, z: z0 }, { x: x1, z: z1 }, { x: x0, z: z1 }]));
      setTool('select'); setMsg(`Pièce ${Math.round(x1 - x0)} × ${Math.round(z1 - z0)} cm. Ajuste chaque cote en cliquant sur un mur.`);
      setTimeout(() => fit(activeRoom(useStore.getState().project!)), 0); return;
    }
    if (d.k === 'underlay') { useStore.getState().endDrag('Déplacement du fond de plan'); return; }
    if (!d.moved) return;
    if (d.k === 'vertex' || d.k === 'wall') {
      takeShift(); update('Normalisation', (pp) => { normalize(pp.rooms.find((x) => x.id === pp.activeRoomId)! as Room); }, { history: false }); shiftView();
    }
    useStore.getState().endDrag(d.k === 'vertex' ? 'Déplacement d’un angle' : d.k === 'wall' ? 'Déplacement d’un mur' : d.k === 'opening' ? 'Déplacement ouverture' : 'Déplacement');
  };

  // ── rendu ────────────────────────────────────────────────────────────────
  const n = room.outline.length;
  const outer = room.outline.map((v, i) => { // contour extérieur (onglets aux angles)
    const a = walls[(i - 1 + n) % n].n, b = walls[i].n, dot = a[0] * b[0] + a[1] * b[1], f = t / Math.max(0.2, 1 + dot);
    return { x: v.x - (a[0] + b[0]) * f, z: v.z - (a[1] + b[1]) * f };
  });
  const at = (w: Wall, u: number, off = 0): P => ({ x: w.p0[0] + w.d[0] * u + w.n[0] * off, z: w.p0[1] + w.d[1] * u + w.n[1] * off });
  const pl = (a: P[]) => a.map((q) => `${q.x},${q.z}`).join(' ');
  const fs = 12 * k, lw = 1.2 * k;
  const readable = (deg: number) => (deg > 90 || deg <= -90 ? deg + 180 : deg);
  const selWall = sel?.k === 'wall' ? walls.find((w) => w.id === sel.id) : null;
  const selVertex = sel?.k === 'vertex' ? room.outline.find((v) => v.id === sel.id) : null;
  const selOp = sel?.k === 'opening' ? room.openings.find((o) => o.id === sel.id) : null;
  const preview = tool === 'draw' && cur ? drawPoint(cur) : null;
  const ul = room.underlay;
  const minor = 10 / k >= 7, gridStep = minor ? 10 : 50;

  const dim = (a: P, b: P, off: number, label: string, color: string = C.ink, key?: string, testid?: string) => {
    const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz) || 1, nx = -dz / L * off, nz = dx / L * off;
    const A = { x: a.x + nx, z: a.z + nz }, B = { x: b.x + nx, z: b.z + nz }, deg = Math.atan2(dz, dx) * 180 / Math.PI, m = { x: (A.x + B.x) / 2, z: (A.z + B.z) / 2 };
    const tick = 5 * k, td = { x: (dx / L + nx / Math.abs(off || 1)) * tick, z: (dz / L + nz / Math.abs(off || 1)) * tick };
    const sgn = off >= 0 ? 1 : -1, lx = m.x + (nx / Math.abs(off || 1)) * 9 * k * sgn, lz = m.z + (nz / Math.abs(off || 1)) * 9 * k * sgn;
    return <g key={key} className="dim" data-testid={testid}>
      <line x1={a.x} y1={a.z} x2={A.x} y2={A.z} stroke={color} strokeWidth={lw * 0.6} opacity={0.5} />
      <line x1={b.x} y1={b.z} x2={B.x} y2={B.z} stroke={color} strokeWidth={lw * 0.6} opacity={0.5} />
      <line x1={A.x} y1={A.z} x2={B.x} y2={B.z} stroke={color} strokeWidth={lw} />
      <line x1={A.x - td.x} y1={A.z - td.z} x2={A.x + td.x} y2={A.z + td.z} stroke={color} strokeWidth={lw * 1.4} />
      <line x1={B.x - td.x} y1={B.z - td.z} x2={B.x + td.x} y2={B.z + td.z} stroke={color} strokeWidth={lw * 1.4} />
      <text x={lx} y={lz} fontSize={fs} fill={color} textAnchor="middle" dominantBaseline="middle" transform={`rotate(${readable(deg)} ${lx} ${lz})`} style={{ paintOrder: 'stroke', stroke: C.halo, strokeWidth: 3 * k, fontWeight: 600 }}>{label}</text>
    </g>;
  };
  const fmt = (v: number) => (Math.abs(v - Math.round(v)) < 0.05 ? String(Math.round(v)) : v.toFixed(1));

  return (
    <div className="plan" ref={wrap} data-testid="plan-editor">
      <svg ref={svg} data-testid="plan-svg" viewBox={`${vb.x} ${vb.z} ${vb.w} ${vh}`} preserveAspectRatio="xMinYMin meet"
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onContextMenu={(e) => e.preventDefault()}
        onDragOver={(e) => { if (e.dataTransfer.types.includes(LIB_MIME)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } }}
        onDrop={(e) => {
          const lid = e.dataTransfer.getData(LIB_MIME); if (!lid) return; e.preventDefault();
          const q = toCm(e), o = useLibrary.getState().objects.find((x) => x.id === lid); if (!o) return;
          if (o.mount === 'wall') { // objet mural : mur le plus proche du point de dépôt
            let best: { id: string; u: number; d: number } | null = null;
            for (const w of walls) { const r = distToSegment(q.x, q.z, w.p0, w.p1); if (!best || r.d < best.d) best = { id: w.id, u: r.t * w.len, d: r.d }; }
            placeLibObject(lid, best ? { wall: best.id, u: best.u } : undefined);
          } else placeLibObject(lid, { x: Math.round(q.x), z: Math.round(q.z) });
        }}
        style={{ cursor: tool === 'select' ? (drag.current?.k === 'pan' ? 'grabbing' : 'default') : tool === 'underlay' || tool === 'place' ? 'move' : 'crosshair' }}>
        <defs>
          <pattern id="pg" width={gridStep} height={gridStep} patternUnits="userSpaceOnUse"><path d={`M ${gridStep} 0 L 0 0 0 ${gridStep}`} fill="none" stroke={C.grid} strokeWidth={0.6 * k} /></pattern>
          <pattern id="pG" width={100} height={100} patternUnits="userSpaceOnUse"><rect width={100} height={100} fill="url(#pg)" /><path d="M 100 0 L 0 0 0 100" fill="none" stroke={C.gridMaj} strokeWidth={1 * k} /></pattern>
          <pattern id="hatch" width={6} height={6} patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1={0} y1={0} x2={0} y2={6} stroke={C.hatch} strokeWidth={1.2} /></pattern>
        </defs>
        <rect x={vb.x} y={vb.z} width={vb.w} height={vh} fill="url(#pG)" />
        {ul && ulUrl && <image href={ulUrl} x={ul.x} y={ul.z} width={ul.widthPx * ul.cmPerPx} height={ul.heightPx * ul.cmPerPx} opacity={ul.opacity} preserveAspectRatio="none" data-testid="plan-underlay" style={{ pointerEvents: 'none' }} />}
        {others.map((o) => { const b = bbox(o.pts); return <g key={o.r.id} data-hit={'room:' + o.r.id} data-testid={'plan-ghost-' + o.r.id} style={{ cursor: 'pointer' }}>
          <polygon points={pl(o.pts)} fill={C.ghostFill} stroke={C.ghostStroke} strokeWidth={t} strokeLinejoin="miter" paintOrder="stroke" opacity={0.85} />
          <text x={(b.minX + b.maxX) / 2} y={(b.minZ + b.maxZ) / 2} fontSize={fs * 1.1} textAnchor="middle" dominantBaseline="middle" fill={C.ghostText} style={{ pointerEvents: 'none' }}>{o.r.name}</text></g>; })}
        <polygon points={pl(room.outline)} fill={C.floor} fillOpacity={ul ? 0.35 : 0.92} />
        {/* meubles au sol */}
        {room.items.filter((it) => !it.hidden).map((it) => {
          const rc = itemRect(room, it), c = corners(rc).map(([x, z]) => ({ x, z })), on = itemSel === it.id;
          if (it.mount) { const w = walls.find((x) => x.id === it.mount!.wall); if (!w) return null; const o = outerSize(it), a = at(w, it.mount.u - o.w / 2, 2), b = at(w, it.mount.u + o.w / 2, 2);
            return <line key={it.id} data-hit={'item:' + it.id} x1={a.x} y1={a.z} x2={b.x} y2={b.z} stroke={on ? SEL : it.jersey ? '#8a5a2b' : C.item} strokeWidth={Math.max(4, it.d) } strokeLinecap="butt" opacity={0.85} />; }
          return <g key={it.id} data-hit={'item:' + it.id} style={{ cursor: it.locked ? 'not-allowed' : 'move' }}>
            <polygon points={pl(c)} fill={it.type === 'rug' ? 'rgba(160,140,110,.18)' : C.itemFill} stroke={on ? SEL : C.item} strokeWidth={(on ? 2.2 : 1.1) * k} strokeDasharray={it.type === 'rug' ? `${4 * k} ${3 * k}` : undefined} />
            {Math.min(rc.hw, rc.hd) * 2 / k > 26 && <text x={rc.cx} y={rc.cz} fontSize={Math.min(fs, rc.hw * 0.5)} textAnchor="middle" dominantBaseline="middle" fill={C.itemText} style={{ pointerEvents: 'none' }}>{it.name}</text>}
            {on && Math.min(rc.hw, rc.hd) * 2 / k > 40 && <text x={rc.cx} y={rc.cz + fs * 1.2} fontSize={fs * 0.85} textAnchor="middle" dominantBaseline="middle" fill={SEL} style={{ pointerEvents: 'none' }}>{fmt(it.w)} × {fmt(it.d)}</text>}
          </g>;
        })}
        {/* murs */}
        {walls.map((w, i) => {
          const j = (i + 1) % n, on = selWall?.id === w.id;
          return <polygon key={w.id} data-hit={'wall:' + w.id} data-testid={'plan-wall-' + w.id} points={pl([room.outline[i], room.outline[j], outer[j], outer[i]])} fill={on ? SEL : C.wall} style={{ cursor: tool === 'select' ? 'move' : undefined }} />;
        })}
        {/* ouvertures */}
        {room.openings.map((o) => {
          const w = walls.find((x) => x.id === o.wall); if (!w) return null;
          const on = selOp?.id === o.id, col = on ? SEL : C.op, a = at(w, o.u), b = at(w, o.u + o.w);
          if (o.kind === 'door' || o.kind === 'window') {
            const gap = <polygon points={pl([a, b, at(w, o.u + o.w, -t), at(w, o.u, -t)])} fill={C.gap} stroke={col} strokeWidth={lw} />;
            if (o.kind === 'window') return <g key={o.id} data-hit={'opening:' + o.id} style={{ cursor: 'ew-resize' }}>{gap}
              {[-t * 0.35, -t * 0.65].map((f) => { const p1 = at(w, o.u, f), p2 = at(w, o.u + o.w, f); return <line key={f} x1={p1.x} y1={p1.z} x2={p2.x} y2={p2.z} stroke={col} strokeWidth={lw} />; })}</g>;
            const leaf = at(w, o.u, o.w);
            return <g key={o.id} data-hit={'opening:' + o.id} style={{ cursor: 'ew-resize' }}>{gap}
              <line x1={a.x} y1={a.z} x2={leaf.x} y2={leaf.z} stroke={col} strokeWidth={lw * 1.6} />
              <path d={`M ${b.x} ${b.z} A ${o.w} ${o.w} 0 0 ${w.d[0] * w.n[1] - w.d[1] * w.n[0] > 0 ? 1 : 0} ${leaf.x} ${leaf.z}`} fill="none" stroke={col} strokeWidth={lw * 0.8} strokeDasharray={`${3 * k} ${2 * k}`} /></g>;
          }
          if (o.kind === 'radiator') return <polygon key={o.id} data-hit={'opening:' + o.id} points={pl([at(w, o.u, 2), at(w, o.u + o.w, 2), at(w, o.u + o.w, 12), at(w, o.u, 12)])} fill="url(#hatch)" stroke={col} strokeWidth={lw} style={{ cursor: 'ew-resize' }} />;
          const c = at(w, o.u + o.w / 2, 7);
          return <g key={o.id} data-hit={'opening:' + o.id} style={{ cursor: 'ew-resize' }}><circle cx={c.x} cy={c.z} r={Math.max(5, 6 * k)} fill="#fff" stroke={col} strokeWidth={lw} />
            <text x={c.x} y={c.z} fontSize={Math.max(5, 7 * k)} textAnchor="middle" dominantBaseline="central" fill={col} style={{ pointerEvents: 'none' }}>{o.kind === 'outlet' ? 'P' : 'I'}</text></g>;
        })}
        {/* cotes des murs (extérieur) : noir = mesuré, orange ≈ = estimé */}
        {walls.map((w) => { const ms = !!room.measuredWalls?.[w.id]; return dim({ x: w.p0[0], z: w.p0[1] }, { x: w.p1[0], z: w.p1[1] }, -(t + 24 * k), `${fmt(w.len)}${ms ? '' : ' ≈'}`, ms ? C.ink : C.est, 'd' + w.id, 'plan-dim-' + w.id); })}
        {/* lettres des murs + angles non droits */}
        {walls.map((w, i) => {
          const m = at(w, w.len / 2, 14 * k + 4), ang = interiorAngle(room.outline, i), v = room.outline[i];
          const prevN = walls[(i - 1 + n) % n].n, bis = { x: (prevN[0] + w.n[0]), z: (prevN[1] + w.n[1]) }, bl = Math.hypot(bis.x, bis.z) || 1;
          return <g key={'l' + w.id} style={{ pointerEvents: 'none' }}>
            <text x={m.x} y={m.z} fontSize={fs * 0.95} textAnchor="middle" dominantBaseline="middle" fill={C.letter} fontWeight={700}>{w.label.split(' ')[1]}</text>
            {Math.abs(ang - 90) > 0.5 && <text x={v.x + bis.x / bl * 26 * k} y={v.z + bis.z / bl * 26 * k} fontSize={fs * 0.85} textAnchor="middle" dominantBaseline="middle" fill={C.angle}>{fmt(ang)}°</text>}
          </g>;
        })}
        {/* cotes de l'ouverture sélectionnée */}
        {selOp && (() => { const w = walls.find((x) => x.id === selOp.wall); if (!w) return null; return <g>
          {dim(at(w, 0), at(w, selOp.u), 16 * k, fmt(selOp.u), SEL, 'o1')}{dim(at(w, selOp.u), at(w, selOp.u + selOp.w), 16 * k, fmt(selOp.w), SEL, 'o2')}
          {dim(at(w, selOp.u + selOp.w), at(w, w.len), 16 * k, fmt(w.len - selOp.u - selOp.w), SEL, 'o3')}</g>; })()}
        {/* poignées d'angle */}
        {tool === 'select' && room.outline.map((v) => <circle key={v.id} data-hit={'vertex:' + v.id} data-testid={'plan-vertex-' + v.id} cx={v.x} cy={v.z} r={6 * k} fill={selVertex?.id === v.id ? SEL : '#fff'} stroke={SEL} strokeWidth={1.5 * k} style={{ cursor: 'grab' }} />)}
        {/* dessin en cours */}
        {tool === 'draw' && pts.length > 0 && <g style={{ pointerEvents: 'none' }}>
          <polyline points={pl(preview ? [...pts, preview] : pts)} fill="none" stroke={SEL} strokeWidth={2.5 * k} />
          {pts.length >= 2 && preview && <line x1={preview.x} y1={preview.z} x2={pts[0].x} y2={pts[0].z} stroke={SEL} strokeWidth={1 * k} strokeDasharray={`${5 * k} ${4 * k}`} opacity={0.6} />}
          {pts.map((q, i) => <circle key={i} cx={q.x} cy={q.z} r={(i === 0 ? 7 : 4) * k} fill={i === 0 ? C.floor : SEL} stroke={SEL} strokeWidth={1.5 * k} />)}
          {pts.slice(1).map((q, i) => dim(pts[i], q, -14 * k, fmt(Math.hypot(q.x - pts[i].x, q.z - pts[i].z)), SEL, 's' + i))}
          {preview && dim(pts[pts.length - 1], preview, -14 * k, `${fmt(Math.hypot(preview.x - pts[pts.length - 1].x, preview.z - pts[pts.length - 1].z))}${typed ? ' ⌨' : ''}`, typed ? '#d70015' : SEL, 'pv')}
        </g>}
        {tool === 'draw' && !pts.length && cur && <circle cx={snapPt(cur).x} cy={snapPt(cur).z} r={4 * k} fill={SEL} style={{ pointerEvents: 'none' }} />}
        {drag.current?.k === 'rect' && (() => { const d = drag.current; const a = d.a, b = d.b; return <g style={{ pointerEvents: 'none' }}>
          <rect x={Math.min(a.x, b.x)} y={Math.min(a.z, b.z)} width={Math.abs(b.x - a.x)} height={Math.abs(b.z - a.z)} fill="rgba(10,132,255,.08)" stroke={SEL} strokeWidth={2 * k} />
          {dim({ x: Math.min(a.x, b.x), z: Math.min(a.z, b.z) }, { x: Math.max(a.x, b.x), z: Math.min(a.z, b.z) }, -16 * k, fmt(Math.abs(b.x - a.x)), SEL, 'rw')}
          {dim({ x: Math.max(a.x, b.x), z: Math.min(a.z, b.z) }, { x: Math.max(a.x, b.x), z: Math.max(a.z, b.z) }, -16 * k, fmt(Math.abs(b.z - a.z)), SEL, 'rl')}</g>; })()}
        {tool === 'calibrate' && cal.length > 0 && <g style={{ pointerEvents: 'none' }}>
          {cal.map((q, i) => <circle key={i} cx={q.x} cy={q.z} r={5 * k} fill="#d70015" />)}
          {cal.length === 2 && <line x1={cal[0].x} y1={cal[0].z} x2={cal[1].x} y2={cal[1].z} stroke="#d70015" strokeWidth={2 * k} />}
          {cal.length === 1 && cur && <line x1={cal[0].x} y1={cal[0].z} x2={cur.x} y2={cur.z} stroke="#d70015" strokeWidth={1.5 * k} strokeDasharray={`${4 * k} ${3 * k}`} />}
        </g>}
      </svg>

      {/* barre d'outils */}
      <div className="ptools">
        {TOOLS.map((x) => <button key={x.t} className={'btn sm' + (tool === x.t ? ' on' : '')} title={x.tip} data-testid={'plan-tool-' + x.t} onClick={() => { setTool(x.t); setPts([]); setTyped(''); setCal([]); setMsg(null); }}><Icon n={x.icon} />{x.label}</button>)}
        {others.length > 0 && <button className={'btn sm' + (tool === 'place' ? ' on' : '')} data-testid="plan-tool-place" title="Déplacer cette pièce par rapport aux autres pièces du niveau (aimantée pour les accoler)" onClick={() => { setTool('place'); setMsg(null); fit(room, size, true); }}><Icon n="house" />Placer</button>}
        <span className="sep" />
        <label className="btn sm" title="Importer un croquis, une photo de plan ou un PDF comme fond, puis l'étalonner"><Icon n="upload" />Fond de plan<input hidden type="file" accept="image/*,application/pdf,.pdf" data-testid="plan-underlay-input" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void importUnderlay(f); }} /></label>
        {ul && <>
          <button className={'btn sm' + (tool === 'calibrate' ? ' on' : '')} data-testid="plan-tool-calibrate" onClick={() => { setTool('calibrate'); setCal([]); }} title="Cliquer 2 points de distance connue"><Icon n="ruler" />Étalonner</button>
          <button className={'btn sm' + (tool === 'underlay' ? ' on' : '')} onClick={() => setTool('underlay')} title="Déplacer le fond de plan"><Icon n="arrow" />Caler</button>
          <input type="range" min={0.1} max={1} step={0.05} value={ul.opacity} title="Opacité du fond" style={{ width: 70 }} onChange={(e) => updateRoom('Opacité du fond', (r) => { r.underlay!.opacity = +e.target.value; }, { coalesce: 'ulop' })} />
          <button className="btn sm ghost danger" title="Retirer le fond de plan" onClick={() => updateRoom('Retrait du fond de plan', (r) => { delete r.underlay; })}><Icon n="x" /></button>
        </>}
      </div>

      {/* aide contextuelle */}
      <div className="pinfo">
        {tool === 'draw' && <div data-testid="plan-draw-hint"><b>Dessin du contour</b> — clique chaque angle (aimant {ANG}° et pas de {step || 'libre'} cm, <span className="kbd">Alt</span> = libre). Tape une longueur puis <span className="kbd">Entrée</span> pour une cote exacte. Ferme en cliquant le 1er point ou <span className="kbd">Entrée</span>. <span className="kbd">⌫</span> annule le dernier point.{typed && <div className="mono" style={{ color: '#d70015', fontWeight: 700, marginTop: 4 }} data-testid="plan-typed">Longueur : {typed} cm</div>}{pts.length >= 3 && <div style={{ marginTop: 6 }}><button className="btn sm primary" data-testid="plan-close" onClick={() => finishDraw(pts)}>Fermer le contour ({pts.length} murs)</button></div>}</div>}
        {tool === 'place' && <div><b>Placer la pièce</b> — glisse pour la positionner. Elle s'aimante aux autres pièces du niveau (mur commun de {t} cm) ou s'aligne sur leurs bords. Clique une pièce grisée pour l'éditer.</div>}
        {tool === 'rect' && <div>Glisse d'un angle à l'angle opposé. Tu ajusteras ensuite chaque cote exacte.</div>}
        {tool === 'calibrate' && <div><b>Étalonnage</b> — {cal.length < 2 ? `clique le point ${cal.length + 1} sur 2 (les extrémités d'une cote connue)` : <span className="row" style={{ gap: 6, marginTop: 4 }}>Distance réelle <input autoFocus data-testid="plan-cal-len" style={{ width: 80 }} value={calLen} onChange={(e) => setCalLen(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && applyCalibration()} /> cm <button className="btn sm primary" data-testid="plan-cal-apply" onClick={applyCalibration}>Appliquer</button></span>}</div>}
        {ul && !ul.calibrated && tool !== 'calibrate' && <div className="warnline">Fond de plan non étalonné : son échelle est approximative, n'en déduis aucune cote.</div>}
        {msg && <div className="warnline" data-testid="plan-msg">{msg}</div>}
      </div>

      {/* propriétés de la sélection */}
      {(selWall || selVertex || selOp) && <div className="pprops card" data-testid="plan-props" onPointerDown={(e) => e.stopPropagation()}>
        {selWall && <>
          <div className="row"><b className="grow">{selWall.label}</b>
            <button className={'badge ' + (room.measuredWalls?.[selWall.id] ? 'ok' : 'est')} style={{ border: 0, cursor: 'pointer' }} data-testid="plan-wall-measured" onClick={() => updateRoom('Cote mesurée', (r) => { r.measuredWalls = { ...(r.measuredWalls ?? {}), [selWall.id]: !r.measuredWalls?.[selWall.id] }; })}>{room.measuredWalls?.[selWall.id] ? 'mesuré' : 'estimé'}</button>
            <button className="btn icon sm ghost" onClick={() => setSel(null)}><Icon n="x" /></button></div>
          <Num label="Longueur (cm)" testid="plan-wall-len" value={Math.round(selWall.len * 10) / 10} min={10} max={5000} onChange={(v) => roomOp('Longueur du mur', (r) => setWallLength(r, selWall.id, v), { coalesce: 'wl' + selWall.id })} />
          <Num label="Angle au début (°)" testid="plan-wall-angle" unit="°" value={Math.round(interiorAngle(room.outline, selWall.index) * 10) / 10} min={15} max={345} onChange={(v) => roomOp('Angle du mur', (r) => setWallAngle(r, selWall.id, v), { coalesce: 'wa' + selWall.id })} />
          <div className="muted small">Modifier la longueur étire la pièce dans le sens du mur. Glisse le mur pour le décaler parallèlement.</div>
          <div className="row" style={{ flexWrap: 'wrap' }}>
            <button className="btn sm" data-testid="plan-split" onClick={() => roomOp('Coupe du mur', (r) => splitWall(r, selWall.id))}>Couper en 2</button>
            {(['door', 'window'] as OpeningKind[]).map((kd) => <button key={kd} className="btn sm" onClick={() => addOpening(kd, at(selWall, selWall.len / 2))}><Icon n="plus" />{OPENING_LABEL[kd]}</button>)}
          </div>
        </>}
        {selVertex && <>
          <div className="row"><b className="grow">Angle de la pièce</b><button className="btn icon sm ghost" onClick={() => setSel(null)}><Icon n="x" /></button></div>
          <div className="grid2"><Num label="X" value={selVertex.x} onChange={(v) => roomOp('Position d’un angle', (r) => { moveVertex(r, selVertex.id, v, selVertex.z); normalize(r); }, { coalesce: 'vx' })} /><Num label="Z" value={selVertex.z} onChange={(v) => roomOp('Position d’un angle', (r) => { moveVertex(r, selVertex.id, selVertex.x, v); normalize(r); }, { coalesce: 'vz' })} /></div>
          <button className="btn sm danger" data-testid="plan-del-vertex" disabled={n <= 3} onClick={() => { roomOp('Suppression d’un angle', (r) => { deleteVertex(r, selVertex.id); }); setSel(null); }}><Icon n="trash" />Supprimer cet angle</button>
        </>}
        {selOp && (() => { const w = walls.find((x) => x.id === selOp.wall); const so = (label: string, fn: (o: Opening) => void, c: string) => updateRoom(label, (r) => { const o = r.openings.find((x) => x.id === selOp.id); if (o) fn(o as any); }, { coalesce: c + selOp.id });
          return <>
            <div className="row"><b className="grow">{OPENING_LABEL[selOp.kind]} · {w?.label}</b>
              <button className={'badge ' + (selOp.measured ? 'ok' : 'est')} style={{ border: 0, cursor: 'pointer' }} onClick={() => so('Cote mesurée', (o) => { o.measured = !o.measured; }, 'm')}>{selOp.measured ? 'mesuré' : 'estimé'}</button>
              <button className="btn icon sm ghost" onClick={() => setSel(null)}><Icon n="x" /></button></div>
            <div className="grid2">
              <Num label="Depuis l'angle" testid="plan-op-u" value={selOp.u} min={0} max={(w?.len ?? 1000) - selOp.w} onChange={(v) => so('Position ouverture', (o) => { o.u = v; }, 'u')} />
              <Num label="Largeur" testid="plan-op-w" value={selOp.w} min={1} max={w?.len ?? 1000} onChange={(v) => so('Largeur ouverture', (o) => { o.w = v; }, 'w')} />
              <Num label="Allège / bas" value={selOp.v} min={0} onChange={(v) => so('Hauteur ouverture', (o) => { o.v = v; }, 'v')} />
              <Num label="Hauteur" value={selOp.h} min={1} max={room.height} onChange={(v) => so('Hauteur ouverture', (o) => { o.h = v; }, 'h')} />
            </div>
            <button className="btn sm danger" onClick={() => { updateRoom('Suppression ouverture', (r) => { r.openings = r.openings.filter((x) => x.id !== selOp.id); }); setSel(null); }}><Icon n="trash" />Supprimer</button>
          </>; })()}
      </div>}

      {/* surface, zoom, échelle */}
      <div className="pstats" data-testid="plan-stats">
        <span><b className="mono">{(area(room.outline) / 10000).toFixed(2)}</b> m²</span><span>périm. <b className="mono">{(perimeter(room.outline) / 100).toFixed(2)}</b> m</span><span>{n} murs</span>
        <span className="scalebar"><i style={{ width: 100 / k }} />1 m</span>
      </div>
      <div className="pzoom">
        <button className="btn icon sm" onClick={() => zoom(1 / 1.25)} title="Zoom +" data-testid="plan-zoom-in"><Icon n="plus" /></button>
        <button className="btn icon sm" onClick={() => zoom(1.25)} title="Zoom −"><span style={{ fontWeight: 800, fontSize: 16, lineHeight: 1 }}>−</span></button>
        <button className="btn sm" onClick={() => fit(room, size, tool === 'place')} title="Recadrer sur la pièce" data-testid="plan-fit">Ajuster</button>
      </div>
    </div>
  );
}
