// Bibliothèque personnelle : catégories, recherche, filtres, favoris, collections, comparaison, import / export.
import { useEffect, useMemo, useRef, useState } from 'react';
import { COLOR_FAMILIES, DIM_SOURCE, type DimSource, type LibFilter, type LibMeta, type LibObject, type OwnStatus, REPR_LABEL, ROOMS, STATUS_LABEL, type SubCat, allSubs, allTops, dimsLabel, emptyFilter, filterObjects, genericObject, libId, newObject, reprOf, slug, subOf, topOf, uniq } from '../../model/library';
import { ObjVisual, ShapeThumb, previewItem, surfOf } from './Thumb';
import { ensureLibrary, exportLibrary, importLibrary, useLibrary, usageMap } from '../../store/library';
import { Icon, Modal } from '../common';
import { SHAPES } from '../../model/library';
import { ObjectSheet } from './ObjectSheet';
import { AddFromLink, AddFromPhoto } from './AddDialogs';
import { MaterialsDialog } from './Materials';
import { allMaterials } from '../../model/materials';
import { LIB_MIME, fmtPrice, useBlobUrl } from './util';

const KIND_BADGE: Record<string, string> = { porte: 'Ouverture', fenetre: 'Ouverture', sol: 'Revêtement sol', mur: 'Revêtement mur' };
function Card({ o, used, onOpen, onPlace, sel, onSel }: { o: LibObject; used: number; onOpen: () => void; onPlace?: () => void; sel: boolean; onSel: () => void }) {
  const { meta, save } = useLibrary(); const kind = subOf(meta, o.sub)?.kind; const rp = reprOf(o);
  return <div className={'ocard card' + (sel ? ' sel' : '')} data-testid={'obj-' + o.id} draggable={!!onPlace} onDragStart={(e) => { e.dataTransfer.setData(LIB_MIME, o.id); e.dataTransfer.effectAllowed = 'copy'; }}>
    <button className="oimg" onClick={onOpen} title="Ouvrir la fiche"><ObjVisual o={o} meta={meta} />
      {o.demo && <span className="badge est otag">Démo</span>}{kind && KIND_BADGE[kind] && <span className="badge man otag b">{KIND_BADGE[kind]}</span>}
      <span className={'badge otag r ' + (rp === 'fidele' ? 'ok' : rp === 'simple' ? 'est' : 'man')} title={REPR_LABEL[rp].label} data-testid={'repr-' + o.id}>{REPR_LABEL[rp].short}</span></button>
    <div className="ometa" onClick={onOpen}>
      <b title={o.name}>{o.name || 'Sans nom'}</b>
      <div className="muted small">{[o.brand, subOf(meta, o.sub)?.label].filter(Boolean).join(' · ')}</div>
      <div className="row small" style={{ justifyContent: 'space-between', marginTop: 4 }}><span className="mono">{dimsLabel(o)}</span><span className={'badge ' + DIM_SOURCE[o.dimSource].cls} title={DIM_SOURCE[o.dimSource].label}>{DIM_SOURCE[o.dimSource].short}</span></div>
      <div className="row small" style={{ justifyContent: 'space-between', marginTop: 2 }}><span>{fmtPrice(o.price, o.currency)}</span>{used > 0 && <span className="muted">utilisé ×{used}</span>}</div>
    </div>
    <div className="oacts">
      <button className={'btn icon sm ghost' + (o.favorite ? ' fav' : '')} title="Favori" data-testid={'fav-' + o.id} onClick={() => void save({ ...o, favorite: !o.favorite })}><Icon n="heart" /></button>
      <label className="btn icon sm ghost" title="Comparer"><input type="checkbox" checked={sel} onChange={onSel} data-testid={'cmp-' + o.id} style={{ width: 'auto', margin: 0 }} /></label>
      {onPlace && <button className="btn sm primary" data-testid={'place-' + o.id} onClick={onPlace} title="Poser dans la pièce active"><Icon n="plus" />Poser</button>}
    </div>
  </div>;
}

