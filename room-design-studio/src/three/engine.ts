import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { Item, Room, WallId } from '../model/types';
import { buildRoom, disposeGroup, type BuiltRoom } from './buildRoom';
import { bbox, centroid, distToOutline, halfExtent, isRectangular, itemRect, outerSize, pointInPolygon, corners, roomWalls, wallLength, type Wall } from '../model/geometry';
import type { ViewMode } from '../store/store';

const m = (c: number) => c / 100;
export type Lighting = 'jour' | 'soir' | 'nuit';
export interface DragPatch { x?: number; z?: number; mount?: { wall: WallId; u: number; v: number } }
export interface EngineCallbacks {
  onSelect?: (id: string | null) => void;
  onDragStart?: () => void;
  onDrag?: (id: string, patch: DragPatch) => void;
  onDragEnd?: (id: string) => void;
  onWalkState?: (s: { locked: boolean; touring: boolean; vr: boolean }) => void;
}
interface Walk { pos: THREE.Vector2; yaw: number; pitch: number; keys: Set<string>; joy: { x: number; y: number }; last: number; look: { x: number; y: number } | null; tour: null | { pts: { x: number; z: number; yaw: number }[]; t0: number; seg: number } }

export class Engine {
  renderer: THREE.WebGLRenderer; scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(45, 1, 0.05, 200);
  controls: OrbitControls; built: BuiltRoom | null = null; room: Room | null = null;
  selId: string | null = null; helper: THREE.BoxHelper | null = null; view: ViewMode = 'orbit';
  snap = 1; cb: EngineCallbacks; interactive: boolean; lighting: Lighting = 'jour';
  private amb = new THREE.AmbientLight('#ffffff', 0.45); private hemi = new THREE.HemisphereLight('#fff7ea', '#cfc6b6', 0.8);
  private sun = new THREE.DirectionalLight('#fff3df', 2.2); private lamp = new THREE.PointLight('#ffd9a8', 0, 9, 1.4); private ground: THREE.Mesh;
  private dirty = true; private ro: ResizeObserver; private tween: null | { t0: number; dur: number; p0: THREE.Vector3; p1: THREE.Vector3; t0v: THREE.Vector3; t1v: THREE.Vector3; f0: number; f1: number } = null;
  private drag: null | { id: string; offU: number; offV: number; offX: number; offZ: number; moved: boolean } = null;
  private downPos: { x: number; y: number } | null = null; private pickedOnDown = false;
  private raycaster = new THREE.Raycaster(); private lastRoomKey = ''; private walk: Walk | null = null; private rig = new THREE.Group();

  constructor(public el: HTMLElement, cb: EngineCallbacks = {}, interactive = true) {
    this.cb = cb; this.interactive = interactive;
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.0;
    this.renderer.domElement.style.display = 'block'; this.renderer.domElement.dataset.testid = interactive ? 'viewport-canvas' : 'viewport-canvas-ro';
    el.appendChild(this.renderer.domElement);
    const pm = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose();
    (this.scene as any).environmentIntensity = 0.3;
    this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.bias = -0.0005; this.sun.shadow.normalBias = 0.03;
    this.lamp.castShadow = true; this.lamp.shadow.mapSize.set(1024, 1024); this.lamp.shadow.bias = -0.002;
    this.scene.add(this.amb, this.hemi, this.sun, this.sun.target, this.rig, this.lamp);
    this.ground = new THREE.Mesh(new THREE.CircleGeometry(60, 48), new THREE.MeshStandardMaterial({ color: '#b7b29f', roughness: 1 }));
    this.ground.rotation.x = -Math.PI / 2; this.ground.position.y = -0.03; this.ground.receiveShadow = true; this.ground.visible = false; this.scene.add(this.ground);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true; this.controls.dampingFactor = 0.12; this.controls.maxPolarAngle = Math.PI * 0.499 + 0.07;
    this.controls.addEventListener('change', () => this.invalidate());
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(el); this.resize();
    const cv = this.renderer.domElement;
    if (interactive) {
      cv.addEventListener('pointerdown', this.onDown); cv.addEventListener('pointermove', this.onMove);
      cv.addEventListener('pointerup', this.onUp); cv.addEventListener('pointercancel', this.onUp);
      window.addEventListener('keydown', this.onKey); window.addEventListener('keyup', this.onKey);
      document.addEventListener('mousemove', this.onLockMove); document.addEventListener('pointerlockchange', this.onLockChange);
    }
    this.setLighting('jour');
    this.renderer.setAnimationLoop(() => this.frame());
  }
  invalidate = () => { this.dirty = true; };
  resize() {
    const w = this.el.clientWidth || 1, h = this.el.clientHeight || 1;
    this.renderer.setSize(w, h, false); this.renderer.domElement.style.width = '100%'; this.renderer.domElement.style.height = '100%';
    const prev = this.camera.aspect; this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.invalidate();
    // changement de disposition (plan / 3D / partagé) : recadre la vue si les proportions changent nettement
    if (this.room && w > 16 && h > 16 && this.view !== 'walk' && this.view !== 'human' && Math.abs(Math.log(prev / (w / h))) > 0.25) this.setView(this.view, false);
  }

