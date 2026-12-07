// Tâche de rendu vidéo en arrière-plan : l'éditeur reste utilisable, on peut fermer le panneau pendant le rendu.
import { create } from 'zustand';
import type { Room } from '../model/types';
import { getBlob } from '../store/storage';
import { Director, type VideoOptions } from './director';
import { canEncodeMp4, encodeMp4, recordRealtime } from './encode';

export async function loadUnderlayImage(room: Room): Promise<HTMLImageElement | null> {
  if (!room.underlay) return null; const b = await getBlob(room.underlay.blobId); if (!b) return null;
  const img = new Image(); img.src = URL.createObjectURL(b); await img.decode().catch(() => {}); return img;
}
interface Job {
  status: 'idle' | 'rendering' | 'done' | 'error'; progress: number; url?: string; blob?: Blob; error?: string; ms?: number; audio?: string | null; opts?: VideoOptions; roomName?: string; method?: 'webcodecs' | 'realtime';
  start: (room: Room, o: VideoOptions) => Promise<void>; cancel: () => void; reset: () => void;
}
let ctrl: AbortController | null = null;
export const useVideoJob = create<Job>((set, get) => ({
  status: 'idle', progress: 0,
  start: async (room, o) => {
    if (get().status === 'rendering') return;
    const old = get().url; if (old) URL.revokeObjectURL(old);
    ctrl = new AbortController(); const method = canEncodeMp4() ? 'webcodecs' : 'realtime';
    set({ status: 'rendering', progress: 0, url: undefined, blob: undefined, error: undefined, opts: o, roomName: room.name, method });
    let d: Director | null = null;
    try {
      d = new Director(JSON.parse(JSON.stringify(room)), o, await loadUnderlayImage(room)); // instantané : modifier la pièce pendant le rendu ne perturbe pas la vidéo
      const r = await (method === 'webcodecs' ? encodeMp4 : recordRealtime)(d, o, (p) => set({ progress: p }), ctrl.signal);
      set({ status: 'done', progress: 1, blob: r.blob, url: URL.createObjectURL(r.blob), ms: r.ms, audio: r.audio });
    } catch (e) { set({ status: (e as Error).name === 'AbortError' ? 'idle' : 'error', error: (e as Error).message }); }
    finally { d?.dispose(); ctrl = null; }
  },
  cancel: () => ctrl?.abort(),
  reset: () => { const u = get().url; if (u) URL.revokeObjectURL(u); set({ status: 'idle', progress: 0, url: undefined, blob: undefined, error: undefined }); },
}));