/** Modèle générique de la sous-catégorie : cotes standard indicatives, jamais présenté comme un produit. */
function GenericCard({ sub, onPlace, onMake }: { sub: SubCat; onPlace?: () => void; onMake: () => void }) {
  const { meta } = useLibrary(); const g = genericObject(meta, sub.id);
  return <div className="ocard card generic" data-testid={'gen-' + sub.id} draggable={!!onPlace} onDragStart={(e) => { e.dataTransfer.setData(LIB_MIME, g.id); e.dataTransfer.effectAllowed = 'copy'; }}>
    <div className="oimg"><ShapeThumb item={previewItem(g, meta)} surf={surfOf(g, meta)} alt={sub.label} /><span className="badge est otag">Modèle générique</span></div>
    <div className="ometa"><b>{sub.label}</b><div className="muted small">Volume type de la catégorie — pas un produit réel</div>
      <div className="row small" style={{ justifyContent: 'space-between', marginTop: 4 }}><span className="mono">{dimsLabel(g)}</span><span className="badge est" title={DIM_SOURCE.estime.label}>Indicatif</span></div></div>
    <div className="oacts"><button className="btn sm" data-testid={'gen-make-' + sub.id} onClick={onMake} title="Créer une fiche à compléter avec les vraies cotes"><Icon n="edit" />Créer ma fiche</button>
      {onPlace && <button className="btn sm primary" data-testid={'gen-place-' + sub.id} onClick={onPlace}><Icon n="plus" />Poser</button>}</div>
  </div>;
}

/** Galerie visuelle des sous-catégories d'une catégorie (groupées), avec vignette 3D et nombre d'objets. */
function SubGallery({ cat, objects, onPick }: { cat: string; objects: LibObject[]; onPick: (sub: string) => void }) {
  const { meta } = useLibrary(); const subs = allSubs(meta).filter((s) => s.cat === cat);
  const groups = [...new Set(subs.map((s) => s.group ?? ''))];
  return <div className="subgal" data-testid="sub-gallery">{groups.map((g) => <div key={g}>
    {g && <div className="libh" style={{ margin: '6px 0' }}>{g}</div>}
    <div className="subgrid">{subs.filter((s) => (s.group ?? '') === g).map((s) => {
      const n = objects.filter((o) => o.sub === s.id).length;
      return <button key={s.id} className="subtile card" data-testid={'sg-' + s.id} onClick={() => onPick(s.id)} title={s.label}>
        <ShapeThumb item={previewItem(genericObject(meta, s.id), meta)} surf={surfOf(genericObject(meta, s.id), meta)} alt={s.label} />
        <span className="st-l">{s.label}</span><span className="st-n">{n ? `${n} objet${n > 1 ? 's' : ''}` : 'modèle générique'}</span>
      </button>;
    })}</div></div>)}</div>;
}

function TopGallery({ objects, onPick }: { objects: LibObject[]; onPick: (cat: string) => void }) {
  const { meta } = useLibrary(); const subs = allSubs(meta);
  return <div className="subgal" data-testid="top-gallery"><div className="libh" style={{ margin: '4px 0 6px' }}>Parcourir par catégorie</div>
    <div className="subgrid">{allTops(meta).map((t) => {
      const ss = subs.filter((s) => s.cat === t.id); const first = ss.find((s) => s.kind !== 'sol' && s.kind !== 'mur') ?? ss[0]; const n = objects.filter((o) => o.cat === t.id).length;
      return <button key={t.id} className="subtile card" data-testid={'tg-' + t.id} onClick={() => onPick(t.id)} title={t.label}>
        {first ? <ShapeThumb item={previewItem(genericObject(meta, first.id), meta)} surf={surfOf(genericObject(meta, first.id), meta)} alt={t.label} /> : <div className="thumb3d" />}
        <span className="st-l">{t.label}</span><span className="st-n">{ss.length} sous-catégorie{ss.length > 1 ? 's' : ''}{n ? ` · ${n} objet${n > 1 ? 's' : ''}` : ''}</span>
      </button>;
    })}</div></div>;
}