  // ── contenu ──────────────────────────────────────────────────────────────
  setRoom(room: Room, selId: string | null) {
    const b = bbox(room.outline), key = `${room.id}:${b.maxX}x${b.maxZ}x${room.height}`;
    if (this.built) { this.scene.remove(this.built.group); disposeGroup(this.built.group); }
    this.room = room; this.built = buildRoom(room, { onTexture: this.invalidate });
    this.scene.add(this.built.group);
    this.placeSun();
    this.built.ceiling.visible = this.view === 'walk' || this.view === 'human';
    if (this.lastRoomKey !== key) { this.lastRoomKey = key; if (this.view !== 'walk') this.setView(this.view, false); }
    this.setSelection(selId);
  }
  /** Soleil placé derrière la première fenêtre : la lumière entre réellement par l'ouverture (ombres des murs). */
  private placeSun() {
    const r = this.room; if (!r) return;
    const b = bbox(r.outline), W = m(b.maxX), L = m(b.maxZ), H = m(r.height), c = new THREE.Vector3(W / 2, 0, L / 2);
    const win = r.openings.find((o) => o.kind === 'window'), walls = roomWalls(r);
    const w = win && walls.find((x) => x.id === win.wall);
    const low = this.lighting === 'soir';
    if (w && win) {
      const u = win.u + win.w / 2, wc = new THREE.Vector3(m(w.p0[0] + w.d[0] * u), 0, m(w.p0[1] + w.d[1] * u));
      const out = new THREE.Vector3(-w.n[0], 0, -w.n[1]), side = new THREE.Vector3(w.d[0], 0, w.d[1]);
      this.sun.position.copy(wc).add(out.multiplyScalar(low ? 9 : 5)).add(side.multiplyScalar(1.5)).setY(low ? H * 0.9 : H * 2.4 + 2);
      this.sun.target.position.copy(wc).add(new THREE.Vector3(w.n[0], 0, w.n[1]).multiplyScalar(1.5));
    } else { this.sun.position.set(W * 0.8, H * 2.2 + 2, L * 0.1 - 2); this.sun.target.position.copy(c); }
    const cc = centroid(r.outline); this.lamp.position.set(m(cc.x), H - 0.25, m(cc.z));
    const R = Math.max(W, L) + 3, sc = this.sun.shadow.camera; sc.left = -R; sc.right = R; sc.top = R; sc.bottom = -R; sc.near = 0.1; sc.far = 40; sc.updateProjectionMatrix();
  }
  setLighting(l: Lighting) {
    this.lighting = l;
    const P = {
      jour: { sun: 2.4, sunC: '#fff3df', amb: 0.4, hemi: 0.75, exp: 1.0, sky: '#cfe2ef', lamp: 0 },
      soir: { sun: 1.6, sunC: '#ffad6b', amb: 0.22, hemi: 0.35, exp: 1.05, sky: '#e7b48b', lamp: 2.5 },
      nuit: { sun: 0, sunC: '#ffffff', amb: 0.06, hemi: 0.08, exp: 1.15, sky: '#151b29', lamp: 6 },
    }[l];
    this.sun.intensity = P.sun; this.sun.color.set(P.sunC); this.amb.intensity = P.amb; this.hemi.intensity = P.hemi; this.renderer.toneMappingExposure = P.exp; this.lamp.intensity = P.lamp; this.lamp.visible = P.lamp > 0; // plafonnier générique (pas un objet du projet)
    (this as any).sky = P.sky; this.applyBackground(); this.placeSun(); this.invalidate();
  }
  private dark = false;
  setDark(d: boolean) { if (this.dark === d) return; this.dark = d; this.applyBackground(); this.invalidate(); }
  private applyBackground() {
    const walkLike = this.view === 'walk' || this.view === 'human';
    this.scene.background = new THREE.Color(walkLike ? (this as any).sky ?? '#cfe2ef' : (this.dark ? '#1a1917' : '#e9e4da'));
    this.ground.visible = walkLike;
    if (this.built) this.built.ceiling.visible = walkLike;
  }
  setSelection(id: string | null) {
    this.selId = id;
    if (this.helper) { this.scene.remove(this.helper); this.helper.dispose(); this.helper = null; }
    const g = id && this.built?.itemGroups.get(id);
    if (g && this.interactive && this.view !== 'walk') { this.helper = new THREE.BoxHelper(g, 0x0a84ff); this.scene.add(this.helper); }
    this.invalidate();
  }

