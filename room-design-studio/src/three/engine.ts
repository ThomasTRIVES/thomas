import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { Item, Room, WallId } from '../model/types';
import { WALLS } from '../model/types';
import { buildRoom, disposeGroup, type BuiltRoom } from './buildRoom';
import { halfExtent, outerSize, placement, wallFrame, wallLength } from '../model/geometry';
import type { ViewMode } from '../store/store';

const m = (c: number) => c / 100;
export interface DragPatch { x?: number; z?: number; mount?: { wall: WallId; u: number; v: number } }
export interface EngineCallbacks {
  onSelect?: (id: string | null) => void;
  onDragStart?: () => void;
  onDrag?: (id: string, patch: DragPatch) => void;
  onDragEnd?: (id: string) => void;
}

export class Engine {
  renderer: THREE.WebGLRenderer; scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(45, 1, 0.05, 80);
  controls: OrbitControls; built: BuiltRoom | null = null; room: Room | null = null;
  selId: string | null = null; helper: THREE.BoxHelper | null = null; view: ViewMode = 'orbit';
  snap = 1; cb: EngineCallbacks; interactive: boolean;
  private dirty = true; private raf = 0; private ro: ResizeObserver; private tween: null | { t0: number; dur: number; p0: THREE.Vector3; p1: THREE.Vector3; t0v: THREE.Vector3; t1v: THREE.Vector3; f0: number; f1: number } = null;
  private drag: null | { id: string; offU: number; offV: number; offX: number; offZ: number; moved: boolean } = null;
  private downPos: { x: number; y: number } | null = null; private pickedOnDown = false;
  private raycaster = new THREE.Raycaster(); private lastRoomKey = '';

  constructor(public el: HTMLElement, cb: EngineCallbacks = {}, interactive = true) {
    this.cb = cb; this.interactive = interactive;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.05;
    this.renderer.domElement.style.display = 'block'; this.renderer.domElement.dataset.testid = 'viewport-canvas';
    el.appendChild(this.renderer.domElement);
    this.scene.background = new THREE.Color('#e9e4da');
    const amb = new THREE.AmbientLight('#ffffff', 0.55), hemi = new THREE.HemisphereLight('#fff7ea', '#cfc6b6', 0.9);
    const sun = new THREE.DirectionalLight('#fff3df', 1.3); sun.position.set(3, 6, 2); sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
    const sc = sun.shadow.camera; sc.left = -6; sc.right = 6; sc.top = 6; sc.bottom = -6; sc.near = 0.5; sc.far = 20;
    this.scene.add(amb, hemi, sun); (this as any).sun = sun;
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true; this.controls.dampingFactor = 0.12; this.controls.maxPolarAngle = Math.PI * 0.499 + 0.07;
    this.controls.addEventListener('change', () => this.invalidate());
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(el); this.resize();
    const cv = this.renderer.domElement;
    if (interactive) {
      cv.addEventListener('pointerdown', this.onDown); cv.addEventListener('pointermove', this.onMove);
      cv.addEventListener('pointerup', this.onUp); cv.addEventListener('pointercancel', this.onUp);
    }
    const loop = () => { this.raf = requestAnimationFrame(loop); this.frame(); };
    loop();
  }
  invalidate = () => { this.dirty = true; };
  resize() {
    const w = this.el.clientWidth || 1, h = this.el.clientHeight || 1;
    this.renderer.setSize(w, h, false); this.renderer.domElement.style.width = '100%'; this.renderer.domElement.style.height = '100%';
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.invalidate();
  }

  // ── contenu ──────────────────────────────────────────────────────────────
  setRoom(room: Room, selId: string | null) {
    const key = `${room.id}:${room.width}x${room.length}x${room.height}`;
    if (this.built) { this.scene.remove(this.built.group); disposeGroup(this.built.group); }
    this.room = room; this.built = buildRoom(room, { onTexture: this.invalidate });
    this.scene.add(this.built.group);
    const W = m(room.width), L = m(room.length);
    const sun = (this as any).sun as THREE.DirectionalLight; sun.position.set(W * 0.8, m(room.height) * 2.2, L * 0.2); sun.target.position.set(W / 2, 0, L / 2); this.scene.add(sun.target);
    if (this.lastRoomKey !== key) { this.lastRoomKey = key; this.setView(this.view, false); }
    this.setSelection(selId);
  }
  setSelection(id: string | null) {
    this.selId = id;
    if (this.helper) { this.scene.remove(this.helper); this.helper.dispose(); this.helper = null; }
    const g = id && this.built?.itemGroups.get(id);
    if (g && this.interactive) { this.helper = new THREE.BoxHelper(g, 0x0a84ff); this.scene.add(this.helper); }
    this.invalidate();
  }

