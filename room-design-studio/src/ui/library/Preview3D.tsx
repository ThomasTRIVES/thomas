// Aperçu 3D d'un objet de la bibliothèque, aux cotes de la fiche (rotation automatique, glisser pour tourner).
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { buildItem } from '../../three/furniture';
import { disposeGroup } from '../../three/buildRoom';
import type { Item } from '../../model/types';

export function Preview3D({ item, height = 220 }: { item: Item; height?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const key = JSON.stringify(item);
  useEffect(() => {
    const el = ref.current!; const W = el.clientWidth || 300, H = height;
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); } catch { el.textContent = 'Aperçu 3D indisponible sur cet appareil.'; return; }
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio)); renderer.setSize(W, H); renderer.shadowMap.enabled = true;
    renderer.domElement.dataset.testid = 'preview3d-canvas'; el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight('#ffffff', '#b9ae9a', 1.1));
    const sun = new THREE.DirectionalLight('#fff3df', 2.2); sun.position.set(2, 4, 3); sun.castShadow = true; scene.add(sun);
    const it: Item = { ...item, x: 0, y: 0, z: 0, rotY: 0, mount: undefined, light: item.light ? { ...item.light, on: false } : undefined };
    let raf = 0, angle = 0.6, dragging: number | null = null;
    const render = () => renderer.render(scene, cam);
    const g = buildItem(it, { onTexture: () => render() });
    const pivot = new THREE.Group(); pivot.add(g); scene.add(pivot);
    const s = Math.max(it.w, it.h, it.d) / 100, cy = it.h / 200;
    const ground = new THREE.Mesh(new THREE.CircleGeometry(Math.max(it.w, it.d) / 100 * 0.9 + 0.2, 48), new THREE.ShadowMaterial({ opacity: 0.18 }));
    ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
    const cam = new THREE.PerspectiveCamera(32, W / H, 0.01, 100);
    cam.position.set(s * 1.5, cy + s * 0.9, s * 2.1); cam.lookAt(0, cy, 0);
    const loop = () => { if (dragging === null) angle += 0.006; pivot.rotation.y = angle; render(); raf = requestAnimationFrame(loop); };
    loop();
    const down = (e: PointerEvent) => { dragging = e.clientX; };
    const move = (e: PointerEvent) => { if (dragging !== null) { angle += (e.clientX - dragging) * 0.01; dragging = e.clientX; } };
    const up = () => { dragging = null; };
    renderer.domElement.addEventListener('pointerdown', down); window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
    return () => {
      cancelAnimationFrame(raf); window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up);
      disposeGroup(scene); renderer.dispose(); renderer.domElement.remove();
    };
    // eslint-disable-next-line
  }, [key, height]);
  return <div ref={ref} className="p3d" style={{ height }} data-testid="preview3d" />;
}