  // ── caméra ───────────────────────────────────────────────────────────────
  setView(v: ViewMode, animate = true) {
    const r = this.room; if (!r) return;
    if (this.view === 'walk' && v !== 'walk') this.exitWalk();
    this.view = v; this.applyBackground();
    if (v === 'walk') { this.enterWalk(); return; }
    const b = bbox(r.outline), W = m(b.maxX), L = m(b.maxZ), H = m(r.height), c = new THREE.Vector3(W / 2, H * 0.4, L / 2);
    const human = v === 'human';
    this.controls.enabled = true; this.controls.enableZoom = !human; this.controls.enablePan = !human; this.controls.rotateSpeed = human ? -0.45 : 1;
    this.controls.minDistance = human ? 0.001 : 0.3; this.controls.maxDistance = 40;
    let pos = new THREE.Vector3(), tgt = c.clone(), fov = 45; const up = new THREE.Vector3(0, 1, 0);
    const half = Math.tan(THREE.MathUtils.degToRad(fov / 2)), asp = this.camera.aspect;
    if (v === 'orbit') { const k = Math.max(W, L) * Math.max(1, 1.3 / asp); pos.set(c.x + k * 0.95, H + k * 0.85, c.z + k * 1.15); }
    else if (v === 'top') { const d = Math.max(L / 2 / half, W / 2 / (half * asp)) * 1.12 + H * 0.6; pos.set(c.x, d, c.z + 0.001); tgt.set(c.x, 0, c.z); up.set(0, 0, -1); }
    else if (v === 'human') {
      const s = this.startSpot(); fov = 70; pos.set(m(s.x), 1.6, m(s.z));
      tgt = pos.clone().add(new THREE.Vector3(-Math.sin(s.yaw), -0.1, -Math.cos(s.yaw)).multiplyScalar(0.01)); this.controls.maxPolarAngle = Math.PI;
    } else {
      const id = v.slice(5), w = roomWalls(r).find((x) => x.id === id) ?? roomWalls(r)[0], len = m(w.len);
      fov = 60; const h2 = Math.tan(THREE.MathUtils.degToRad(30));
      let d = Math.max((H / 2) / h2, len / 2 / (h2 * asp)) * 1.1;
      const depth = Math.max(...r.outline.map((p) => (p.x - w.p0[0]) * w.n[0] + (p.z - w.p0[1]) * w.n[1])) / 100;
      d = Math.min(d, Math.max(0.5, depth * 0.97));
      const wc = new THREE.Vector3(m(w.p0[0] + w.d[0] * w.len / 2), H / 2, m(w.p0[1] + w.d[1] * w.len / 2));
      tgt = wc; pos = wc.clone().add(new THREE.Vector3(w.n[0], 0, w.n[1]).multiplyScalar(d));
    }
    if (v !== 'human') this.controls.maxPolarAngle = Math.PI * 0.499 + 0.07;
    this.camera.up.copy(up);
    if (!animate) { this.camera.position.copy(pos); this.camera.fov = fov; this.camera.updateProjectionMatrix(); this.controls.target.copy(tgt); this.controls.update(); this.invalidate(); return; }
    this.tween = { t0: performance.now(), dur: 420, p0: this.camera.position.clone(), p1: pos, t0v: this.controls.target.clone(), t1v: tgt, f0: this.camera.fov, f1: fov };
    this.invalidate();
  }