  // ── caméra ───────────────────────────────────────────────────────────────
  setView(v: ViewMode, animate = true) {
    const r = this.room; if (!r) return;
    this.view = v;
    const W = m(r.width), L = m(r.length), H = m(r.height), c = new THREE.Vector3(W / 2, H * 0.4, L / 2);
    const human = v === 'human';
    this.controls.enableZoom = !human; this.controls.enablePan = !human; this.controls.rotateSpeed = human ? -0.45 : 1;
    this.controls.minDistance = human ? 0.001 : 0.3; this.controls.maxDistance = 40;
    let pos = new THREE.Vector3(), tgt = c.clone(), fov = 45, up = new THREE.Vector3(0, 1, 0);
    const half = Math.tan(THREE.MathUtils.degToRad(fov / 2)), asp = this.camera.aspect;
    if (v === 'orbit') { const k = Math.max(W, L); pos.set(c.x + k * 0.95, H + k * 0.85, c.z + k * 1.15); }
    else if (v === 'top') {
      const d = Math.max(L / 2 / half, W / 2 / (half * asp)) * 1.12 + H * 0.6;
      pos.set(c.x, d, c.z + 0.001); tgt.set(c.x, 0, c.z); up.set(0, 0, -1);
    } else if (v === 'human') {
      fov = 70; pos.set(c.x, 1.6, Math.min(L - 0.4, L * 0.82)); tgt.set(c.x, 1.45, 0); this.controls.maxPolarAngle = Math.PI;
      const dir = tgt.clone().sub(pos).normalize(); tgt = pos.clone().add(dir.multiplyScalar(0.01));
    } else {
      const id = v.slice(5) as WallId, f = wallFrame(r, id), len = m(wallLength(r, id));
      fov = 60; const h2 = Math.tan(THREE.MathUtils.degToRad(30));
      let d = Math.max((H / 2) / h2, len / 2 / (h2 * asp)) * 1.1;
      const depth = id === 'N' || id === 'S' ? L : W; d = Math.min(d, depth * 0.97);
      const wc = new THREE.Vector3(m(f.o[0] + f.d[0] * (len * 50)), H / 2, m(f.o[1] + f.d[1] * (len * 50)));
      tgt = wc; pos = wc.clone().add(new THREE.Vector3(f.n[0], 0, f.n[1]).multiplyScalar(d));
    }
    if (v !== 'human') this.controls.maxPolarAngle = Math.PI * 0.499 + 0.07;
    this.camera.up.copy(up);
    if (!animate) { this.camera.position.copy(pos); this.camera.fov = fov; this.camera.updateProjectionMatrix(); this.controls.target.copy(tgt); this.controls.update(); this.invalidate(); return; }
    this.tween = { t0: performance.now(), dur: 420, p0: this.camera.position.clone(), p1: pos, t0v: this.controls.target.clone(), t1v: tgt, f0: this.camera.fov, f1: fov };
    this.invalidate();
  }

  private frame() {
    if (this.tween) {
      const t = Math.min(1, (performance.now() - this.tween.t0) / this.tween.dur), k = t * t * (3 - 2 * t), tw = this.tween;
      this.camera.position.lerpVectors(tw.p0, tw.p1, k); this.controls.target.lerpVectors(tw.t0v, tw.t1v, k);
      this.camera.fov = tw.f0 + (tw.f1 - tw.f0) * k; this.camera.updateProjectionMatrix();
      if (t >= 1) this.tween = null; this.dirty = true;
    }
    if (this.controls.update()) this.dirty = true;
    if (!this.dirty) return;
    this.dirty = false;
    this.updateWallVisibility();
    if (this.helper && this.selId) this.helper.update();
    this.renderer.render(this.scene, this.camera);
  }
  /** Les murs situés entre la caméra et la pièce deviennent quasi transparents (vue en coupe). */
  private updateWallVisibility() {
    if (!this.built || !this.room) return;
    const cam = this.camera.position;
    for (const id of WALLS) {
      const f = wallFrame(this.room, id), mesh = this.built.walls[id];
      const dot = (cam.x - m(f.o[0])) * f.n[0] + (cam.z - m(f.o[1])) * f.n[1];
      const mt = mesh.material as THREE.MeshStandardMaterial, out = dot < -0.02;
      mt.transparent = out; mt.opacity = out ? 0.07 : 1; mt.depthWrite = !out; mt.needsUpdate = true;
      mesh.parent!.children.forEach((c) => { if (c !== mesh) c.visible = !out; });
    }
  }

