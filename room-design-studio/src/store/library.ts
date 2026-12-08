// Bibliothèque personnelle : état + persistance IndexedDB (indépendante des projets).
import { create } from 'zustand';
import { get, set, del, keys, getMany } from 'idb-keyval';
import { type LibExport, type LibMeta, type LibObject, demoObjects, emptyMeta, isLibExport, libId, migrateObject } from '../model/library';
import { delBlob, getBlob, listProjects, putBlob } from './storage';

const OK = 'lib:obj:', MK = 'lib:meta';

interface LibState {
  loaded: boolean; objects: LibObject[]; meta: LibMeta;
  load: () => Promise<void>;
  save: (o: LibObject, keepDate?: boolean) => Promise<void>;
  remove: (id: string) => Promise<void>;
  setMeta: (fn: (m: LibMeta) => LibMeta) => Promise<void>;
}

export const useLibrary = create<LibState>((setS, getS) => ({
  loaded: false, objects: [], meta: emptyMeta(),
  load: async () => {
    const ks = (await keys()).filter((k) => typeof k === 'string' && k.startsWith(OK));
    let objects = ((await getMany(ks)) as LibObject[]).filter(Boolean);
    let meta: LibMeta = { ...emptyMeta(), ...((await get(MK)) as LibMeta | undefined) };
    if (!meta.seeded) { // premier lancement : quelques objets de démonstration, clairement identifiés
      const demos = demoObjects(meta);
      for (const o of demos) await set(OK + o.id, o);
      objects = [...objects, ...demos]; meta = { ...meta, seeded: true }; await set(MK, meta);
    }
    // taxonomie réorganisée (v0.4) : chaque objet suit la catégorie principale de sa sous-catégorie
    const fixed: LibObject[] = [];
    for (const o of objects) { const m = migrateObject(o, meta); if (m !== o) await set(OK + m.id, m); fixed.push(m); }
    setS({ loaded: true, objects: fixed.sort((a, b) => b.updatedAt - a.updatedAt), meta });
  },
  save: async (o0, keepDate) => {
    const o = keepDate ? o0 : { ...o0, updatedAt: Date.now() };
    await set(OK + o.id, o);
    const cur = getS().objects, i = cur.findIndex((x) => x.id === o.id);
    setS({ objects: keepDate && i >= 0 ? cur.map((x) => (x.id === o.id ? o : x)) : [o, ...cur.filter((x) => x.id !== o.id)] });
  },
  remove: async (id) => {
    const o = getS().objects.find((x) => x.id === id);
    if (o) { for (const b of o.photos) await delBlob(b); if (o.model3d) await delBlob(o.model3d.blobId); }
    await del(OK + id);
    setS({ objects: getS().objects.filter((x) => x.id !== id) });
  },
  setMeta: async (fn) => { const m = fn(getS().meta); await set(MK, m); setS({ meta: m }); },
}));

export async function ensureLibrary() { if (!useLibrary.getState().loaded) await useLibrary.getState().load(); }

/** Enregistre une image (redimensionnée, JPEG) et renvoie l'identifiant du blob. */
export async function storeImage(src: Blob, max = 1400): Promise<string> {
  const id = libId('lim');
  let out: Blob = src;
  try {
    const bmp = await createImageBitmap(src);
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
    if (k < 1 || src.size > 900_000) {
      const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
      c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
      out = await new Promise<Blob>((res) => c.toBlob((b) => res(b ?? src), 'image/jpeg', 0.86));
    }
    bmp.close();
  } catch { /* format non décodable : on garde l'original */ }
  await putBlob(id, out); return id;
}

/** Projets et pièces où chaque objet de la bibliothèque est posé. */
export async function usageMap(): Promise<Map<string, { project: string; room: string }[]>> {
  const m = new Map<string, { project: string; room: string }[]>();
  for (const p of await listProjects()) for (const r of p.rooms) for (const it of r.items) if (it.libId) {
    const a = m.get(it.libId) ?? []; if (!a.some((x) => x.project === p.name && x.room === r.name)) a.push({ project: p.name, room: r.name }); m.set(it.libId, a);
  }
  return m;
}

// ── Export / import JSON (photos et modèles 3D inclus en base64) ───────────
const b64 = async (b: Blob) => { const buf = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = (s: string, type: string) => { const bin = atob(s); const a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return new Blob([a], { type }); };

export async function exportLibrary(ids?: string[]): Promise<Blob> {
  const { objects, meta } = useLibrary.getState();
  const sel = ids ? objects.filter((o) => ids.includes(o.id)) : objects;
  const blobs: LibExport['blobs'] = {};
  for (const o of sel) for (const k of [...o.photos, ...(o.model3d ? [o.model3d.blobId] : [])]) {
    const b = await getBlob(k); if (b) blobs[k] = { type: b.type || 'application/octet-stream', data: await b64(b) };
  }
  const out: LibExport = { schema: 'room-design-studio.library', version: 1, exportedAt: Date.now(), meta, objects: sel, blobs };
  return new Blob([JSON.stringify(out)], { type: 'application/json' });
}

/** Importe une bibliothèque : les objets déjà présents (même identifiant) ne sont remplacés que si la version importée est plus récente. */
export async function importLibrary(file: Blob): Promise<{ added: number; updated: number; skipped: number }> {
  let data: unknown;
  try { data = JSON.parse(await file.text()); } catch { throw new Error("Ce fichier n'est pas un JSON valide."); }
  if (!isLibExport(data)) throw new Error("Ce fichier n'est pas une bibliothèque ROOM DESIGN STUDIO (.rdslib.json).");
  const st = useLibrary.getState(); let added = 0, updated = 0, skipped = 0;
  for (const [k, v] of Object.entries(data.blobs ?? {})) await putBlob(k, unb64(v.data, v.type));
  for (const o of data.objects) {
    const cur = st.objects.find((x) => x.id === o.id);
    if (cur && cur.updatedAt >= o.updatedAt) { skipped++; continue; }
    await set(OK + o.id, { ...o, origin: o.origin ?? 'import' }); if (cur) updated++; else added++;
  }
  await st.setMeta((m) => ({
    ...m,
    customTops: [...m.customTops, ...(data as LibExport).meta.customTops.filter((t) => !m.customTops.some((x) => x.id === t.id))],
    customSubs: [...m.customSubs, ...(data as LibExport).meta.customSubs.filter((t) => !m.customSubs.some((x) => x.id === t.id))],
    lists: [...new Set([...m.lists, ...(data as LibExport).meta.lists])],
    customMaterials: [...(m.customMaterials ?? []), ...((data as LibExport).meta.customMaterials ?? []).filter((t) => !(m.customMaterials ?? []).some((x) => x.id === t.id))],
  }));
  const ks = (await keys()).filter((k) => typeof k === 'string' && k.startsWith(OK));
  const meta = useLibrary.getState().meta;
  useLibrary.setState({ objects: ((await getMany(ks)) as LibObject[]).filter(Boolean).map((o) => migrateObject(o, meta)).sort((a, b) => b.updatedAt - a.updatedAt) });
  return { added, updated, skipped };
}
