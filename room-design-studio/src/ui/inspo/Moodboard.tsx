import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { uid } from '../../model/catalog';
import { allMaterials } from '../../model/materials';
import { nearestColorName, type LibObject } from '../../model/library';
import { pdfFromJpeg } from '../../model/pdf';
import { getInspoImg, getMoodImg, putMoodImg, useInspo, type MbItem, type MbKind, type Moodboard } from '../../store/inspirations';
import { ensureLibrary, useLibrary } from '../../store/library';
import { getBlob } from '../../store/storage';
import { thumbFor } from '../../three/thumbs';
import { Icon } from '../common';
import { ObjVisual, previewItem } from '../library/Thumb';
import { useImg } from './shared';

const W = 1600, H = 1000;
const download = (b: Blob, name: string) => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 3000); };
const fileName = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'moodboard';

export function MoodboardList() {
  const { moods, saveMood, removeMood } = useInspo(); const [open, setOpen] = useState<string | null>(null);
  const create = async () => { const m: Moodboard = { id: uid('mb'), name: 'Nouveau moodboard', w: W, h: H, bg: '#f4f1ea', items: [], createdAt: Date.now(), updatedAt: Date.now() }; await saveMood(m); setOpen(m.id); };
  return <div data-testid="moods">
    <div className="row" style={{ marginBottom: 12 }}><button className="btn primary" data-testid="mood-new" onClick={() => void create()}><Icon n="plus" />Nouveau moodboard</button>
      <span className="muted small">Réunis inspirations, photos, meubles de ta bibliothèque, matériaux, couleurs et notes ; exporte en image ou en PDF.</span></div>
    {!moods.length && <p className="muted">Aucun moodboard. Crée-en un, ou ouvre une inspiration → « Créer un moodboard ».</p>}
    <div className="bgrid">{moods.map((m) => <div key={m.id} className="bcard card" data-testid="mood-card"><button className="ghostbtn" onClick={() => setOpen(m.id)}><MoodMini m={m} /><b>{m.name}</b><span className="muted small">{m.items.length} élément{m.items.length > 1 ? 's' : ''}</span></button>
      <button className="btn sm ghost danger" onClick={() => { if (confirm(`Supprimer « ${m.name} » ?`)) void removeMood(m.id); }}><Icon n="trash" /></button></div>)}</div>
    {open && <MoodEditor id={open} onClose={() => setOpen(null)} />}
  </div>;
}
function MoodMini({ m }: { m: Moodboard }) {
  return <div className="mbmini" style={{ background: m.bg, aspectRatio: `${m.w} / ${m.h}` }}>{[...m.items].sort((a, b) => a.z - b.z).map((it) => <div key={it.id} style={{ left: `${(it.x / m.w) * 100}%`, top: `${(it.y / m.h) * 100}%`, width: `${(it.w / m.w) * 100}%`, height: `${(it.h / m.h) * 100}%`, background: it.kind === 'color' || it.kind === 'material' ? it.color : it.kind === 'note' ? '#fff3b8' : '#d9d2c3' }} />)}</div>;
}

function ItemView({ it }: { it: MbItem }) {
  const a = useImg(it.kind === 'inspo' ? it.ref : undefined), b = useImg(it.kind === 'photo' || it.kind === 'lib' ? it.ref : undefined, 'mood'); const u = a ?? b;
  if (it.kind === 'inspo' || it.kind === 'photo') return u ? <img src={u} alt="" draggable={false} style={{ objectFit: 'cover' }} /> : <span className="ph" />;
  if (it.kind === 'lib') return <div className="mb-lib">{u && <img src={u} alt="" draggable={false} />}<span>{it.label}</span></div>;
  if (it.kind === 'color') return <div className="mb-sw" style={{ background: it.color }}><span>{it.label}<br />{it.color}</span></div>;
  if (it.kind === 'material') return <div className="mb-sw" style={{ background: it.color }}><span>{it.label}</span></div>;
  return <div className="mb-note">{it.text}</div>;
}