  // ── picking / drag ───────────────────────────────────────────────────────
  private ndc(e: PointerEvent) {
    const r = this.renderer.domElement.getBoundingClientRect();
    return new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  }
  private pick(e: PointerEvent): string | null {
    if (!this.built) return null;
    this.raycaster.setFromCamera(this.ndc(e), this.camera);
    const objs = [...this.built.itemGroups.values()];
    const hits = this.raycaster.intersectObjects(objs, true);
    for (const h of hits) {
      let o: THREE.Object3D | null = h.object;
      while (o && !o.userData.itemId) o = o.parent;
      if (o) return o.userData.itemId as string;
    }
    return null;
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
    for (const id of WALLS) {
      const f = wallFrame(this.room, id), n = new THREE.Vector3(f.n[0], 0, f.n[1]), o = new THREE.Vector3(m(f.o[0]), 0, m(f.o[1]));
      const denom = ray.direction.dot(n); if (denom >= -1e-6) continue; // le rayon doit venir de l'intérieur
      const t = o.clone().sub(ray.origin).dot(n) / denom; if (t <= 0) continue;
      const p = ray.origin.clone().add(ray.direction.clone().multiplyScalar(t));
      const u = ((p.x - o.x) * f.d[0] + (p.z - o.z) * f.d[1]) * 100, v = p.y * 100, len = wallLength(this.room, id);
      if (u < -30 || u > len + 30 || v < -30 || v > this.room.height + 30) continue;
      if (!best || t < best.t) best = { wall: id, u, v, t };
    }
    return best;
  }
  private snapV = (x: number) => (this.snap > 0 ? Math.round(x / this.snap) * this.snap : x);

  private onDown = (e: PointerEvent) => {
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
      const ext = halfExtent(it.w / 2, it.d / 2, (it.rotY * Math.PI) / 180);
      let x = this.snapV(h.x - this.drag.offX), z = this.snapV(h.z - this.drag.offZ);
      x = Math.min(Math.max(x, ext.ex), this.room.width - ext.ex); z = Math.min(Math.max(z, ext.ez), this.room.length - ext.ez);
      const mag = 6; // aimantation aux murs
      if (x - ext.ex < mag) x = ext.ex; if (this.room.width - (x + ext.ex) < mag) x = this.room.width - ext.ex;
      if (z - ext.ez < mag) z = ext.ez; if (this.room.length - (z + ext.ez) < mag) z = this.room.length - ext.ez;
      this.cb.onDrag?.(it.id, { x, z });
    }
  };
  private onUp = (e: PointerEvent) => {
    const wasDrag = this.drag?.moved, id = this.drag?.id;
    if (this.drag && id) { if (wasDrag) this.cb.onDragEnd?.(id); }
    this.drag = null; this.controls.enabled = true;
    try { this.renderer.domElement.releasePointerCapture(e.pointerId); } catch { /* */ }
    if (this.downPos && !this.pickedOnDown && Math.hypot(e.clientX - this.downPos.x, e.clientY - this.downPos.y) < 4) this.cb.onSelect?.(null);
    this.downPos = null;
  };

  // ── sorties ──────────────────────────────────────────────────────────────
  async capture(width = 1600, type: 'image/png' | 'image/jpeg' = 'image/png'): Promise<Blob> {
    const el = this.renderer.domElement, w0 = el.width, h0 = el.height, pr = this.renderer.getPixelRatio();
    const h = Math.round((width * h0) / w0);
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
  dispose() {
    cancelAnimationFrame(this.raf); this.ro.disconnect(); this.controls.dispose();
    if (this.built) disposeGroup(this.built.group);
    this.renderer.dispose(); this.renderer.domElement.remove();
  }
}
export type { Item };
