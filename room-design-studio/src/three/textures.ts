import * as THREE from 'three';

const cache = new Map<string, THREE.Texture>();
function canvasTex(key: string, size: number, draw: (g: CanvasRenderingContext2D, s: number) => void, repeat?: [number, number]) {
  const k = key + (repeat ? repeat.join('x') : '');
  const hit = cache.get(k); if (hit) return hit;
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d')!, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  cache.set(k, t); return t;
}
const shade = (hex: string, f: number) => {
  const c = new THREE.Color(hex); c.offsetHSL(0, 0, f); return '#' + c.getHexString();
};
export const FLOORS: { id: string; label: string; color: string }[] = [
  { id: 'parquet', label: 'Parquet chêne', color: '#c9a97c' },
  { id: 'parquet-fonce', label: 'Parquet foncé', color: '#7a5a3e' },
  { id: 'beton', label: 'Béton ciré', color: '#a9a49b' },
  { id: 'carrelage', label: 'Carrelage', color: '#d8d3c8' },
  { id: 'moquette', label: 'Moquette', color: '#b9b2a4' },
  { id: 'vinyle', label: 'Vinyle / LVT', color: '#b89f7e' },
  { id: 'tomette', label: 'Tomettes / carreaux de ciment', color: '#a4462a' },
  { id: 'uni', label: 'Peinture / uni', color: '#e9e4da' },
];
/** Revêtements muraux (texture appliquée sur la face des murs ; 1 motif = 1 m). */
export const WALL_FINISHES: { id: string; label: string }[] = [
  { id: 'peinture', label: 'Peinture (uni)' }, { id: 'enduit', label: 'Enduit' }, { id: 'papier', label: 'Papier peint (rayures)' }, { id: 'lambris', label: 'Lambris' },
  { id: 'panneaux', label: 'Panneaux / moulures' }, { id: 'acoustique', label: 'Panneau acoustique (tasseaux)' }, { id: 'brique', label: 'Briques' },
  { id: 'pierre', label: 'Pierre' }, { id: 'parement', label: 'Parement' }, { id: 'carrelage', label: 'Carrelage mural' }, { id: 'beton', label: 'Béton' },
];
export function wallTexture(material: string, color: string): THREE.Texture | null {
  if (!material || material === 'peinture') return null;
  return canvasTex(`wall:${material}:${color}`, 512, (g, s) => {
    g.fillStyle = color; g.fillRect(0, 0, s, s);
    const line = (x0: number, y0: number, x1: number, y1: number, c: string, lw = 2) => { g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };
    if (material === 'papier') { for (let i = 0; i < 8; i++) { g.fillStyle = shade(color, i % 2 ? -0.06 : 0.03); g.fillRect((i * s) / 8, 0, s / 16, s); } }
    else if (material === 'lambris') { for (let i = 0; i <= 10; i++) line((i * s) / 10, 0, (i * s) / 10, s, shade(color, -0.15), 3); }
    else if (material === 'acoustique') { for (let i = 0; i < 20; i++) { g.fillStyle = shade(color, 0.05); g.fillRect((i * s) / 20 + 3, 0, s / 20 - 8, s); g.fillStyle = '#1c1c1e'; g.fillRect((i * s) / 20 + s / 20 - 5, 0, 5, s); } }
    else if (material === 'panneaux') { g.strokeStyle = shade(color, -0.12); g.lineWidth = 6; g.strokeRect(s * 0.12, s * 0.1, s * 0.76, s * 0.8); }
    else if (material === 'brique' || material === 'parement' || material === 'pierre') {
      const rows = material === 'brique' ? 14 : material === 'parement' ? 10 : 5, cols = material === 'brique' ? 4 : material === 'parement' ? 3 : 2, rh = s / rows, cw = s / cols;
      g.fillStyle = shade(color, 0.12); g.fillRect(0, 0, s, s);
      for (let r = 0; r < rows; r++) for (let c = -1; c <= cols; c++) {
        const off = (r % 2) * cw * 0.5, jw = material === 'pierre' ? (Math.random() - 0.5) * cw * 0.3 : 0;
        g.fillStyle = shade(color, (Math.random() - 0.5) * 0.12); g.fillRect(c * cw + off + 3 + jw, r * rh + 3, cw - 6, rh - 6);
      }
    } else if (material === 'tomette') {
      g.strokeStyle = shade(color, -0.2); g.lineWidth = 2;
      for (let i = 0; i <= 5; i++) { g.beginPath(); g.moveTo(0, i * s / 5); g.lineTo(s, i * s / 5); g.moveTo(i * s / 5, 0); g.lineTo(i * s / 5, s); g.stroke(); }
      for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) { g.fillStyle = shade(color, (Math.random() - 0.5) * 0.1); g.fillRect(i * s / 5 + 2, j * s / 5 + 2, s / 5 - 4, s / 5 - 4); }
    } else if (material === 'carrelage') { for (let i = 0; i <= 5; i++) { line(0, (i * s) / 5, s, (i * s) / 5, shade(color, -0.15), 3); line((i * s) / 5, 0, (i * s) / 5, s, shade(color, -0.15), 3); } }
    else { for (let i = 0; i < 5000; i++) { g.fillStyle = shade(color, (Math.random() - 0.5) * 0.06); g.fillRect(Math.random() * s, Math.random() * s, 3, 3); } }
  }, [1, 1]);
}
export function floorTexture(material: string, color: string, wCm: number, lCm: number): THREE.Texture | null {
  const rep: [number, number] = [wCm / 100, lCm / 100];
  if (material === 'uni') return null;
  return canvasTex(`floor:${material}:${color}`, 512, (g, s) => {
    g.fillStyle = color; g.fillRect(0, 0, s, s);
    if (material.startsWith('parquet') || material === 'vinyle') {
      const planks = 4, pw = s / planks;
      for (let i = 0; i < planks; i++) {
        for (let j = 0; j < 3; j++) {
          const ph = s / 3, off = (i % 2) * ph * 0.5;
          g.fillStyle = shade(color, (Math.random() - 0.5) * 0.07);
          g.fillRect(i * pw + 1, j * ph + off + 1, pw - 2, ph - 2);
          g.fillStyle = shade(color, (Math.random() - 0.5) * 0.04);
          g.fillRect(i * pw + 1, ((j + 1) * ph + off) % s + 1, pw - 2, 2);
        }
        g.strokeStyle = shade(color, -0.12); g.lineWidth = 2; g.beginPath(); g.moveTo(i * pw, 0); g.lineTo(i * pw, s); g.stroke();
      }
    } else if (material === 'tomette') {
      g.strokeStyle = shade(color, -0.2); g.lineWidth = 2;
      for (let i = 0; i <= 5; i++) { g.beginPath(); g.moveTo(0, i * s / 5); g.lineTo(s, i * s / 5); g.moveTo(i * s / 5, 0); g.lineTo(i * s / 5, s); g.stroke(); }
      for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) { g.fillStyle = shade(color, (Math.random() - 0.5) * 0.1); g.fillRect(i * s / 5 + 2, j * s / 5 + 2, s / 5 - 4, s / 5 - 4); }
    } else if (material === 'carrelage') {
      g.strokeStyle = shade(color, -0.18); g.lineWidth = 3;
      for (let i = 0; i <= 2; i++) { g.beginPath(); g.moveTo(0, i * s / 2); g.lineTo(s, i * s / 2); g.moveTo(i * s / 2, 0); g.lineTo(i * s / 2, s); g.stroke(); }
    } else {
      for (let i = 0; i < 6000; i++) { g.fillStyle = shade(color, (Math.random() - 0.5) * 0.08); g.fillRect(Math.random() * s, Math.random() * s, 3, 3); }
    }
  }, rep);
}

