import * as THREE from 'three';
import type { Item } from '../model/types';
import { artTexture, jerseyPlaceholder, photoTexture } from './textures';
import { SHAPE_BUILDERS } from './shapes';
import { SHAPE_BUILDERS_2 } from './shapes2';
import { attachModel } from './models';

const FINISH: Record<string, [number, number]> = { mat: [0.9, 0], bois: [0.65, 0], metal: [0.3, 0.8], tissu: [1, 0], laque: [0.25, 0.05] };
function M(color: string, finish = 'mat', extra: Partial<THREE.MeshStandardMaterialParameters> = {}) {
  const [r, m] = FINISH[finish] ?? FINISH.mat;
  return new THREE.MeshStandardMaterial({ color, roughness: r, metalness: m, ...extra });
}
/** Boîte dont le centre bas est (x, y, z) — unités mètres. */
function box(w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material) {
  const g = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  g.position.set(x, y + h / 2, z); g.castShadow = g.receiveShadow = true; return g;
}
function cyl(rt: number, rb: number, h: number, x: number, y: number, z: number, m: THREE.Material, seg = 24) {
  const g = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m);
  g.position.set(x, y + h / 2, z); g.castShadow = true; return g;
}
const cm = (v: number) => v / 100;

export interface BuildCtx { onTexture: () => void }

function addLight(g: THREE.Group, it: Item, pos: THREE.Vector3, spot = false, target?: THREE.Vector3) {
  if (!it.light?.on) return;
  const k = it.light.level;
  const col = new THREE.Color(it.light.color);
  if (spot) {
    const s = new THREE.SpotLight(col, 14 * k, 6, Math.PI / 5, 0.5, 1.5);
    s.position.copy(pos); s.target.position.copy(target ?? pos.clone().add(new THREE.Vector3(0, -1, 0)));
    g.add(s, s.target);
  } else {
    const p = new THREE.PointLight(col, 7 * k, 7, 1.6); p.position.copy(pos); g.add(p);
  }
}

