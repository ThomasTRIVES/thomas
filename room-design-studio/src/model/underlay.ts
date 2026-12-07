// Fond de plan : image ou PDF (1re page rendue en image), stocké localement, échelle à étalonner.
import type { Room, Underlay } from './types';
import { bbox } from './geometry';
import { uid } from './catalog';
import { putBlob } from '../store/storage';

export const isPdf = (f: File) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name);
export async function pdfFirstPage(f: File, maxW = 2200): Promise<Blob> {
  const [pdfjs, wk] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')]);
  pdfjs.GlobalWorkerOptions.workerSrc = wk.default;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await f.arrayBuffer()) }).promise, page = await doc.getPage(1);
  const v0 = page.getViewport({ scale: 1 }), sc = Math.min(4, maxW / v0.width), vp = page.getViewport({ scale: sc });
  const c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
  const ctx = c.getContext('2d')!; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  await page.render({ canvasContext: ctx, viewport: vp } as any).promise;
  return new Promise<Blob>((res) => c.toBlob((b) => res(b!), 'image/png'));
}
/** Enregistre le fichier et renvoie un fond de plan NON étalonné, posé approximativement sur la pièce. */
export async function fileToUnderlay(f: File, room: Pick<Room, 'outline'>): Promise<Underlay> {
  const blob = isPdf(f) ? await pdfFirstPage(f) : f;
  const bmp = await createImageBitmap(blob), id = uid('ul'); await putBlob(id, blob);
  const b = bbox(room.outline), wcm = Math.max(200, b.maxX - b.minX) * 1.2;
  return { blobId: id, name: f.name, x: b.minX - wcm * 0.08, z: b.minZ - wcm * 0.08, cmPerPx: wcm / bmp.width, widthPx: bmp.width, heightPx: bmp.height, opacity: 0.55, calibrated: false };
}
