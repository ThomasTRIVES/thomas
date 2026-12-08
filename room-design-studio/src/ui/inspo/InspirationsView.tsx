import { useEffect, useMemo, useRef, useState } from 'react';
import { BUDGET_LABEL, EXAMPLE_QUERIES, STYLES, MATERIAL_WORDS, emptyInspoFilter, filterInspos, orderInBoard, pinterestSearchUrl, reorder, seenOf, type Budget, type Inspo, type InspoFilter } from '../../model/inspiration';
import { ROOMS, allSubs } from '../../model/library';
import { uid } from '../../model/catalog';
import { ensureInspo, useInspo } from '../../store/inspirations';
import { ensureLibrary, useLibrary } from '../../store/library';
import { Icon } from '../common';
import { addImage, importLink, useImg } from './shared';
import { InspoViewer } from './InspoViewer';
import { MoodboardList } from './Moodboard';
import { PinterestPanel } from './PinterestPanel';
import type { Project } from '../../model/types';

type Tab = 'toutes' | 'tableaux' | 'moodboards' | 'pinterest';
const FAMILIES: [string, string][] = [['Blanc / crème', '#f1ece2'], ['Beige / bois clair', '#d4bc95'], ['Gris', '#9a9a98'], ['Noir', '#1d1d1d'], ['Marron / terracotta', '#8a5236'], ['Rouge / rose', '#d68a94'], ['Jaune / orange', '#e0a73a'], ['Vert', '#6f8f5f'], ['Bleu', '#3f6a9c'], ['Violet', '#7a5f96']];

function Tile({ i, onOpen, reorderMode, onMove, dragProps }: { i: Inspo; onOpen: () => void; reorderMode?: boolean; onMove?: (d: number) => void; dragProps?: React.HTMLAttributes<HTMLDivElement> & { draggable?: boolean } }) {
  const u = useImg(i.id); const save = useInspo((s) => s.save);
  return <div className="ptile" data-testid="insp-tile" {...dragProps}>
    <button className="ptile-img" onClick={onOpen} title={i.name} style={{ aspectRatio: i.imgW && i.imgH ? `${i.imgW} / ${i.imgH}` : '4 / 5' }}>
      {u ? <img src={u} alt={i.name} loading="lazy" decoding="async" /> : <span className="ph" />}
    </button>
    <button className={'ptile-fav' + (i.favorite ? ' on' : '')} data-testid="insp-fav" title={i.favorite ? 'Retirer des favoris' : 'Favori'} onClick={() => void save({ ...i, favorite: !i.favorite })}><Icon n="heart" /></button>
    {reorderMode && <div className="ptile-move"><button className="btn icon sm" data-testid="insp-left" onClick={() => onMove?.(-1)}><Icon n="back" /></button><button className="btn icon sm" data-testid="insp-right" onClick={() => onMove?.(1)}><Icon n="arrow" /></button></div>}
    <div className="ptile-cap"><span className="t">{i.name}</span>{i.palette?.length ? <span className="pal">{i.palette.slice(0, 5).map((c) => <i key={c.hex} style={{ background: c.hex }} />)}</span> : null}</div>
  </div>;
}

