// Formes 3D légères de la bibliothèque universelle (niveau « détaillé » simplifié).
// Chaque forme reste DANS la boîte w × h × d de la fiche (origine = centre bas, avant = +z) :
// ce sont des volumes proportionnels, pas des reproductions des produits.
import * as THREE from 'three';
import type { Item } from '../model/types';
import { M, box, cyl, ell, foliage } from './shapes';

const cm = (v: number) => v / 100;
const dims = (it: Item) => ({ w: cm(it.w), d: cm(it.d), h: cm(it.h) });
const fin = (it: Item, def: string) => it.finish ?? def;
const G = () => new THREE.Group();
const DARK = '#2b2b2d', STEEL = '#9aa0a6';
const glass = () => new THREE.MeshPhysicalMaterial({ color: '#dfeef2', transparent: true, opacity: 0.28, roughness: 0.05, metalness: 0, side: THREE.DoubleSide });
const emit = (it: Item, color = '#fff6e0') => M(color, 'mat', { emissive: it.light?.on ? '#ffe2b0' : '#000000', emissiveIntensity: 1 });
function glow(g: THREE.Group, it: Item, x: number, y: number, z: number, power = 5, dist = 6) {
  if (!it.light?.on) return;
  const p = new THREE.PointLight(new THREE.Color(it.light.color), power * it.light.level, dist, 1.6); p.position.set(x, y, z); g.add(p);
}
/** Pied cylindrique fin entre deux hauteurs. */
const leg = (x: number, y: number, z: number, h: number, m: THREE.Material, r = 0.015) => cyl(r, r, h, x, y, z, m, 12);
function legs4(g: THREE.Group, w: number, d: number, h: number, m: THREE.Material, inset = 0.04, r = 0.015) {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(leg(sx * (w / 2 - inset), 0, sz * (d / 2 - inset), h, m, r));
}
const roundTop = (r: number, h: number, y: number, m: THREE.Material, sz = 1) => { const c = cyl(r, r, h, 0, y, 0, m, 36); c.scale.z = sz; return c; };

/** Barre (section c × c) entre deux points — pieds inclinés, limons, piètements en X. */
function bar(a: THREE.Vector3, b: THREE.Vector3, c: number, m: THREE.Material) {
  const len = a.distanceTo(b), mesh = new THREE.Mesh(new THREE.BoxGeometry(c, len, c), m);
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()); mesh.castShadow = true; return mesh;
}
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

