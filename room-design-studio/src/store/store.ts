import { create } from 'zustand';
import { produce, type Draft } from 'immer';
import type { Project, Room } from '../model/types';
import { activeRoom } from '../model/defaults';
import { saveProject } from './storage';
import { migrateProject } from '../model/planOps';

export interface HistoryEntry { label: string; project: Project; t: number }
export type ViewMode = 'orbit' | 'top' | 'human' | 'walk' | `wall-${string}`;

interface State {
  project: Project | null;
  past: HistoryEntry[]; future: HistoryEntry[];
  selection: string | null;
  saveState: 'saved' | 'saving' | 'dirty';
  view: ViewMode;
  open: (p: Project) => void;
  close: () => void;
  update: (label: string, fn: (p: Draft<Project>) => void, opts?: { coalesce?: string; history?: boolean }) => void;
  updateRoom: (label: string, fn: (r: Draft<Room>) => void, opts?: { coalesce?: string; history?: boolean }) => void;
  beginDrag: () => void; endDrag: (label: string) => void;
  undo: () => void; redo: () => void; undoTo: (i: number) => void;
  select: (id: string | null) => void;
  setView: (v: ViewMode) => void;
  flush: () => Promise<void>;
}

let dragBase: Project | null = null;
let lastCoalesce: { key: string; t: number } | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
const LIMIT = 200;

export const useStore = create<State>((set, get) => {
  const schedule = () => {
    set({ saveState: 'dirty' });
    clearTimeout(timer);
    timer = setTimeout(() => void get().flush(), 700);
  };
  return {
    project: null, past: [], future: [], selection: null, saveState: 'saved', view: 'orbit',
    open: (p0) => { const p = migrateProject(p0); dragBase = null; lastCoalesce = null; set({ project: p, past: [], future: [], selection: null, saveState: 'saved', view: 'orbit' }); },
    close: () => { void get().flush(); set({ project: null, past: [], future: [], selection: null }); },
    update: (label, fn, opts = {}) => {
      const cur = get().project; if (!cur) return;
      const next = produce(cur, (d) => { fn(d); d.updatedAt = Date.now(); });
      if (next === cur) return;
      const st: Partial<State> = { project: next };
      if (opts.history !== false) {
        const now = Date.now();
        const merge = opts.coalesce && lastCoalesce && lastCoalesce.key === opts.coalesce && now - lastCoalesce.t < 900 && get().past.length;
        if (!merge) st.past = [...get().past, { label, project: cur, t: now }].slice(-LIMIT);
        lastCoalesce = opts.coalesce ? { key: opts.coalesce, t: now } : null;
        st.future = [];
      }
      set(st); schedule();
    },
    updateRoom: (label, fn, opts) => get().update(label, (p) => { const r = p.rooms.find((x) => x.id === p.activeRoomId) ?? p.rooms[0]; fn(r); }, opts),
    beginDrag: () => { dragBase = get().project; },
    endDrag: (label) => {
      const cur = get().project;
      if (dragBase && cur && cur !== dragBase) set({ past: [...get().past, { label, project: dragBase, t: Date.now() }].slice(-LIMIT), future: [] });
      dragBase = null; lastCoalesce = null;
    },
    undo: () => {
      const { past, project, future } = get(); if (!past.length || !project) return;
      const prev = past[past.length - 1];
      set({ project: prev.project, past: past.slice(0, -1), future: [{ label: prev.label, project, t: Date.now() }, ...future] }); schedule(); lastCoalesce = null;
    },
    redo: () => {
      const { past, project, future } = get(); if (!future.length || !project) return;
      const nx = future[0];
      set({ project: nx.project, future: future.slice(1), past: [...past, { label: nx.label, project, t: Date.now() }] }); schedule(); lastCoalesce = null;
    },
    undoTo: (i) => { // revient à l'état précédant l'entrée i de l'historique
      const { past, project, future } = get(); if (!project || i < 0 || i >= past.length) return;
      const target = past[i].project;
      const undone = past.slice(i).map((e, k, arr) => ({ label: e.label, project: k + 1 < arr.length ? arr[k + 1].project : project, t: e.t }));
      set({ project: target, past: past.slice(0, i), future: [...undone, ...future] }); schedule(); lastCoalesce = null;
    },
    select: (id) => set({ selection: id }),
    setView: (v) => set({ view: v }),
    flush: async () => {
      clearTimeout(timer);
      const p = get().project; if (!p) return;
      set({ saveState: 'saving' });
      await saveProject(p);
      if (get().project === p) set({ saveState: 'saved' }); else set({ saveState: 'dirty' });
    },
  };
});
export const useRoom = (): Room | null => useStore((s) => (s.project ? activeRoom(s.project) : null));
