// Inspirations, tableaux et moodboards : stockage 100 % local (IndexedDB).
// Reprend les inspirations v0.1 (clés « inspo:meta:… » / « inspo:img:… ») sans rien perdre :
// leur ancien classement devient un tableau du même nom.
import { create } from 'zustand';
import { del, get, getMany, keys, set } from 'idb-keyval';
import { DEFAULT_BOARDS, paletteFromPixels, type Board, type Inspo } from '../model/inspiration';
import { uid } from '../model/catalog';

const IK = 'inspo:', BOARDS = 'inspo:boards', MK = 'mood:';

export type MbKind = 'inspo' | 'photo' | 'lib' | 'material' | 'color' | 'note';
export interface MbItem { id: string; kind: MbKind; ref?: string; x: number; y: number; w: number; h: number; text?: string; color?: string; label?: string; z: number }
export interface Moodboard { id: string; name: string; w: number; h: number; bg: string; items: MbItem[]; createdAt: number; updatedAt: number }

interface InspoState {
  loaded: boolean; inspos: Inspo[]; boards: Board[]; moods: Moodboard[];
  load: () => Promise<void>;
  add: (m: Inspo, img: Blob) => Promise<Inspo>;
  save: (m: Inspo) => Promise<void>;
  remove: (id: string) => Promise<void>;
  saveBoard: (b: Board) => Promise<void>;
  removeBoard: (id: string) => Promise<void>;
  saveMood: (m: Moodboard) => Promise<void>;
  removeMood: (id: string) => Promise<void>;
}
export const getInspoImg = (id: string): Promise<Blob | undefined> => get(IK + 'img:' + id);
export const putMoodImg = (id: string, b: Blob) => set(MK + 'img:' + id, b);
export const getMoodImg = (id: string): Promise<Blob | undefined> => get(MK + 'img:' + id);

export const useInspo = create<InspoState>((setS, getS) => ({
  loaded: false, inspos: [], boards: [], moods: [],
  load: async () => {
    const ks = (await keys()).filter((k): k is string => typeof k === 'string');
    let inspos = ((await getMany(ks.filter((k) => k.startsWith(IK + 'meta:')))) as Inspo[]).filter(Boolean);
    let boards = ((await get(BOARDS)) as Board[] | undefined) ?? null;
    if (!boards) { // 1re ouverture du module : tableaux de départ + migration des anciens classements
      const names = [...DEFAULT_BOARDS]; for (const i of inspos) if (i.category && !names.includes(i.category)) names.push(i.category);
      boards = names.map((name, k) => ({ id: uid('bd'), name, order: [], createdAt: Date.now() + k }));
      await set(BOARDS, boards);
    }
    const byName = new Map(boards.map((b) => [b.name, b.id]));
    const migrated: Inspo[] = [];
    inspos = inspos.map((i) => { if (i.boards) return i; const b = i.category ? byName.get(i.category) : undefined; const n = { ...i, boards: b ? [b] : [], tags: i.tags ?? [], source: i.source ?? 'fichier' }; migrated.push(n); return n; });
    for (const m of migrated) await set(IK + 'meta:' + m.id, m);
    const moods = ((await getMany(ks.filter((k) => k.startsWith(MK + 'b:')))) as Moodboard[]).filter(Boolean);
    setS({ loaded: true, inspos: inspos.sort((a, b) => b.addedAt - a.addedAt), boards: boards.sort((a, b) => a.createdAt - b.createdAt), moods: moods.sort((a, b) => b.updatedAt - a.updatedAt) });
  },
  add: async (m, img) => {
    const meta = { ...m }; await set(IK + 'img:' + m.id, img); await set(IK + 'meta:' + m.id, meta);
    setS({ inspos: [meta, ...getS().inspos.filter((x) => x.id !== m.id)] }); return meta;
  },
  save: async (m) => { setS({ inspos: getS().inspos.map((x) => (x.id === m.id ? m : x)) }); await set(IK + 'meta:' + m.id, m); }, // état d'abord : les saisies rapides s'enchaînent sans se perdre
  remove: async (id) => {
    await del(IK + 'meta:' + id); await del(IK + 'img:' + id);
    const boards = getS().boards.map((b) => ({ ...b, order: b.order.filter((x) => x !== id) })); await set(BOARDS, boards);
    setS({ inspos: getS().inspos.filter((x) => x.id !== id), boards });
  },
  saveBoard: async (b) => { const boards = getS().boards.some((x) => x.id === b.id) ? getS().boards.map((x) => (x.id === b.id ? b : x)) : [...getS().boards, b]; await set(BOARDS, boards); setS({ boards }); },
  removeBoard: async (id) => {
    const boards = getS().boards.filter((b) => b.id !== id); await set(BOARDS, boards);
    for (const i of getS().inspos.filter((x) => x.boards?.includes(id))) await getS().save({ ...i, boards: i.boards!.filter((b) => b !== id) }); // les images restent dans « Toutes »
    setS({ boards });
  },
  saveMood: async (m) => { const n = { ...m, updatedAt: Date.now() }; setS({ moods: [n, ...getS().moods.filter((x) => x.id !== m.id)] }); await set(MK + 'b:' + m.id, n); },
  removeMood: async (id) => {
    const m = getS().moods.find((x) => x.id === id); for (const it of m?.items ?? []) if (it.kind === 'photo' && it.ref) await del(MK + 'img:' + it.ref);
    await del(MK + 'b:' + id); setS({ moods: getS().moods.filter((x) => x.id !== id) });
  },
}));
export async function ensureInspo() { if (!useInspo.getState().loaded) { await useInspo.getState().load(); void backfill(); } }
/** Anciennes inspirations (v0.1) : palette et proportions mesurées une fois, en arrière-plan. */
async function backfill() {
  for (const i of useInspo.getState().inspos.filter((x) => !x.palette || !x.imgW)) {
    const b = await getInspoImg(i.id); if (!b) continue;
    try { const p = await prepareImage(b, 4000); await useInspo.getState().save({ ...i, palette: p.palette, imgW: p.w, imgH: p.h }); } catch { /* image illisible : ignorée */ }
  }
}

/** Réduit l'image (stockage léger) et mesure sa palette + ses dimensions — calcul local. */
export async function prepareImage(src: Blob, max = 1600): Promise<{ blob: Blob; w: number; h: number; palette: { hex: string; share: number }[] }> {
  const bmp = await createImageBitmap(src);
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height)); const w = Math.round(bmp.width * k), h = Math.round(bmp.height * k);
  let blob: Blob = src;
  if (k < 1 || src.size > 1_200_000 || !/^image\/(jpeg|png|webp)$/.test(src.type)) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d')!.drawImage(bmp, 0, 0, w, h);
    blob = await new Promise<Blob>((res) => c.toBlob((b) => res(b ?? src), 'image/jpeg', 0.88));
  }
  const S = 48, c2 = document.createElement('canvas'); c2.width = S; c2.height = S; const x = c2.getContext('2d', { willReadFrequently: true })!;
  x.drawImage(bmp, 0, 0, S, S); bmp.close();
  return { blob, w, h, palette: paletteFromPixels(x.getImageData(0, 0, S, S).data, 6) };
}