/** Mosaïque à hauteurs variables, chargée progressivement (par paquets de 24). */
function Masonry({ list, onOpen, board }: { list: Inspo[]; onOpen: (id: string) => void; board?: string }) {
  const [n, setN] = useState(24); const sent = useRef<HTMLDivElement>(null); const [reo, setReo] = useState(false); const [drag, setDrag] = useState<string | null>(null);
  const { boards, saveBoard } = useInspo(); const b = boards.find((x) => x.id === board);
  useEffect(() => { setN(24); }, [list.length, board]);
  useEffect(() => {
    const el = sent.current; if (!el) return;
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) setN((k) => k + 24); }, { rootMargin: '600px' }); io.observe(el); return () => io.disconnect();
  }, [list.length]);
  const move = (id: string, to: number) => { if (b) void saveBoard(reorder(b, list.map((x) => x.id), id, to)); };
  return <>
    {b && <div className="row" style={{ marginBottom: 10, gap: 6 }}><button className={'btn sm' + (reo ? ' on' : '')} data-testid="insp-reorder" onClick={() => setReo(!reo)}><Icon n="grid" />{reo ? 'Terminer' : 'Réorganiser'}</button>{reo && <span className="muted small">Glisse les images (ordinateur) ou utilise les flèches (téléphone).</span>}</div>}
    <div className="pgrid" data-testid="insp-grid">{list.slice(0, n).map((i, k) => <Tile key={i.id} i={i} onOpen={() => onOpen(i.id)} reorderMode={reo} onMove={(d) => move(i.id, k + d)}
      dragProps={reo ? { draggable: true, onDragStart: () => setDrag(i.id), onDragOver: (e) => e.preventDefault(), onDrop: (e) => { e.preventDefault(); if (drag && drag !== i.id) move(drag, k); setDrag(null); } } : undefined} />)}</div>
    {n < list.length && <div ref={sent} className="muted small" style={{ padding: 16, textAlign: 'center' }}>Chargement…</div>}
  </>;
}