type Builder = (it: Item, ctx: BuildCtx) => THREE.Group;
const B: Record<string, Builder> = {
  bed(it) {
    const g = new THREE.Group(), w = cm(it.w), d = cm(it.d), h = cm(it.h);
    const wood = M(it.color, 'bois'), tex = M(it.color2 ?? '#efeae0', 'tissu');
    const baseH = Math.min(0.3, h * 0.35);
    g.add(box(w, baseH, d, 0, 0.06, 0, wood));
    g.add(box(w - 0.04, 0.2, d - 0.06, 0, 0.06 + baseH, 0.02, M('#f4f1ea', 'tissu')));
    g.add(box(w, h, 0.07, 0, 0, -d / 2 + 0.035, wood));        // tête de lit
    g.add(box(w - 0.02, 0.05, d * 0.62, 0, 0.06 + baseH + 0.2, d * 0.17, tex)); // couette
    for (const s of [-1, 1]) g.add(box(w * 0.36, 0.1, 0.38, s * w * 0.24, 0.06 + baseH + 0.2, -d / 2 + 0.3, M('#ffffff', 'tissu')));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(box(0.05, 0.06, 0.05, sx * (w / 2 - 0.05), 0, sz * (d / 2 - 0.05), wood));
    return g;
  },
  wardrobe(it) {
    const g = new THREE.Group(), w = cm(it.w), d = cm(it.d), h = cm(it.h);
    const body = M(it.color, 'laque'), line = M('#00000040', 'mat'), hdl = M('#2b2b2d', 'metal');
    g.add(box(w, h, d, 0, 0, 0, body));
    const doors = Math.max(2, Math.round(it.w / 50));
    for (let i = 1; i < doors; i++) g.add(box(0.004, h - 0.04, 0.004, -w / 2 + (w * i) / doors, 0.02, d / 2 + 0.001, line));
    for (let i = 0; i < doors; i++) {
      const cx = -w / 2 + (w * (i + 0.5)) / doors, side = i % 2 === 0 ? 1 : -1;
      g.add(box(0.012, 0.3, 0.012, cx + side * (w / doors / 2 - 0.04), h * 0.45, d / 2 + 0.01, hdl));
    }
    return g;
  },
  dressing(it) {
    const g = new THREE.Group(), w = cm(it.w), d = cm(it.d), h = cm(it.h), m = M(it.color, 'bois');
    g.add(box(0.025, h, d, -w / 2 + 0.0125, 0, 0, m), box(0.025, h, d, w / 2 - 0.0125, 0, 0, m), box(w, 0.025, d, 0, h - 0.025, 0, m), box(w, 0.08, d, 0, 0, 0, m));
    g.add(box(w, h, 0.01, 0, 0, -d / 2 + 0.005, M('#00000020')));
    g.add(box(0.025, h, d, 0, 0, 0, m));
    for (let i = 1; i <= 5; i++) g.add(box(w / 2 - 0.04, 0.02, d - 0.02, -w / 4, (h * i) / 6, 0, m));
    g.add(cyl(0.012, 0.012, w / 2 - 0.04, w / 4, h * 0.82, 0, M('#2b2b2d', 'metal')).rotateZ(Math.PI / 2));
    const rod = g.children[g.children.length - 1]; rod.position.set(w / 4, h * 0.82, 0);
    return g;
  },
  desk(it) {
    const g = new THREE.Group(), w = cm(it.w), d = cm(it.d), h = cm(it.h), m = M(it.color, 'bois'), leg = M('#2b2b2d', 'metal');
    g.add(box(w, 0.03, d, 0, h - 0.03, 0, m));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(box(0.04, h - 0.03, 0.04, sx * (w / 2 - 0.05), 0, sz * (d / 2 - 0.05), leg));
    g.add(box(0.4, 0.4, d - 0.1, w / 2 - 0.27, h - 0.43, 0, m));
    return g;
  },
  sofa(it) {
    const g = new THREE.Group(), w = cm(it.w), d = cm(it.d), h = cm(it.h), m = M(it.color, 'tissu');
    g.add(box(w, 0.2, d, 0, 0.08, 0, m), box(w, h - 0.28, 0.22, 0, 0.28, -d / 2 + 0.11, m));
    for (const s of [-1, 1]) g.add(box(0.16, 0.34, d, s * (w / 2 - 0.08), 0.28, 0, m));
    const n = Math.max(2, Math.round(it.w / 75));
    for (let i = 0; i < n; i++) g.add(box((w - 0.32) / n - 0.01, 0.14, d - 0.3, -(w - 0.32) / 2 + ((w - 0.32) / n) * (i + 0.5), 0.28, 0.08, M(it.color, 'tissu')));
    for (const sx of [-1, 1]) g.add(box(0.04, 0.08, 0.04, sx * (w / 2 - 0.06), 0, d / 2 - 0.06, M('#2b2b2d')), box(0.04, 0.08, 0.04, sx * (w / 2 - 0.06), 0, -d / 2 + 0.06, M('#2b2b2d')));
    return g;
  },
  table(it) {
    const g = new THREE.Group(), w = cm(it.w), d = cm(it.d), h = cm(it.h), m = M(it.color, 'bois');
    g.add(box(w, 0.03, d, 0, h - 0.03, 0, m));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(box(0.05, h - 0.03, 0.05, sx * (w / 2 - 0.06), 0, sz * (d / 2 - 0.06), m));
    return g;
  },
  chair(it) {
    const g = new THREE.Group(), w = cm(it.w), d = cm(it.d), h = cm(it.h), m = M(it.color, 'bois'), seatH = h * 0.52;
    g.add(box(w, 0.04, d, 0, seatH, 0, m), box(w, h - seatH - 0.04, 0.03, 0, seatH + 0.04, -d / 2 + 0.015, m));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(box(0.035, seatH, 0.035, sx * (w / 2 - 0.03), 0, sz * (d / 2 - 0.03), m));
    return g;
  },
  shelf(it) {
    const g = new THREE.Group(), w = cm(it.w), d = cm(it.d), h = cm(it.h), m = M(it.color, 'bois');
    g.add(box(0.02, h, d, -w / 2 + 0.01, 0, 0, m), box(0.02, h, d, w / 2 - 0.01, 0, 0, m), box(w, h, 0.008, 0, 0, -d / 2 + 0.004, M('#00000018')));
    const n = Math.max(3, Math.round(it.h / 35));
    for (let i = 0; i <= n; i++) g.add(box(w - 0.04, 0.02, d, 0, ((h - 0.02) * i) / n, 0, m));
    return g;
  },
  dresser(it) {
    const g = new THREE.Group(), w = cm(it.w), d = cm(it.d), h = cm(it.h), m = M(it.color, 'laque');
    g.add(box(w, h - 0.08, d, 0, 0.08, 0, m));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(box(0.04, 0.08, 0.04, sx * (w / 2 - 0.05), 0, sz * (d / 2 - 0.05), M('#2b2b2d')));
    const n = it.h < 60 ? 1 : 3, dh = (h - 0.1) / n;
    for (let i = 0; i < n; i++) {
      g.add(box(w - 0.04, 0.004, 0.004, 0, 0.08 + dh * (i + 1) - 0.02, d / 2 + 0.001, M('#00000040')));
      g.add(box(0.12, 0.012, 0.012, 0, 0.08 + dh * (i + 0.5), d / 2 + 0.01, M('#2b2b2d', 'metal')));
    }
    return g;
  },
  floorlamp(it) {
    const g = new THREE.Group(), h = cm(it.h), m = M(it.color, 'metal');
    g.add(cyl(0.16, 0.18, 0.02, 0, 0, 0, m), cyl(0.012, 0.012, h - 0.3, 0, 0.02, 0, m));
    g.add(cyl(0.12, 0.2, 0.28, 0, h - 0.3, 0, M(it.color2 ?? '#f1e6d0', 'tissu', { emissive: it.light?.on ? '#ffe2b0' : '#000', emissiveIntensity: 0.55, side: THREE.DoubleSide })));
    addLight(g, it, new THREE.Vector3(0, h - 0.18, 0));
    return g;
  },
  bedlamp(it) {
    const g = new THREE.Group(), h = cm(it.h), m = M(it.color, 'metal');
    g.add(cyl(0.07, 0.08, 0.02, 0, 0, 0, m), cyl(0.025, 0.04, h * 0.5, 0, 0.02, 0, m));
    g.add(cyl(0.07, 0.11, h * 0.42, 0, h * 0.55, 0, M(it.color2 ?? '#f1e6d0', 'tissu', { emissive: it.light?.on ? '#ffe2b0' : '#000', emissiveIntensity: 0.6, side: THREE.DoubleSide })));
    addLight(g, it, new THREE.Vector3(0, h * 0.7, 0));
    return g;
  },
  rail(it) {
    const g = new THREE.Group(), w = cm(it.w), h = cm(it.h), m = M(it.color, 'metal');
    g.add(box(w, 0.025, 0.03, 0, h - 0.025, 0, m));
    const n = 3;
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + (w * (i + 0.5)) / n;
      const head = cyl(0.03, 0.04, 0.09, x, 0.03, 0, m); g.add(head);
      addLight(g, it, new THREE.Vector3(x, 0.04, 0.0), true, new THREE.Vector3(x, -3, -1.2));
    }
    return g;
  },
  sconce(it) {
    const g = new THREE.Group(), h = cm(it.h), w = cm(it.w), m = M(it.color, 'metal');
    g.add(box(w * 0.5, h * 0.5, 0.02, 0, h * 0.25, -cm(it.d) / 2 + 0.01, m));
    g.add(cyl(0.05, 0.07, h * 0.5, 0, h * 0.35, -0.01, M(it.color2 ?? '#f1e6d0', 'tissu', { emissive: it.light?.on ? '#ffe2b0' : '#000', emissiveIntensity: 0.5 })));
    addLight(g, it, new THREE.Vector3(0, h * 0.6, 0.12));
    return g;
  },
  rug(it) {
    const g = new THREE.Group(); g.add(box(cm(it.w), Math.max(0.01, cm(it.h)), cm(it.d), 0, 0, 0, M(it.color, 'tissu'))); return g;
  },
  plant(it) {
    const g = new THREE.Group(), h = cm(it.h), w = cm(it.w);
    g.add(cyl(w * 0.3, w * 0.22, h * 0.25, 0, 0, 0, M(it.color2 ?? '#d6c7b0', 'mat')));
    const leaf = M(it.color, 'mat');
    for (let i = 0; i < 7; i++) {
      const s = new THREE.Mesh(new THREE.SphereGeometry(w * (0.28 - i * 0.015), 14, 12), leaf);
      s.position.set(Math.sin(i * 2.4) * w * 0.15, h * (0.38 + i * 0.09), Math.cos(i * 2.4) * w * 0.15); s.castShadow = true; g.add(s);
    }
    return g;
  },
  mirror(it) {
    const g = new THREE.Group(), w = cm(it.w), h = cm(it.h), d = cm(it.d), m = M(it.color, 'metal');
    g.add(box(w, h, d, 0, 0, 0, m));
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.04, h - 0.04), new THREE.MeshStandardMaterial({ color: '#dfe6ea', metalness: 1, roughness: 0.05 }));
    p.position.set(0, h / 2, d / 2 + 0.001); g.add(p);
    return g;
  },
  cube(it) {
    const g = new THREE.Group(); g.add(box(cm(it.w), cm(it.h), cm(it.d), 0, 0, 0, M(it.color, 'laque'))); return g;
  },
  cubeshelf(it) {
    const g = new THREE.Group(), w = cm(it.w), d = cm(it.d), h = cm(it.h), m = M(it.color, 'laque'), n = 4;
    g.add(box(w, h, 0.01, 0, 0, -d / 2 + 0.005, M('#00000020')));
    for (let i = 0; i <= n; i++) g.add(box(0.02, h, d, -w / 2 + 0.01 + ((w - 0.02) * i) / n, 0, 0, m), box(w, 0.02, d, 0, ((h - 0.02) * i) / n, 0, m));
    return g;
  },
  'art-frame'(it, ctx) { return frame(it, ctx, false); },
  'jersey-frame'(it, ctx) { return frame(it, ctx, true); },
};

