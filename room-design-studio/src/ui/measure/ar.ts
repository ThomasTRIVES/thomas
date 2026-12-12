// Mesure en réalité augmentée via WebXR (« immersive-ar » + « hit-test »).
// Disponible aujourd'hui sur Android (Chrome + Services Google Play pour la RA). Safari sur iPhone ne propose pas
// cette API : l'interface le détecte et propose la photo calibrée. Le LiDAR de l'iPhone n'est pas accessible depuis le web.
import * as THREE from 'three';

export async function arSupported(): Promise<boolean> {
  try { const xr = (navigator as any).xr; return !!xr && (await xr.isSessionSupported('immersive-ar')); } catch { return false; }
}
export interface ArCallbacks {
  onTrack: (tracking: boolean, live: number | null) => void; // surface détectée ? distance en direct (cm) depuis le dernier point
  onPoints: (segments: number[], pending: boolean) => void;   // longueurs (cm) des segments terminés ; un point en attente ?
  onEnd: () => void;
}
export interface ArSession { place: () => void; undo: () => void; clear: () => void; end: () => void; setChain: (c: boolean) => void }

export async function startAR(overlay: HTMLElement, cb: ArCallbacks): Promise<ArSession> {
  const xr = (navigator as any).xr;
  const session = await xr.requestSession('immersive-ar', { requiredFeatures: ['hit-test'], optionalFeatures: ['dom-overlay'], domOverlay: { root: overlay } });
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setPixelRatio(window.devicePixelRatio); renderer.setSize(window.innerWidth, window.innerHeight); renderer.xr.enabled = true;
  renderer.xr.setReferenceSpaceType('local');
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.01, 30);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xbbbbff, 2));
  const reticle = new THREE.Mesh(new THREE.RingGeometry(0.03, 0.04, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  reticle.matrixAutoUpdate = false; reticle.visible = false; scene.add(reticle);
  const dotGeo = new THREE.SphereGeometry(0.008, 16, 12), dotMat = new THREE.MeshBasicMaterial({ color: 0xc4572b });
  const lineMat = new THREE.LineBasicMaterial({ color: 0xffffff });
  const pts: THREE.Vector3[] = [], objs: THREE.Object3D[] = [];
  let chain = false, liveLine: THREE.Line | null = null;
  // segments : en mode « à la suite », chaque point prolonge le précédent ; sinon les points vont par paires
  const segments = () => { const out: number[] = []; if (chain) for (let i = 1; i < pts.length; i++) out.push(pts[i].distanceTo(pts[i - 1]) * 100); else for (let i = 1; i < pts.length; i += 2) out.push(pts[i].distanceTo(pts[i - 1]) * 100); return out; };
  const pending = () => (chain ? pts.length > 0 : pts.length % 2 === 1);
  const redraw = () => {
    for (const o of objs) { scene.remove(o); if ((o as any).geometry && (o as any).geometry !== dotGeo) (o as any).geometry.dispose(); } objs.length = 0;
    pts.forEach((p) => { const d = new THREE.Mesh(dotGeo, dotMat); d.position.copy(p); scene.add(d); objs.push(d); });
    const pairs: [THREE.Vector3, THREE.Vector3][] = [];
    if (chain) for (let i = 1; i < pts.length; i++) pairs.push([pts[i - 1], pts[i]]); else for (let i = 1; i < pts.length; i += 2) pairs.push([pts[i - 1], pts[i]]);
    for (const [a, b] of pairs) { const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, b]), lineMat); scene.add(l); objs.push(l); }
    cb.onPoints(segments(), pending());
  };
  const place = () => { if (!reticle.visible) return; const p = new THREE.Vector3().setFromMatrixPosition(reticle.matrix); pts.push(p); redraw(); };
  session.addEventListener('select', place); // toucher l'écran = poser un point (même sans surcouche DOM)
  await renderer.xr.setSession(session);
  const viewer = await session.requestReferenceSpace('viewer');
  const hitSource = await session.requestHitTestSource({ space: viewer });
  renderer.setAnimationLoop((_t: number, frame: any) => {
    if (!frame) return;
    const ref = renderer.xr.getReferenceSpace(), hits = frame.getHitTestResults(hitSource);
    if (hits.length && ref) {
      const pose = hits[0].getPose(ref); reticle.visible = !!pose; if (pose) reticle.matrix.fromArray(pose.transform.matrix);
    } else reticle.visible = false;
    let live: number | null = null;
    if (liveLine) { scene.remove(liveLine); liveLine.geometry.dispose(); liveLine = null; }
    if (reticle.visible && pending()) {
      const c = new THREE.Vector3().setFromMatrixPosition(reticle.matrix), last = pts[pts.length - 1]; live = c.distanceTo(last) * 100;
      liveLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints([last, c]), lineMat); scene.add(liveLine);
    }
    cb.onTrack(reticle.visible, live);
    renderer.render(scene, camera);
  });
  session.addEventListener('end', () => { renderer.setAnimationLoop(null); hitSource.cancel?.(); renderer.dispose(); cb.onEnd(); });
  return {
    place, undo: () => { pts.pop(); redraw(); }, clear: () => { pts.length = 0; redraw(); },
    end: () => { void session.end().catch(() => {}); }, setChain: (c) => { chain = c; redraw(); },
  };
}