type Builder = (it: Item) => THREE.Group;
export const SHAPE_BUILDERS_2: Record<string, Builder> = {
  // ── Assises et salon ─────────────────────────────────────────────────────
  cornersofa(it) {
    const { w, d, h } = dims(it), g = G(), m = M(it.color, fin(it, 'tissu')), seat = Math.min(0.45, h * 0.55), back = Math.min(0.22, d * 0.2), arm = 0.16;
    const sd = Math.min(d, Math.max(0.8, d * 0.5)); // profondeur de la partie principale
    g.add(box(w, seat, sd, 0, 0, -d / 2 + sd / 2, m), box(w, h, back, 0, 0, -d / 2 + back / 2, m));
    const cw = Math.min(w * 0.45, sd + 0.1); // retour (méridienne) côté droit
    g.add(box(cw, seat, d - sd, w / 2 - cw / 2, 0, d / 2 - (d - sd) / 2, m));
    g.add(box(arm, Math.min(h, seat + 0.2), sd, -w / 2 + arm / 2, 0, -d / 2 + sd / 2, m));
    return g;
  },
  chaiselongue(it) {
    const { w, d, h } = dims(it), g = G(), m = M(it.color, fin(it, 'tissu')), seat = Math.min(0.42, h * 0.5);
    g.add(box(w, seat, d, 0, 0, 0, m), box(0.18, h, d, -w / 2 + 0.09, 0, 0, m), box(w * 0.5, h * 0.8, 0.15, -w / 4, 0, -d / 2 + 0.075, m));
    return g;
  },
  pouf(it) { const { w, d, h } = dims(it), g = G(); const c = cyl(w / 2, w / 2 * 0.95, h, 0, 0, 0, M(it.color, fin(it, 'tissu'))); c.scale.z = d / w; g.add(c); return g; },
  nesting(it) {
    const { w, d, h } = dims(it), g = G(), m = M(it.color, fin(it, 'bois')), k = M(DARK, 'metal');
    g.add(box(w * 0.62, 0.025, d * 0.75, -w * 0.19, h - 0.025, -d * 0.125, m)); legs4(g, w * 0.62, d * 0.75, h - 0.025, k, 0.02, 0.008);
    g.children.slice(1).forEach((c) => { c.position.x -= w * 0.19; c.position.z -= d * 0.125; });
    const s = G(); s.add(box(w * 0.55, 0.025, d * 0.6, 0, h * 0.78 - 0.025, 0, m)); legs4(s, w * 0.55, d * 0.6, h * 0.78 - 0.025, k, 0.02, 0.008);
    s.position.set(w * 0.22, 0, d * 0.2); g.add(s); return g;
  },
  sidetable(it) {
    const { w, d, h } = dims(it), g = G(), m = M(it.color, fin(it, 'bois'));
    g.add(roundTop(w / 2, 0.025, h - 0.025, m, d / w), cyl(0.02, 0.02, h - 0.025, 0, 0, 0, m), roundTop(Math.min(w, d) * 0.3, 0.015, 0, m));
    return g;
  },
  bench(it) {
    const { w, d, h } = dims(it), g = G(), m = M(it.color, fin(it, 'bois'));
    g.add(box(w, Math.min(0.05, h * 0.15), d, 0, h - Math.min(0.05, h * 0.15), 0, m));
    for (const s of [-1, 1]) g.add(box(0.04, h - 0.05, d * 0.9, s * (w / 2 - 0.06), 0, 0, m));
    return g;
  },
  stool(it) {
    const { w, d, h } = dims(it), g = G(), m = M(it.color, fin(it, 'bois'));
    g.add(roundTop(w / 2, 0.035, h - 0.035, m, d / w));
    for (let i = 0; i < 3; i++) { const a = (i * Math.PI * 2) / 3; g.add(leg(Math.sin(a) * w * 0.33, 0, Math.cos(a) * d * 0.33, h - 0.035, m, 0.014)); }
    return g;
  },
  barstool(it) {
    const { w, d, h } = dims(it), g = G(), m = M(it.color, fin(it, 'metal'));
    g.add(roundTop(w / 2, 0.05, h - 0.05, M(it.color, 'tissu'), d / w), cyl(0.025, 0.025, h - 0.05, 0, 0, 0, m), roundTop(w * 0.4, 0.015, 0, m, d / w));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(w * 0.3, 0.008, 8, 32), m); ring.rotation.x = Math.PI / 2; ring.position.y = h * 0.35; g.add(ring);
    return g;
  },
  officechair(it) {
    const { w, d, h } = dims(it), g = G(), m = M(it.color, fin(it, 'tissu')), k = M(DARK, 'metal'), seat = Math.min(0.5, h * 0.45);
    for (let i = 0; i < 5; i++) { const a = (i * Math.PI * 2) / 5; const b = box(0.03, 0.03, Math.min(w, d) * 0.45, 0, 0.03, 0, k); b.rotation.y = a; b.position.set(Math.sin(a) * Math.min(w, d) * 0.22, 0.03, Math.cos(a) * Math.min(w, d) * 0.22); g.add(b); }
    g.add(cyl(0.025, 0.025, seat - 0.1, 0, 0.06, 0, k), box(w * 0.75, 0.08, d * 0.75, 0, seat - 0.08, 0.02, m), box(w * 0.7, h - seat - 0.02, 0.06, 0, seat + 0.02, -d / 2 + 0.06, m));
    for (const s of [-1, 1]) g.add(box(0.05, 0.03, d * 0.45, s * (w / 2 - 0.05), seat + 0.18, 0, k));
    return g;
  },
  // ── Rangements ───────────────────────────────────────────────────────────
  vitrine(it) {
    const { w, d, h } = dims(it), g = G(), m = M(it.color, fin(it, 'bois'));
    g.add(box(w, 0.03, d, 0, 0, 0, m), box(w, 0.03, d, 0, h - 0.03, 0, m), box(w, h, 0.01, 0, 0, -d / 2 + 0.005, m));
    for (const s of [-1, 1]) g.add(box(0.03, h, d, s * (w / 2 - 0.015), 0, 0, m));
    const n = Math.max(2, Math.round(it.h / 45)); for (let i = 1; i < n; i++) g.add(box(w - 0.06, 0.008, d - 0.03, 0, (h * i) / n, 0, glass()));
    g.add(box(w - 0.06, h - 0.06, 0.005, 0, 0.03, d / 2 - 0.004, glass()));
    return g;
  },
  console(it) {
    const { w, d, h } = dims(it), g = G(), m = M(it.color, fin(it, 'bois'));
    g.add(box(w, 0.03, d, 0, h - 0.03, 0, m), box(w - 0.06, 0.02, d - 0.04, 0, h * 0.25, 0, m)); legs4(g, w, d, h - 0.03, M(DARK, 'metal'), 0.03, 0.012);
    return g;
  },
  sideboard(it) {
    const { w, d, h } = dims(it), g = G(), m = M(it.color, fin(it, 'bois')), lh = Math.min(0.15, h * 0.2);
    g.add(box(w, h - lh, d, 0, lh, 0, m)); legs4(g, w, d, lh, M(DARK, 'metal'), 0.06, 0.012);
    const n = Math.max(2, Math.round(it.w / 45)); for (let i = 1; i < n; i++) g.add(box(0.004, h - lh - 0.02, 0.004, -w / 2 + (w * i) / n, lh + 0.01, d / 2 + 0.001, M('#00000040')));
    return g;
  },
  trolley(it) {
    const { w, d, h } = dims(it), g = G(), m = M(it.color, fin(it, 'metal'));
    for (const y of [0.08, h * 0.5, h - 0.02]) g.add(box(w, 0.02, d, 0, y, 0, m));
    legs4(g, w, d, h, m, 0.015, 0.008); for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(cyl(0.03, 0.03, 0.06, sx * (w / 2 - 0.04), 0, sz * (d / 2 - 0.04), M(DARK)));
    return g;
  },
  clothesrack(it) {
    const { w, d, h } = dims(it), g = G(), m = M(it.color, fin(it, 'metal'));
    for (const s of [-1, 1]) g.add(box(0.025, h, 0.025, s * (w / 2 - 0.0125), 0, 0, m), box(0.025, 0.025, d, s * (w / 2 - 0.0125), 0, 0, m));
    g.add(box(w, 0.025, 0.025, 0, h - 0.025, 0, m), box(w, 0.02, d, 0, 0.12, 0, m));
    for (let i = 0; i < 6; i++) g.add(box(0.01, h * 0.45, d * 0.8, -w * 0.35 + (w * 0.7 * i) / 5, h * 0.48, 0, M(['#2f5fa3', '#efe7da', DARK, '#9caf88', '#c4572b', '#8a8a8a'][i], 'tissu')));
    return g;
  },
  wallcabinet(it) {
    const { w, d, h } = dims(it), g = G(), m = M(it.color, fin(it, 'laque'));
    g.add(box(w, h, d, 0, 0, 0, m)); const n = Math.max(1, Math.round(it.w / 45));
    for (let i = 1; i < n; i++) g.add(box(0.004, h - 0.02, 0.004, -w / 2 + (w * i) / n, 0.01, d / 2 + 0.001, M('#00000040')));
    return g;
  },
  kbase(it) {
    const { w, d, h } = dims(it), g = G(), m = M(it.color, fin(it, 'laque')), plinth = Math.min(0.1, h * 0.12), top = Math.min(0.04, h * 0.05);
    g.add(box(w - 0.01, plinth, d - 0.06, 0, 0, -0.03, M(DARK)), box(w, h - plinth - top, d - 0.02, 0, plinth, -0.01, m), box(w, top, d, 0, h - top, 0, M(it.color2 ?? '#c9a97c', 'bois')));
    const n = Math.max(1, Math.round(it.w / 60));
    for (let i = 0; i < n; i++) { const x = -w / 2 + (w * (i + 0.5)) / n; g.add(box(0.12, 0.012, 0.012, x, h - top - 0.06, d / 2 - 0.01, M(STEEL, 'metal'))); if (i) g.add(box(0.004, h - plinth - top - 0.01, 0.004, -w / 2 + (w * i) / n, plinth, d / 2 - 0.019, M('#00000040'))); }
    return g;
  },
  kwall(it) {
    const { w, d, h } = dims(it), g = G(), m = M(it.color, fin(it, 'laque'));
    g.add(box(w, h, d, 0, 0, 0, m)); const n = Math.max(1, Math.round(it.w / 60));
    for (let i = 0; i < n; i++) g.add(box(0.12, 0.012, 0.012, -w / 2 + (w * (i + 0.5)) / n, 0.05, d / 2 + 0.006, M(STEEL, 'metal')));
    return g;
  },
  kcolumn(it) {
    const { w, d, h } = dims(it), g = G(), m = M(it.color, fin(it, 'laque'));
    g.add(box(w, h - 0.1, d - 0.02, 0, 0.1, -0.01, m), box(w - 0.01, 0.1, d - 0.06, 0, 0, -0.03, M(DARK)));
    for (const y of [0.45, 0.8]) g.add(box(w - 0.02, 0.004, 0.004, 0, h * y, d / 2 - 0.019, M('#00000040')));
    g.add(box(0.012, 0.25, 0.012, w / 2 - 0.05, h * 0.55, d / 2 - 0.01, M(STEEL, 'metal')));
    return g;
  },
  workbench(it) {
    const { w, d, h } = dims(it), g = G(), m = M(it.color, fin(it, 'bois')), k = M('#5a5f66', 'metal');
    g.add(box(w, 0.05, d, 0, h - 0.05, 0, m), box(w - 0.08, 0.02, d - 0.06, 0, 0.15, 0, m));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(box(0.05, h - 0.05, 0.05, sx * (w / 2 - 0.05), 0, sz * (d / 2 - 0.05), k));
    return g;
  },
  pegboard(it) {
    const { w, d, h } = dims(it), g = G();
    g.add(box(w, h, Math.max(0.01, d * 0.4), 0, 0, -d / 2 + Math.max(0.01, d * 0.4) / 2, M(it.color, 'mat')));
    for (let i = 0; i < 5; i++) g.add(box(0.02, h * 0.3, d * 0.5, -w * 0.4 + (w * 0.8 * i) / 4, h * 0.35, d * 0.2, M(['#b3261e', DARK, STEEL, '#c9a227', DARK][i], 'metal')));
    return g;
  },
  chest(it) {
    const { w, d, h } = dims(it), g = G(), m = M(it.color, fin(it, 'mat'));
    g.add(box(w, h * 0.85, d, 0, 0, 0, m), box(w + 0.0, h * 0.15, d, 0, h * 0.85, 0, M(it.color, 'laque')), box(0.1, 0.02, 0.02, 0, h * 0.7, d / 2, M(STEEL, 'metal')));
    return g;
  },
  // ── Chambre et entrée ────────────────────────────────────────────────────
  headboard(it) {
    const { w, d, h } = dims(it), g = G(), m = M(it.color, fin(it, 'tissu'));
    const n = Math.max(2, Math.round(it.w / 40));
    for (let i = 0; i < n; i++) g.add(box(w / n - 0.01, h, d, -w / 2 + (w * (i + 0.5)) / n, 0, 0, m));
    return g;
  },
  mattress(it) {
    const { w, d, h } = dims(it), g = G();
    g.add(box(w, h, d, 0, 0, 0, M(it.color, 'tissu')), box(w + 0.002, 0.006, d + 0.002, 0, h * 0.5, 0, M('#00000025')));
    return g;
  },
  floormirror(it) {
    const { w, d, h } = dims(it), g = G(), fr = M(it.color, fin(it, 'metal')), lean = Math.atan2(Math.max(0, d - 0.03), h);
    const p = G(); p.add(box(w, h * 0.99, 0.03, 0, 0, 0, fr));
    const s = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.04, h * 0.99 - 0.04), new THREE.MeshStandardMaterial({ color: '#dfe6ea', metalness: 1, roughness: 0.05 })); s.position.set(0, h * 0.495, 0.016); p.add(s);
    p.rotation.x = -lean; p.position.z = d / 2 - 0.03; g.add(p); return g;
  },
  coatrack(it) {
    const { w, d, h } = dims(it), g = G(), m = M(it.color, fin(it, 'bois'));
    g.add(cyl(0.02, 0.025, h, 0, 0, 0, m));
    for (let i = 0; i < 3; i++) { const a = (i * Math.PI * 2) / 3; const f = box(0.025, 0.025, Math.min(w, d) * 0.48, Math.sin(a) * w * 0.24, 0.02, Math.cos(a) * d * 0.24, m); f.rotation.y = a; g.add(f); }
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; g.add(box(0.015, 0.015, 0.12, Math.sin(a) * 0.06, h - 0.12, Math.cos(a) * 0.06, m)); }
    return g;
  },
  hooks(it) {
    const { w, d, h } = dims(it), g = G(), m = M(it.color, fin(it, 'metal'));
    g.add(box(w, h * 0.4, 0.02, 0, h * 0.5, -d / 2 + 0.01, M(it.color2 ?? '#c9a97c', 'bois')));
    const n = Math.max(2, Math.round(it.w / 15)); for (let i = 0; i < n; i++) g.add(box(0.015, 0.015, d - 0.02, -w / 2 + (w * (i + 0.5)) / n, h * 0.55, 0.01, m));
    return g;
  },
  screen(it) {
    const { w, d, h } = dims(it), g = G(), m = M(it.color, fin(it, 'bois'));
    const n = 3, pw = w / n;
    const t = Math.min(0.02, d), a = Math.asin(Math.min(0.5, Math.max(0, d - t) / pw));
    for (let i = 0; i < n; i++) { const p = box(pw * Math.cos(a) - 0.005, h, t, -w / 2 + pw * (i + 0.5), 0, 0, m); p.rotation.y = (i % 2 ? -1 : 1) * a; g.add(p); }
    return g;
  },
  // ── Bureau ───────────────────────────────────────────────────────────────
  cornerdesk(it) {
    const { w, d, h } = dims(it), g = G(), m = M(it.color, fin(it, 'bois')), k = M(DARK, 'metal'), dd = Math.min(0.7, d * 0.5);
    g.add(box(w, 0.03, dd, 0, h - 0.03, -d / 2 + dd / 2, m), box(dd, 0.03, d - dd, -w / 2 + dd / 2, h - 0.03, d / 2 - (d - dd) / 2, m));
    for (const [x, z] of [[w / 2 - 0.05, -d / 2 + 0.05], [w / 2 - 0.05, -d / 2 + dd - 0.05], [-w / 2 + 0.05, -d / 2 + 0.05], [-w / 2 + 0.05, d / 2 - 0.05], [-w / 2 + dd - 0.05, d / 2 - 0.05]]) g.add(leg(x, 0, z, h - 0.03, k, 0.018));
    return g;
  },
  riser(it) {
    const { w, d, h } = dims(it), g = G(), m = M(it.color, fin(it, 'bois'));
    g.add(box(w, 0.02, d, 0, h - 0.02, 0, m)); for (const s of [-1, 1]) g.add(box(0.02, h - 0.02, d, s * (w / 2 - 0.01), 0, 0, m));
    return g;
  },
  monitorarm(it) {
    const { w, d, h } = dims(it), g = G(), m = M(it.color, fin(it, 'metal'));
    g.add(box(0.08, 0.04, Math.min(d, 0.1), 0, 0, -d / 2 + 0.05, m), cyl(0.015, 0.015, h * 0.7, 0, 0.04, -d / 2 + 0.05, m));
    const a = box(w * 0.9, 0.025, 0.025, 0, h * 0.7, -d / 2 + 0.05, m); g.add(a);
    g.add(box(0.03, 0.03, d * 0.7, w * 0.42, h * 0.7, 0, m), box(0.1, 0.1, 0.015, w * 0.42, h * 0.7 - 0.05, d / 2 - 0.008, M(DARK)));
    return g;
  },
  desklamp(it) {
    const { w, d, h } = dims(it), g = G(), m = M(it.color, fin(it, 'metal'));
    g.add(roundTop(Math.min(w, d) / 2 * 0.8, 0.02, 0, m));
    const a1 = box(0.015, h * 0.6, 0.015, 0, 0.02, 0, m); a1.rotation.x = -0.35; g.add(a1);
    const shade = cyl(0.03, Math.min(w, d) / 2 * 0.8, 0.1, 0, h - 0.12, d * 0.25, M(it.color, fin(it, 'metal'), { side: THREE.DoubleSide })); g.add(shade);
    g.add(ell(0.02, 0.01, 0.02, 0, h - 0.12, d * 0.25, emit(it))); glow(g, it, 0, h - 0.15, d * 0.3, 3, 3);
    return g;
  },
  // ── Salle de bain ────────────────────────────────────────────────────────
  vanity(it) {
    const { w, d, h } = dims(it), g = G(), m = M(it.color, fin(it, 'laque')), top = Math.min(0.12, h * 0.15);
    g.add(box(w, h - top - 0.15, d, 0, 0.15, 0, m), box(w, top, d, 0, h - top, 0, M('#f4f4f2', 'ceramique')));
    const bw = Math.min(w * 0.7, 0.5), bd = d * 0.6; g.add(box(bw, 0.006, bd, 0, h - 0.002, 0.02, M('#d9dcdf', 'ceramique')));
    g.add(cyl(0.012, 0.012, 0.15, 0, h, -d / 2 + 0.06, M(STEEL, 'metal')));
    return g;
  },
  basin(it) {
    const { w, d, h } = dims(it), g = G(), m = M(it.color, fin(it, 'ceramique'));
    const outer = cyl(w / 2, w / 2 * 0.8, h, 0, 0, 0, m, 40); outer.scale.z = d / w; g.add(outer);
    const inner = cyl(w / 2 * 0.85, w / 2 * 0.6, 0.004, 0, h - 0.003, 0, M('#d9dcdf', 'ceramique'), 40); inner.scale.z = d / w; g.add(inner);
    return g;
  },
  bathtub(it) {
    const { w, d, h } = dims(it), g = G(), m = M(it.color, fin(it, 'ceramique')), t = 0.06;
    g.add(box(w, 0.08, d, 0, 0, 0, m), box(w, h - 0.08, t, 0, 0.08, -d / 2 + t / 2, m), box(w, h - 0.08, t, 0, 0.08, d / 2 - t / 2, m), box(t, h - 0.08, d - 2 * t, -w / 2 + t / 2, 0.08, 0, m), box(t, h - 0.08, d - 2 * t, w / 2 - t / 2, 0.08, 0, m));
    g.add(box(w - 2 * t, 0.004, d - 2 * t, 0, h * 0.55, 0, M('#bfe3ef', 'verre', { transparent: true, opacity: 0.55 })));
    return g;
  },
  shower(it) {
    const { w, d, h } = dims(it), g = G(), m = M(it.color, fin(it, 'ceramique'));
    g.add(box(w, 0.04, d, 0, 0, 0, m), box(w, h - 0.04, 0.008, 0, 0.04, d / 2 - 0.004, glass()), box(0.008, h - 0.04, d, -w / 2 + 0.004, 0.04, 0, glass()));
    g.add(cyl(0.012, 0.012, h * 0.9, w / 2 - 0.05, 0.04, -d / 2 + 0.05, M(STEEL, 'metal')), roundTop(0.1, 0.015, h * 0.94, M(STEEL, 'metal')));
    g.children[g.children.length - 1].position.set(w / 2 - 0.15, h * 0.94, -d / 2 + 0.15);
    return g;
  },
  glasspanel(it) {
    const { w, d, h } = dims(it), g = G(), fr = M(it.color, fin(it, 'metal')), t = Math.max(0.01, d);
    g.add(box(w, h, Math.min(0.008, t), 0, 0, 0, glass()));
    g.add(box(w, 0.03, t, 0, 0, 0, fr), box(w, 0.03, t, 0, h - 0.03, 0, fr), box(0.03, h, t, -w / 2 + 0.015, 0, 0, fr), box(0.03, h, t, w / 2 - 0.015, 0, 0, fr));
    const n = Math.max(1, Math.round(it.w / 60)); for (let i = 1; i < n; i++) g.add(box(0.02, h, t, -w / 2 + (w * i) / n, 0, 0, fr));
    return g;
  },
  toilet(it) {
    const { w, d, h } = dims(it), g = G(), m = M(it.color, fin(it, 'ceramique'));
    const bowl = cyl(w / 2, w * 0.32, h * 0.5, 0, 0, d * 0.12, m, 32); bowl.scale.z = (d * 0.7) / w; g.add(bowl);
    g.add(box(w * 0.95, h * 0.45, d * 0.22, 0, h * 0.55, -d / 2 + d * 0.11, m), box(w * 0.9, 0.02, d * 0.65, 0, h * 0.5, d * 0.12, m));
    return g;
  },
  towelrail(it) {
    const { w, d, h } = dims(it), g = G(), m = M(it.color, fin(it, 'metal'));
    for (const s of [-1, 1]) g.add(box(0.025, h, 0.025, s * (w / 2 - 0.0125), 0, 0, m));
    const n = Math.max(2, Math.round(it.h / 12)); for (let i = 0; i < n; i++) g.add(box(w, 0.015, 0.015, 0, (h - 0.015) * (i / (n - 1)), 0, m));
    void d; return g;
  },
  basket(it) {
    const { w, d, h } = dims(it), g = G(); const c = cyl(w / 2, w / 2 * 0.85, h, 0, 0, 0, M(it.color, fin(it, 'tissu')), 24); c.scale.z = d / w; g.add(c);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(w / 2 * 0.98, 0.008, 6, 32), M(it.color, 'bois')); rim.rotation.x = Math.PI / 2; rim.position.y = h - 0.008; rim.scale.y = d / w; g.add(rim);
    return g;
  },
  // ── Cuisine ──────────────────────────────────────────────────────────────
  sink(it) {
    const { w, d, h } = dims(it), g = G(), m = M(it.color, fin(it, 'metal'));
    g.add(box(w, 0.01, d, 0, h - 0.01, 0, m), box(w * 0.9, h - 0.01, d * 0.85, 0, 0, 0, M('#7b8086', 'metal')));
    return g;
  },
  faucet(it) {
    const { w, d, h } = dims(it), g = G(), m = M(it.color, fin(it, 'metal'));
    g.add(cyl(w / 2, w / 2, h * 0.85, 0, 0, -d / 2 + w / 2, m, 16), box(w * 0.7, w * 0.7, d - w / 2, 0, h - w * 0.7, w / 4, m), cyl(0.005, 0.005, 0.03, 0, h - w * 0.7 - 0.03, d / 2 - 0.02, m));
    return g;
  },
  slab(it) { const { w, d, h } = dims(it), g = G(); g.add(box(w, Math.max(0.003, h), Math.max(0.003, d), 0, 0, 0, M(it.color, fin(it, 'mat')))); return g; },
  swatch(it) { const { w, d, h } = dims(it), g = G(); g.add(box(w, Math.max(0.002, h), Math.max(0.002, d), 0, 0, 0, M(it.color, fin(it, 'mat')))); return g; },
  // ── Déco et quotidien ────────────────────────────────────────────────────
  photoframe(it) {
    const { w, d, h } = dims(it), g = G(), fr = M(it.color, fin(it, 'bois'));
    const p = G(); p.add(box(w, h * 0.98, 0.015, 0, 0, 0, fr)); const pic = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.8, h * 0.78), M(it.color2 ?? '#d6c7b0')); pic.position.set(0, h * 0.49, 0.008); p.add(pic);
    p.rotation.x = -Math.atan2(Math.max(0, d - 0.015), h); p.position.z = d / 2 - 0.015; g.add(p); return g;
  },
  clock(it) {
    const { w, d, h } = dims(it), g = G();
    const c = cyl(w / 2, w / 2, Math.max(0.02, d), 0, 0, 0, M(it.color, fin(it, 'metal')), 40); c.rotation.x = Math.PI / 2; c.position.set(0, h / 2, 0); c.scale.y = 1; c.scale.x = 1; g.add(c);
    const f = new THREE.Mesh(new THREE.CircleGeometry(w / 2 * 0.9, 40), M('#f4f1ea')); f.position.set(0, h / 2, Math.max(0.02, d) / 2 + 0.001); g.add(f);
    g.add(box(0.006, h * 0.35, 0.004, 0, h / 2, Math.max(0.02, d) / 2 + 0.004, M(DARK)), box(w * 0.25, 0.006, 0.004, w * 0.12, h / 2, Math.max(0.02, d) / 2 + 0.005, M(DARK)));
    return g;
  },
  lantern(it) {
    const { w, d, h } = dims(it), g = G(), fr = M(it.color, fin(it, 'metal'));
    g.add(box(w, 0.02, d, 0, 0, 0, fr), box(w, 0.03, d, 0, h * 0.85, 0, fr), box(w * 0.92, h * 0.83, d * 0.92, 0, 0.02, 0, glass()), cyl(0.02, 0.02, h * 0.3, 0, 0.02, 0, emit(it, '#ffcf6b')));
    g.add(new THREE.Mesh(new THREE.TorusGeometry(Math.min(w, d) * 0.2, 0.006, 6, 16), fr)); g.children[g.children.length - 1].position.y = h * 0.92;
    return g;
  },
  tray(it) {
    const { w, d, h } = dims(it), g = G(), m = M(it.color, fin(it, 'bois')), t = 0.008;
    g.add(box(w, 0.006, d, 0, 0, 0, m), box(w, h, t, 0, 0, -d / 2 + t / 2, m), box(w, h, t, 0, 0, d / 2 - t / 2, m), box(t, h, d, -w / 2 + t / 2, 0, 0, m), box(t, h, d, w / 2 - t / 2, 0, 0, m));
    return g;
  },
  books(it) {
    const { w, d, h } = dims(it), g = G(); const cols = [it.color, '#efe7da', '#2f4f3a', '#a4462a', '#1f2f4f'];
    if (it.h < it.w * 0.25) { // pile couchée
      const n = Math.max(1, Math.round(it.h / 2.5)); for (let i = 0; i < n; i++) g.add(box(w * (0.92 + 0.08 * ((i * 7) % 3) / 2), h / n * 0.98, d * (0.95 - 0.05 * (i % 2)), 0, (h * i) / n, 0, M(cols[i % 5], 'mat')));
    } else { const n = Math.max(1, Math.round(it.w / 3)); for (let i = 0; i < n; i++) g.add(box(w / n * 0.95, h * (0.85 + 0.15 * ((i * 5) % 3) / 2), d, -w / 2 + (w * (i + 0.5)) / n, 0, 0, M(cols[i % 5], 'mat'))); }
    return g;
  },
  xmastree(it) {
    const { w, d, h } = dims(it), g = G();
    g.add(cyl(w * 0.12, w * 0.14, h * 0.1, 0, 0, 0, M('#8a3a2a', 'mat')));
    for (let i = 0; i < 4; i++) { const r = (w / 2) * (1 - i * 0.22), ch = h * 0.32; const c = new THREE.Mesh(new THREE.ConeGeometry(r, ch, 16), M(it.color, 'mat')); c.position.y = h * 0.1 + ch / 2 + i * h * 0.19; c.scale.z = d / w; c.castShadow = true; g.add(c); }
    return g;
  },
  trophy(it) {
    const { w, d, h } = dims(it), g = G(), m = M(it.color, 'metal');
    g.add(box(w * 0.7, h * 0.18, d * 0.7, 0, 0, 0, M(DARK, 'bois')), cyl(0.012, 0.02, h * 0.3, 0, h * 0.18, 0, m));
    const pts = [0, 0.2, 0.45, 0.7, 0.9, 1].map((t) => new THREE.Vector2(w / 2 * (0.2 + 0.8 * Math.sin(t * Math.PI * 0.5)), t * h * 0.5));
    const cup = new THREE.Mesh(new THREE.LatheGeometry(pts, 24), M(it.color, 'metal', { side: THREE.DoubleSide })); cup.position.y = h * 0.48; cup.scale.z = d / w; cup.castShadow = true; g.add(cup);
    return g;
  },
  ball(it) { const { w, d, h } = dims(it), g = G(); g.add(ell(w / 2, h / 2, d / 2, 0, h / 2, 0, M(it.color, 'laque'))); return g; },
  laptop(it) {
    const { w, d, h } = dims(it), g = G(), m = M(it.color, 'metal'), t = Math.min(0.02, h);
    if (h < d * 0.5) { g.add(box(w, h, d, 0, 0, 0, m), box(w * 0.98, 0.002, 0.002, 0, h * 0.5, d / 2, M('#00000060'))); return g; } // fermé
    g.add(box(w, t * 0.5, d * 0.9, 0, 0, d * 0.05, m), box(w, h - t * 0.5, t * 0.4, 0, t * 0.5, -d / 2 + t * 0.2, m)); return g;
  },
  keyboard(it) { const { w, d, h } = dims(it), g = G(); g.add(box(w, h * 0.6, d, 0, 0, 0, M(it.color, 'laque')), box(w * 0.94, h * 0.4, d * 0.8, 0, h * 0.6, 0, M('#3b3d40'))); return g; },
  phone(it) {
    const { w, d, h } = dims(it), g = G(); g.add(box(w, h, Math.max(0.006, d), 0, 0, 0, M(it.color, 'laque')));
    const s = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.9, h * 0.92), M('#0b0d10', 'laque')); s.position.set(0, h / 2, Math.max(0.006, d) / 2 + 0.001); g.add(s); return g;
  },
  bag(it) {
    const { w, d, h } = dims(it), g = G(), m = M(it.color, fin(it, 'tissu'));
    g.add(box(w, h * 0.75, d, 0, 0, 0, m)); const hd = new THREE.Mesh(new THREE.TorusGeometry(w * 0.2, 0.01, 6, 20, Math.PI), m); hd.position.y = h * 0.75; g.add(hd);
    return g;
  },
  // ── Plantes ──────────────────────────────────────────────────────────────
  climber(it) {
    const { w, d, h } = dims(it), g = G(); const ph = Math.min(0.3, h * 0.2);
    g.add(box(w * 0.8, ph, d * 0.8, 0, 0, 0, M(it.color2 ?? '#d6c7b0', 'ceramique')), box(w * 0.6, h - ph, 0.01, 0, ph, -d / 2 + 0.05, M('#8a6a4a', 'bois')));
    foliage(g, w * 0.9, d * 0.5, ph, h - ph, it.color, 12); return g;
  },
  succulent(it) {
    const { w, d, h } = dims(it), g = G(); const ph = h * 0.5;
    g.add(cyl(w / 2 * 0.9, w / 2 * 0.75, ph, 0, 0, 0, M(it.color2 ?? '#efe7da', 'ceramique')));
    const leaf = M(it.color, 'mat'); for (let i = 0; i < 8; i++) { const a = i * 0.8; g.add(ell(w * 0.12, (h - ph) * 0.45, d * 0.08, Math.sin(a) * w * 0.18, ph + (h - ph) * 0.45, Math.cos(a) * d * 0.18, leaf)); }
    return g;
  },
  bonsai(it) {
    const { w, d, h } = dims(it), g = G(); const ph = Math.min(0.06, h * 0.2);
    g.add(box(w * 0.9, ph, d * 0.8, 0, 0, 0, M(it.color2 ?? '#3b3d40', 'ceramique')));
    const t = cyl(0.01, 0.025, h * 0.45, 0, ph, 0, M('#6b4a32', 'bois')); t.rotation.z = 0.25; g.add(t);
    foliage(g, w * 0.95, d * 0.85, ph + h * 0.3, h - ph - h * 0.3, it.color, 5); return g;
  },
  bouquet(it) {
    const { w, d, h } = dims(it), g = G(); const vh = h * 0.45;
    g.add(cyl(w * 0.22, w * 0.18, vh, 0, 0, 0, M(it.color2 ?? '#dfeef2', 'verre', { transparent: true, opacity: 0.7 })));
    for (let i = 0; i < 9; i++) { const a = i * 2.4, rr = (i / 9) * 0.35; g.add(ell(w * 0.09, w * 0.09, d * 0.09, Math.sin(a) * w * rr, vh + (h - vh) * (0.5 + 0.4 * Math.cos(i)), Math.cos(a) * d * rr, M(i % 3 ? it.color : '#efe7da', 'mat'))); }
    for (let i = 0; i < 5; i++) g.add(ell(0.01, (h - vh) * 0.3, 0.01, Math.sin(i) * w * 0.1, vh + (h - vh) * 0.3, Math.cos(i) * d * 0.1, M('#4f6b4a')));
    return g;
  },
  plantstand(it) {
    const { w, d, h } = dims(it), g = G(), m = M(it.color, fin(it, 'metal'));
    g.add(roundTop(w / 2, 0.02, h - 0.02, m, d / w)); for (let i = 0; i < 3; i++) { const a = (i * Math.PI * 2) / 3; g.add(leg(Math.sin(a) * w * 0.4, 0, Math.cos(a) * d * 0.4, h - 0.02, m, 0.008)); }
    return g;
  },
  greenwall(it) {
    const { w, d, h } = dims(it), g = G();
    g.add(box(w, h, Math.min(0.03, d), 0, 0, -d / 2 + Math.min(0.03, d) / 2, M('#3b3d40')));
    const leaf = M(it.color, 'mat'); const nx = Math.max(3, Math.round(it.w / 15)), ny = Math.max(3, Math.round(it.h / 15));
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) g.add(ell(w / nx * 0.6, h / ny * 0.6, d * 0.4, -w / 2 + (w * (i + 0.5)) / nx, (h * (j + 0.5)) / ny, d * 0.05, leaf));
    return g;
  },
  hedge(it) {
    const { w, d, h } = dims(it), g = G(); g.add(box(w, h * 0.9, d * 0.95, 0, 0, 0, M(it.color, 'mat')));
    const n = Math.max(2, Math.round(it.w / 40)); for (let i = 0; i < n; i++) g.add(ell(w / n * 0.55, h * 0.1, d * 0.45, -w / 2 + (w * (i + 0.5)) / n, h * 0.9, 0, M(it.color, 'mat')));
    return g;
  },
  shrub(it) { const { w, d, h } = dims(it), g = G(); foliage(g, w * 1.1, d * 1.1, 0, h * 0.93, it.color, 7); return g; },
  // ── Textiles ─────────────────────────────────────────────────────────────
  roundrug(it) { const { w, d, h } = dims(it), g = G(); g.add(roundTop(w / 2, Math.max(0.008, h), 0, M(it.color, 'tissu'), d / w)); return g; },
  blind(it) {
    const { w, d, h } = dims(it), g = G();
    g.add(cyl(0.025, 0.025, w, 0, 0, 0, M(STEEL, 'metal')).rotateZ(Math.PI / 2)); g.children[0].position.set(0, h - 0.025, -d / 2 + 0.025);
    g.add(box(w * 0.98, h - 0.05, 0.004, 0, 0, -d / 2 + 0.03, M(it.color, 'tissu', { side: THREE.DoubleSide })));
    return g;
  },
  // ── Luminaires ───────────────────────────────────────────────────────────
  chandelier(it) {
    const { w, d, h } = dims(it), g = G(), m = M(it.color, fin(it, 'metal'));
    g.add(cyl(0.006, 0.006, h * 0.45, 0, h * 0.55, 0, m), ell(0.04, 0.05, 0.04, 0, h * 0.45, 0, m));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(w / 2 * 0.85, 0.008, 6, 40), m); ring.rotation.x = Math.PI / 2; ring.position.y = h * 0.3; ring.scale.y = d / w; g.add(ring);
    for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3, x = Math.sin(a) * w / 2 * 0.85, z = Math.cos(a) * d / 2 * 0.85; g.add(cyl(0.012, 0.012, h * 0.12, x, h * 0.3, z, m), ell(0.02, 0.035, 0.02, x, h * 0.3 + h * 0.12 + 0.03, z, emit(it))); }
    glow(g, it, 0, h * 0.3, 0, 8, 8); return g;
  },
  ceilinglight(it) {
    const { w, d, h } = dims(it), g = G(); g.add(roundTop(w / 2, h * 0.3, h * 0.7, M(it.color, fin(it, 'metal')), d / w));
    const diff = ell(w / 2 * 0.95, h * 0.7, d / 2 * 0.95, 0, h * 0.7, 0, emit(it, it.color)); diff.scale.y = h * 0.7; g.add(diff);
    glow(g, it, 0, -0.1, 0, 7, 7); return g;
  },
  spot(it) {
    const { w, d, h } = dims(it), g = G(); g.add(roundTop(w / 2, h * 0.3, h * 0.7, M(it.color, fin(it, 'metal')), d / w), cyl(w / 2 * 0.7, w / 2 * 0.6, h * 0.7, 0, 0, 0, M(it.color, 'metal')));
    g.add(roundTop(w / 2 * 0.55, 0.003, 0, emit(it))); if (it.light?.on) { const s = new THREE.SpotLight(new THREE.Color(it.light.color), 10 * it.light.level, 5, Math.PI / 6, 0.5, 1.5); s.position.set(0, 0, 0); s.target.position.set(0, -3, 0); g.add(s, s.target); }
    return g;
  },
  ledstrip(it) {
    const { w, d, h } = dims(it), g = G(); g.add(box(w, Math.max(0.005, h), Math.max(0.005, d), 0, 0, 0, emit(it, it.color)));
    if (it.light?.on) for (const x of [-w / 3, 0, w / 3]) glow(g, it, x, 0, 0.1, 1.6, 2.5); return g;
  },
  stringlights(it) {
    const { w, d, h } = dims(it), g = G(), n = Math.max(4, Math.round(it.w / 15));
    const pts: THREE.Vector3[] = []; for (let i = 0; i <= 20; i++) { const t = i / 20; pts.push(new THREE.Vector3(-w / 2 + w * t, h - Math.sin(t * Math.PI) * h * 0.6, 0)); }
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.002, 4), M(it.color)));
    for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; g.add(ell(0.012, 0.016, 0.012, -w / 2 + w * t, h - Math.sin(t * Math.PI) * h * 0.6 - 0.02, 0, emit(it, '#ffe7b3'))); }
    void d; glow(g, it, 0, h * 0.5, 0.1, 2, 4); return g;
  },
  // ── Électroménager ───────────────────────────────────────────────────────
  fridge(it) {
    const { w, d, h } = dims(it), g = G(); g.add(box(w, h, d, 0, 0, 0, M(it.color, fin(it, 'laque'))), box(w - 0.01, 0.004, 0.004, 0, h * 0.62, d / 2 + 0.001, M('#00000040')));
    for (const y of [h * 0.45, h * 0.7]) g.add(box(0.02, h * 0.12, 0.025, w / 2 - 0.05, y, d / 2 + 0.012, M(STEEL, 'metal')));
    return g;
  },
  oven(it) {
    const { w, d, h } = dims(it), g = G(); g.add(box(w, h, d, 0, 0, 0, M(it.color, fin(it, 'laque'))));
    const win = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.7, h * 0.5), M('#0b0d10', 'laque')); win.position.set(-w * 0.05, h * 0.45, d / 2 + 0.001); g.add(win);
    g.add(box(w * 0.7, 0.015, 0.02, -w * 0.05, h * 0.8, d / 2 + 0.01, M(STEEL, 'metal'))); return g;
  },
  hob(it) {
    const { w, d, h } = dims(it), g = G(); g.add(box(w, h, d, 0, 0, 0, M(it.color, fin(it, 'laque'))));
    for (const [x, z, r] of [[-0.25, -0.22, 0.2], [0.25, -0.22, 0.15], [-0.25, 0.22, 0.15], [0.25, 0.22, 0.2]]) { const c = new THREE.Mesh(new THREE.RingGeometry(Math.min(w, d) * r * 0.7, Math.min(w, d) * r, 28), M('#5a5f66')); c.rotation.x = -Math.PI / 2; c.position.set(x * w, h + 0.001, z * d); g.add(c); }
    return g;
  },
  hood(it) {
    const { w, d, h } = dims(it), g = G(), m = M(it.color, fin(it, 'metal'));
    g.add(box(w, Math.min(0.08, h * 0.2), d, 0, 0, 0, m), box(w * 0.4, h - Math.min(0.08, h * 0.2), d * 0.5, 0, Math.min(0.08, h * 0.2), -d / 4, m));
    return g;
  },
  coffee(it) {
    const { w, d, h } = dims(it), g = G(), m = M(it.color, fin(it, 'laque'));
    g.add(box(w, h * 0.08, d, 0, 0, 0, m), box(w, h * 0.92, d * 0.55, 0, h * 0.08, -d * 0.225, m), box(w, h * 0.22, d * 0.45, 0, h * 0.78, d * 0.275, m), cyl(w * 0.18, w * 0.15, h * 0.25, 0, h * 0.08, d * 0.25, M('#efe7da', 'ceramique')));
    return g;
  },
  kettle(it) {
    const { w, d, h } = dims(it), g = G(), m = M(it.color, fin(it, 'metal'));
    g.add(roundTop(w / 2 * 0.9, 0.03, 0, M(DARK), d / w)); const b = cyl(w / 2 * 0.7, w / 2 * 0.8, h * 0.8, 0, 0.03, 0, m); b.scale.z = d / w; g.add(b);
    g.add(box(0.025, h * 0.6, 0.06, -w / 2 + 0.02, h * 0.2, 0, M(DARK)));
    return g;
  },
  washer(it) {
    const { w, d, h } = dims(it), g = G(); g.add(box(w, h, d, 0, 0, 0, M(it.color, fin(it, 'laque'))));
    const door = new THREE.Mesh(new THREE.RingGeometry(Math.min(w, h) * 0.2, Math.min(w, h) * 0.3, 32), M(STEEL, 'metal')); door.position.set(0, h * 0.45, d / 2 + 0.002); g.add(door);
    const glassD = new THREE.Mesh(new THREE.CircleGeometry(Math.min(w, h) * 0.2, 32), M('#1f2a33', 'laque')); glassD.position.set(0, h * 0.45, d / 2 + 0.001); g.add(glassD);
    g.add(box(w - 0.02, 0.004, 0.004, 0, h * 0.85, d / 2 + 0.001, M('#00000040'))); return g;
  },
  washertower(it) {
    const { w, d, h } = dims(it), g = G();
    for (const y of [0, h / 2]) { const u = SHAPE_BUILDERS_2.washer({ ...it, h: it.h / 2 - 0.5 }); u.position.y = y; g.add(u); }
    void w; void d; return g;
  },
  dryrack(it) {
    const { w, d, h } = dims(it), g = G(), m = M(it.color, fin(it, 'metal'));
    for (const x of [-w / 2 + 0.02, w / 2 - 0.02]) for (const s of [-1, 1]) g.add(bar(V(x, 0, s * (d / 2 - 0.01)), V(x, h - 0.01, 0), 0.015, m));
    for (let i = 0; i < 8; i++) g.add(box(w, 0.006, 0.006, 0, h - 0.01, -d * 0.35 + (d * 0.7 * i) / 7, m));
    return g;
  },
  ironing(it) {
    const { w, d, h } = dims(it), g = G();
    const top = box(w, 0.025, d, 0, h - 0.025, 0, M(it.color2 ?? '#9cc3e0', 'tissu')); g.add(top);
    for (const s of [-1, 1]) g.add(bar(V(s * w * 0.3, 0.01, 0), V(-s * w * 0.3, h - 0.035, 0), 0.02, M(it.color, 'metal')));
    return g;
  },
  projector(it) {
    const { w, d, h } = dims(it), g = G(); g.add(box(w, h, d, 0, 0, 0, M(it.color, fin(it, 'laque'))));
    const lens = cyl(h * 0.3, h * 0.3, 0.02, 0, 0, 0, M('#0b0d10', 'laque')); lens.rotation.x = Math.PI / 2; lens.position.set(w * 0.25, h / 2, d / 2 - 0.009); g.add(lens);
    return g;
  },
  soundbar(it) {
    const { w, d, h } = dims(it), g = G(); g.add(box(w, h, d, 0, 0, 0, M(it.color, fin(it, 'tissu'))), box(w * 0.98, h * 0.7, 0.003, 0, h * 0.15, d / 2, M('#111')));
    return g;
  },
  tvbracket(it) {
    const { w, d, h } = dims(it), g = G(), m = M(it.color, fin(it, 'metal'));
    g.add(box(w * 0.4, h, 0.02, 0, 0, -d / 2 + 0.01, m), box(0.04, 0.04, d - 0.02, 0, h / 2, 0.01, m), box(w, h * 0.8, 0.02, 0, h * 0.1, d / 2 - 0.01, m));
    return g;
  },
  fan(it) {
    const { w, d, h } = dims(it), g = G(), m = M(it.color, fin(it, 'laque')), r = Math.min(w, h) / 2 * 0.95;
    g.add(roundTop(Math.min(w, d) / 2 * 0.6, 0.03, 0, m), cyl(0.015, 0.015, h - 2 * r, 0, 0.03, 0, m));
    const cage = new THREE.Mesh(new THREE.TorusGeometry(r * 0.95, 0.008, 6, 36), m); cage.position.set(0, h - r, 0); g.add(cage);
    for (let i = 0; i < 3; i++) { const b = ell(r * 0.45, r * 0.18, 0.005, 0, 0, 0, M(it.color, 'laque', { transparent: true, opacity: 0.8 })); b.rotation.z = (i * Math.PI * 2) / 3; b.position.set(Math.cos((i * Math.PI * 2) / 3) * r * 0.45, h - r + Math.sin((i * Math.PI * 2) / 3) * r * 0.45, 0); g.add(b); }
    void d; return g;
  },
  aircon(it) {
    const { w, d, h } = dims(it), g = G(); g.add(box(w, h, d, 0, 0, 0, M(it.color, fin(it, 'laque'))), box(w * 0.9, 0.01, 0.01, 0, h * 0.15, d / 2, M('#00000050')));
    return g;
  },
  radiator(it) {
    const { w, d, h } = dims(it), g = G(), m = M(it.color, fin(it, 'laque')), n = Math.max(4, Math.round(it.w / 8));
    for (let i = 0; i < n; i++) g.add(box(w / n * 0.7, h, d * 0.8, -w / 2 + (w * (i + 0.5)) / n, 0, 0, m));
    g.add(box(w, 0.03, d * 0.3, 0, h * 0.05, 0, m), box(w, 0.03, d * 0.3, 0, h - 0.08, 0, m)); return g;
  },
  fireplace(it) {
    const { w, d, h } = dims(it), g = G(), m = M(it.color, fin(it, 'mat'));
    g.add(box(w, h * 0.08, d, 0, h * 0.92, 0, m), box(w * 0.18, h * 0.92, d * 0.9, -w / 2 + w * 0.09, 0, 0, m), box(w * 0.18, h * 0.92, d * 0.9, w / 2 - w * 0.09, 0, 0, m), box(w * 0.64, h * 0.2, d * 0.9, 0, h * 0.72, 0, m));
    g.add(box(w * 0.64, h * 0.72, d * 0.1, 0, 0, -d * 0.4, M('#1a1a1a')), box(w * 0.64, 0.04, d * 0.9, 0, 0, 0, M('#3b3d40')));
    g.add(ell(w * 0.1, h * 0.12, d * 0.1, 0, h * 0.15, -d * 0.05, M('#ff9d3b', 'mat', { emissive: '#ff7a1a', emissiveIntensity: 0.8 })));
    return g;
  },
  stove(it) {
    const { w, d, h } = dims(it), g = G(), m = M(it.color, fin(it, 'metal'));
    const body = cyl(w / 2, w / 2, h * 0.75, 0, h * 0.1, 0, m, 32); body.scale.z = d / w; g.add(body);
    g.add(cyl(0.06, 0.06, h * 0.15, 0, h * 0.85, -d * 0.1, m)); legs4(g, w * 0.7, d * 0.7, h * 0.1, m, 0.02, 0.012);
    const win = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.5, h * 0.3), M('#ff9d3b', 'mat', { emissive: '#ff7a1a', emissiveIntensity: 0.6 })); win.position.set(0, h * 0.45, d / 2 + 0.001); g.add(win);
    return g;
  },
  // ── Architecture ─────────────────────────────────────────────────────────
  door(it) {
    const { w, d, h } = dims(it), g = G(), m = M(it.color, fin(it, 'laque'));
    g.add(box(w, h, Math.max(0.02, d), 0, 0, 0, m), box(0.015, 0.015, 0.06, w / 2 - 0.08, h * 0.48, Math.max(0.02, d) / 2 + 0.03, M(STEEL, 'metal')));
    for (const y of [0.08, 0.55]) g.add(box(w * 0.75, h * 0.37, 0.004, 0, h * y, Math.max(0.02, d) / 2 + 0.001, M('#00000018')));
    return g;
  },
  window(it) {
    const { w, d, h } = dims(it), g = G(), fr = M(it.color, fin(it, 'laque')), t = Math.max(0.03, d);
    g.add(box(w, 0.05, t, 0, 0, 0, fr), box(w, 0.05, t, 0, h - 0.05, 0, fr), box(0.05, h, t, -w / 2 + 0.025, 0, 0, fr), box(0.05, h, t, w / 2 - 0.025, 0, 0, fr));
    const n = Math.max(1, Math.round(it.w / 70)); for (let i = 1; i < n; i++) g.add(box(0.04, h, t, -w / 2 + (w * i) / n, 0, 0, fr));
    g.add(box(w - 0.1, h - 0.1, 0.006, 0, 0.05, 0, glass())); return g;
  },
  skylight(it) {
    const { w, d, h } = dims(it), g = G(), fr = M(it.color, fin(it, 'metal'));
    g.add(box(w, h, 0.05, 0, 0, -d / 2 + 0.025, fr), box(w, h, 0.05, 0, 0, d / 2 - 0.025, fr), box(0.05, h, d, -w / 2 + 0.025, 0, 0, fr), box(0.05, h, d, w / 2 - 0.025, 0, 0, fr), box(w - 0.1, 0.006, d - 0.1, 0, h - 0.006, 0, glass()));
    return g;
  },
  partition(it) { const { w, d, h } = dims(it), g = G(); g.add(box(w, h, d, 0, 0, 0, M(it.color, fin(it, 'mat')))); return g; },
  stairs(it) {
    const { w, d, h } = dims(it), g = G(), m = M(it.color, fin(it, 'bois'));
    const n = Math.max(3, Math.round(it.h / 18)), rh = h / n, gd = d / n;
    for (let i = 0; i < n; i++) g.add(box(w - 0.1, rh * 0.25, gd, 0, rh * (i + 1) - rh * 0.25, d / 2 - gd * (i + 0.5), m));
    for (const s of [-1, 1]) g.add(bar(V(s * (w / 2 - 0.025), 0.03, d / 2 - 0.03), V(s * (w / 2 - 0.025), h - 0.03, -d / 2 + 0.03), 0.05, m));
    return g;
  },
  stairsturn(it) {
    const { w, d, h } = dims(it), g = G(), m = M(it.color, fin(it, 'bois'));
    const n = Math.max(6, Math.round(it.h / 18)), rh = h / n, fw = Math.min(w, d) * 0.45, half = Math.floor(n / 2);
    for (let i = 0; i < half; i++) { const gd = (d - fw) / half; g.add(box(fw, rh * 0.25, gd, w / 2 - fw / 2, rh * (i + 1) - rh * 0.25, d / 2 - gd * (i + 0.5), m)); }
    g.add(box(fw, rh * 0.25, fw, w / 2 - fw / 2, rh * (half + 1) - rh * 0.25, -d / 2 + fw / 2, m));
    for (let i = half + 1; i < n; i++) { const gw = (w - fw) / (n - half - 1); g.add(box(gw, rh * 0.25, fw, w / 2 - fw - gw * (i - half - 0.5), rh * (i + 1) - rh * 0.25, -d / 2 + fw / 2, m)); }
    g.add(cyl(0.04, 0.04, h, w / 2 - fw, 0, -d / 2 + fw, m)); return g;
  },
  spiralstairs(it) {
    const { w, d, h } = dims(it), g = G(), m = M(it.color, fin(it, 'metal')), r = Math.min(w, d) / 2;
    g.add(cyl(0.05, 0.05, h, 0, 0, 0, m)); const n = Math.max(8, Math.round(it.h / 19));
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 * 0.9, st = box(r - 0.04, 0.03, r * 0.5, 0, 0, 0, M(it.color2 ?? '#c9a97c', 'bois')); st.position.set(Math.cos(a) * r / 2, (h * (i + 1)) / n - 0.03, -Math.sin(a) * r / 2); st.rotation.y = a; g.add(st); }
    return g;
  },
  railing(it) {
    const { w, d, h } = dims(it), g = G(), m = M(it.color, fin(it, 'metal'));
    g.add(box(w, 0.04, Math.max(0.04, d), 0, h - 0.04, 0, m), box(w, 0.02, 0.02, 0, 0.1, 0, m));
    const n = Math.max(2, Math.round(it.w / 11)); for (let i = 0; i <= n; i++) g.add(box(0.015, h - 0.14, 0.015, -w / 2 + 0.01 + ((w - 0.02) * i) / n, 0.1, 0, m));
    return g;
  },
  handrail(it) {
    const { w, d, h } = dims(it), g = G(), m = M(it.color, fin(it, 'metal'));
    const r = cyl(0.02, 0.02, w, 0, 0, 0, m).rotateZ(Math.PI / 2); r.position.set(0, h - 0.04, d / 2 - 0.02); g.add(r);
    for (const x of [-w / 2 + 0.1, w / 2 - 0.1]) g.add(box(0.015, 0.015, d, x, h - 0.05, 0, m), box(0.06, 0.06, 0.01, x, h - 0.07, -d / 2 + 0.005, m));
    return g;
  },
  column(it) { const { w, d, h } = dims(it), g = G(); const c = cyl(w / 2, w / 2, h, 0, 0, 0, M(it.color, fin(it, 'mat')), 32); c.scale.z = d / w; g.add(c); return g; },
  niche(it) {
    const { w, d, h } = dims(it), g = G(), m = M(it.color, fin(it, 'mat')), t = 0.02;
    g.add(box(w, t, d, 0, 0, 0, m), box(w, t, d, 0, h - t, 0, m), box(t, h, d, -w / 2 + t / 2, 0, 0, m), box(t, h, d, w / 2 - t / 2, 0, 0, m), box(w, h, 0.005, 0, 0, -d / 2 + 0.0025, M('#00000030')));
    return g;
  },
  // ── Extérieur ────────────────────────────────────────────────────────────
  lounger(it) {
    const { w, d, h } = dims(it), g = G(), m = M(it.color, fin(it, 'tissu')), long = it.w >= it.d;
    const L = long ? w : d, Wd = long ? d : w, s = G(), seat = Math.min(0.3, h * 0.55);
    s.add(box(L * 0.68, 0.08, Wd, -L * 0.16, seat - 0.08, 0, m));
    const bx = L * 0.3, rise = Math.max(0.05, Math.min(h - seat, bx * 0.8)), run = Math.sqrt(Math.max(0, bx * bx - rise * rise));
    const back = bar(V(L * 0.18, seat - 0.04, 0), V(Math.min(L / 2 - 0.04, L * 0.18 + run), seat - 0.04 + rise - 0.04, 0), 0.07, m); back.scale.z = Wd / 0.07; s.add(back);
    legs4(s, L * 0.95, Wd, seat - 0.08, M(DARK, 'metal'), 0.04, 0.015);
    if (!long) s.rotation.y = Math.PI / 2; g.add(s); void h; return g;
  },
  hammock(it) {
    const { w, d, h } = dims(it), g = G(), m = M(it.color2 ?? '#3b3d40', 'metal');
    g.add(box(w, 0.04, 0.06, 0, 0, -d / 2 + 0.03, m), box(w, 0.04, 0.06, 0, 0, d / 2 - 0.03, m));
    for (const s of [-1, 1]) { const p = box(0.06, h, 0.06, s * (w / 2 - 0.05), 0, 0, m); p.rotation.z = s * 0.25; g.add(p); }
    const pts: THREE.Vector3[] = []; for (let i = 0; i <= 16; i++) { const t = i / 16; pts.push(new THREE.Vector3(-w * 0.42 + w * 0.84 * t, h * 0.9 - Math.sin(t * Math.PI) * h * 0.55, 0)); }
    const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 32, d * 0.3, 8); const tube = new THREE.Mesh(geo, M(it.color, 'tissu')); tube.scale.z = 0.4; g.add(tube);
    return g;
  },
  pergola(it) {
    const { w, d, h } = dims(it), g = G(), m = M(it.color, fin(it, 'metal'));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(box(0.1, h, 0.1, sx * (w / 2 - 0.05), 0, sz * (d / 2 - 0.05), m));
    g.add(box(w, 0.15, 0.08, 0, h - 0.15, -d / 2 + 0.04, m), box(w, 0.15, 0.08, 0, h - 0.15, d / 2 - 0.04, m));
    const n = Math.max(3, Math.round(it.w / 25)); for (let i = 0; i < n; i++) g.add(box(0.05, 0.12, d, -w / 2 + (w * (i + 0.5)) / n, h - 0.12, 0, m));
    return g;
  },
  fountain(it) {
    const { w, d, h } = dims(it), g = G(), m = M(it.color, fin(it, 'ceramique'));
    const b = cyl(w / 2, w / 2 * 0.9, h * 0.3, 0, 0, 0, m, 32); b.scale.z = d / w; g.add(b);
    g.add(cyl(w * 0.08, w * 0.1, h * 0.5, 0, h * 0.3, 0, m)); const top = cyl(w * 0.25, w * 0.15, h * 0.2, 0, h * 0.8, 0, m); top.scale.z = d / w; g.add(top);
    g.add(roundTop(w / 2 * 0.9, 0.005, h * 0.28, M('#7fb6c9', 'verre', { transparent: true, opacity: 0.7 }), d / w)); return g;
  },
  pool(it) {
    const { w, d, h } = dims(it), g = G(), rim = 0.15, m = M('#e9e4da', 'ceramique');
    g.add(box(w, h, rim, 0, 0, -d / 2 + rim / 2, m), box(w, h, rim, 0, 0, d / 2 - rim / 2, m), box(rim, h, d - 2 * rim, -w / 2 + rim / 2, 0, 0, m), box(rim, h, d - 2 * rim, w / 2 - rim / 2, 0, 0, m));
    g.add(box(w - 2 * rim, 0.02, d - 2 * rim, 0, 0, 0, M(it.color, 'ceramique')), box(w - 2 * rim, 0.01, d - 2 * rim, 0, h * 0.85, 0, M(it.color, 'verre', { transparent: true, opacity: 0.6 })));
    return g;
  },
  spa(it) {
    const { w, d, h } = dims(it), g = G(); g.add(box(w, h * 0.97, d, 0, 0, 0, M(it.color, fin(it, 'bois'))), box(w * 0.9, 0.03, d * 0.9, 0, h * 0.97, 0, M('#3b3d40')));
    return g;
  },
  outshower(it) {
    const { w, d, h } = dims(it), g = G(), m = M(it.color, fin(it, 'metal'));
    g.add(box(w, 0.03, d, 0, 0, 0, M('#8a7a66', 'bois')), cyl(0.02, 0.02, h * 0.97, 0, 0.03, -d / 2 + 0.05, m), box(0.03, 0.03, d * 0.6, 0, h - 0.03, -d * 0.2, m));
    g.add(roundTop(Math.min(w, d) * 0.25, 0.02, h - 0.05, m)); g.children[g.children.length - 1].position.z = d * 0.1;
    return g;
  },
  bbq(it) {
    const { w, d, h } = dims(it), g = G(), m = M(it.color, fin(it, 'metal')), body = Math.min(0.4, h * 0.35);
    g.add(box(w * 0.65, body, d, 0, h - body, 0, m), box(w, 0.03, d * 0.8, 0, h - body - 0.02, 0, M('#5a5f66', 'metal'))); legs4(g, w * 0.65, d, h - body - 0.02, m, 0.03, 0.015);
    return g;
  },
  shed(it) {
    const { w, d, h } = dims(it), g = G(), m = M(it.color, fin(it, 'bois')), wall = h * 0.75;
    g.add(box(w, wall, d, 0, 0, 0, m)); const rg = new THREE.CylinderGeometry(0.001, Math.SQRT1_2, h - wall, 4); rg.rotateY(Math.PI / 4);
    const roof = new THREE.Mesh(rg, M('#3b3d40')); roof.position.y = wall + (h - wall) / 2; roof.scale.set(w, 1, d); roof.castShadow = true; g.add(roof);
    g.add(box(Math.min(0.9, w * 0.4), wall * 0.85, 0.01, 0, 0, d / 2 + 0.005, M('#00000030'))); return g;
  },
  gate(it) {
    const { w, d, h } = dims(it), g = G(), m = M(it.color, fin(it, 'metal')), t = Math.max(0.03, d);
    g.add(box(w, 0.05, t, 0, h * 0.1, 0, m), box(w, 0.05, t, 0, h - 0.05, 0, m));
    const n = Math.max(4, Math.round(it.w / 12)); for (let i = 0; i <= n; i++) g.add(box(0.025, h * 0.9, t * 0.6, -w / 2 + 0.0125 + ((w - 0.025) * i) / n, h * 0.1, 0, m));
    return g;
  },
  fence(it) {
    const { w, d, h } = dims(it), g = G(), m = M(it.color, fin(it, 'bois')), t = Math.max(0.02, d);
    const n = Math.max(3, Math.round(it.w / 12)); for (let i = 0; i < n; i++) g.add(box(w / n * 0.85, h, t, -w / 2 + (w * (i + 0.5)) / n, 0, 0, m));
    g.add(box(w, 0.06, t, 0, h * 0.2, -t, m), box(w, 0.06, t, 0, h * 0.75, -t, m)); return g;
  },
  // ── Garage et loisirs ────────────────────────────────────────────────────
  bikerack(it) {
    const { w, d, h } = dims(it), g = G(), m = M(it.color, fin(it, 'metal'));
    g.add(box(w, 0.03, d, 0, 0, 0, m)); const n = Math.max(2, Math.round(it.w / 30));
    for (let i = 0; i < n; i++) { const a = new THREE.Mesh(new THREE.TorusGeometry(Math.min(h, d) * 0.45, 0.008, 6, 20, Math.PI), m); a.rotation.y = Math.PI / 2; a.position.set(-w / 2 + (w * (i + 0.5)) / n, 0.03, 0); g.add(a); }
    return g;
  },
  bike(it) {
    const { w, d, h } = dims(it), g = G(), m = M(it.color, fin(it, 'metal')), r = Math.min(h * 0.33, w * 0.2), tyre = M('#151515');
    for (const s of [-1, 1]) { const wh = new THREE.Mesh(new THREE.TorusGeometry(r, 0.02, 8, 32), tyre); wh.position.set(s * (w / 2 - r - 0.02), r + 0.02, 0); g.add(wh); }
    const x0 = -(w / 2 - r - 0.02), x1 = w / 2 - r - 0.02;
    const tube = (a: [number, number], b: [number, number]) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); const t = box(0.03, l, 0.03, 0, 0, 0, m); t.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - l / 2, 0); t.rotation.z = -Math.atan2(b[0] - a[0], b[1] - a[1]); t.geometry.translate(0, 0, 0); g.add(t); };
    const bb: [number, number] = [0, r + 0.02], seat: [number, number] = [-0.12 * w / 1.75, h * 0.8], head: [number, number] = [x1 - r * 0.3, h * 0.85];
    tube([x0, r + 0.02], bb); tube(bb, seat); tube(seat, head); tube(bb, head); tube(head, [x1, r + 0.02]);
    g.add(box(0.2, 0.04, 0.08, seat[0], seat[1], 0, M('#151515')), box(0.03, 0.03, Math.min(d, 0.6), head[0], h - 0.04, 0, m));
    return g;
  },
  scooter(it) {
    const { w, d, h } = dims(it), g = G(), m = M(it.color, fin(it, 'metal')), r = 0.1;
    g.add(box(w * 0.65, 0.04, Math.min(d, 0.15), -w * 0.05, r, 0, m), cyl(0.018, 0.018, h - r, w / 2 - 0.12, r, 0, m), box(0.03, 0.03, d, w / 2 - 0.12, h - 0.03, 0, m));
    for (const x of [-w / 2 + r, w / 2 - r]) { const wh = new THREE.Mesh(new THREE.TorusGeometry(r * 0.8, 0.02, 8, 24), M('#151515')); wh.position.set(x, r, 0); g.add(wh); }
    return g;
  },
};

