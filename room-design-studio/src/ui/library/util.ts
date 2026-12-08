import { useEffect, useState } from 'react';
import { getBlob } from '../../store/storage';
import { useLibrary } from '../../store/library';
import { addFromLibrary } from '../../store/actions';
import { type LibObject, genericObject } from '../../model/library';

export const LIB_MIME = 'application/x-rds-lib';

/** URL d'objet pour un blob stocké (libérée automatiquement). */
export function useBlobUrl(id?: string) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    let u: string | undefined, live = true;
    setUrl(undefined);
    if (id) void getBlob(id).then((b) => { if (b && live) { u = URL.createObjectURL(b); setUrl(u); } });
    return () => { live = false; if (u) URL.revokeObjectURL(u); };
  }, [id]);
  return url;
}

/** Pose un objet de la bibliothèque dans la pièce active (à un endroit précis si fourni). */
/** Objet de la bibliothèque, ou modèle générique d'une sous-catégorie (identifiant « gen-<sous-catégorie> »). */
export function libLookup(id: string): LibObject | undefined {
  const { objects, meta } = useLibrary.getState();
  return id.startsWith('gen-') ? genericObject(meta, id.slice(4)) : objects.find((x) => x.id === id);
}
export function placeLibObject(id: string, at?: { x: number; z: number } | { wall: string; u: number; v?: number }, target?: { wall?: string }) {
  const { meta, save } = useLibrary.getState(); const o = libLookup(id);
  if (!o) return null; const r = addFromLibrary(o, meta, at, target);
  if (r.ok && !id.startsWith('gen-')) void save({ ...o, lastUsedAt: Date.now() }, true); // historique des objets récemment utilisés
  return r;
}

/** Couleur dominante d'une image (hors fond blanc / très clair) — calcul local. */
export async function dominantColor(blob: Blob): Promise<string | null> {
  try {
    const bmp = await createImageBitmap(blob); const S = 64;
    const c = document.createElement('canvas'); c.width = S; c.height = S; const x = c.getContext('2d', { willReadFrequently: true })!;
    x.drawImage(bmp, 0, 0, S, S); bmp.close();
    const d = x.getImageData(0, 0, S, S).data; const bins = new Map<number, { n: number; r: number; g: number; b: number }>();
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i], g = d[i + 1], b = d[i + 2], a = d[i + 3];
      if (a < 128 || (r > 232 && g > 232 && b > 232)) continue; // fond blanc des photos produit
      const px = (i / 4) % S, py = Math.floor(i / 4 / S), edge = px < 3 || py < 3 || px > S - 4 || py > S - 4;
      const k = ((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5); const e = bins.get(k) ?? { n: 0, r: 0, g: 0, b: 0 };
      const w = edge ? 0.3 : 1; e.n += w; e.r += r * w; e.g += g * w; e.b += b * w; bins.set(k, e);
    }
    let best: { n: number; r: number; g: number; b: number } | null = null; for (const e of bins.values()) if (!best || e.n > best.n) best = e;
    if (!best || best.n < 20) return null;
    const h = (v: number) => Math.round(v / best!.n).toString(16).padStart(2, '0');
    return '#' + h(best.r) + h(best.g) + h(best.b);
  } catch { return null; }
}

export const blobToB64 = (b: Blob) => new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] ?? ''); r.onerror = () => rej(r.error); r.readAsDataURL(b); });
export const fmtPrice = (p: number | null, cur = 'EUR') => (p == null ? '' : p.toLocaleString('fr-FR', { style: 'currency', currency: cur || 'EUR', maximumFractionDigits: p % 1 ? 2 : 0 }));

let statusP: Promise<{ ai: boolean; product: boolean }> | null = null;
/** Services serveur disponibles (import par lien, analyse IA). */
export function apiStatus() {
  statusP ??= fetch('api/status').then((r) => (r.ok ? r.json() : { ai: false, product: false })).catch(() => ({ ai: false, product: false }));
  return statusP;
}