export function InspirationsView({ onOpenProject, sharedText, initialTab }: { onOpenProject: (p: Project) => void; sharedText?: string; initialTab?: Tab }) {
  const { loaded, inspos, boards, saveBoard, removeBoard } = useInspo(); const meta = useLibrary((s) => s.meta);
  const [tab, setTab] = useState<Tab>(initialTab ?? 'toutes'); const [f, setF] = useState<InspoFilter>(emptyInspoFilter()); const [showF, setShowF] = useState(false);
  const [open, setOpen] = useState<string | null>(null); const [link, setLink] = useState(''); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<string | null>(null);
  const [target, setTarget] = useState(''); const [over, setOver] = useState(false); const file = useRef<HTMLInputElement>(null);
  useEffect(() => { void ensureInspo(); void ensureLibrary(); }, []);
  const U = (p: Partial<InspoFilter>) => setF((x) => ({ ...x, ...p }));
  const list = useMemo(() => orderInBoard(filterInspos(inspos, f, boards, meta), boards.find((b) => b.id === f.board)), [inspos, f, boards, meta]);
  const doLink = async (raw = link) => {
    if (!raw.trim()) return; setBusy(true); setMsg(null);
    const r = await importLink(raw, target ? [target] : f.board ? [f.board] : []); setBusy(false);
    if (r.ok) { setLink(''); setMsg(`Ajouté : « ${r.inspo.name} » (lien d’origine conservé).`); setOpen(r.inspo.id); } else setMsg(r.error);
  };
  const shared = useRef(false);
  useEffect(() => { if (loaded && sharedText && !shared.current) { shared.current = true; setTab('toutes'); void doLink(sharedText); } }, [loaded, sharedText]); // eslint-disable-line react-hooks/exhaustive-deps
  const addFiles = async (fs: FileList | File[]) => {
    const imgs = Array.from(fs).filter((x) => x.type.startsWith('image/')); if (!imgs.length) return;
    setBusy(true); let n = 0; for (const x of imgs) if (await addImage(x, { source: 'fichier', boards: target ? [target] : f.board ? [f.board] : [] })) n++; setBusy(false);
    setMsg(`${n} image${n > 1 ? 's' : ''} ajoutée${n > 1 ? 's' : ''} (palette de couleurs mesurée sur l’image).`);
  };
  useEffect(() => { // coller une image ou un lien (Ctrl+V / appui long « Coller »)
    const h = (e: ClipboardEvent) => { if ((e.target as HTMLElement)?.closest?.('input,textarea')) return; const fs = Array.from(e.clipboardData?.files ?? []); if (fs.length) { e.preventDefault(); void addFiles(fs); return; } const t = e.clipboardData?.getData('text'); if (t && /https?:\/\//.test(t)) { e.preventDefault(); void doLink(t); } };
    window.addEventListener('paste', h); return () => window.removeEventListener('paste', h);
  });
  const pasteBtn = async () => { try { const t = await navigator.clipboard.readText(); if (t) { setLink(t); void doLink(t); } else setMsg('Presse-papiers vide.'); } catch { setMsg('Accès au presse-papiers refusé : colle le lien dans le champ.'); } };
  const subsSeen = useMemo(() => { const ids = new Set(inspos.flatMap((i) => seenOf(i).map((s) => s.sub).filter(Boolean) as string[])); return allSubs(meta).filter((s) => ids.has(s.id)); }, [inspos, meta]);
  const nF = [f.room, f.style, f.color, f.material, f.furniture, f.favorites].filter(Boolean).length + (f.budget !== 'all' ? 1 : 0) + (f.minSurface != null || f.maxSurface != null ? 1 : 0);
  const curBoard = boards.find((b) => b.id === f.board);
  const newBoard = async () => { const name = prompt('Nom du nouveau tableau (ex. « Ma future chambre »)')?.trim(); if (!name) return; const b = { id: uid('bd'), name, order: [], createdAt: Date.now() }; await saveBoard(b); U({ board: b.id }); setTab('toutes'); };

  return <div className="inspv" data-testid="inspirations" onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setOver(true); } }} onDragLeave={() => setOver(false)} onDrop={(e) => { if (e.dataTransfer.files.length) { e.preventDefault(); setOver(false); void addFiles(e.dataTransfer.files); } }}>
    <div className="psearch">
      <div className="search"><Icon n="search" /><input type="text" placeholder="Chercher une idée : chambre moderne et chaleureuse, bureau en bois…" value={f.q} data-testid="insp-q" onChange={(e) => U({ q: e.target.value })} /></div>
      <a className="btn" data-testid="insp-pinsearch" href={pinterestSearchUrl(f.q || 'décoration intérieure')} target="_blank" rel="noreferrer noopener"><Icon n="pin" />Chercher sur Pinterest</a>
      <button className={'btn' + (showF ? ' on' : '')} data-testid="insp-filters" onClick={() => setShowF(!showF)}><Icon n="filter" />Filtres{nF ? ` (${nF})` : ''}</button>
    </div>
    {!f.q && <div className="pexamples">{EXAMPLE_QUERIES.map((q) => <button key={q} className="chip" onClick={() => U({ q })}>{q}</button>)}</div>}
    <p className="muted small" style={{ margin: '4px 0 10px' }}>La recherche porte sur <b>tes</b> inspirations (titres, notes, étiquettes, couleurs mesurées, analyse). Pour en découvrir de nouvelles, « Chercher sur Pinterest » ouvre Pinterest dans un nouvel onglet : copie le lien d’une épingle et colle-le ci-dessous.</p>
    {showF && <div className="card libfilters" data-testid="insp-filter-panel">
      <div className="grid3">
        <label className="f">Pièce<select value={f.room} data-testid="if-room" onChange={(e) => U({ room: e.target.value })}><option value="">Toutes</option>{ROOMS.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}</select></label>
        <label className="f">Style<select value={f.style} data-testid="if-style" onChange={(e) => U({ style: e.target.value })}><option value="">Tous</option>{STYLES.map((s) => <option key={s}>{s}</option>)}</select></label>
        <label className="f">Matériau<select value={f.material} data-testid="if-material" onChange={(e) => U({ material: e.target.value })}><option value="">Tous</option>{MATERIAL_WORDS.map((s) => <option key={s}>{s}</option>)}</select></label>
        <label className="f">Type de mobilier<select value={f.furniture} data-testid="if-furniture" onChange={(e) => U({ furniture: e.target.value })}><option value="">Tous</option>{subsSeen.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select></label>
        <label className="f">Budget indicatif<select value={f.budget} data-testid="if-budget" onChange={(e) => U({ budget: e.target.value as Budget | 'all' })}><option value="all">Tous</option>{(Object.keys(BUDGET_LABEL) as Budget[]).filter(Boolean).map((b) => <option key={b} value={b}>{BUDGET_LABEL[b]}</option>)}</select></label>
        <div className="f">Surface (m²)<div className="row" style={{ gap: 6 }}><input type="number" min={0} placeholder="min" data-testid="if-smin" value={f.minSurface ?? ''} onChange={(e) => U({ minSurface: e.target.value === '' ? undefined : +e.target.value })} /><input type="number" min={0} placeholder="max" value={f.maxSurface ?? ''} onChange={(e) => U({ maxSurface: e.target.value === '' ? undefined : +e.target.value })} /></div></div>
      </div>
      <div className="f" style={{ marginTop: 8 }}>Couleur dominante (mesurée)<div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>{FAMILIES.map(([n, hex]) => <button key={n} className={'swatch' + (f.color === n ? ' on' : '')} title={n} data-testid={'if-color-' + n.split(' ')[0].toLowerCase()} style={{ background: hex }} onClick={() => U({ color: f.color === n ? '' : n })} />)}</div></div>
      <div className="row" style={{ justifyContent: 'space-between', marginTop: 8 }}><span className="muted small">Pièce, style, budget et surface se renseignent sur chaque image (ou par l’analyse IA).</span><button className="btn sm" onClick={() => setF({ ...emptyInspoFilter(), q: f.q })}>Réinitialiser</button></div>
    </div>}

    <div className="ptabs">
      <button className={'chip' + (tab === 'toutes' && !f.board && !f.favorites ? ' on' : '')} data-testid="it-all" onClick={() => { setTab('toutes'); U({ board: '', favorites: false }); }}>Toutes <span className="muted">{inspos.length}</span></button>
      <button className={'chip' + (f.favorites ? ' on' : '')} data-testid="it-fav" onClick={() => { setTab('toutes'); U({ favorites: !f.favorites }); }}><Icon n="heart" />Favoris</button>
      <button className={'chip' + (tab === 'tableaux' ? ' on' : '')} data-testid="it-boards" onClick={() => setTab('tableaux')}><Icon n="grid" />Tableaux <span className="muted">{boards.length}</span></button>
      <button className={'chip' + (tab === 'moodboards' ? ' on' : '')} data-testid="it-moods" onClick={() => setTab('moodboards')}><Icon n="layers" />Moodboards</button>
      <button className={'chip' + (tab === 'pinterest' ? ' on' : '')} data-testid="it-pinterest" onClick={() => setTab('pinterest')}><Icon n="pin" />Compte Pinterest</button>
    </div>

    {(tab === 'toutes') && <>
      <div className={'padd' + (over ? ' over' : '')} data-testid="insp-add">
        <button className="btn primary" data-testid="insp-file-btn" onClick={() => file.current?.click()}><Icon n="upload" />Importer des images</button>
        <input ref={file} type="file" multiple accept="image/*" hidden data-testid="insp-file" onChange={(e) => { if (e.target.files) void addFiles(e.target.files); e.target.value = ''; }} />
        <div className="search plink"><Icon n="link" /><input type="url" placeholder="Coller un lien Pinterest (pinterest.fr/pin/… ou pin.it/…) ou d’une page" value={link} data-testid="insp-link" onChange={(e) => setLink(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && void doLink()} /></div>
        <button className="btn" data-testid="insp-link-go" disabled={busy || !link.trim()} onClick={() => void doLink()}>{busy ? 'Import…' : 'Importer le lien'}</button>
        <button className="btn ghost" onClick={() => void pasteBtn()} title="Coller depuis le presse-papiers"><Icon n="copy" />Coller</button>
        <label className="f small" style={{ minWidth: 150 }}>Ranger dans<select value={target} data-testid="insp-target" onChange={(e) => setTarget(e.target.value)}><option value="">{curBoard ? `« ${curBoard.name} »` : 'Aucun tableau'}</option>{boards.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
      </div>
      <div className="muted small" style={{ margin: '-4px 0 10px' }}>Glisse-dépose ou colle (Ctrl+V) des images. Sur téléphone : depuis Pinterest, « Partager » → « Copier le lien », puis « Coller » ici{'share' in navigator ? ' — ou « Partager » → Room Studio si l’app est installée (Android)' : ''}. Images stockées sur cet appareil uniquement.</div>
      {msg && <div className="note" data-testid="insp-msg" style={{ marginBottom: 10 }}>{msg} <button className="btn sm ghost" onClick={() => setMsg(null)}><Icon n="x" /></button></div>}
      {curBoard && <div className="libcrumb" data-testid="insp-crumb"><button className="btn sm ghost" onClick={() => U({ board: '' })}>Toutes</button>›<b>{curBoard.name}</b>
        <button className="btn sm ghost" data-testid="board-rename" onClick={() => { const n = prompt('Nouveau nom du tableau', curBoard.name)?.trim(); if (n) void saveBoard({ ...curBoard, name: n }); }}><Icon n="edit" />Renommer</button>
        <button className="btn sm ghost danger" data-testid="board-delete" onClick={() => { if (confirm(`Supprimer le tableau « ${curBoard.name} » ? Les images restent dans « Toutes ».`)) { void removeBoard(curBoard.id); U({ board: '' }); } }}><Icon n="trash" />Supprimer</button></div>}
      <div className="muted small" data-testid="insp-count" style={{ marginBottom: 8 }}>{list.length} inspiration{list.length > 1 ? 's' : ''}{f.q ? ` pour « ${f.q} »` : ''}</div>
      {loaded && !list.length && <div className="empty" data-testid="insp-empty"><p>{inspos.length ? 'Aucune de tes inspirations ne correspond.' : 'Aucune inspiration pour l’instant.'}</p>{f.q && <a className="btn" href={pinterestSearchUrl(f.q)} target="_blank" rel="noreferrer noopener"><Icon n="pin" />Chercher « {f.q} » sur Pinterest</a>}</div>}
      <Masonry list={list} onOpen={setOpen} board={f.board || undefined} />
    </>}

    {tab === 'tableaux' && <div data-testid="boards">
      <div className="row" style={{ marginBottom: 12 }}><button className="btn primary" data-testid="board-new" onClick={() => void newBoard()}><Icon n="plus" />Nouveau tableau</button></div>
      <div className="bgrid">{boards.map((b) => { const items = orderInBoard(inspos.filter((i) => i.boards?.includes(b.id)), b); return <button key={b.id} className="bcard card" data-testid={'board-' + b.id} onClick={() => { U({ board: b.id, favorites: false }); setTab('toutes'); }}>
        <div className="bcov">{[0, 1, 2].map((k) => <BoardCover key={k} id={items[k]?.id} />)}</div><b>{b.name}</b><span className="muted small">{items.length} image{items.length > 1 ? 's' : ''}</span></button>; })}</div>
    </div>}
    {tab === 'moodboards' && <MoodboardList />}
    {tab === 'pinterest' && <PinterestPanel onImported={(id) => { setTab('toutes'); setOpen(id); }} />}
    {open && <InspoViewer id={open} list={list.some((x) => x.id === open) ? list : inspos} onClose={() => setOpen(null)} onNavigate={setOpen} onOpenProject={onOpenProject} onMood={() => { setOpen(null); setTab('moodboards'); }} />}
    {busy && <div className="pbusy">Import en cours…</div>}
  </div>;
}
function BoardCover({ id }: { id?: string }) { const u = useImg(id); return u ? <img src={u} alt="" loading="lazy" /> : <span />; }