function frame(it: Item, ctx: BuildCtx, jersey: boolean) {
  const g = new THREE.Group();
  const mo = cm(it.moulding ?? 2), w = cm(it.w), h = cm(it.h), d = cm(it.d);
  const ow = w + 2 * mo, oh = h + 2 * mo;
  const fm = M(it.color, 'bois');
  const reserved = it.jersey?.kind === 'futur';
  if (reserved) { fm.transparent = true; fm.opacity = 0.35; }
  g.add(box(ow, mo, d, 0, 0, 0, fm), box(ow, mo, d, 0, oh - mo, 0, fm), box(mo, h, d, -ow / 2 + mo / 2, mo, 0, fm), box(mo, h, d, ow / 2 - mo / 2, mo, 0, fm));
  const landscape = it.w > it.h;
  let map: THREE.Texture | null = null;
  if (jersey && it.jersey) {
    if (it.jersey.photo) map = photoTexture(it.jersey.photo, ctx.onTexture);
    if (!map) map = jerseyPlaceholder(it.jersey.kind, it.jersey.index, landscape, it.color2 ?? '#efeae0');
  } else map = artTexture(it.color2 ?? '#d6c7b0');
  const art = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map, roughness: 0.9 }));
  art.position.set(0, mo + h / 2, -d / 2 + 0.004); g.add(art);
  const back = box(w, h, 0.004, 0, mo, -d / 2, M('#efeae0')); g.add(back);
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshPhysicalMaterial({ color: '#ffffff', transparent: true, opacity: 0.07, roughness: 0.05, metalness: 0, clearcoat: 1 }));
  glass.position.set(0, mo + h / 2, d / 2 - 0.002); g.add(glass);
  return g;
}

