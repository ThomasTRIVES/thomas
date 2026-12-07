// « Du croquis à la réalité » : met en scène le VRAI modèle 3D de la pièce (buildRoom), image par image, de façon déterministe.
// Étapes : croquis → plan 2D animé → construction 3D → ameublement → final cinématique. Aucune image n'est générée par une IA.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { Room } from '../model/types';
import { buildRoom, disposeGroup, type BuiltRoom } from '../three/buildRoom';
import { bbox, centroid, distToOutline, itemRect, corners, pointInPolygon, roomWalls, type Wall } from '../model/geometry';

export type StageId = 'sketch' | 'plan' | 'build' | 'furnish' | 'final';
export type VideoFormat = '16:9' | '9:16' | '1:1';
export interface VideoOptions {
  duration: 15 | 30 | 60 | 90; format: VideoFormat; music: boolean; titles: boolean; dims: boolean;
  camera: 'cine' | 'tech'; stages: StageId[]; title: string;
}
export const STAGES: { id: StageId; label: string; w: number }[] = [
  { id: 'sketch', label: 'Le croquis', w: 0.12 }, { id: 'plan', label: 'Le plan coté', w: 0.16 }, { id: 'build', label: 'La construction', w: 0.22 },
  { id: 'furnish', label: 'L’aménagement', w: 0.22 }, { id: 'final', label: 'La visite', w: 0.28 },
];
export const FORMAT_SIZE: Record<VideoFormat, [number, number]> = { '16:9': [1280, 720], '9:16': [720, 1280], '1:1': [1080, 1080] };
export const defaultVideoOptions = (title: string): VideoOptions => ({ duration: 30, format: '16:9', music: true, titles: true, dims: true, camera: 'cine', stages: STAGES.map((s) => s.id), title });

const m = (c: number) => c / 100;
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const ease = (x: number) => { x = clamp01(x); return x * x * (3 - 2 * x); };
const easeOut = (x: number) => 1 - Math.pow(1 - clamp01(x), 3);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

interface Seg { id: StageId; label: string; t0: number; t1: number }

export class Director {
  readonly W: number; readonly H: number; readonly total: number;
  readonly out: HTMLCanvasElement; private ctx: CanvasRenderingContext2D;
  private renderer: THREE.WebGLRenderer; private scene = new THREE.Scene(); private cam: THREE.PerspectiveCamera;
  private built: BuiltRoom; private sun = new THREE.DirectionalLight('#fff3df', 2.3); private lamp = new THREE.PointLight('#ffd9a8', 0, 9, 1.4);
  private segs: Seg[]; private walls: Wall[]; private floor: THREE.Object3D | null;
  private itemOrder: string[]; private ul: HTMLImageElement | null = null;
  private B: { W: number; L: number; H: number; c: THREE.Vector3 };
  private jitter: number[];
  /** Résolue quand les photos de maillots (textures) sont chargées : la vidéo n'a pas d'images incomplètes. */
  ready: Promise<void>; private onTex: () => void = () => {};