  // ── immersion (première personne) ────────────────────────────────────────
  get eye() { return Math.min(1.62, m(this.room?.height ?? 250) - 0.2); }
  /** Point de départ : 70 cm à l'intérieur de la porte, face à la pièce ; sinon centre de la pièce. */
  startSpot() {
    const r = this.room!, walls = roomWalls(r), door = r.openings.find((o) => o.kind === 'door');
    const w = door && walls.find((x) => x.id === door.wall);
    if (w && door) {
      const u = door.u + door.w / 2, x = w.p0[0] + w.d[0] * u + w.n[0] * 70, z = w.p0[1] + w.d[1] * u + w.n[1] * 70;
      if (this.canStand(x, z)) return { x, z, yaw: Math.atan2(-w.n[0], -w.n[1]) };
    }
    const c = centroid(r.outline); return { x: c.x, z: c.z, yaw: Math.atan2(-walls[0].n[0], -walls[0].n[1]) };
  }
  /** Peut-on se tenir debout ici ? (dans la pièce, à 22 cm des murs, hors des meubles hauts) — cm */
  canStand(x: number, z: number) {
    const r = this.room!; if (!pointInPolygon(x, z, r.outline) || distToOutline(r, x, z) < 22) return false;
    for (const it of r.items) {
      if (it.mount || it.hidden || it.type === 'rug' || it.h < 25 || it.y > 150) continue;
      const rc = itemRect(r, it), g = { ...rc, hw: rc.hw + 15, hd: rc.hd + 15 };
      if (pointInPolygon(x, z, corners(g).map(([a, b]) => ({ x: a, z: b })))) return false;
    }
    return true;
  }
  private enterWalk() {
    const s = this.startSpot();
    this.walk = { pos: new THREE.Vector2(s.x, s.z), yaw: s.yaw, pitch: -0.05, keys: new Set(), joy: { x: 0, y: 0 }, last: performance.now(), look: null, tour: null };
    this.controls.enabled = false; this.camera.up.set(0, 1, 0); this.camera.fov = 72; this.camera.updateProjectionMatrix();
    this.setSelection(null); this.applyWalkCamera(); this.emitWalk();
  }
  private exitWalk() {
    if (document.pointerLockElement === this.renderer.domElement) document.exitPointerLock();
    this.walk = null; this.controls.enabled = true; this.emitWalk();
  }
  private emitWalk() { this.cb.onWalkState?.({ locked: document.pointerLockElement === this.renderer.domElement, touring: !!this.walk?.tour, vr: this.renderer.xr.isPresenting }); }
  private applyWalkCamera() {
    const w = this.walk!; this.camera.position.set(m(w.pos.x), this.eye, m(w.pos.y));
    this.camera.rotation.set(w.pitch, w.yaw, 0, 'YXZ');
    if (this.renderer.xr.isPresenting) this.rig.position.set(m(w.pos.x), 0, m(w.pos.y));
  }
  setJoystick(x: number, y: number) { if (this.walk) { this.walk.joy = { x, y }; if (x || y) this.stopTour(); } }
  lookBy(dx: number, dy: number) { if (!this.walk) return; this.walk.yaw -= dx * 0.004; this.walk.pitch = THREE.MathUtils.clamp(this.walk.pitch - dy * 0.004, -1.35, 1.35); this.invalidate(); }
  startTour() {
    if (!this.walk || !this.room) return;
    const r = this.room, c = centroid(r.outline), walls = roomWalls(r), pts: { x: number; z: number; yaw: number }[] = [];
    const start = this.startSpot(); pts.push({ x: this.walk.pos.x, z: this.walk.pos.y, yaw: this.walk.yaw });
    const look = (x: number, z: number, tx: number, tz: number) => Math.atan2(-(tx - x), -(tz - z));
    for (const w of walls) {
      const mx = w.p0[0] + w.d[0] * w.len / 2, mz = w.p0[1] + w.d[1] * w.len / 2;
      let px = c.x + (mx - c.x) * 0.3, pz = c.z + (mz - c.z) * 0.3;
      // recule face au mur : point de vue à l'opposé du mur
      px = c.x - (mx - c.x) * 0.35; pz = c.z - (mz - c.z) * 0.35;
      if (!this.canStand(px, pz)) { px = c.x; pz = c.z; }
      if (!this.canStand(px, pz)) continue;
      pts.push({ x: px, z: pz, yaw: look(px, pz, mx, mz) });
    }
    pts.push({ x: start.x, z: start.z, yaw: start.yaw });
    this.walk.tour = { pts, t0: performance.now(), seg: 3800 }; this.emitWalk();
  }
  stopTour() { if (this.walk?.tour) { this.walk.tour = null; this.emitWalk(); } }
  private stepWalk() {
    const w = this.walk!, now = performance.now(), dt = Math.min(0.15, (now - w.last) / 1000); w.last = now;
    if (w.tour) {
      const T = w.tour, k = (now - T.t0) / T.seg, i = Math.floor(k);
      if (i >= T.pts.length - 1) { w.tour = null; this.emitWalk(); }
      else {
        const a = T.pts[i], b = T.pts[i + 1], f = k - i, s = f * f * (3 - 2 * f);
        w.pos.set(a.x + (b.x - a.x) * s, a.z + (b.z - a.z) * s);
        let dy = b.yaw - a.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); w.yaw = a.yaw + dy * s; w.pitch += (-0.06 - w.pitch) * 0.05;
      }
    } else {
      const K = w.keys, fw = (K.has('z') || K.has('w') || K.has('arrowup') ? 1 : 0) - (K.has('s') || K.has('arrowdown') ? 1 : 0) + -w.joy.y;
      const st = (K.has('d') || K.has('arrowright') ? 1 : 0) - (K.has('q') || K.has('a') || K.has('arrowleft') ? 1 : 0) + w.joy.x;
      if (fw || st) {
        const sp = (K.has('shift') ? 260 : 130) * dt, sin = Math.sin(w.yaw), cos = Math.cos(w.yaw);
        const DX = (-sin * fw + cos * st) * sp, DZ = (-cos * fw - sin * st) * sp, n = Math.max(1, Math.ceil(Math.hypot(DX, DZ) / 6));
        for (let i = 0; i < n; i++) { // sous-pas de 6 cm max : vitesse réelle même à faible fréquence d'image, sans traverser d'obstacle
          const dx = DX / n, dz = DZ / n, free = !this.canStand(w.pos.x, w.pos.y); // si on démarre coincé, on peut sortir
          if (free || this.canStand(w.pos.x + dx, w.pos.y + dz)) w.pos.set(w.pos.x + dx, w.pos.y + dz);
          else if (this.canStand(w.pos.x + dx, w.pos.y)) w.pos.x += dx;
          else if (this.canStand(w.pos.x, w.pos.y + dz)) w.pos.y += dz;
        }
      }
    }
    this.applyWalkCamera();
  }
  private onKey = (e: KeyboardEvent) => {
    if (!this.walk) return; const t = e.target as HTMLElement; if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return;
    const k = e.key.toLowerCase();
    if (['z', 'q', 's', 'd', 'w', 'a', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'].includes(k)) {
      e.preventDefault(); if (e.type === 'keydown') { this.walk.keys.add(k); this.stopTour(); } else this.walk.keys.delete(k);
    }
  };
  private onLockMove = (e: MouseEvent) => { if (this.walk && document.pointerLockElement === this.renderer.domElement) { this.lookBy(e.movementX * 0.55, e.movementY * 0.55); this.stopTour(); } };
  private onLockChange = () => this.emitWalk();

  // ── VR (WebXR) ───────────────────────────────────────────────────────────
  static async vrSupported() { try { return !!(navigator as any).xr && (await (navigator as any).xr.isSessionSupported('immersive-vr')); } catch { return false; } }
  async enterVR() {
    const xr = (navigator as any).xr; if (!xr) return;
    if (this.view !== 'walk') this.setView('walk');
    const session = await xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor'] });
    this.renderer.xr.enabled = true; this.renderer.xr.setReferenceSpaceType('local-floor');
    this.rig.add(this.camera); this.camera.position.set(0, 0, 0); this.camera.rotation.set(0, 0, 0);
    await this.renderer.xr.setSession(session); this.applyWalkCamera(); this.emitWalk();
    session.addEventListener('end', () => { this.rig.remove(this.camera); this.renderer.xr.enabled = false; if (this.walk) this.applyWalkCamera(); this.emitWalk(); this.resize(); });
  }

  private frame() {
    if (this.walk) { this.stepWalk(); this.dirty = true; }
    else {
      if (this.tween) {
        const t = Math.min(1, (performance.now() - this.tween.t0) / this.tween.dur), k = t * t * (3 - 2 * t), tw = this.tween;
        this.camera.position.lerpVectors(tw.p0, tw.p1, k); this.controls.target.lerpVectors(tw.t0v, tw.t1v, k);
        this.camera.fov = tw.f0 + (tw.f1 - tw.f0) * k; this.camera.updateProjectionMatrix();
        if (t >= 1) this.tween = null; this.dirty = true;
      }
      if (this.controls.enabled && this.controls.update()) this.dirty = true;
    }
    if (this.renderer.xr.isPresenting) this.dirty = true;
    if (!this.dirty) return;
    this.dirty = false;
    this.updateWallVisibility();
    if (this.helper && this.selId) this.helper.update();
    this.renderer.render(this.scene, this.camera);
  }
  /** Les murs situés entre la caméra et la pièce deviennent quasi transparents (vue en coupe). */
  private updateWallVisibility() {
    if (!this.built || !this.room) return;
    const cam = this.camera.position, inside = this.view === 'walk';
    for (const w of this.built.wallInfo) {
      const mesh = this.built.walls[w.id]; if (!mesh) continue;
      const dot = (cam.x - m(w.p0[0])) * w.n[0] + (cam.z - m(w.p0[1])) * w.n[1];
      const mt = mesh.material as THREE.MeshStandardMaterial, out = !inside && dot < -0.02;
      if (mt.transparent !== out) { mt.transparent = out; mt.opacity = out ? 0.07 : 1; mt.depthWrite = !out; mt.needsUpdate = true; }
      mesh.parent!.children.forEach((c) => { if (c !== mesh) c.visible = !out; });
    }
  }

  // ── picking / drag (mode édition) ────────────────────────────────────────
  private ndc(e: { clientX: number; clientY: number }) {
    const r = this.renderer.domElement.getBoundingClientRect();
    return new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  }
  private pick(e: PointerEvent): string | null {
    if (!this.built) return null;
    this.raycaster.setFromCamera(this.ndc(e), this.camera);
    const hits = this.raycaster.intersectObjects([...this.built.itemGroups.values()], true);
    for (const h of hits) { let o: THREE.Object3D | null = h.object; while (o && !o.userData.itemId) o = o.parent; if (o) return o.userData.itemId as string; }
    return null;
  }
  /** Point de dépôt (glisser-déposer depuis la bibliothèque) : sol et mur visés sous le pointeur. */
  dropTarget(clientX: number, clientY: number) {
    const e = { clientX, clientY } as PointerEvent;
    return { floor: this.floorHit(e), wall: this.wallHit(e) };
  }
  private floorHit(e: PointerEvent): { x: number; z: number } | null {
    this.raycaster.setFromCamera(this.ndc(e), this.camera);
    const p = new THREE.Vector3(); const ok = this.raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), p);
    return ok ? { x: p.x * 100, z: p.z * 100 } : null;
  }
  private wallHit(e: PointerEvent): { wall: WallId; u: number; v: number } | null {
    if (!this.room) return null;
    this.raycaster.setFromCamera(this.ndc(e), this.camera);
    const ray = this.raycaster.ray; let best: { wall: WallId; u: number; v: number; t: number } | null = null;
    for (const w of roomWalls(this.room)) {
      const n = new THREE.Vector3(w.n[0], 0, w.n[1]), o = new THREE.Vector3(m(w.p0[0]), 0, m(w.p0[1]));
      const denom = ray.direction.dot(n); if (denom >= -1e-6) continue;
      const t = o.clone().sub(ray.origin).dot(n) / denom; if (t <= 0) continue;
      const p = ray.origin.clone().add(ray.direction.clone().multiplyScalar(t));
      const u = ((p.x - o.x) * w.d[0] + (p.z - o.z) * w.d[1]) * 100, v = p.y * 100;
      if (u < -30 || u > w.len + 30 || v < -30 || v > this.room.height + 30) continue;
      if (!best || t < best.t) best = { wall: w.id, u, v, t };
    }
    return best;
  }
  private snapV = (x: number) => (this.snap > 0 ? Math.round(x / this.snap) * this.snap : x);

  private onDown = (e: PointerEvent) => {
    if (this.walk) {
      this.stopTour();
      if (e.pointerType === 'mouse' && this.renderer.domElement.requestPointerLock && !this.renderer.xr.isPresenting) { try { (this.renderer.domElement.requestPointerLock() as any)?.catch?.(() => { /* */ }); } catch { /* */ } }
      this.walk.look = { x: e.clientX, y: e.clientY }; return;
    }
    if (e.button !== 0) return;
    this.downPos = { x: e.clientX, y: e.clientY };
    const id = this.pick(e); this.pickedOnDown = !!id;
    if (!id || !this.room) { this.controls.enabled = true; return; }
    this.cb.onSelect?.(id);
    const it = this.room.items.find((i) => i.id === id)!;
    if (it.locked) { this.controls.enabled = false; return; }
    this.controls.enabled = false; this.renderer.domElement.setPointerCapture(e.pointerId);
    if (it.mount) {
      const h = this.wallHit(e);
      this.drag = { id, moved: false, offU: h && h.wall === it.mount.wall ? h.u - it.mount.u : 0, offV: h && h.wall === it.mount.wall ? h.v - it.mount.v : 0, offX: 0, offZ: 0 };
    } else {
      const h = this.floorHit(e);
      this.drag = { id, moved: false, offU: 0, offV: 0, offX: h ? h.x - it.x : 0, offZ: h ? h.z - it.z : 0 };
    }
  };
  private onMove = (e: PointerEvent) => {
    if (this.walk) {
      if (this.walk.look && document.pointerLockElement !== this.renderer.domElement) { this.lookBy(e.clientX - this.walk.look.x, e.clientY - this.walk.look.y); this.walk.look = { x: e.clientX, y: e.clientY }; }
      return;
    }
    if (!this.drag || !this.room) return;
    const it = this.room.items.find((i) => i.id === this.drag!.id); if (!it) return;
    if (this.downPos && !this.drag.moved && Math.hypot(e.clientX - this.downPos.x, e.clientY - this.downPos.y) < 4) return;
    if (!this.drag.moved) { this.drag.moved = true; this.cb.onDragStart?.(); }
    if (it.mount) {
      const h = this.wallHit(e); if (!h) return;
      const o = outerSize(it), len = wallLength(this.room, h.wall);
      const u = Math.min(Math.max(this.snapV(h.u - (h.wall === it.mount.wall ? this.drag.offU : 0)), o.w / 2), len - o.w / 2);
      const v = Math.min(Math.max(this.snapV(h.v - (h.wall === it.mount.wall ? this.drag.offV : 0)), o.h / 2), this.room.height - o.h / 2);
      this.cb.onDrag?.(it.id, { mount: { wall: h.wall, u, v } });
    } else {
      const h = this.floorHit(e); if (!h) return;
      const b = bbox(this.room.outline), ext = halfExtent(it.w / 2, it.d / 2, (it.rotY * Math.PI) / 180);
      let x = this.snapV(h.x - this.drag.offX), z = this.snapV(h.z - this.drag.offZ);
      x = Math.min(Math.max(x, b.minX + ext.ex), b.maxX - ext.ex); z = Math.min(Math.max(z, b.minZ + ext.ez), b.maxZ - ext.ez);
      if (isRectangular(this.room)) {
        const mag = 6;
        if (x - ext.ex < mag) x = ext.ex; if (b.maxX - (x + ext.ex) < mag) x = b.maxX - ext.ex;
        if (z - ext.ez < mag) z = ext.ez; if (b.maxZ - (z + ext.ez) < mag) z = b.maxZ - ext.ez;
      }
      this.cb.onDrag?.(it.id, { x, z });
    }
  };
  private onUp = (e: PointerEvent) => {
    if (this.walk) { this.walk.look = null; return; }
    const wasDrag = this.drag?.moved, id = this.drag?.id;
    if (this.drag && id && wasDrag) this.cb.onDragEnd?.(id);
    this.drag = null; this.controls.enabled = true;
    try { this.renderer.domElement.releasePointerCapture(e.pointerId); } catch { /* */ }
    if (this.downPos && !this.pickedOnDown && Math.hypot(e.clientX - this.downPos.x, e.clientY - this.downPos.y) < 4) this.cb.onSelect?.(null);
    this.downPos = null;
  };

  // ── sorties ──────────────────────────────────────────────────────────────
  async capture(width = 1600, type: 'image/png' | 'image/jpeg' = 'image/png'): Promise<Blob> {
    const el = this.renderer.domElement, w0 = el.width, h0 = el.height, pr = this.renderer.getPixelRatio();
    const h = w0 < 16 || h0 < 16 ? Math.round(width * 9 / 16) : Math.round((width * h0) / w0); // vue 3D masquée (mode plan) : 16:9
    if (this.helper) this.helper.visible = false;
    this.renderer.setPixelRatio(1); this.renderer.setSize(width, h, false);
    this.camera.aspect = width / h; this.camera.updateProjectionMatrix();
    this.updateWallVisibility(); this.renderer.render(this.scene, this.camera);
    const blob = await new Promise<Blob>((res) => el.toBlob((b) => res(b!), type, 0.92));
    this.renderer.setPixelRatio(pr); this.renderer.setSize(w0 / pr, h0 / pr, false);
    this.resize(); if (this.helper) this.helper.visible = true;
    return blob;
  }
  exportGroup(): THREE.Group | null { return this.built?.group ?? null; }
  itemGroup(id: string): THREE.Group | undefined { return this.built?.itemGroups.get(id); }
  walkState() { return this.walk ? { x: this.walk.pos.x, z: this.walk.pos.y, yaw: this.walk.yaw, touring: !!this.walk.tour } : null; }
  dispose() {
    this.renderer.setAnimationLoop(null); this.ro.disconnect(); this.controls.dispose();
    window.removeEventListener('keydown', this.onKey); window.removeEventListener('keyup', this.onKey);
    document.removeEventListener('mousemove', this.onLockMove); document.removeEventListener('pointerlockchange', this.onLockChange);
    if (this.built) disposeGroup(this.built.group);
    this.renderer.dispose(); this.renderer.domElement.remove();
  }
}
export type { Item, Wall };