export function jerseyPlaceholder(kind: string, index: number, landscape: boolean, tone: string): THREE.Texture {
  const key = `jp:${kind}:${index}:${landscape}:${tone}`;
  const hit = cache.get(key); if (hit) return hit;
  const W = landscape ? 700 : 500, H = landscape ? 500 : 700;
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d')!;
  if (kind === 'futur') {
    g.fillStyle = '#f5f2ec'; g.fillRect(0, 0, W, H);
    g.setLineDash([14, 10]); g.strokeStyle = '#a49c8e'; g.lineWidth = 4; g.strokeRect(14, 14, W - 28, H - 28);
    g.fillStyle = '#a49c8e'; g.font = '600 34px system-ui'; g.textAlign = 'center'; g.fillText('Emplacement réservé', W / 2, H / 2 - 8);
    g.font = '28px system-ui'; g.fillText('futur maillot', W / 2, H / 2 + 34);
  } else {
    g.fillStyle = tone; g.fillRect(0, 0, W, H);
    g.fillStyle = kind === 'perso' ? '#2d3f66' : '#8a2a2a';
    const cx = W / 2, top = H * 0.12, bw = Math.min(W, H) * 0.62, bh = H * 0.74;
    g.beginPath();
    g.moveTo(cx - bw * 0.28, top); g.lineTo(cx - bw * 0.75, top + bh * 0.16); g.lineTo(cx - bw * 0.55, top + bh * 0.3);
    g.lineTo(cx - bw * 0.5, top + bh * 0.24); g.lineTo(cx - bw * 0.5, top + bh); g.lineTo(cx + bw * 0.5, top + bh);
    g.lineTo(cx + bw * 0.5, top + bh * 0.24); g.lineTo(cx + bw * 0.55, top + bh * 0.3); g.lineTo(cx + bw * 0.75, top + bh * 0.16);
    g.lineTo(cx + bw * 0.28, top); g.quadraticCurveTo(cx, top + bh * 0.13, cx - bw * 0.28, top); g.fill();
    g.fillStyle = '#ffffffcc'; g.font = `700 ${bh * 0.28}px system-ui`; g.textAlign = 'center'; g.fillText(String(index), cx, top + bh * 0.62);
    g.fillStyle = '#00000066'; g.font = '600 26px system-ui'; g.fillText(kind === 'perso' ? 'Maillot personnel' : 'Maillot joueur', cx, H - 22);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  cache.set(key, t); return t;
}

const photoCache = new Map<string, THREE.Texture>();
export function photoTexture(dataUrl: string, onLoad: () => void): THREE.Texture | null {
  const hit = photoCache.get(dataUrl);
  if (hit) return hit.image ? hit : null;
  const t = new THREE.Texture(); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  photoCache.set(dataUrl, t);
  const img = new Image();
  img.onload = () => { t.image = img; t.needsUpdate = true; onLoad(); };
  img.src = dataUrl;
  return null;
}

export function artTexture(color: string): THREE.Texture {
  return canvasTex('art:' + color, 256, (g, s) => {
    g.fillStyle = color; g.fillRect(0, 0, s, s);
    g.fillStyle = shade(color, -0.12); g.beginPath(); g.arc(s * 0.4, s * 0.55, s * 0.3, 0, Math.PI * 2); g.fill();
    g.fillStyle = shade(color, 0.12); g.fillRect(s * 0.55, s * 0.15, s * 0.28, s * 0.5);
  });
}
