// Modèles 3D importés (GLB / GLTF intégré / OBJ), stockés sur l'appareil et mis à l'échelle des cotes de la fiche.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { getBlob } from '../store/storage';

const cache = new Map<string, Promise<THREE.Object3D | null>>();
let draco: DRACOLoader | null = null;
function gltfLoader() {
  const l = new GLTFLoader();
  if (!draco) { draco = new DRACOLoader(); draco.setDecoderPath((import.meta.env.BASE_URL || '/') + 'draco/'); }
  l.setDRACOLoader(draco); return l;
}

/** Analyse un fichier de modèle 3D ; lève une erreur lisible si le format n'est pas pris en charge. */
export async function parseModel(data: ArrayBuffer, format: 'glb' | 'gltf' | 'obj'): Promise<THREE.Object3D> {
  if (format === 'obj') return new OBJLoader().parse(new TextDecoder().decode(data));
  const g = await gltfLoader().parseAsync(data, '');
  return g.scene;
}
export function modelFormat(name: string): 'glb' | 'gltf' | 'obj' | null {
  const e = name.toLowerCase().split('.').pop();
  return e === 'glb' ? 'glb' : e === 'gltf' ? 'gltf' : e === 'obj' ? 'obj' : null;
}

function load(key: string, format: 'glb' | 'gltf' | 'obj') {
  let p = cache.get(key);
  if (!p) {
    p = (async () => { const b = await getBlob(key); if (!b) return null; try { return await parseModel(await b.arrayBuffer(), format); } catch (e) { console.warn('Modèle 3D illisible', e); return null; } })();
    cache.set(key, p);
  }
  return p;
}

/** Copie profonde (géométries et matériaux propres à l'instance, pour pouvoir les libérer sans casser le cache). */
function deepClone(o: THREE.Object3D) {
  const c = o.clone(true);
  c.traverse((x) => {
    const m = x as THREE.Mesh;
    if (m.isMesh) { m.geometry = m.geometry.clone(); m.material = Array.isArray(m.material) ? m.material.map((t) => t.clone()) : m.material.clone(); m.castShadow = m.receiveShadow = true; }
  });
  return c;
}

/** Place le modèle dans `g`, centré au sol et mis aux cotes w × h × d (m). Remplace le volume d'attente. */
export function attachModel(g: THREE.Group, key: string, format: 'glb' | 'gltf' | 'obj', w: number, h: number, d: number, placeholder: THREE.Object3D, done: () => void) {
  void load(key, format).then((src) => {
    if (!src) { placeholder.userData.failed = true; done(); return; }
    const m = deepClone(src);
    let bb = new THREE.Box3().setFromObject(m), size = bb.getSize(new THREE.Vector3());
    // modèle publié dans l'autre sens (longueur sur l'autre axe) : on le tourne d'un quart de tour plutôt que de le déformer
    if (size.x > 0 && size.z > 0 && Math.abs(w - d) / Math.max(w, d) > 0.15) {
      const as = Math.log(size.x / size.z), at = Math.log(w / d);
      if (Math.abs(as + at) + 0.1 < Math.abs(as - at)) { m.rotation.y = Math.PI / 2; m.updateMatrixWorld(true); bb = new THREE.Box3().setFromObject(m); size = bb.getSize(new THREE.Vector3()); }
    }
    if (size.x <= 0 || size.y <= 0 || size.z <= 0) { done(); return; }
    const wrap = new THREE.Group(); wrap.add(m);
    m.position.set(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2);
    wrap.scale.set(w / size.x, h / size.y, d / size.z); // respecte les cotes réelles de la fiche
    g.remove(placeholder); g.add(wrap); g.userData.modelLoaded = true; done();
  });
}