  constructor(private room: Room, private o: VideoOptions, underlay?: HTMLImageElement | null) {
    [this.W, this.H] = FORMAT_SIZE[o.format];
    this.total = o.duration;
    this.out = document.createElement('canvas'); this.out.width = this.W; this.out.height = this.H;
    this.ctx = this.out.getContext('2d')!;
    const gl = document.createElement('canvas');
    this.renderer = new THREE.WebGLRenderer({ canvas: gl, antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(1); this.renderer.setSize(this.W, this.H, false);
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    const pm = new THREE.PMREMGenerator(this.renderer); this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose();
    (this.scene as any).environmentIntensity = 0.3;
    this.cam = new THREE.PerspectiveCamera(45, this.W / this.H, 0.05, 200);
    this.scene.add(new THREE.AmbientLight('#ffffff', 0.4), new THREE.HemisphereLight('#fff7ea', '#cfc6b6', 0.75), this.sun, this.sun.target, this.lamp);
    this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.bias = -0.0005; this.sun.shadow.normalBias = 0.03;
    let loaded = 0; const need = room.items.filter((i) => !i.hidden && i.jersey?.photo).length;
    this.ready = new Promise<void>((res) => { if (!need) res(); const to = setTimeout(res, 4000); this.onTex = () => { if (++loaded >= need) { clearTimeout(to); res(); } }; });
    this.built = buildRoom(room, { onTexture: () => this.onTex() }); this.scene.add(this.built.group);
    this.floor = this.built.group.getObjectByName('Sol') ?? null;
    this.walls = roomWalls(room);
    const b = bbox(room.outline); this.B = { W: m(b.maxX), L: m(b.maxZ), H: m(room.height), c: new THREE.Vector3(m(b.maxX) / 2, 0, m(b.maxZ) / 2) };
    // ordre d'apparition : gros meubles au sol d'abord, puis objets muraux (cadres de maillots en dernier, mis en valeur)
    const vis = room.items.filter((i) => !i.hidden);
    this.itemOrder = [...vis.filter((i) => !i.mount).sort((a, b2) => b2.w * b2.d - a.w * a.d), ...vis.filter((i) => i.mount && !i.jersey), ...vis.filter((i) => i.jersey)].map((i) => i.id);
    this.ul = underlay ?? null;
    let s = 7; this.jitter = Array.from({ length: 400 }, () => { s = (s * 9301 + 49297) % 233280; return s / 233280 - 0.5; });
    this.placeSun();
    // segments de la timeline
    const st = STAGES.filter((x) => o.stages.includes(x.id)), sum = st.reduce((a, x) => a + x.w, 0) || 1;
    let t = 0; this.segs = st.map((x) => { const d = (x.w / sum) * this.total; const sg = { id: x.id, label: x.label, t0: t, t1: t + d }; t += d; return sg; });
  }
  get stages() { return this.segs; }
  dispose() { disposeGroup(this.built.group); this.renderer.dispose(); this.renderer.forceContextLoss(); }

  private placeSun() {
    const r = this.room, win = r.openings.find((x) => x.kind === 'window'), w = win && this.walls.find((x) => x.id === win.wall);
    const { W, L, H, c } = this.B;
    if (w && win) {
      const u = win.u + win.w / 2, wc = new THREE.Vector3(m(w.p0[0] + w.d[0] * u), 0, m(w.p0[1] + w.d[1] * u));
      this.sun.position.copy(wc).add(new THREE.Vector3(-w.n[0], 0, -w.n[1]).multiplyScalar(5)).add(new THREE.Vector3(w.d[0], 0, w.d[1]).multiplyScalar(1.5)).setY(H * 2.4 + 2);
      this.sun.target.position.copy(wc).add(new THREE.Vector3(w.n[0], 0, w.n[1]).multiplyScalar(1.5));
    } else { this.sun.position.set(W * 0.8, H * 2.2 + 2, L * 0.1 - 2); this.sun.target.position.copy(c); }
    const R = Math.max(W, L) + 3, sc = this.sun.shadow.camera; sc.left = -R; sc.right = R; sc.top = R; sc.bottom = -R; sc.far = 40; sc.updateProjectionMatrix();
    const cc = centroid(r.outline); this.lamp.position.set(m(cc.x), H - 0.25, m(cc.z));
  }
  private seg(id: StageId) { return this.segs.find((s) => s.id === id); }
  /** Avancement 0..1 dans une étape (0 avant, 1 après ; une étape absente compte comme terminée). */
  private prog(id: StageId, t: number) { const s = this.seg(id); if (!s) return 1; return clamp01((t - s.t0) / (s.t1 - s.t0)); }
  current(t: number) { return this.segs.find((s) => t >= s.t0 && t < s.t1) ?? this.segs[this.segs.length - 1]; }

  // ── caméras ──────────────────────────────────────────────────────────────
  private topView() {
    const { W, L, c } = this.B, half = Math.tan(THREE.MathUtils.degToRad(22.5)), asp = this.W / this.H;
    const d = Math.max(L / 2 / half, W / 2 / (half * asp)) * 1.35;
    return { pos: new THREE.Vector3(c.x, d, c.z + 0.001), tgt: new THREE.Vector3(c.x, 0, c.z), up: new THREE.Vector3(0, 0, -1), fov: 45 };
  }
  private orbitView(a: number, k = 1) {
    const { W, L, H, c } = this.B, R = Math.max(W, L) * 1.25 * k * Math.max(1, 1.25 / (this.W / this.H));
    return { pos: new THREE.Vector3(c.x + Math.sin(a) * R, H + R * 0.62, c.z + Math.cos(a) * R), tgt: new THREE.Vector3(c.x, H * 0.3, c.z), up: new THREE.Vector3(0, 1, 0), fov: 45 };
  }
  private eyeSpot() {
    const r = this.room, door = r.openings.find((x) => x.kind === 'door'), w = door && this.walls.find((x) => x.id === door.wall);
    const ok = (x: number, z: number) => pointInPolygon(x, z, r.outline) && distToOutline(r, x, z) > 25 && !r.items.some((it) => !it.mount && it.h > 25 && it.type !== 'rug' && pointInPolygon(x, z, corners(itemRect(r, it)).map(([a, b]) => ({ x: a, z: b }))));
    if (w && door) { const u = door.u + door.w / 2; for (const d of [70, 50, 100]) { const x = w.p0[0] + w.d[0] * u + w.n[0] * d, z = w.p0[1] + w.d[1] * u + w.n[1] * d; if (ok(x, z)) return { x, z, yaw: Math.atan2(-w.n[0], -w.n[1]) }; } }
    const cc = centroid(r.outline), w0 = this.walls[0]; return { x: cc.x, z: cc.z, yaw: Math.atan2(-w0.n[0], -w0.n[1]) };
  }
  private camera(t: number) {
    const sk = this.seg('sketch'), pl = this.seg('plan'), bu = this.seg('build'), fu = this.seg('furnish'), fi = this.seg('final');
    const top = this.topView(), a0 = -0.6;
    let v = top; let inside = false;
    const lerpV = (A: typeof top, Bv: typeof top, k: number) => ({ pos: A.pos.clone().lerp(Bv.pos, k), tgt: A.tgt.clone().lerp(Bv.tgt, k), up: A.up.clone().lerp(Bv.up, k).normalize(), fov: lerp(A.fov, Bv.fov, k) });
    const inPlan = (sk && t < sk.t1) || (pl && t < pl.t1);
    if (inPlan) v = top;
    else if (bu && t < bu.t1) { const k = this.prog('build', t); v = lerpV(top, this.orbitView(a0), ease(k / 0.35)); if (k > 0.35) v = this.orbitView(a0 + (k - 0.35) * 0.5); }
    else if (fu && t < fu.t1) { const k = this.prog('furnish', t); v = this.orbitView(a0 + (bu ? 0.325 : 0) + k * 0.9, 0.95); }
    else if (fi) {
      const k = this.prog('final', t), aStart = a0 + (bu ? 0.325 : 0) + (fu ? 0.9 : 0);
      if (this.o.camera === 'tech') {
        // vues techniques : dessus coté, puis chaque mur de face
        const n = this.walls.length + 1, i = Math.min(n - 1, Math.floor(k * n));
        if (i === 0) v = top; else {
          const w = this.walls[i - 1], { H } = this.B, len = m(w.len), h2 = Math.tan(THREE.MathUtils.degToRad(30)), asp = this.W / this.H;
          let d = Math.max((H / 2) / h2, len / 2 / (h2 * asp)) * 1.12;
          const depth = Math.max(...this.room.outline.map((p) => (p.x - w.p0[0]) * w.n[0] + (p.z - w.p0[1]) * w.n[1])) / 100; d = Math.min(d, Math.max(0.6, depth * 0.95));
          const wc = new THREE.Vector3(m(w.p0[0] + w.d[0] * w.len / 2), H / 2, m(w.p0[1] + w.d[1] * w.len / 2));
          v = { pos: wc.clone().add(new THREE.Vector3(w.n[0], 0, w.n[1]).multiplyScalar(d)), tgt: wc, up: new THREE.Vector3(0, 1, 0), fov: 60 }; inside = true;
        }
      } else {
        // cinématique : fin d'orbite → entrée à hauteur d'homme → regard circulaire
        const e = this.eyeSpot(), eye = Math.min(1.62, this.B.H - 0.2), P = new THREE.Vector3(m(e.x), eye, m(e.z));
        const look = (yaw: number) => P.clone().add(new THREE.Vector3(-Math.sin(yaw), -0.14, -Math.cos(yaw)));
        const cc0 = centroid(this.room.outline), y0 = Math.atan2(-(cc0.x - e.x), -(cc0.z - e.z));
        if (k < 0.3) v = this.orbitView(aStart + k * 1.2, lerp(0.95, 0.8, k / 0.3));
        else if (k < 0.5) { const q = ease((k - 0.3) / 0.2), A = this.orbitView(aStart + 0.36, 0.8); v = { pos: A.pos.clone().lerp(P, q), tgt: A.tgt.clone().lerp(look(y0), q), up: new THREE.Vector3(0, 1, 0), fov: lerp(45, 70, q) }; inside = q > 0.85; }
        else {
          // regard : d'abord vers le centre de la pièce, puis panoramique lent jusqu'au mur des maillots (ou à la fenêtre)
          const cc = centroid(this.room.outline), yawTo = (x: number, z: number) => Math.atan2(-(x - e.x), -(z - e.z));
          const jw = this.room.items.find((i) => i.jersey && i.mount)?.mount?.wall ?? this.room.openings.find((x) => x.kind === 'window')?.wall;
          const w = this.walls.find((x) => x.id === jw), yA = yawTo(cc.x, cc.z), yB = w ? yawTo(w.p0[0] + w.d[0] * w.len / 2, w.p0[1] + w.d[1] * w.len / 2) : yA + 1;
          let dy = yB - yA; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
          const q = ease((k - 0.5) / 0.45), yaw = yA - 0.35 * Math.sin(q * Math.PI) + dy * q;
          v = { pos: P, tgt: look(yaw), up: new THREE.Vector3(0, 1, 0), fov: 70 }; inside = true;
        }
      }
    }
    this.cam.position.copy(v.pos); this.cam.up.copy(v.up); this.cam.lookAt(v.tgt); this.cam.fov = v.fov; this.cam.updateProjectionMatrix();
    return { inside, plan: !!inPlan };
  }

  // ── état de la scène à l'instant t ───────────────────────────────────────
  private stageScene(t: number, inside: boolean) {
    const kb = this.prog('build', t), kf = this.prog('furnish', t), started = !this.seg('build') || t >= this.seg('build')!.t0;
    if (this.floor) { this.floor.visible = started; const mt = (this.floor as THREE.Mesh).material as THREE.MeshStandardMaterial; mt.transparent = kb < 0.2; mt.opacity = ease(kb / 0.2); }
    const cam = this.cam.position, n = this.walls.length, cut = new Set<string>();
    this.walls.forEach((w, i) => {
      const mesh = this.built.walls[w.id]; if (!mesh) return; const g = mesh.parent!;
      const k = ease((kb - 0.15 - (i / n) * 0.45) / 0.35); g.scale.y = Math.max(0.0001, k); g.visible = started && k > 0.001;
      const dot = (cam.x - m(w.p0[0])) * w.n[0] + (cam.z - m(w.p0[1])) * w.n[1];
      if (!inside && dot < -0.02) { g.visible = false; cut.add(w.id); } // mur entre la caméra et la pièce : vue en coupe
    });
    this.built.ceiling.visible = inside;
    const N = this.itemOrder.length;
    this.itemOrder.forEach((id, i) => {
      const g = this.built.itemGroups.get(id); if (!g) return;
      if (g.userData.base === undefined) g.userData.base = g.position.clone();
      const k = easeOut((kf * (N + 2) - i) / 2.2), it = this.room.items.find((x) => x.id === id)!, base = g.userData.base as THREE.Vector3;
      g.visible = k > 0.001 && !(it.mount && cut.has(it.mount.wall));
      if (it.mount) { const w = this.walls.find((x) => x.id === it.mount!.wall); const off = (1 - k) * 0.5; g.position.set(base.x + (w ? w.n[0] : 0) * off, base.y, base.z + (w ? w.n[1] : 0) * off); }
      else g.position.set(base.x, base.y + (1 - k) * 1.1, base.z);
      g.scale.setScalar(0.85 + 0.15 * k);
    });
    this.scene.background = new THREE.Color(inside ? '#cfe2ef' : '#ebe6dc');
  }

  // ── 2D : croquis, plan coté, titres ──────────────────────────────────────
  private proj(x: number, z: number, y = 0) { const v = new THREE.Vector3(m(x), m(y), m(z)).project(this.cam); return [(v.x + 1) / 2 * this.W, (1 - v.y) / 2 * this.H] as [number, number]; }
  private draw2D(t: number) {
    const c = this.ctx, s = this.W / 1280, sk = this.seg('sketch'), pl = this.seg('plan'), bu = this.seg('build');
    const kS = this.prog('sketch', t), kP = this.prog('plan', t), kB = this.prog('build', t);
    const inSketch = sk && t < sk.t1, planVisible = (pl && t >= pl.t0 && (!bu || t < bu.t0 + (bu.t1 - bu.t0) * 0.35)) || (!pl && sk && t >= sk.t1 && bu && kB < 0.35);
    const pts = this.room.outline.map((p) => this.proj(p.x, p.z));
    // papier du croquis
    if (inSketch || (pl && t < pl.t0 + (pl.t1 - pl.t0) * 0.4)) {
      const fade = inSketch ? 1 : 1 - ease(this.prog('plan', t) / 0.4);
      c.save(); c.globalAlpha = fade; c.fillStyle = '#f6f1e6'; c.fillRect(0, 0, this.W, this.H);
      if (this.ul) { const u = this.room.underlay!; const [x0, y0] = this.proj(u.x, u.z), [x1, y1] = this.proj(u.x + u.widthPx * u.cmPerPx, u.z + u.heightPx * u.cmPerPx); c.globalAlpha = fade * 0.9; c.drawImage(this.ul, x0, y0, x1 - x0, y1 - y0); }
      else {
        // trait de crayon tracé progressivement, légèrement tremblé (rendu « à la main »)
        c.strokeStyle = '#4a4238'; c.lineWidth = 2.4 * s; c.lineCap = 'round';
        const per = pts.length, k = inSketch ? ease(kS / 0.75) : 1;
        for (let pass = 0; pass < 2; pass++) for (let i = 0; i < per; i++) {
          const f = clamp01(k * per - i); if (f <= 0) continue; const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % per], J = this.jitter, q = (i * 7 + pass * 3) % 390;
          c.beginPath(); c.moveTo(ax + J[q] * 6 * s, ay + J[q + 1] * 6 * s);
          const steps = 8; for (let j = 1; j <= steps * f; j++) { const tt = j / steps; c.lineTo(lerp(ax, bx, tt) + J[q + j + 2] * 4 * s, lerp(ay, by, tt) + J[q + j + 3] * 4 * s); }
          c.stroke();
        }
        if (this.o.dims && k >= 1) { c.font = `italic ${22 * s}px "Segoe Print","Bradley Hand","Comic Sans MS",cursive`; c.fillStyle = '#4a4238'; c.textAlign = 'center';
          this.walls.forEach((w) => { const [mx, my] = this.proj(w.p0[0] + w.d[0] * w.len / 2 - w.n[0] * 40, w.p0[1] + w.d[1] * w.len / 2 - w.n[1] * 40); c.fillText(`${Math.round(w.len)}`, mx, my); }); }
      }
      c.restore();
    }
    // plan coté vectoriel
    if (planVisible) {
      const fadeOut = bu && t >= bu.t0 ? 1 - ease(kB / 0.35) : 1, k = pl ? ease(kP / 0.5) : 1;
      c.save(); c.globalAlpha = fadeOut;
      if (bu && t >= bu.t0) { /* au-dessus de la 3D qui monte */ } else { c.fillStyle = `rgba(246,241,230,${pl && t < pl.t0 + (pl.t1 - pl.t0) * 0.4 ? 0 : 1})`; c.fillRect(0, 0, this.W, this.H); }
      c.strokeStyle = '#1c1c1e'; c.lineWidth = 7 * s; c.lineJoin = 'miter';
      c.beginPath(); const per = pts.length; let drawn = 0;
      for (let i = 0; i < per; i++) { const f = clamp01(k * per - i); if (f <= 0) break; const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % per]; if (i === 0) c.moveTo(ax, ay); c.lineTo(lerp(ax, bx, f), lerp(ay, by, f)); drawn++; }
      if (drawn) c.stroke();
      // ouvertures
      const kO = pl ? ease((kP - 0.45) / 0.2) : 1;
      if (kO > 0) { c.globalAlpha = fadeOut * kO; for (const o of this.room.openings) { const w = this.walls.find((x) => x.id === o.wall); if (!w || (o.kind !== 'door' && o.kind !== 'window')) continue;
        const [ax, ay] = this.proj(w.p0[0] + w.d[0] * o.u, w.p0[1] + w.d[1] * o.u), [bx, by] = this.proj(w.p0[0] + w.d[0] * (o.u + o.w), w.p0[1] + w.d[1] * (o.u + o.w));
        c.strokeStyle = '#f6f1e6'; c.lineWidth = 9 * s; c.beginPath(); c.moveTo(ax, ay); c.lineTo(bx, by); c.stroke();
        c.strokeStyle = o.kind === 'window' ? '#3a6ea5' : '#8a5a2b'; c.lineWidth = 2.5 * s; c.beginPath(); c.moveTo(ax, ay); c.lineTo(bx, by); c.stroke();
        if (o.kind === 'door') { const [lx, ly] = this.proj(w.p0[0] + w.d[0] * o.u + w.n[0] * o.w, w.p0[1] + w.d[1] * o.u + w.n[1] * o.w); c.setLineDash([5 * s, 4 * s]); c.beginPath(); c.moveTo(ax, ay); c.lineTo(lx, ly); c.stroke(); c.setLineDash([]); }
      } }
      // cotes
      const kD = pl ? ease((kP - 0.6) / 0.25) : 1;
      if (this.o.dims && kD > 0) { c.globalAlpha = fadeOut * kD; c.font = `600 ${20 * s}px Inter, system-ui, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
        for (const w of this.walls) { const off = 36; const A = this.proj(w.p0[0] - w.n[0] * off, w.p0[1] - w.n[1] * off), Bp = this.proj(w.p1[0] - w.n[0] * off, w.p1[1] - w.n[1] * off);
          const measured = !!this.room.measuredWalls?.[w.id]; c.strokeStyle = c.fillStyle = measured ? '#1c1c1e' : '#c46a00'; c.lineWidth = 1.5 * s;
          c.beginPath(); c.moveTo(A[0], A[1]); c.lineTo(Bp[0], Bp[1]); c.stroke();
          const mx = (A[0] + Bp[0]) / 2, my = (A[1] + Bp[1]) / 2, label = `${Math.round(w.len)} cm${measured ? '' : ' ≈'}`, tw = c.measureText(label).width + 12 * s;
          c.fillStyle = 'rgba(246,241,230,.95)'; c.fillRect(mx - tw / 2, my - 13 * s, tw, 26 * s); c.fillStyle = measured ? '#1c1c1e' : '#c46a00'; c.fillText(label, mx, my); } }
      c.restore();
    }
  }
  private titles(t: number) {
    if (!this.o.titles) return;
    const c = this.ctx, s = Math.min(this.W, this.H) / 720, sg = this.current(t), k = (t - sg.t0) / (sg.t1 - sg.t0), a = Math.min(ease(k / 0.12), 1 - ease((k - 0.82) / 0.18));
    c.save(); c.globalAlpha = a; c.font = `700 ${30 * s}px Inter, system-ui, sans-serif`; c.textBaseline = 'alphabetic';
    const label = sg.label, idx = this.segs.indexOf(sg) + 1, tw = c.measureText(label).width, x = 36 * s, y = this.H - 54 * s;
    c.fillStyle = 'rgba(28,28,30,.78)'; c.beginPath(); (c as any).roundRect?.(x - 14 * s, y - 38 * s, tw + 90 * s, 54 * s, 14 * s); c.fill();
    c.fillStyle = '#e8dfd0'; c.font = `600 ${16 * s}px Inter, system-ui, sans-serif`; c.fillText(`${idx}/${this.segs.length}`, x, y - 2 * s);
    c.fillStyle = '#fbfaf7'; c.font = `700 ${30 * s}px Inter, system-ui, sans-serif`; c.fillText(label, x + 52 * s, y);
    c.restore();
    // titre du projet au début et à la fin
    const first = this.segs[0], last = this.segs[this.segs.length - 1];
    const aT = t < first.t0 + 3 ? 1 - ease((t - first.t0 - 2) / 1) : t > last.t1 - 3 ? ease((t - (last.t1 - 3)) / 1) : 0;
    if (aT > 0) { c.save(); c.globalAlpha = aT; c.textAlign = 'center'; c.fillStyle = 'rgba(28,28,30,.72)'; c.fillRect(0, 34 * s, this.W, 74 * s);
      c.fillStyle = '#fbfaf7'; c.font = `800 ${32 * s}px Inter, system-ui, sans-serif`; c.fillText(this.o.title, this.W / 2, 82 * s); c.restore(); }
  }

  /** Rend l'image à l'instant t (secondes) dans `out`. Déterministe : la même valeur de t donne la même image. */
  render(t: number) {
    t = Math.max(0, Math.min(this.total - 1e-3, t));
    const { inside } = this.camera(t);
    this.stageScene(t, inside);
    this.renderer.render(this.scene, this.cam);
    this.ctx.clearRect(0, 0, this.W, this.H); this.ctx.drawImage(this.renderer.domElement, 0, 0);
    this.draw2D(t); this.titles(t);
  }
}
