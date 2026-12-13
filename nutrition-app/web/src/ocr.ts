/** Lecture de texte sur une image de ticket, entièrement dans le navigateur (tesseract.js, fichiers servis par l'appli). */
import { createWorker, PSM } from 'tesseract.js';

const MAX_STRIP = 1500;

async function toBitmap(file: File): Promise<ImageBitmap> {
  return await createImageBitmap(file);
}

/** Agrandit les petites captures (le texte des tickets est fin) et découpe les très longues images en bandes, à des lignes blanches. */
async function strips(file: File): Promise<HTMLCanvasElement[]> {
  const bmp = await toBitmap(file);
  const scale = bmp.width < 1100 ? Math.min(3, 1400 / bmp.width) : 1;
  const W = Math.round(bmp.width * scale), H = Math.round(bmp.height * scale);
  const full = document.createElement('canvas'); full.width = W; full.height = H;
  const ctx = full.getContext('2d', { willReadFrequently: true })!;
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bmp, 0, 0, W, H);
  // niveaux de gris + contraste simple
  const img = ctx.getImageData(0, 0, W, H); const d = img.data;
  for (let i = 0; i < d.length; i += 4) { const g = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11; const v = g > 170 ? 255 : g < 90 ? 0 : g; d[i] = d[i + 1] = d[i + 2] = v; }
  ctx.putImageData(img, 0, 0);

  const cuts: number[] = [0];
  let y = 0;
  while (H - y > MAX_STRIP * 1.15) {
    const target = y + MAX_STRIP; let best = target, bestInk = Infinity;
    for (let yy = target - 160; yy <= target + 160 && yy < H; yy += 2) {
      const row = ctx.getImageData(0, yy, W, 1).data; let ink = 0;
      for (let i = 0; i < row.length; i += 4) if (row[i] < 140) ink++;
      if (ink < bestInk) { bestInk = ink; best = yy; }
      if (ink === 0) break;
    }
    cuts.push(best); y = best;
  }
  cuts.push(H);
  const out: HTMLCanvasElement[] = [];
  for (let i = 0; i < cuts.length - 1; i++) {
    const c = document.createElement('canvas'); c.width = W; c.height = cuts[i + 1] - cuts[i];
    c.getContext('2d')!.drawImage(full, 0, cuts[i], W, c.height, 0, 0, W, c.height);
    out.push(c);
  }
  return out;
}

export async function readTicketImages(files: File[], onProgress: (p: number, label: string) => void): Promise<string> {
  const worker = await createWorker('fra', 1, {
    workerPath: '/ocr/worker.min.js', corePath: '/ocr', langPath: '/ocr', gzip: true, workerBlobURL: false,
    logger: m => { if (m.status === 'recognizing text') onProgress(m.progress, 'Lecture du ticket…'); else if (m.status) onProgress(0, 'Préparation du moteur de lecture…'); },
  });
  try {
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK, preserve_interword_spaces: '1' });
    const texts: string[] = [];
    for (const f of files) {
      for (const c of await strips(f)) {
        const blob: Blob = await new Promise((res, rej) => c.toBlob(b => (b ? res(b) : rej(new Error('image illisible'))), 'image/png'));
        const { data } = await worker.recognize(blob);
        texts.push(data.text);
      }
    }
    return texts.join('\n');
  } finally { await worker.terminate(); }
}
