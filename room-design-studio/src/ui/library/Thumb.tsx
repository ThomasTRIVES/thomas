// Visuel d'un objet ou d'une sous-catégorie : photo si elle existe, sinon vignette 3D de la forme réelle.
import { useEffect, useRef, useState } from 'react';
import { type LibMeta, type LibObject, LIGHT_SHAPES, sceneDims, subOf } from '../../model/library';
import { materialOf } from '../../model/materials';
import type { Item } from '../../model/types';
import { thumbCached, thumbFor } from '../../three/thumbs';
import { useBlobUrl } from './util';

export function previewItem(o: LibObject, meta: LibMeta): Item {
  const d = sceneDims(o, meta);
  return {
    id: 'preview', type: o.shape, name: o.name, w: d.w, d: d.d, h: d.h, x: 0, y: 0, z: 0, rotY: 0, color: o.color, finish: o.finish ?? subOf(meta, o.sub)?.finish, dimsUnknown: d.indicative || undefined,
    repr: o.repr === 'simple' ? 'simple' : undefined,
    custom: o.model3d && o.repr !== 'simple' && o.repr !== 'detaille' ? { glbKey: o.model3d.blobId, format: o.model3d.format } : undefined,
    moulding: o.shape === 'art-frame' ? 2 : o.shape === 'jersey-frame' ? 3 : undefined, color2: o.shape === 'art-frame' ? '#d6c7b0' : undefined,
    jersey: o.shape === 'jersey-frame' ? { kind: 'perso', index: 1 } : undefined,
    light: LIGHT_SHAPES.has(o.shape) ? { on: false, level: 1, color: '#ffd9a8' } : undefined,
  };
}
/** Revêtement : texture à afficher (sol / mur). */
export function surfOf(o: LibObject, meta: LibMeta): { kind: 'sol' | 'mur'; tex: string } | undefined {
  const s = subOf(meta, o.sub); if (s?.kind !== 'sol' && s?.kind !== 'mur') return undefined;
  const m = materialOf(o.materialId, meta.customMaterials);
  return { kind: s.kind, tex: (s.kind === 'sol' ? m?.floor : m?.wall) ?? s.surf ?? (s.kind === 'sol' ? 'uni' : 'peinture') };
}

export function ShapeThumb({ item, surf, alt = '' }: { item: Item; surf?: { kind: 'sol' | 'mur'; tex: string }; alt?: string }) {
  const [url, setUrl] = useState<string | null | undefined>(() => thumbCached(item, surf));
  const [seen, setSeen] = useState(false); const ref = useRef<HTMLDivElement>(null);
  const key = JSON.stringify([item.type, item.w, item.d, item.h, item.color, item.finish, item.repr, surf]);
  useEffect(() => { // rendu seulement quand la vignette devient visible (listes longues, mobile)
    if (seen || url) return; const el = ref.current; if (!el || typeof IntersectionObserver === 'undefined') { setSeen(true); return; }
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { setSeen(true); io.disconnect(); } }, { rootMargin: '200px' });
    io.observe(el); return () => io.disconnect();
  }, [seen, url]);
  useEffect(() => { if (!seen) return; let live = true; const c = thumbCached(item, surf); if (c) { setUrl(c); return; } void thumbFor(item, surf).then((u) => { if (live) setUrl(u); }); return () => { live = false; }; /* eslint-disable-next-line */ }, [key, seen]);
  if (url) return <img className="thumb3d" src={url} alt={alt} data-testid="thumb3d" draggable={false} />;
  return <div ref={ref} className="thumb3d ph" data-testid="thumb3d-wait" />;
}

/** Photo principale de l'objet, sinon sa vignette 3D. */
export function ObjVisual({ o, meta }: { o: LibObject; meta: LibMeta }) {
  const url = useBlobUrl(o.photos[0]);
  if (o.photos.length) return url ? <img src={url} alt="" /> : <div className="thumb3d ph" />;
  return <ShapeThumb item={previewItem(o, meta)} surf={surfOf(o, meta)} alt={o.name} />;
}
