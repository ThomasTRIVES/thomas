// Carnet de mesures et plans de mesure : stockage 100 % local (IndexedDB), comme les projets.
import { create } from 'zustand';
import { del, get, getMany, keys, set } from 'idb-keyval';
import type { Measure, SurveyPlan } from '../model/measure';

const MK = 'measure:m:', IK = 'measure:img:', PK = 'measure:plan:';
interface MeasureState {
  loaded: boolean; measures: Measure[]; plans: SurveyPlan[];
  load: () => Promise<void>;
  save: (m: Measure, photo?: Blob) => Promise<Measure>;
  remove: (id: string) => Promise<void>;
  savePlan: (p: SurveyPlan) => Promise<void>;
  removePlan: (id: string) => Promise<void>;
}
export const getMeasurePhoto = (id: string): Promise<Blob | undefined> => get(IK + id);
export const putMeasurePhoto = (id: string, b: Blob) => set(IK + id, b);

export const useMeasures = create<MeasureState>((setS, getS) => ({
  loaded: false, measures: [], plans: [],
  load: async () => {
    const ks = (await keys()).filter((k): k is string => typeof k === 'string');
    const measures = ((await getMany(ks.filter((k) => k.startsWith(MK)))) as Measure[]).filter(Boolean).sort((a, b) => b.date - a.date);
    const plans = ((await getMany(ks.filter((k) => k.startsWith(PK)))) as SurveyPlan[]).filter(Boolean).sort((a, b) => b.updatedAt - a.updatedAt);
    setS({ loaded: true, measures, plans });
  },
  // l'état est mis à jour AVANT l'écriture : plusieurs enregistrements rapprochés ne s'écrasent pas
  save: async (m, photo) => {
    if (photo) { m = { ...m, photoId: m.photoId ?? m.id }; }
    setS({ measures: [m, ...getS().measures.filter((x) => x.id !== m.id)].sort((a, b) => b.date - a.date) });
    if (photo) await set(IK + m.photoId, photo);
    await set(MK + m.id, m); return m;
  },
  remove: async (id) => {
    const m = getS().measures.find((x) => x.id === id); setS({ measures: getS().measures.filter((x) => x.id !== id) });
    await del(MK + id);
    if (m?.photoId && !getS().measures.some((x) => x.photoId === m.photoId)) await del(IK + m.photoId);
  },
  savePlan: async (p) => { setS({ plans: [p, ...getS().plans.filter((x) => x.id !== p.id)] }); await set(PK + p.id, p); },
  removePlan: async (id) => { setS({ plans: getS().plans.filter((x) => x.id !== id) }); await del(PK + id); },
}));