function Compare({ ids, onClose }: { ids: string[]; onClose: () => void }) {
  const { objects, meta } = useLibrary(); const list = ids.map((id) => objects.find((o) => o.id === id)).filter(Boolean) as LibObject[];
  const rows: [string, (o: LibObject) => React.ReactNode][] = [
    ['Catégorie', (o) => subOf(meta, o.sub)?.label], ['Marque', (o) => o.brand || '—'], ['Prix', (o) => fmtPrice(o.price, o.currency) || '—'],
    ['Largeur', (o) => (o.w ?? o.diameter) != null ? `${o.w ?? o.diameter} cm` : '—'], ['Profondeur', (o) => (o.d ?? o.diameter) != null ? `${o.d ?? o.diameter} cm` : '—'], ['Hauteur', (o) => o.h != null ? `${o.h} cm` : '—'],
    ['Emprise au sol', (o) => { const w = o.w ?? o.diameter, d = o.d ?? o.diameter; return w && d ? `${((w * d) / 10000).toFixed(2)} m²` : '—'; }],
    ['Fiabilité des cotes', (o) => DIM_SOURCE[o.dimSource].label], ['Poids', (o) => (o.weight ? `${o.weight} kg` : '—')], ['Matériau', (o) => o.material || '—'], ['Couleur', (o) => o.colorName || '—'],
    ['Style', (o) => o.style || '—'], ['Collection', (o) => STATUS_LABEL[o.status]], ['Lien', (o) => (o.url ? <a href={o.url} target="_blank" rel="noreferrer noopener">ouvrir</a> : '—')],
  ];
  const minPrice = Math.min(...list.map((o) => o.price ?? Infinity));
  return <Modal onClose={onClose} wide><div data-testid="compare"><h2>Comparaison de {list.length} produits</h2>
    <div style={{ overflow: 'auto', marginTop: 12 }}><table className="ktable cmp"><thead><tr><th />{list.map((o) => <th key={o.id}><CmpHead o={o} /></th>)}</tr></thead>
      <tbody>{rows.map(([l, f]) => <tr key={l}><td>{l}</td>{list.map((o) => <td key={o.id} className={l === 'Prix' && o.price === minPrice && list.length > 1 ? 'best' : ''}>{f(o)}</td>)}</tr>)}</tbody></table></div>
    <div className="row" style={{ justifyContent: 'flex-end', marginTop: 12 }}><button className="btn" onClick={onClose}>Fermer</button></div></div></Modal>;
}
function CmpHead({ o }: { o: LibObject }) { const u = useBlobUrl(o.photos[0]); return <div style={{ width: 140 }}>{u ? <img src={u} alt="" style={{ width: '100%', aspectRatio: '1', objectFit: 'cover', borderRadius: 8 }} /> : <div style={{ background: o.color, aspectRatio: '1', borderRadius: 8 }} />}<div style={{ marginTop: 4 }}>{o.name}</div></div>; }

function renameCat(meta: LibMeta, id: string, cur: string, setMeta: (fn: (m: LibMeta) => LibMeta) => Promise<void>) {
  const l = prompt('Nouveau nom de la catégorie', cur)?.trim(); if (!l || l === cur) return;
  void setMeta((m) => ({ ...m, renamed: { ...(m.renamed ?? {}), [id]: l } })); void meta;
}

