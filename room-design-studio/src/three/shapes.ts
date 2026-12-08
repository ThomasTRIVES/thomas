// Représentations géométriques proportionnelles pour les objets de la bibliothèque.
// Ce sont des volumes simplifiés aux cotes réelles, pas des reproductions exactes des produits.
import * as THREE from 'three';
import type { Item } from '../model/types';

const FINISH: Record<string, [number, number]> = { mat: [0.9, 0], bois: [0.65, 0], metal: [0.3, 0.8], tissu: [1, 0], laque: [0.25, 0.05], verre: [0.05, 0], ceramique: [0.35, 0] };
export function M(color: string, finish = 'mat', extra: Partial<THREE.MeshStandardMaterialParameters> = {}) {
  const [r, m] = FINISH[finish] ?? FINISH.mat;
  return new THREE.MeshStandardMaterial({ color, roughness: r, metalness: m, ...extra });
}
export function box(w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material) {
  const g = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); g.position.set(x, y + h / 2, z); g.castShadow = g.receiveShadow = true; return g;
}
export function cyl(rt: number, rb: number, h: number, x: number, y: number, z: number, m: THREE.Material, seg = 28) {
  const g = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m); g.position.set(x, y + h / 2, z); g.castShadow = g.receiveShadow = true; return g;
}
export function ell(rx: number, ry: number, rz: number, x: number, y: number, z: number, m: THREE.Material) {
  const s = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 14), m); s.scale.set(rx, ry, rz); s.position.set(x, y, z); s.castShadow = true; return s;
}
const cm = (v: number) => v / 100;
const dims = (it: Item) => ({ w: cm(it.w), d: cm(it.d), h: cm(it.h) });
const fin = (it: Item, def: string) => it.finish ?? def;

/** Feuillage générique (sphères) dans une enveloppe w × h × d, posé à partir de y0. */
export function foliage(g: THREE.Group, w: number, d: number, y0: number, hh: number, color: string, n = 8) {
  const leaf = M(color, 'mat');
  for (let i = 0; i < n; i++) {
    const t = i / Math.max(1, n - 1), a = i * 2.4, r = 0.22 * (1 - Math.abs(t - 0.45));
    g.add(ell(w * (0.22 + r * 0.4), hh / n * 1.5, d * (0.22 + r * 0.4), Math.sin(a) * w * r, y0 + hh * (0.12 + t * 0.76), Math.cos(a) * d * r, leaf));
  }
}

