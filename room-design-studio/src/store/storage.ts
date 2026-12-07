import { get, set, del, keys, getMany } from 'idb-keyval';
import type { Project } from '../model/types';

/** Stockage 100 % local (IndexedDB du navigateur) : aucun serveur, aucun compte. */
const PK = 'project:', BK = 'blob:', IK = 'inspo:';
export async function saveProject(p: Project) { await set(PK + p.id, p); }
export async function loadProject(id: string): Promise<Project | undefined> { return get(PK + id); }
export async function deleteProject(p: Project) {
  await del(PK + p.id);
  for (const ph of p.photos) await del(BK + ph.id);
}
export async function listProjects(): Promise<Project[]> {
  const ks = (await keys()).filter((k) => typeof k === 'string' && k.startsWith(PK));
  const all = (await getMany(ks)) as Project[];
  return all.filter(Boolean).sort((a, b) => b.updatedAt - a.updatedAt);
}
export const putBlob = (id: string, b: Blob) => set(BK + id, b);
export const getBlob = (id: string): Promise<Blob | undefined> => get(BK + id);
export const delBlob = (id: string) => del(BK + id);

export interface Inspo { id: string; name: string; category: string; note: string; addedAt: number }
export async function listInspos(): Promise<Inspo[]> {
  const ks = (await keys()).filter((k) => typeof k === 'string' && k.startsWith(IK + 'meta:'));
  return ((await getMany(ks)) as Inspo[]).sort((a, b) => b.addedAt - a.addedAt);
}
export async function saveInspo(m: Inspo, blob?: Blob) { await set(IK + 'meta:' + m.id, m); if (blob) await set(IK + 'img:' + m.id, blob); }
export const getInspoImg = (id: string): Promise<Blob | undefined> => get(IK + 'img:' + id);
export async function deleteInspo(id: string) { await del(IK + 'meta:' + id); await del(IK + 'img:' + id); }