/** Libellés des formes ajoutées (pour la fiche objet). */
export const SHAPES_2_LABELS: [string, string][] = [
  ['cornersofa', "Canapé d'angle"], ['chaiselongue', 'Méridienne'], ['pouf', 'Pouf'], ['nesting', 'Tables gigognes'], ['sidetable', "Table d'appoint"], ['bench', 'Banc'], ['stool', 'Tabouret'], ['barstool', 'Tabouret de bar'], ['officechair', 'Fauteuil de bureau'],
  ['vitrine', 'Vitrine'], ['console', 'Console'], ['sideboard', 'Buffet / enfilade'], ['trolley', 'Desserte'], ['clothesrack', 'Portant'], ['wallcabinet', 'Meuble mural'], ['kbase', 'Meuble bas de cuisine / îlot'], ['kwall', 'Meuble haut de cuisine'], ['kcolumn', 'Colonne de cuisine'],
  ['workbench', 'Établi'], ['pegboard', 'Panneau à outils'], ['chest', 'Coffre'], ['headboard', 'Tête de lit'], ['mattress', 'Matelas / sommier'], ['floormirror', 'Miroir sur pied'], ['coatrack', 'Porte-manteau'], ['hooks', 'Patères'], ['screen', 'Paravent'],
  ['cornerdesk', "Bureau d'angle"], ['riser', "Support d'écran"], ['monitorarm', 'Bras articulé'], ['desklamp', 'Lampe de bureau'], ['vanity', 'Meuble vasque'], ['basin', 'Vasque'], ['bathtub', 'Baignoire'], ['shower', 'Douche'], ['glasspanel', 'Paroi / verrière'], ['toilet', 'Toilettes'],
  ['towelrail', 'Porte-serviettes'], ['basket', 'Panier'], ['sink', 'Évier'], ['faucet', 'Robinet'], ['slab', 'Plaque / plan / poutre'], ['swatch', 'Échantillon de revêtement'], ['photoframe', 'Cadre photo à poser'], ['clock', 'Horloge'], ['lantern', 'Photophore'], ['tray', 'Plateau'],
  ['books', 'Livres'], ['xmastree', 'Sapin'], ['trophy', 'Trophée'], ['ball', 'Ballon'], ['laptop', 'Ordinateur portable'], ['keyboard', 'Clavier'], ['phone', 'Téléphone / tablette'], ['bag', 'Sac'], ['climber', 'Plante grimpante'], ['succulent', 'Succulente'], ['bonsai', 'Bonsaï'],
  ['bouquet', 'Bouquet'], ['plantstand', 'Support de plante'], ['greenwall', 'Mur végétal'], ['hedge', 'Haie'], ['shrub', 'Arbuste'], ['roundrug', 'Tapis rond'], ['blind', 'Store'], ['chandelier', 'Lustre'], ['ceilinglight', 'Plafonnier'], ['spot', 'Spot'], ['ledstrip', 'Ruban LED'],
  ['stringlights', 'Guirlande'], ['fridge', 'Réfrigérateur'], ['oven', 'Four / micro-ondes'], ['hob', 'Plaque de cuisson'], ['hood', 'Hotte'], ['coffee', 'Machine à café / robot'], ['kettle', 'Bouilloire'], ['washer', 'Lave-linge / sèche-linge'], ['washertower', 'Colonne de lavage'],
  ['dryrack', 'Étendoir'], ['ironing', 'Table à repasser'], ['projector', 'Vidéoprojecteur'], ['soundbar', 'Barre de son'], ['tvbracket', 'Support TV'], ['fan', 'Ventilateur'], ['aircon', 'Climatiseur'], ['radiator', 'Radiateur'], ['fireplace', 'Cheminée'], ['stove', 'Poêle'],
  ['door', 'Porte'], ['window', 'Fenêtre'], ['skylight', 'Fenêtre de toit'], ['partition', 'Cloison'], ['stairs', 'Escalier droit'], ['stairsturn', 'Escalier tournant'], ['spiralstairs', 'Escalier hélicoïdal'], ['railing', 'Garde-corps'], ['handrail', 'Main courante'], ['column', 'Colonne'], ['niche', 'Niche'],
  ['lounger', 'Bain de soleil / transat'], ['hammock', 'Hamac'], ['pergola', 'Pergola'], ['fountain', 'Fontaine'], ['pool', 'Piscine / bassin'], ['spa', 'Spa'], ['outshower', 'Douche extérieure'], ['bbq', 'Barbecue'], ['shed', 'Abri de jardin'], ['gate', 'Portail'], ['fence', 'Clôture'],
  ['bikerack', 'Porte-vélos'], ['bike', 'Vélo'], ['scooter', 'Trottinette'],
];