type Builder = (it: Item) => THREE.Group;
export const SHAPE_BUILDERS: Record<string, Builder> = {
  cylinder(it) { const { w, d, h } = dims(it), g = new THREE.Group(); const c = cyl(w / 2, w / 2, h, 0, 0, 0, M(it.color, fin(it, 'mat'))); c.scale.z = d / w; g.add(c); return g; },
  roundtable(it) {
    const { w, d, h } = dims(it), g = new THREE.Group(), m = M(it.color, fin(it, 'bois'));
    const top = cyl(w / 2, w / 2, 0.03, 0, h - 0.03, 0, m, 40); top.scale.z = d / w; g.add(top);
    g.add(cyl(0.035, 0.035, h - 0.05, 0, 0.02, 0, m), cyl(Math.min(w, d) * 0.25, Math.min(w, d) * 0.28, 0.02, 0, 0, 0, m));
    return g;
  },
  coffeetable(it) {
    const { w, d, h } = dims(it), g = new THREE.Group(), m = M(it.color, fin(it, 'bois'));
    g.add(box(w, 0.035, d, 0, h - 0.035, 0, m), box(w - 0.06, 0.02, d - 0.06, 0, Math.min(0.1, h * 0.25), 0, m));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(box(0.04, h - 0.035, 0.04, sx * (w / 2 - 0.04), 0, sz * (d / 2 - 0.04), m));
    return g;
  },
  armchair(it) {
    const { w, d, h } = dims(it), g = new THREE.Group(), m = M(it.color, fin(it, 'tissu')), seat = Math.min(0.45, h * 0.52);
    g.add(box(w - 0.24, 0.14, d - 0.16, 0, seat - 0.14, 0.04, m), box(w, seat - 0.14, d, 0, 0.1, 0, m));
    g.add(box(w, h - 0.1, 0.16, 0, 0.1, -d / 2 + 0.08, m));
    for (const s of [-1, 1]) g.add(box(0.12, Math.min(h * 0.75, seat + 0.2) - 0.1, d, s * (w / 2 - 0.06), 0.1, 0, m));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(box(0.035, 0.1, 0.035, sx * (w / 2 - 0.05), 0, sz * (d / 2 - 0.05), M('#2b2b2d', 'bois')));
    return g;
  },
  wallshelf(it) { const { w, d, h } = dims(it), g = new THREE.Group(); g.add(box(w, Math.max(0.015, h), d, 0, 0, 0, M(it.color, fin(it, 'bois')))); return g; },
  tvstand(it) {
    const { w, d, h } = dims(it), g = new THREE.Group(), m = M(it.color, fin(it, 'laque'));
    const legs = Math.min(0.12, h * 0.2);
    g.add(box(w, h - legs, d, 0, legs, 0, m));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(box(0.03, legs, 0.03, sx * (w / 2 - 0.05), 0, sz * (d / 2 - 0.05), M('#2b2b2d', 'metal')));
    const n = Math.max(2, Math.round(it.w / 60));
    for (let i = 1; i < n; i++) g.add(box(0.004, h - legs - 0.02, 0.004, -w / 2 + (w * i) / n, legs + 0.01, d / 2 + 0.001, M('#00000040')));
    return g;
  },
  canvas(it) {
    const { w, d, h } = dims(it), g = new THREE.Group();
    g.add(box(w, h, Math.max(0.015, d), 0, 0, 0, M('#efe7da', 'tissu')));
    const c = document.createElement('canvas'); c.width = 128; c.height = 128; const x = c.getContext('2d')!;
    const gr = x.createLinearGradient(0, 0, 128, 128); gr.addColorStop(0, it.color); gr.addColorStop(1, it.color2 ?? '#efe7da'); x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
    x.globalAlpha = 0.35; x.fillStyle = '#ffffff'; x.beginPath(); x.arc(80, 50, 26, 0, 7); x.fill();
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: new THREE.CanvasTexture(c), roughness: 0.95 }));
    p.position.set(0, h / 2, Math.max(0.015, d) / 2 + 0.001); g.add(p);
    return g;
  },
  pendant(it) {
    const { w, d, h } = dims(it), g = new THREE.Group(), m = M(it.color, fin(it, 'metal'));
    const shade = Math.min(h, Math.max(0.12, w * 0.6));
    g.add(cyl(0.004, 0.004, h - shade, 0, shade, 0, M('#1c1c1e')));
    const s = cyl(w * 0.12, w / 2, shade, 0, 0, 0, M(it.color, fin(it, 'metal'), { side: THREE.DoubleSide })); s.scale.z = d / w; g.add(s);
    g.add(ell(0.03, 0.03, 0.03, 0, 0.03, 0, M('#fff6e0', 'mat', { emissive: it.light?.on ? '#ffe2b0' : '#000', emissiveIntensity: 1 })));
    if (it.light?.on) { const p = new THREE.PointLight(new THREE.Color(it.light.color), 7 * it.light.level, 7, 1.6); p.position.set(0, -0.05, 0); g.add(p); }
    void m; return g;
  },
  candle(it) {
    const { w, h } = dims(it), g = new THREE.Group();
    g.add(cyl(w / 2, w / 2, h * 0.9, 0, 0, 0, M(it.color, 'mat')), cyl(0.003, 0.006, h * 0.12, 0, h * 0.9, 0, M('#ffcf6b', 'mat', { emissive: '#ffb347', emissiveIntensity: 1.2 })));
    return g;
  },
  vase(it) {
    const { w, d, h } = dims(it), g = new THREE.Group();
    const pts: THREE.Vector2[] = [];
    for (let i = 0; i <= 12; i++) { const t = i / 12; pts.push(new THREE.Vector2(w / 2 * (0.55 + 0.45 * Math.sin(Math.PI * (0.15 + t * 0.75))) * (t > 0.92 ? 0.7 : 1), t * h)); }
    const v = new THREE.Mesh(new THREE.LatheGeometry(pts, 32), M(it.color, fin(it, 'ceramique'), { side: THREE.DoubleSide })); v.scale.z = d / w; v.castShadow = true; g.add(v);
    return g;
  },
  sculpture(it) {
    const { w, d, h } = dims(it), g = new THREE.Group(), m = M(it.color, fin(it, 'ceramique'));
    g.add(box(w * 0.7, h * 0.12, d * 0.7, 0, 0, 0, m));
    const k = new THREE.Mesh(new THREE.TorusKnotGeometry(Math.min(w, h) * 0.22, Math.min(w, h) * 0.07, 80, 12), m); k.position.y = h * 0.55; k.scale.z = d / w; k.castShadow = true; g.add(k);
    return g;
  },
  decor(it) {
    const { w, d, h } = dims(it), g = new THREE.Group(), m = M(it.color, fin(it, 'ceramique'));
    g.add(box(w, h * 0.6, d, 0, 0, 0, m), ell(Math.min(w, d) * 0.3, h * 0.25, Math.min(w, d) * 0.3, 0, h * 0.75, 0, m));
    return g;
  },
  smallplant(it) {
    const { w, d, h } = dims(it), g = new THREE.Group(); const ph = h * 0.4;
    g.add(cyl(w * 0.4, w * 0.32, ph, 0, 0, 0, M(it.color2 ?? '#efe7da', 'ceramique')));
    foliage(g, w, d, ph * 0.8, h - ph * 0.8, it.color, 5); return g;
  },
  plant(it) {
    const { w, d, h } = dims(it), g = new THREE.Group(); const ph = Math.min(h * 0.28, 0.45);
    g.add(cyl(w * 0.3, w * 0.24, ph, 0, 0, 0, M(it.color2 ?? '#d6c7b0', 'ceramique')));
    g.add(cyl(0.012, 0.015, h * 0.5, 0, ph, 0, M('#6b4a32', 'bois')));
    foliage(g, w, d, ph, h - ph, it.color, 9); return g;
  },
  tree(it) {
    const { w, d, h } = dims(it), g = new THREE.Group(); const ph = Math.min(h * 0.2, 0.45);
    g.add(cyl(Math.min(w, d) * 0.25, Math.min(w, d) * 0.2, ph, 0, 0, 0, M(it.color2 ?? '#8a7a66', 'ceramique')));
    g.add(cyl(0.025, 0.04, h * 0.6, 0, ph, 0, M('#6b4a32', 'bois')));
    foliage(g, w, d, ph + h * 0.3, h - ph - h * 0.3, it.color, 10); return g;
  },
  hangingplant(it) {
    const { w, d, h } = dims(it), g = new THREE.Group(); const ph = Math.min(0.2, h * 0.3);
    g.add(cyl(0.002, 0.002, h * 0.35, 0, h * 0.65, 0, M('#d6c7b0')));
    g.add(cyl(w * 0.35, w * 0.28, ph, 0, h * 0.65 - ph, 0, M(it.color2 ?? '#efe7da', 'ceramique')));
    const leaf = M(it.color, 'mat');
    for (let i = 0; i < 9; i++) { const a = i * 0.7; g.add(ell(0.035, h * 0.18, 0.035, Math.sin(a) * w * 0.35, h * 0.65 - ph - h * 0.12 * (1 + (i % 3)), Math.cos(a) * d * 0.35, leaf)); }
    return g;
  },
  cactus(it) {
    const { w, d, h } = dims(it), g = new THREE.Group(); const ph = h * 0.3;
    g.add(cyl(w * 0.45, w * 0.38, ph, 0, 0, 0, M(it.color2 ?? '#c4572b', 'ceramique')));
    const m = M(it.color, 'mat'); g.add(ell(w * 0.22, (h - ph) / 2, d * 0.22, 0, ph + (h - ph) / 2, 0, m), ell(w * 0.1, (h - ph) * 0.22, d * 0.1, w * 0.22, ph + (h - ph) * 0.55, 0, m));
    return g;
  },
  planter(it) {
    const { w, d, h } = dims(it), g = new THREE.Group();
    g.add(box(w, h * 0.7, d, 0, 0, 0, M(it.color, fin(it, 'ceramique'))));
    foliage(g, w * 0.9, d, h * 0.55, h * 0.45, '#4f6b4a', 6); return g;
  },
  pot(it) {
    const { w, d, h } = dims(it), g = new THREE.Group(); const p = cyl(w / 2, w * 0.38, h, 0, 0, 0, M(it.color, fin(it, 'ceramique'))); p.scale.z = d / w; g.add(p); return g;
  },
  curtain(it) {
    const { w, d, h } = dims(it), g = new THREE.Group(), m = M(it.color, 'tissu', { side: THREE.DoubleSide });
    const n = Math.max(6, Math.round(it.w / 12)), geo = new THREE.PlaneGeometry(w, h, n * 4, 1), pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setZ(i, Math.sin((pos.getX(i) / w) * n * Math.PI * 2) * Math.max(0.01, d * 0.4));
    geo.computeVertexNormals(); const p = new THREE.Mesh(geo, m); p.position.y = h / 2; p.castShadow = true; g.add(p);
    g.add(cyl(0.01, 0.01, w + 0.1, 0, 0, 0, M('#2b2b2d', 'metal')).rotateZ(Math.PI / 2)); g.children[1].position.set(0, h, 0);
    return g;
  },
  cushion(it) { const { w, d, h } = dims(it), g = new THREE.Group(); g.add(ell(w / 2, h / 2, d / 2, 0, h / 2, 0, M(it.color, 'tissu'))); return g; },
  plaid(it) {
    const { w, d, h } = dims(it), g = new THREE.Group(), m = M(it.color, 'tissu');
    g.add(box(w, Math.max(0.01, h * 0.5), d, 0, 0, 0, m), box(w, Math.max(0.01, h * 0.5), d * 0.5, 0, h * 0.5, -d * 0.2, m)); return g;
  },
  bedding(it) { const { w, d, h } = dims(it), g = new THREE.Group(); g.add(box(w, Math.max(0.01, h), d, 0, 0, 0, M(it.color, 'tissu'))); return g; },
  tv(it) {
    const { w, d, h } = dims(it), g = new THREE.Group();
    g.add(box(w, h, Math.max(0.02, Math.min(d, 0.06)), 0, 0, 0, M(it.color, 'laque')));
    const s = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.02, h - 0.02), new THREE.MeshStandardMaterial({ color: '#0b0d10', roughness: 0.15, metalness: 0.3 }));
    s.position.set(0, h / 2, Math.max(0.02, Math.min(d, 0.06)) / 2 + 0.001); g.add(s); return g;
  },
  monitor(it) {
    const { w, d, h } = dims(it), g = new THREE.Group(), m = M(it.color, 'laque'); const sh = h * 0.72;
    g.add(box(w * 0.35, 0.015, Math.min(d, 0.2), 0, 0, 0, m), box(0.04, h - sh * 0.8, 0.03, 0, 0.015, -Math.min(d, 0.2) * 0.25, m));
    g.add(box(w, sh, 0.025, 0, h - sh, 0, m));
    const s = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.015, sh - 0.015), new THREE.MeshStandardMaterial({ color: '#0b0d10', roughness: 0.15 })); s.position.set(0, h - sh / 2, 0.0135); g.add(s);
    return g;
  },
  computer(it) {
    const { w, d, h } = dims(it), g = new THREE.Group();
    g.add(box(w, h, d, 0, 0, 0, M(it.color, 'laque')), box(w * 0.5, 0.004, 0.004, 0, h * 0.85, d / 2 + 0.001, M('#4aa3ff', 'mat', { emissive: '#4aa3ff', emissiveIntensity: 0.8 })));
    return g;
  },
  speaker(it) {
    const { w, d, h } = dims(it), g = new THREE.Group(), r = Math.min(w, h) * 0.28;
    g.add(box(w, h, d, 0, 0, 0, M(it.color, 'mat')));
    const c1 = cyl(r, r, 0.01, 0, 0, 0, M('#111', 'mat')); c1.rotation.x = Math.PI / 2; c1.position.set(0, h * 0.35, d / 2 + 0.003);
    const c2 = cyl(r * 0.45, r * 0.45, 0.01, 0, 0, 0, M('#111', 'mat')); c2.rotation.x = Math.PI / 2; c2.position.set(0, h * 0.78, d / 2 + 0.003);
    g.add(c1, c2); return g;
  },
  appliance(it) {
    const { w, d, h } = dims(it), g = new THREE.Group();
    g.add(box(w, h, d, 0, 0, 0, M(it.color, 'laque')), box(w * 0.04, h * 0.25, 0.02, w * 0.4, h * 0.6, d / 2 + 0.01, M('#9aa0a6', 'metal')));
    if (it.h > 120) g.add(box(w - 0.01, 0.004, 0.004, 0, h * 0.62, d / 2 + 0.001, M('#00000040')));
    return g;
  },
  parasol(it) {
    const { w, d, h } = dims(it), g = new THREE.Group();
    g.add(cyl(0.25, 0.28, 0.06, 0, 0, 0, M('#3b3d40', 'mat')), cyl(0.02, 0.02, h - 0.06, 0, 0.06, 0, M('#8a7a66', 'bois')));
    const c = new THREE.Mesh(new THREE.ConeGeometry(w / 2, Math.min(0.6, h * 0.22), 8, 1, true), M(it.color, 'tissu', { side: THREE.DoubleSide }));
    c.position.y = h - Math.min(0.6, h * 0.22) / 2; c.scale.z = d / w; c.castShadow = true; g.add(c); return g;
  },
  bollard(it) {
    const { w, h } = dims(it), g = new THREE.Group();
    g.add(cyl(w / 2, w / 2, h * 0.85, 0, 0, 0, M(it.color, 'metal')), cyl(w / 2 * 0.95, w / 2 * 0.95, h * 0.15, 0, h * 0.85, 0, M('#fff6e0', 'mat', { emissive: it.light?.on ? '#ffe2b0' : '#000', emissiveIntensity: 0.9 })));
    if (it.light?.on) { const p = new THREE.PointLight(new THREE.Color(it.light.color), 3 * it.light.level, 4, 1.6); p.position.set(0, h * 0.9, 0); g.add(p); }
    return g;
  },
};
