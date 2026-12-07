import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { OBJExporter } from 'three/addons/exporters/OBJExporter.js';
import { STLExporter } from 'three/addons/exporters/STLExporter.js';
import type { Project } from '../model/types';
import { getBlob, putBlob } from '../store/storage';
import { migrateProject } from '../model/planOps';

export function download(name: string, data: Blob | string, mime = 'application/octet-stream') {
  const blob = typeof data === 'string' ? new Blob([data], { type: mime }) : data;
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
export const slug = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'projet';

/** Copie propre pour l'export : sans lumières de debug, extras glTF conservés (userData). */
function cleanClone(group: THREE.Group): THREE.Group {
  const c = group.clone(true);
  c.traverse((o) => { if ((o as THREE.SpotLight).isSpotLight) (o as THREE.SpotLight).target = new THREE.Object3D(); });
  return c;
}
export async function exportGLB(group: THREE.Group, project: Project): Promise<ArrayBuffer> {
  const ex = new GLTFExporter(); const g = cleanClone(group);
  g.userData = { generator: 'ROOM DESIGN STUDIO', projectId: project.id, units: 'meter', note: 'Géométrie exportée. Le projet modifiable est le fichier .rds.json.' };
  return new Promise((res, rej) => ex.parse(g, (r) => res(r as ArrayBuffer), rej, { binary: true, onlyVisible: true, includeCustomExtensions: true }));
}
export function exportOBJ(group: THREE.Group): string { return new OBJExporter().parse(cleanClone(group)); }
export function exportSTL(obj: THREE.Object3D): ArrayBuffer {
  // STL : géométrie seule, en millimètres (convention impression 3D).
  const c = obj.clone(true); c.scale.multiplyScalar(1000); c.updateMatrixWorld(true);
  const out = new STLExporter().parse(c, { binary: true }) as unknown as DataView;
  return out.buffer as ArrayBuffer;
}

// ─── Projet modifiable (.rds.json) ────────────────────────────────────────
const blobToDataUrl = (b: Blob) => new Promise<string>((res) => { const r = new FileReader(); r.onload = () => res(r.result as string); r.readAsDataURL(b); });
export async function exportProjectJSON(p: Project, withPhotos: boolean): Promise<string> {
  const photos: Record<string, string> = {};
  if (withPhotos) for (const ph of p.photos) { const b = await getBlob(ph.id); if (b) photos[ph.id] = await blobToDataUrl(b); }
  return JSON.stringify({ format: 'room-design-studio.project', formatVersion: 2, exportedAt: new Date().toISOString(), project: { ...p, thumb: undefined }, photos }, null, 2);
}
export async function parseProjectJSON(text: string): Promise<Project> {
  const j = JSON.parse(text);
  if (j.format !== 'room-design-studio.project' || !j.project?.rooms) throw new Error('Fichier non reconnu (format room-design-studio.project attendu).');
  const p = j.project as Project;
  if (j.formatVersion !== 1 && j.formatVersion !== 2) throw new Error(`Version de format non prise en charge : ${j.formatVersion}`);
  for (const [id, url] of Object.entries(j.photos ?? {})) await putBlob(id, await (await fetch(url as string)).blob());
  return migrateProject(p);
}
