import { useEffect, useState } from 'react';
import { getInspoImg, prepareImage, useInspo, getMoodImg } from '../../store/inspirations';
import { uid } from '../../model/catalog';
import { firstUrl, isPinterestUrl, type Inspo, type InspoSource } from '../../model/inspiration';
import { notify } from '../../store/actions';

// Cache des URL d'images (évite de relire IndexedDB à chaque affichage).
const urls = new Map<string, string>();
export function useImg(id: string | undefined, kind: 'inspo' | 'mood' = 'inspo') {
  const k = kind + ':' + id; const [u, setU] = useState<string | undefined>(id ? urls.get(k) : undefined);
  useEffect(() => {
    if (!id) return; const c = urls.get(k); if (c) { setU(c); return; }
    let alive = true; void (kind === 'inspo' ? getInspoImg(id) : getMoodImg(id)).then((b) => { if (!b || !alive) return; const x = URL.createObjectURL(b); urls.set(k, x); setU(x); });
    return () => { alive = false; };
  }, [id, k, kind]);
  return u;
}
export const forgetImg = (id: string) => { const k = 'inspo:' + id; const u = urls.get(k); if (u) URL.revokeObjectURL(u); urls.delete(k); };

/** Ajoute une image (fichier, collage, partage) : réduite, palette mesurée localement. */
export async function addImage(file: Blob, patch: Partial<Inspo> & { source: InspoSource }): Promise<Inspo | null> {
  try {
    const p = await prepareImage(file);
    return await useInspo.getState().add({ id: uid('in'), name: patch.name || (file instanceof File ? file.name.replace(/\.[a-z0-9]+$/i, '') : 'Inspiration'), note: '', addedAt: Date.now(), boards: [], tags: [], imgW: p.w, imgH: p.h, palette: p.palette, ...patch }, p.blob);
  } catch { notify('Image illisible : formats acceptés JPEG, PNG, WebP, GIF.'); return null; }
}

/** Importe un lien : épingle Pinterest (oEmbed officiel) ou page web (image Open Graph). Rien n'est inventé. */
export async function importLink(raw: string, boards: string[] = []): Promise<{ ok: true; inspo: Inspo } | { ok: false; error: string }> {
  const url = firstUrl(raw) ?? raw.trim();
  if (!/^https?:\/\//i.test(url)) return { ok: false, error: 'Colle l’adresse complète (https://…) d’une épingle Pinterest ou d’une page.' };
  let image = '', meta: Partial<Inspo> = { sourceUrl: url };
  try {
    if (isPinterestUrl(url)) {
      const r = await fetch('api/pin?url=' + encodeURIComponent(url)); const d = await r.json().catch(() => ({ ok: false, error: 'Service indisponible (hors connexion ?).' }));
      if (!d.ok) return { ok: false, error: d.error };
      image = d.image; meta = { sourceUrl: d.url, name: d.title || 'Épingle Pinterest', author: d.author, source: 'pinterest' };
      const blob = await fetchImage(image) ?? (d.thumb ? await fetchImage(d.thumb) : null);
      if (!blob) return { ok: false, error: 'Image de l’épingle inaccessible.' };
      const inspo = await addImage(blob, { ...meta, source: 'pinterest', boards }); return inspo ? { ok: true, inspo } : { ok: false, error: 'Image illisible.' };
    }
    const r = await fetch('api/product?url=' + encodeURIComponent(url)); const d = await r.json().catch(() => ({ ok: false, error: 'Service indisponible (hors connexion ?).' }));
    if (!d.ok) return { ok: false, error: d.error };
    image = d.product?.images?.[0]; if (!image) return { ok: false, error: 'Aucune image trouvée sur cette page : enregistre l’image sur ton appareil puis importe-la.' };
    const blob = await fetchImage(image); if (!blob) return { ok: false, error: 'Image de la page inaccessible.' };
    const inspo = await addImage(blob, { sourceUrl: url, name: d.product?.name || new URL(url).hostname, source: 'lien', boards }); return inspo ? { ok: true, inspo } : { ok: false, error: 'Image illisible.' };
  } catch { return { ok: false, error: 'Import impossible (connexion ?).' }; }
}
async function fetchImage(u: string): Promise<Blob | null> {
  try { const r = await fetch('api/image?url=' + encodeURIComponent(u)); if (!r.ok || !/^image\//.test(r.headers.get('content-type') ?? '')) return null; return await r.blob(); } catch { return null; }
}