export function buildItem(it: Item, ctx: BuildCtx): THREE.Group {
  let g: THREE.Group;
  if (it.custom && it.repr !== 'simple') { // modèle 3D importé : volume d'attente aux cotes, remplacé dès que le modèle est chargé
    g = new THREE.Group();
    const ph = box(cm(it.w), cm(it.h), cm(it.d), 0, 0, 0, M(it.color, 'mat', { transparent: true, opacity: 0.35 }));
    g.add(ph); attachModel(g, it.custom.glbKey, it.custom.format ?? 'glb', cm(it.w), cm(it.h), cm(it.d), ph, ctx.onTexture);
  } else {
    const f = it.repr === 'simple' ? B.cube : B[it.type] ?? SHAPE_BUILDERS[it.type] ?? SHAPE_BUILDERS_2[it.type] ?? B.cube;
    g = f(it, ctx);
  }
  if (it.dimsUnknown) { // cotes inconnues : volume indicatif, translucide et entouré d'un cadre pointillé
    g.traverse((c) => { const m = c as THREE.Mesh; if (m.isMesh) for (const mt of (Array.isArray(m.material) ? m.material : [m.material]) as THREE.MeshStandardMaterial[]) { mt.transparent = true; mt.opacity = Math.min(mt.opacity, 0.45); } });
    const e = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(cm(it.w), cm(it.h), cm(it.d))), new THREE.LineDashedMaterial({ color: '#c46a00', dashSize: 0.04, gapSize: 0.03 }));
    e.position.y = cm(it.h) / 2; e.computeLineDistances(); g.add(e);
  }
  g.name = it.name;
  g.userData = { itemId: it.id, item: { ...it, jersey: it.jersey ? { ...it.jersey, photo: it.jersey.photo ? '[photo]' : undefined } : undefined } };
  return g;
}
