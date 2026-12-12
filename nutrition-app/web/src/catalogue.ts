import { loadCiqual, type Food, type CiqualFile } from '@tablee/core';

export interface Catalogue { foods: Food[]; meta: CiqualFile }
let cache: Promise<Catalogue> | null = null;

/** Charge le catalogue Ciqual une seule fois (fichier statique, mis en cache hors ligne par la PWA). */
export function loadCatalogue(): Promise<Catalogue> {
  cache ??= fetch('/data/ciqual.json')
    .then(r => { if (!r.ok) throw new Error('Catalogue indisponible'); return r.json() as Promise<CiqualFile>; })
    .then(meta => ({ foods: loadCiqual(meta), meta }))
    .catch(e => { cache = null; throw e; });
  return cache;
}

export const fmt = (v: number | null, d = 1) => (v == null ? '—' : String(Math.round(v * 10 ** d) / 10 ** d).replace('.', ','));