function NewCategory({ onClose }: { onClose: () => void }) {
  const { meta, setMeta } = useLibrary(); const [label, setLabel] = useState(''); const [parent, setParent] = useState('mobilier'); const [shape, setShape] = useState('cube');
  return <Modal onClose={onClose}><div data-testid="newcat"><h2>Nouvelle catégorie</h2>
    <div className="stack" style={{ marginTop: 12 }}>
      <label className="f">Nom<input type="text" value={label} data-testid="nc-label" onChange={(e) => setLabel(e.target.value)} placeholder="Ex. Collection maillots, Luminaires vintage…" /></label>
      <label className="f">Dans<select value={parent} data-testid="nc-parent" onChange={(e) => setParent(e.target.value)}>{allTops(meta).map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}<option value="__new">➕ Nouvelle catégorie principale</option></select></label>
      <label className="f">Forme 3D par défaut<select value={shape} onChange={(e) => setShape(e.target.value)}>{SHAPES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select></label>
    </div>
    <div className="row" style={{ justifyContent: 'flex-end', marginTop: 14 }}><button className="btn" onClick={onClose}>Annuler</button>
      <button className="btn primary" disabled={!label.trim()} data-testid="nc-go" onClick={async () => {
        const l = label.trim(); const id = 'c-' + slug(l) + '-' + Date.now().toString(36).slice(-4);
        await setMeta((m) => {
          if (parent === '__new') return { ...m, customTops: [...m.customTops, { id, label: l, icon: 'tag', custom: true }], customSubs: [...m.customSubs, { id: id + '-tout', label: l, cat: id, shape, mount: 'floor', typical: [50, 50, 50], color: '#b89f7e', custom: true }] };
          return { ...m, customSubs: [...m.customSubs, { id, label: l, cat: parent, shape, mount: shape === 'art-frame' ? 'wall' : 'floor', typical: [50, 50, 50], color: '#b89f7e', custom: true }] };
        }); onClose();
      }}>Créer</button></div></div></Modal>;
}

export function LibraryView({ onPlace, compact }: { onPlace?: (o: LibObject) => void; compact?: boolean }) {
  const { loaded, objects, meta, setMeta } = useLibrary();
  const [f, setF] = useState<LibFilter>(emptyFilter()); const [showF, setShowF] = useState(false);
  const [sheet, setSheet] = useState<{ o: LibObject; isNew?: boolean } | null>(null);
  const [adding, setAdding] = useState<'photo' | 'link' | null>(null); const [menu, setMenu] = useState(false);
  const [sel, setSel] = useState<string[]>([]); const [cmp, setCmp] = useState(false); const [newCat, setNewCat] = useState(false); const [mats, setMats] = useState(false);
  const [usage, setUsage] = useState<Map<string, { project: string; room: string }[]>>(new Map());
  const [msg, setMsg] = useState<string | null>(null); const impRef = useRef<HTMLInputElement>(null);
  useEffect(() => { void ensureLibrary(); void usageMap().then(setUsage); }, []);
  useEffect(() => { if (!sheet) void usageMap().then(setUsage); }, [sheet]);
  const usedIds = useMemo(() => new Set(usage.keys()), [usage]);
  const list = useMemo(() => { const l = filterObjects(objects, f, meta, usedIds); return f.recent ? [...l].sort((a, b) => (b.lastUsedAt ?? 0) - (a.lastUsedAt ?? 0)) : l; }, [objects, f, meta, usedIds]);
  const { remove: removeObj, save: saveObj } = useLibrary();
  const curSub = f.sub !== 'all' ? subOf(meta, f.sub) : undefined, curTop = f.cat !== 'all' ? topOf(meta, f.cat) : undefined;
  const showGallery = f.cat !== 'all' && f.sub === 'all' && !f.q && !f.favorites && !f.used && !f.recent && f.status === 'all' && !f.list;
  const showTops = f.cat === 'all' && !f.q && !f.favorites && !f.used && !f.recent && f.status === 'all' && !f.list && !f.room && !compact;
  const delCustom = async (kind: 'top' | 'sub', id: string, label: string) => {
    const inside = objects.filter((o) => (kind === 'top' ? o.cat === id : o.sub === id));
    if (!confirm(`Supprimer la catégorie « ${label} » ?${inside.length ? `\n${inside.length} objet(s) seront déplacés dans « Objets décoratifs » (rien n'est supprimé).` : ''}`)) return;
    for (const o of inside) await saveObj({ ...o, cat: 'deco', sub: 'objets-deco' });
    await setMeta((m) => ({ ...m, customTops: kind === 'top' ? m.customTops.filter((t) => t.id !== id) : m.customTops, customSubs: m.customSubs.filter((t) => t.id !== id && (kind !== 'top' || t.cat !== id)) }));
    setF({ ...emptyFilter(), q: f.q });
  };
  void removeObj;
  const toBuy = objects.filter((o) => o.status === 'a-acheter');
  const buyCsv = () => {
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = [['Nom', 'Catégorie', 'Marque', 'Cotes', 'Prix', 'Lien'], ...toBuy.map((o) => [o.name, subOf(meta, o.sub)?.label, o.brand, dimsLabel(o), o.price ?? '', o.url])];
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + rows.map((r) => r.map(esc).join(';')).join('\n')], { type: 'text/csv' })); a.download = 'liste-achats.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  const tops = allTops(meta), subs = allSubs(meta);
  const brands = uniq(objects.map((o) => o.brand)), materials = uniq(objects.map((o) => o.material)), styles = uniq(objects.map((o) => o.style));
  const U = (p: Partial<LibFilter>) => setF((x) => ({ ...x, ...p }));
  const count = (cat: string) => subs.filter((s) => s.cat === cat).length + objects.filter((o) => o.cat === cat).length; // modèles génériques (1 par sous-catégorie) + mes objets
  const nFilters = [f.maxW, f.maxD, f.maxH, f.minW, f.minD, f.minH, f.minDiam, f.maxDiam, f.minPrice, f.maxPrice].filter((v) => v != null).length + [f.color, f.material, f.style, f.brand, f.list].filter(Boolean).length + (f.status !== 'all' ? 1 : 0) + (f.dims !== 'all' ? 1 : 0) + (f.favorites ? 1 : 0) + (f.used ? 1 : 0);
  const numF = (v: string) => (v === '' ? undefined : Math.max(0, parseFloat(v)) || undefined);
  const doExport = async (ids?: string[]) => {
    const b = await exportLibrary(ids); const a = document.createElement('a'); a.href = URL.createObjectURL(b);
    a.download = `bibliotheque-${new Date().toISOString().slice(0, 10)}.rdslib.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    setMsg(`Bibliothèque exportée (${ids?.length ?? objects.length} objets, photos et modèles 3D inclus).`);
  };
  const startNew = (o: LibObject) => { setAdding(null); setSheet({ o, isNew: true }); };
  if (!loaded) return <div className="muted" style={{ padding: 20 }}>Chargement de la bibliothèque…</div>;

  return <div className={'libv' + (compact ? ' compact' : '')} data-testid="library-view">
    <aside className="libside">
      <button className={'nav' + (f.cat === 'all' && !f.favorites && f.status === 'all' && !f.list && !f.used ? ' on' : '')} data-testid="lc-all" title="Modèles génériques + mes objets" onClick={() => setF({ ...emptyFilter(), q: f.q })}><Icon n="grid" />Tout<span className="n">{subs.length + objects.length}</span></button>
      <button className={'nav' + (f.favorites ? ' on' : '')} data-testid="lc-fav" onClick={() => U({ favorites: !f.favorites })}><Icon n="heart" />Favoris<span className="n">{objects.filter((o) => o.favorite).length}</span></button>
      <button className={'nav' + (f.used ? ' on' : '')} data-testid="lc-used" onClick={() => U({ used: !f.used })}><Icon n="check" />Utilisés dans un projet<span className="n">{objects.filter((o) => usedIds.has(o.id)).length}</span></button>
      <button className={'nav' + (f.recent ? ' on' : '')} data-testid="lc-recent" onClick={() => U({ recent: !f.recent })}><Icon n="clock" />Récemment utilisés<span className="n">{objects.filter((o) => o.lastUsedAt).length}</span></button>
      <div className="libh">Catégories</div>
      {tops.map((t) => <div key={t.id}>
        <button className={'nav' + (f.cat === t.id && f.sub === 'all' ? ' on' : '')} data-testid={'lc-' + t.id} title="Modèles génériques + mes objets" onClick={() => U({ cat: t.id, sub: 'all' })}><Icon n={t.icon} />{t.label}<span className="n">{count(t.id)}</span></button>
        {f.cat === t.id && <div className="libsubs">{[...new Set(subs.filter((s) => s.cat === t.id).map((s) => s.group ?? ''))].map((g) => <div key={g}>
          {g && <div className="libg">{g}</div>}
          {subs.filter((s) => s.cat === t.id && (s.group ?? '') === g).map((s) => <button key={s.id} className={'nav sub' + (f.sub === s.id ? ' on' : '')} data-testid={'ls-' + s.id} onClick={() => U({ sub: s.id })}>{s.label}<span className="n">{1 + objects.filter((o) => o.sub === s.id).length}</span></button>)}</div>)}
          <div className="row" style={{ gap: 4, padding: '4px 0 6px 22px' }}>
            <button className="btn sm ghost" data-testid="cat-rename" title="Renommer" onClick={() => curSub ? renameCat(meta, curSub.id, curSub.label, setMeta) : renameCat(meta, t.id, t.label, setMeta)}><Icon n="edit" />Renommer</button>
            {(curSub?.custom || (!curSub && t.custom)) && <button className="btn sm ghost danger" data-testid="cat-delete" onClick={() => void (curSub ? delCustom('sub', curSub.id, curSub.label) : delCustom('top', t.id, t.label))}><Icon n="trash" />Supprimer</button>}
          </div></div>}
      </div>)}
      <button className="btn sm ghost" data-testid="lc-newcat" onClick={() => setNewCat(true)}><Icon n="plus" />Créer une catégorie</button>
      <button className="nav" data-testid="lc-materials" onClick={() => setMats(true)}><Icon n="layers" />Matériaux<span className="n">{allMaterials(meta.customMaterials).length}</span></button>
      <div className="libh">Ma collection</div>
      {(Object.keys(STATUS_LABEL) as OwnStatus[]).filter(Boolean).map((k) => <button key={k} className={'nav' + (f.status === k ? ' on' : '')} data-testid={'lst-' + k} onClick={() => U({ status: f.status === k ? 'all' : k })}>{STATUS_LABEL[k]}<span className="n">{objects.filter((o) => o.status === k).length}</span></button>)}
      <div className="libh">Listes</div>
      {meta.lists.map((l) => <button key={l} className={'nav' + (f.list === l ? ' on' : '')} data-testid={'ll-' + l} onClick={() => U({ list: f.list === l ? '' : l })}><Icon n="list" />{l}<span className="n">{objects.filter((o) => o.lists.includes(l)).length}</span></button>)}
      <button className="btn sm ghost" data-testid="ll-new" onClick={() => { const l = prompt('Nom de la nouvelle liste (ex. « Bureau », « Idées salon »)')?.trim(); if (l) void setMeta((m) => ({ ...m, lists: m.lists.includes(l) ? m.lists : [...m.lists, l] })); }}><Icon n="plus" />Nouvelle liste</button>
    </aside>
    <div className="libmain">
      <div className="libbar">
        <div className="search"><Icon n="search" /><input type="text" placeholder="Rechercher un objet, une marque, un matériau…" value={f.q} data-testid="lib-q" onChange={(e) => U({ q: e.target.value })} /></div>
        <select className="roomsel" value={f.room ?? ''} data-testid="lib-room" onChange={(e) => U({ room: e.target.value || undefined })} title="Rechercher par pièce"><option value="">Toutes les pièces</option>{ROOMS.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}</select>
        <button className={'btn' + (showF ? ' on' : '')} data-testid="lib-filters" onClick={() => setShowF(!showF)}><Icon n="filter" />Filtres{nFilters ? ` (${nFilters})` : ''}</button>
        <div style={{ position: 'relative' }}>
          <button className="btn primary" data-testid="lib-add" onClick={() => setMenu(!menu)}><Icon n="plus" />Ajouter</button>
          {menu && <div className="menu card" onMouseLeave={() => setMenu(false)}>
            <button data-testid="add-manual" onClick={() => { setMenu(false); setSheet({ o: newObject(meta, f.sub !== 'all' ? f.sub : subs.find((s) => s.cat === f.cat)?.id ?? 'bureaux'), isNew: true }); }}><Icon n="edit" />Fiche manuelle</button>
            <button data-testid="add-photo-btn" onClick={() => { setMenu(false); setAdding('photo'); }}><Icon n="camera" />Depuis une photo</button>
            <button data-testid="add-link-btn" onClick={() => { setMenu(false); setAdding('link'); }}><Icon n="link" />Depuis un lien Internet</button>
          </div>}
        </div>
        <button className="btn icon" title="Exporter la bibliothèque (JSON)" data-testid="lib-export" onClick={() => void doExport()}><Icon n="download" /></button>
        <button className="btn icon" title="Importer une bibliothèque (.rdslib.json)" data-testid="lib-import" onClick={() => impRef.current?.click()}><Icon n="upload" /></button>
        <input ref={impRef} type="file" accept=".json,application/json" hidden data-testid="lib-import-input" onChange={async (e) => { const file = e.target.files?.[0]; e.target.value = ''; if (!file) return; try { const r = await importLibrary(file); setMsg(`Import terminé : ${r.added} ajouté(s), ${r.updated} mis à jour, ${r.skipped} déjà à jour.`); } catch (er) { setMsg((er as Error).message); } }} />
      </div>
      {showF && <div className="libfilters card" data-testid="lib-filter-panel">
        <div className="grid3">
          <label className="f">Largeur max (cm)<input type="number" min={0} data-testid="lf-maxw" value={f.maxW ?? ''} onChange={(e) => U({ maxW: numF(e.target.value) })} /></label>
          <label className="f">Profondeur max (cm)<input type="number" min={0} value={f.maxD ?? ''} onChange={(e) => U({ maxD: numF(e.target.value) })} /></label>
          <label className="f">Hauteur max (cm)<input type="number" min={0} data-testid="lf-maxh" value={f.maxH ?? ''} onChange={(e) => U({ maxH: numF(e.target.value) })} /></label>
          <label className="f">Largeur min (cm)<input type="number" min={0} data-testid="lf-minw" value={f.minW ?? ''} onChange={(e) => U({ minW: numF(e.target.value) })} /></label>
          <label className="f">Profondeur min (cm)<input type="number" min={0} value={f.minD ?? ''} onChange={(e) => U({ minD: numF(e.target.value) })} /></label>
          <label className="f">Hauteur min (cm)<input type="number" min={0} value={f.minH ?? ''} onChange={(e) => U({ minH: numF(e.target.value) })} /></label>
          <label className="f">Diamètre min (cm)<input type="number" min={0} value={f.minDiam ?? ''} onChange={(e) => U({ minDiam: numF(e.target.value) })} /></label>
          <label className="f">Diamètre max (cm)<input type="number" min={0} data-testid="lf-maxdiam" value={f.maxDiam ?? ''} onChange={(e) => U({ maxDiam: numF(e.target.value) })} /></label>
          <label className="f">Prix min (€)<input type="number" min={0} value={f.minPrice ?? ''} onChange={(e) => U({ minPrice: numF(e.target.value) })} /></label>
          <label className="f">Prix max (€)<input type="number" min={0} data-testid="lf-maxprice" value={f.maxPrice ?? ''} onChange={(e) => U({ maxPrice: numF(e.target.value) })} /></label>
          <label className="f">Couleur<select value={f.color} data-testid="lf-color" onChange={(e) => U({ color: e.target.value })}><option value="">Toutes</option>{COLOR_FAMILIES.map((c) => <option key={c}>{c}</option>)}</select></label>
          <label className="f">Matériau<select value={f.material} onChange={(e) => U({ material: e.target.value })}><option value="">Tous</option>{materials.map((c) => <option key={c}>{c}</option>)}</select></label>
          <label className="f">Style<select value={f.style} onChange={(e) => U({ style: e.target.value })}><option value="">Tous</option>{styles.map((c) => <option key={c}>{c}</option>)}</select></label>
          <label className="f">Marque<select value={f.brand} data-testid="lf-brand" onChange={(e) => U({ brand: e.target.value })}><option value="">Toutes</option>{brands.map((c) => <option key={c}>{c}</option>)}</select></label>
          <label className="f">Fiabilité des cotes<select value={f.dims} onChange={(e) => U({ dims: e.target.value as DimSource | 'all' })}><option value="all">Toutes</option>{(Object.keys(DIM_SOURCE) as DimSource[]).map((k) => <option key={k} value={k}>{DIM_SOURCE[k].label}</option>)}</select></label>
        </div>
        <div className="row" style={{ justifyContent: 'flex-end', marginTop: 8 }}><button className="btn sm" data-testid="lf-reset" onClick={() => setF({ ...emptyFilter(), q: f.q, cat: f.cat, sub: f.sub })}>Réinitialiser les filtres</button></div>
      </div>}
      {msg && <div className="note" style={{ margin: '0 0 10px' }} data-testid="lib-msg">{msg} <button className="btn sm ghost" onClick={() => setMsg(null)}><Icon n="x" /></button></div>}
      {f.status === 'a-acheter' && <div className="note" data-testid="buy-summary" style={{ margin: '0 0 10px', justifyContent: 'space-between' }}>
        <span><b>Liste d'achats</b> : {toBuy.length} article{toBuy.length > 1 ? 's' : ''} · total <b className="mono" data-testid="buy-total">{fmtPrice(toBuy.reduce((a, o) => a + (o.price ?? 0), 0), 'EUR') || '0 €'}</b>{toBuy.some((o) => o.price == null) && <span className="muted"> ({toBuy.filter((o) => o.price == null).length} sans prix)</span>}</span>
        <button className="btn sm" data-testid="buy-csv" onClick={buyCsv}><Icon n="download" />CSV</button></div>}
      {(curTop || curSub) && <div className="libcrumb" data-testid="lib-crumb"><button className="btn sm ghost" onClick={() => U({ cat: 'all', sub: 'all' })}>Tout</button>›<button className="btn sm ghost" onClick={() => U({ sub: 'all' })}>{curTop?.label}</button>{curSub && <>›<b>{curSub.label}</b>{curSub.rooms?.length ? <span className="muted small"> · {curSub.rooms.map((r) => ROOMS.find((x) => x.id === r)?.label).join(', ')}</span> : null}</>}</div>}
      {showTops && <TopGallery objects={objects} onPick={(cat) => U({ cat, sub: 'all' })} />}
      {showTops && <div className="libh" style={{ margin: '14px 0 6px' }}>Mes objets</div>}
      {showGallery && <SubGallery cat={f.cat} objects={objects} onPick={(sub) => U({ sub })} />}
      {curSub && !f.q && <div className="ogrid" style={{ marginBottom: 12 }}><GenericCard sub={curSub} onPlace={onPlace ? () => onPlace(genericObject(meta, curSub.id)) : undefined} onMake={() => { const g = genericObject(meta, curSub.id); setSheet({ o: { ...g, id: libId(), name: '', addedAt: Date.now(), updatedAt: Date.now() }, isNew: true }); }} /></div>}
      {!showGallery && <div className="muted small" style={{ marginBottom: 8 }} data-testid="lib-count">{list.length} objet{list.length > 1 ? 's' : ''}{onPlace ? ' · clique « Poser » ou fais glisser une carte dans le plan ou la 3D' : ''}</div>}
      {!showGallery && <div className="ogrid">{list.map((o) => <Card key={o.id} o={o} used={usage.get(o.id)?.length ?? 0} onOpen={() => setSheet({ o })} onPlace={onPlace ? () => onPlace(o) : undefined} sel={sel.includes(o.id)} onSel={() => setSel((s) => (s.includes(o.id) ? s.filter((x) => x !== o.id) : [...s, o.id].slice(-4)))} />)}</div>}
      {showGallery && <><div className="libh" style={{ margin: '14px 0 6px' }} data-testid="lib-count">{list.length} objet{list.length > 1 ? 's' : ''} dans ma bibliothèque pour cette catégorie</div>
        <div className="ogrid">{list.map((o) => <Card key={o.id} o={o} used={usage.get(o.id)?.length ?? 0} onOpen={() => setSheet({ o })} onPlace={onPlace ? () => onPlace(o) : undefined} sel={sel.includes(o.id)} onSel={() => setSel((s) => (s.includes(o.id) ? s.filter((x) => x !== o.id) : [...s, o.id].slice(-4)))} />)}</div></>}
      {!list.length && !showGallery && !curSub && <div className="empty"><p>Aucun objet ne correspond.</p><button className="btn" onClick={() => setAdding('link')}><Icon n="link" />Importer depuis un lien</button></div>}
      {sel.length > 0 && <div className="cmpbar card" data-testid="cmp-bar">{sel.length} sélectionné{sel.length > 1 ? 's' : ''}
        <button className="btn sm primary" disabled={sel.length < 2} data-testid="cmp-go" onClick={() => setCmp(true)}><Icon n="compare" />Comparer</button>
        <button className="btn sm" onClick={() => void doExport(sel)}><Icon n="download" />Exporter la sélection</button>
        <button className="btn sm ghost" onClick={() => setSel([])}>Effacer</button></div>}
    </div>
    {sheet && <ObjectSheet key={sheet.o.id} initial={sheet.o} isNew={sheet.isNew} onClose={() => setSheet(null)} onPlace={onPlace} />}
    {adding === 'photo' && <AddFromPhoto onClose={() => setAdding(null)} onReady={startNew} />}
    {adding === 'link' && <AddFromLink onClose={() => setAdding(null)} onReady={startNew} />}
    {cmp && <Compare ids={sel} onClose={() => setCmp(false)} />}
    {newCat && <NewCategory onClose={() => setNewCat(false)} />}
    {mats && <MaterialsDialog onClose={() => setMats(false)} />}
  </div>;
}
