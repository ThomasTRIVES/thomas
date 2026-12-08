// Vignettes 3D générées localement (un seul moteur WebGL partagé, rendu à la demande, mis en cache).
// Elles servent de visuel aux sous-catégories et aux objets sans photo : c'est la forme 3D
// réellement utilisée dans la scène, aux cotes de la fiche (pas une image de produit).
import * as THREE from 'three';
import type { Item } from '../model/types';
import { buildItem } from './furniture';
import { disposeGroup } from './buildRoom';
import { floorTexture, wallTexture } from './textures';

const SIZE = 192;
let renderer: THREE.WebGLRenderer | null | undefined;
const cache = new Map<string, string>();
const waiting = new Map<string, Promise<string | null>>();
let chain: Promise<unknown> = Promise.resolve();

function getRenderer() {
  if (renderer !== undefined) return renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(1); renderer.setSize(SIZE, SIZE); renderer.outputColorSpace = THREE.SRGBColorSpace;
  } catch { renderer = null; }
  return renderer;
}

function scene() {
  const s = new THREE.Scene();
  s.add(new THREE.HemisphereLight('#ffffff', '#b9ae9a', 1.35));
  const sun = new THREE.DirectionalLight('#fff3df', 2.1); sun.position.set(2, 4, 3); s.add(sun);
  const fill = new THREE.DirectionalLight('#dfe8ff', 0.6); fill.position.set(-3, 1, -2); s.add(fill);
  return s;
}

function render(item: Item, surf?: { kind: 'sol' | 'mur'; tex: string }): string | null {
  const r = getRenderer(); if (!r) return null;
  const sc = scene(); let obj: THREE.Object3D;
  if (surf) { // revêtement : échantillon 1 m × 1 m avec la vraie texture appliquée dans la pièce
    const tex = surf.kind === 'sol' ? floorTexture(surf.tex, item.color, 100, 100) : wallTexture(surf.tex, item.color);
    const mt = new THREE.MeshStandardMaterial({ color: tex ? '#ffffff' : item.color, map: tex?.clone() ?? null, roughness: 0.8 });
    if (mt.map) { mt.map.repeat.set(1, 1); mt.map.needsUpdate = true; }
    obj = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 0.03), mt);
    obj.rotation.set(surf.kind === 'sol' ? -1.05 : -0.25, 0.5, 0); obj.position.y = 0.5;
  } else obj = buildItem({ ...item, x: 0, y: 0, z: 0, rotY: 0, mount: undefined, dimsUnknown: undefined, custom: undefined, light: item.light ? { ...item.light, on: false } : undefined }, { onTexture: () => undefined });
  sc.add(obj);
  const box = new THREE.Box3().setFromObject(obj); const size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
  const rad = Math.max(0.02, size.length() / 2);
  const cam = new THREE.PerspectiveCamera(30, 1, rad / 50, rad * 50);
  const dir = new THREE.Vector3(1.1, 0.75, 1.6).normalize();
  cam.position.copy(c).addScaledVector(dir, rad / Math.sin((15 * Math.PI) / 180) * 1.02); cam.lookAt(c);
  r.setClearColor(0x000000, 0); r.clear(); r.render(sc, cam);
  const url = r.domElement.toDataURL('image/png');
  disposeGroup(sc); return url;
}

export const thumbKey = (it: Item, surf?: { kind: string; tex: string }) => [it.type, Math.round(it.w), Math.round(it.d), Math.round(it.h), it.color, it.color2 ?? '', it.finish ?? '', it.repr ?? '', surf?.kind ?? '', surf?.tex ?? ''].join('|');

/** Vignette (data URL PNG) de la forme 3D d'un objet ; null si WebGL est indisponible. */
export function thumbFor(item: Item, surf?: { kind: 'sol' | 'mur'; tex: string }): Promise<string | null> {
  const k = thumbKey(item, surf);
  const hit = cache.get(k); if (hit) return Promise.resolve(hit);
  const w = waiting.get(k); if (w) return w;
  const p = (chain = chain.then(() => new Promise<string | null>((res) => {
    // laisse respirer l'interface entre deux rendus
    const run = () => { let u: string | null = null; try { u = render(item, surf); } catch { u = null; } if (u) cache.set(k, u); waiting.delete(k); res(u); };
    if ('requestIdleCallback' in window) (window as any).requestIdleCallback(run, { timeout: 120 }); else setTimeout(run, 0);
  }))) as Promise<string | null>;
  waiting.set(k, p); return p;
}
export const thumbCached = (item: Item, surf?: { kind: string; tex: string }) => cache.get(thumbKey(item, surf));