async function loadBitmap(it: MbItem): Promise<ImageBitmap | null> {
  const b = it.kind === 'inspo' ? await getInspoImg(it.ref!) : it.ref ? await getMoodImg(it.ref) : undefined;
  try { return b ? await createImageBitmap(b) : null; } catch { return null; }
}
const ink = (hex: string) => { const n = parseInt(hex.slice(1), 16); return ((n >> 16) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114) > 150 ? '#1d1d1b' : '#ffffff'; };
function wrap(x: CanvasRenderingContext2D, text: string, X: number, Y: number, maxW: number, lh: number, maxY: number) {
  let y = Y; for (const para of text.split('\n')) { let line = ''; for (const w of para.split(' ')) { const t = line ? line + ' ' + w : w; if (x.measureText(t).width > maxW && line) { x.fillText(line, X, y); y += lh; line = w; if (y > maxY) return; } else line = t; } x.fillText(line, X, y); y += lh; if (y > maxY) return; }
}
/** Dessine le moodboard sur un canevas (export image / PDF). */
export async function renderMood(m: Moodboard): Promise<HTMLCanvasElement> {
  const c = document.createElement('canvas'); c.width = m.w; c.height = m.h; const x = c.getContext('2d')!;
  x.fillStyle = m.bg; x.fillRect(0, 0, m.w, m.h); x.textBaseline = 'top';
  for (const it of [...m.items].sort((a, b) => a.z - b.z)) {
    x.save(); x.beginPath(); x.rect(it.x, it.y, it.w, it.h); x.clip();
    if (it.kind === 'inspo' || it.kind === 'photo') { const bm = await loadBitmap(it); if (bm) { const k = Math.max(it.w / bm.width, it.h / bm.height); x.drawImage(bm, it.x + (it.w - bm.width * k) / 2, it.y + (it.h - bm.height * k) / 2, bm.width * k, bm.height * k); bm.close(); } }
    else if (it.kind === 'lib') { x.fillStyle = '#ffffff'; x.fillRect(it.x, it.y, it.w, it.h); const bm = await loadBitmap(it); const lh = Math.min(30, it.h * 0.16); if (bm) { const k = Math.min(it.w / bm.width, (it.h - lh - 8) / bm.height); x.drawImage(bm, it.x + (it.w - bm.width * k) / 2, it.y + 4, bm.width * k, bm.height * k); bm.close(); } x.fillStyle = '#1d1d1b'; x.font = `600 ${Math.round(lh * 0.62)}px system-ui, sans-serif`; wrap(x, it.label ?? '', it.x + 8, it.y + it.h - lh, it.w - 16, lh * 0.7, it.y + it.h); }
    else if (it.kind === 'color' || it.kind === 'material') { x.fillStyle = it.color ?? '#ccc'; x.fillRect(it.x, it.y, it.w, it.h); x.fillStyle = ink(it.color ?? '#cccccc'); x.font = `600 ${Math.max(12, Math.min(22, it.w / 9))}px system-ui, sans-serif`; wrap(x, it.kind === 'color' ? `${it.label}\n${it.color}` : it.label ?? '', it.x + 10, it.y + it.h - Math.min(60, it.h * 0.4), it.w - 20, Math.max(14, Math.min(26, it.w / 8)), it.y + it.h); }
    else { x.fillStyle = '#fff3b8'; x.fillRect(it.x, it.y, it.w, it.h); x.fillStyle = '#3a3527'; x.font = '24px system-ui, sans-serif'; wrap(x, it.text ?? '', it.x + 14, it.y + 14, it.w - 28, 30, it.y + it.h - 20); }
    x.restore();
  }
  return c;
}

function MoodEditor({ id, onClose }: { id: string; onClose: () => void }) {
  const { moods, saveMood, inspos } = useInspo(); const { objects, meta } = useLibrary();
  const m0 = moods.find((x) => x.id === id); const [m, setM] = useState<Moodboard | undefined>(m0); const [sel, setSel] = useState<string | null>(null);
  const [panel, setPanel] = useState<'inspo' | 'lib' | 'mat' | 'color' | null>(null); const [scale, setScale] = useState(0.5); const [busy, setBusy] = useState(false);
  const stage = useRef<HTMLDivElement>(null); const photo = useRef<HTMLInputElement>(null); const drag = useRef<{ id: string; mode: 'move' | 'size'; sx: number; sy: number; o: MbItem } | null>(null);
  useEffect(() => { void ensureLibrary(); }, []);
  useEffect(() => { const el = stage.current; if (!el) return; const ro = new ResizeObserver(() => setScale(Math.min(el.clientWidth / W, 1))); ro.observe(el); return () => ro.disconnect(); }, []);
  const commit = (n: Moodboard) => { setM(n); void saveMood(n); };
  useEffect(() => { const k = (e: KeyboardEvent) => { if ((e.target as HTMLElement)?.closest?.('input,textarea')) return; if ((e.key === 'Delete' || e.key === 'Backspace') && sel && m) { commit({ ...m, items: m.items.filter((x) => x.id !== sel) }); setSel(null); } if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); });
  if (!m) return null;
  const top = () => Math.max(0, ...m.items.map((x) => x.z)) + 1;
  const free = (w: number, h: number) => { // première place libre (grille de 20 px), sinon en cascade
    const hit = (x: number, y: number) => m.items.some((o) => x < o.x + o.w + 16 && x + w + 16 > o.x && y < o.y + o.h + 16 && y + h + 16 > o.y);
    for (let y = 40; y + h <= H - 20; y += 20) for (let x = 40; x + w <= W - 20; x += 20) if (!hit(x, y)) return { x, y };
    const n = m.items.length; return { x: 80 + (n % 8) * 40, y: 80 + (n % 8) * 30 };
  };
  const add = (p: Partial<MbItem> & { kind: MbKind; w: number; h: number }) => { const it: MbItem = { id: uid('mi'), ...free(p.w, p.h), z: top(), ...p }; commit({ ...m, items: [...m.items, it] }); setSel(it.id); setPanel(null); };
  const addInspo = (id: string) => { const i = inspos.find((x) => x.id === id); const w = 420, h = Math.min(640, Math.round(w * ((i?.imgH ?? 5) / (i?.imgW ?? 4)))); add({ kind: 'inspo', ref: id, w, h }); };
  const addLib = async (o: LibObject) => {
    let b: Blob | undefined = o.photos[0] ? await getBlob(o.photos[0]) : undefined;
    if (!b) { const d = await thumbFor(previewItem(o, meta)); if (d) b = await (await fetch(d)).blob(); }
    const ref = uid('mim'); if (b) await putMoodImg(ref, b);
    const dims = o.w != null ? ` — ${o.w}×${o.d ?? '?'}×${o.h ?? '?'} cm` : ''; add({ kind: 'lib', ref: b ? ref : undefined, label: o.name + dims, w: 300, h: 300 });
  };
  const addPhotos = async (fs: FileList) => { for (const f of Array.from(fs)) { if (!f.type.startsWith('image/')) continue; const ref = uid('mim'); await putMoodImg(ref, f); add({ kind: 'photo', ref, w: 400, h: 300 }); } };
  const pt = (e: React.PointerEvent) => ({ x: e.clientX / scale, y: e.clientY / scale });
  const down = (e: React.PointerEvent, it: MbItem, mode: 'move' | 'size') => { e.stopPropagation(); (e.target as HTMLElement).setPointerCapture(e.pointerId); setSel(it.id); const p = pt(e); drag.current = { id: it.id, mode, sx: p.x, sy: p.y, o: { ...it } }; };
  const move = (e: React.PointerEvent) => {
    const d = drag.current; if (!d) return; const p = pt(e); const dx = p.x - d.sx, dy = p.y - d.sy;
    setM({ ...m, items: m.items.map((x) => (x.id !== d.id ? x : d.mode === 'move' ? { ...x, x: Math.round(Math.min(W - 20, Math.max(20 - x.w, d.o.x + dx))), y: Math.round(Math.min(H - 20, Math.max(20 - x.h, d.o.y + dy))) } : { ...x, w: Math.round(Math.max(60, d.o.w + dx)), h: Math.round(Math.max(40, d.o.h + dy)) })) });
  };
  const up = () => { if (drag.current) { drag.current = null; void saveMood(m); } };
  const s = m.items.find((x) => x.id === sel);
  const patch = (p: Partial<MbItem>) => s && commit({ ...m, items: m.items.map((x) => (x.id === s.id ? { ...x, ...p } : x)) });
  const exportAs = async (kind: 'png' | 'pdf') => {
    setBusy(true); const c = await renderMood(m);
    if (kind === 'png') { const b = await new Promise<Blob>((r) => c.toBlob((x) => r(x!), 'image/png')); download(b, fileName(m.name) + '.png'); }
    else { const j = await new Promise<Blob>((r) => c.toBlob((x) => r(x!), 'image/jpeg', 0.9)); download(new Blob([pdfFromJpeg(new Uint8Array(await j.arrayBuffer()), m.name) as BlobPart], { type: 'application/pdf' }), fileName(m.name) + '.pdf'); }
    setBusy(false);
  };
  const pals = [...new Set(inspos.flatMap((i) => (i.palette ?? []).slice(0, 4).map((c) => c.hex)))].slice(0, 40);

  return createPortal(<div className="mbed" data-testid="mood-editor">
    <div className="mbbar">
      <button className="btn icon" onClick={onClose} title="Fermer"><Icon n="back" /></button>
      <input className="pv-title" value={m.name} data-testid="mood-name" onChange={(e) => commit({ ...m, name: e.target.value })} />
      <div className="row" style={{ gap: 4, flexWrap: 'wrap' }}>
        <button className={'btn sm' + (panel === 'inspo' ? ' on' : '')} data-testid="mood-add-inspo" onClick={() => setPanel(panel === 'inspo' ? null : 'inspo')}><Icon n="image" />Inspiration</button>
        <button className="btn sm" data-testid="mood-add-photo" onClick={() => photo.current?.click()}><Icon n="camera" />Photo</button>
        <input ref={photo} type="file" accept="image/*" multiple hidden data-testid="mood-photo" onChange={(e) => { if (e.target.files) void addPhotos(e.target.files); e.target.value = ''; }} />
        <button className={'btn sm' + (panel === 'lib' ? ' on' : '')} data-testid="mood-add-lib" onClick={() => setPanel(panel === 'lib' ? null : 'lib')}><Icon n="sofa" />Meuble</button>
        <button className={'btn sm' + (panel === 'mat' ? ' on' : '')} data-testid="mood-add-mat" onClick={() => setPanel(panel === 'mat' ? null : 'mat')}><Icon n="layers" />Matériau</button>
        <button className={'btn sm' + (panel === 'color' ? ' on' : '')} data-testid="mood-add-color" onClick={() => setPanel(panel === 'color' ? null : 'color')}><i className="swatch sm" style={{ background: 'conic-gradient(#c4572b,#e0a73a,#6f8f5f,#3f6a9c,#7a5f96,#c4572b)' }} />Couleur</button>
        <button className="btn sm" data-testid="mood-add-note" onClick={() => add({ kind: 'note', text: 'Note…', w: 320, h: 180 })}><Icon n="edit" />Note</button>
        <label className="btn sm" title="Fond"><input type="color" value={m.bg} onChange={(e) => commit({ ...m, bg: e.target.value })} style={{ width: 22, height: 18, padding: 0, border: 0 }} />Fond</label>
        <button className="btn sm" data-testid="mood-png" disabled={busy} onClick={() => void exportAs('png')}><Icon n="download" />Image</button>
        <button className="btn sm" data-testid="mood-pdf" disabled={busy} onClick={() => void exportAs('pdf')}><Icon n="file" />PDF</button>
      </div>
    </div>
    {panel && <div className="mbpanel card" data-testid="mood-panel">
      {panel === 'inspo' && (inspos.length ? <div className="mbpick">{inspos.map((i) => <PickInspo key={i.id} id={i.id} onPick={() => addInspo(i.id)} />)}</div> : <p className="muted">Aucune inspiration enregistrée.</p>)}
      {panel === 'lib' && (objects.length ? <div className="mbpick">{objects.map((o) => <button key={o.id} className="mbp-lib" data-testid="mood-lib-item" onClick={() => void addLib(o)} title={o.name}><ObjVisual o={o} meta={meta} /><span>{o.name}</span></button>)}</div> : <p className="muted">Bibliothèque vide.</p>)}
      {panel === 'mat' && <div className="mbpick">{allMaterials(meta.customMaterials).map((x) => <button key={x.id} className="mbp-sw" data-testid={'mood-mat-' + x.id} onClick={() => add({ kind: 'material', color: x.color, label: `${x.label} · ${x.family}`, w: 200, h: 200 })}><i style={{ background: x.color }} /><span>{x.label}</span></button>)}</div>}
      {panel === 'color' && <div><p className="small muted">Couleurs mesurées sur tes inspirations, ou choisis la tienne :</p><div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>{pals.map((c) => <button key={c} className="swatch" style={{ background: c }} title={nearestColorName(c)} onClick={() => add({ kind: 'color', color: c, label: nearestColorName(c), w: 160, h: 160 })} />)}
        <label className="btn sm"><input type="color" data-testid="mood-color-input" onChange={(e) => add({ kind: 'color', color: e.target.value, label: nearestColorName(e.target.value), w: 160, h: 160 })} style={{ width: 26, height: 20, padding: 0, border: 0 }} />Autre</label></div></div>}
    </div>}
    {s && <div className="mbsel card" data-testid="mood-sel">
      {s.kind === 'note' && <textarea rows={2} value={s.text} data-testid="mood-note-text" onChange={(e) => patch({ text: e.target.value })} />}
      {(s.kind === 'color' || s.kind === 'material') && <input type="color" value={s.color} onChange={(e) => patch({ color: e.target.value, label: s.kind === 'color' ? nearestColorName(e.target.value) : s.label })} />}
      <button className="btn sm" onClick={() => patch({ z: top() })}>Premier plan</button>
      <button className="btn sm ghost danger" data-testid="mood-del" onClick={() => { commit({ ...m, items: m.items.filter((x) => x.id !== s.id) }); setSel(null); }}><Icon n="trash" />Retirer</button>
    </div>}
    <div className="mbstage" ref={stage} onPointerDown={() => setSel(null)}>
      <div className="mbcanvas" data-testid="mood-canvas" style={{ width: W * scale, height: H * scale, background: m.bg }} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        {[...m.items].sort((a, b) => a.z - b.z).map((it) => <div key={it.id} className={'mbit' + (sel === it.id ? ' sel' : '')} data-testid="mood-item" style={{ left: it.x * scale, top: it.y * scale, width: it.w * scale, height: it.h * scale, fontSize: 16 * scale }} onPointerDown={(e) => down(e, it, 'move')}>
          <ItemView it={it} />{sel === it.id && <span className="mbh" onPointerDown={(e) => down(e, it, 'size')} />}</div>)}
        {!m.items.length && <div className="mbempty">Ajoute des éléments avec la barre ci-dessus. Glisse pour déplacer, poignée en bas à droite pour redimensionner.</div>}
      </div>
    </div>
  </div>, document.body);
}
function PickInspo({ id, onPick }: { id: string; onPick: () => void }) { const u = useImg(id); return <button className="mbp-img" data-testid="mood-pick-inspo" onClick={onPick}>{u && <img src={u} alt="" loading="lazy" />}</button>; }
