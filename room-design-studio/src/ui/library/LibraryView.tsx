// Bibliothèque personnelle : catégories, recherche, filtres, favoris, collections, comparaison, import / export.
import { useEffect, useMemo, useRef, useState } from 'react';
import { COLOR_FAMILIES, DIM_SOURCE, type DimSource, type LibFilter, type LibObject, type OwnStatus, STATUS_LABEL, allSubs, allTops, dimsLabel, emptyFilter, filterObjects, newObject, slug, subOf, topOf, uniq } from '../../model/library';
import { ensureLibrary, exportLibrary, importLibrary, useLibrary, usageMap } from '../../store/library';
import { Icon, Modal } from '../common';
import { ObjectSheet } from './ObjectSheet';
import { AddFromLink, AddFromPhoto } from './AddDialogs';
import { LIB_MIME, fmtPrice, useBlobUrl } from './util';

function Card({ o, used, onOpen, onPlace, sel, onSel }: { o: LibObject; used: number; onOpen: () => void; onPlace?: () => void; sel: boolean; onSel: () => void }) {
  const url = useBlobUrl(o.photos[0]); const { meta, save } = useLibrary();
  return <div className={'ocard card' + (sel ? ' sel' : '')} data-testid={'obj-' + o.id} draggable={!!onPlace} onDragStart={(e) => { e.dataTransfer.setData(LIB_MIME, o.id); e.dataTransfer.effectAllowed = 'copy'; }}>
    <button className="oimg" onClick={onOpen} title="Ouvrir la fiche">{url ? <img src={url} alt="" /> : <div className="osw" style={{ background: o.color }}><Icon n={topOf(meta, o.cat)?.icon ?? 'box'} /></div>}
      {o.demo && <span className="badge est otag">Démo</span>}{o.model3d && <span className="badge ok otag r">3D</span>}</button>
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

function NewCategory({ onClose }: { onClose: () => void }) {
  const { meta, setMeta } = useLibrary(); const [label, setLabel] = useState(''); const [parent, setParent] = useState('mobilier'); const [shape, setShape] = useState('cube');
  return <Modal onClose={onClose}><div data-testid="newcat"><h2>Nouvelle catégorie</h2>
    <div className="stack" style={{ marginTop: 12 }}>
      <label className="f">Nom<input type="text" value={label} data-testid="nc-label" onChange={(e) => setLabel(e.target.value)} placeholder="Ex. Collection maillots, Luminaires vintage…" /></label>
      <label className="f">Dans<select value={parent} data-testid="nc-parent" onChange={(e) => setParent(e.target.value)}>{allTops(meta).map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}<option value="__new">➕ Nouvelle catégorie principale</option></select></label>
      <label className="f">Forme 3D par défaut<select value={shape} onChange={(e) => setShape(e.target.value)}>{['cube', 'cylinder', 'decor', 'art-frame', 'shelf', 'table', 'plant'].map((s) => <option key={s}>{s}</option>)}</select></label>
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
  const [sel, setSel] = useState<string[]>([]); const [cmp, setCmp] = useState(false); const [newCat, setNewCat] = useState(false);
  const [usage, setUsage] = useState<Map<string, { project: string; room: string }[]>>(new Map());
  const [msg, setMsg] = useState<string | null>(null); const impRef = useRef<HTMLInputElement>(null);
  useEffect(() => { void ensureLibrary(); void usageMap().then(setUsage); }, []);
  useEffect(() => { if (!sheet) void usageMap().then(setUsage); }, [sheet]);
  const usedIds = useMemo(() => new Set(usage.keys()), [usage]);
  const list = useMemo(() => filterObjects(objects, f, meta, usedIds), [objects, f, meta, usedIds]);
  const tops = allTops(meta), subs = allSubs(meta);
  const brands = uniq(objects.map((o) => o.brand)), materials = uniq(objects.map((o) => o.material)), styles = uniq(objects.map((o) => o.style));
  const U = (p: Partial<LibFilter>) => setF((x) => ({ ...x, ...p }));
  const count = (cat: string) => objects.filter((o) => o.cat === cat).length;
  const nFilters = [f.maxW, f.maxD, f.maxH, f.minPrice, f.maxPrice].filter((v) => v != null).length + [f.color, f.material, f.style, f.brand, f.list].filter(Boolean).length + (f.status !== 'all' ? 1 : 0) + (f.dims !== 'all' ? 1 : 0) + (f.favorites ? 1 : 0) + (f.used ? 1 : 0);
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
      <button className={'nav' + (f.cat === 'all' && !f.favorites && f.status === 'all' && !f.list && !f.used ? ' on' : '')} data-testid="lc-all" onClick={() => setF({ ...emptyFilter(), q: f.q })}><Icon n="grid" />Tout<span className="n">{objects.length}</span></button>
      <button className={'nav' + (f.favorites ? ' on' : '')} data-testid="lc-fav" onClick={() => U({ favorites: !f.favorites })}><Icon n="heart" />Favoris<span className="n">{objects.filter((o) => o.favorite).length}</span></button>
      <button className={'nav' + (f.used ? ' on' : '')} data-testid="lc-used" onClick={() => U({ used: !f.used })}><Icon n="check" />Utilisés dans un projet<span className="n">{objects.filter((o) => usedIds.has(o.id)).length}</span></button>
      <div className="libh">Catégories</div>
      {tops.map((t) => <div key={t.id}>
        <button className={'nav' + (f.cat === t.id && f.sub === 'all' ? ' on' : '')} data-testid={'lc-' + t.id} onClick={() => U({ cat: t.id, sub: 'all' })}><Icon n={t.icon} />{t.label}<span className="n">{count(t.id)}</span></button>
        {f.cat === t.id && <div className="libsubs">{subs.filter((s) => s.cat === t.id).map((s) => <button key={s.id} className={'nav sub' + (f.sub === s.id ? ' on' : '')} data-testid={'ls-' + s.id} onClick={() => U({ sub: s.id })}>{s.label}<span className="n">{objects.filter((o) => o.sub === s.id).length || ''}</span></button>)}</div>}
      </div>)}
      <button className="btn sm ghost" data-testid="lc-newcat" onClick={() => setNewCat(true)}><Icon n="plus" />Créer une catégorie</button>
      <div className="libh">Ma collection</div>
      {(Object.keys(STATUS_LABEL) as OwnStatus[]).filter(Boolean).map((k) => <button key={k} className={'nav' + (f.status === k ? ' on' : '')} data-testid={'lst-' + k} onClick={() => U({ status: f.status === k ? 'all' : k })}>{STATUS_LABEL[k]}<span className="n">{objects.filter((o) => o.status === k).length}</span></button>)}
      <div className="libh">Listes</div>
      {meta.lists.map((l) => <button key={l} className={'nav' + (f.list === l ? ' on' : '')} data-testid={'ll-' + l} onClick={() => U({ list: f.list === l ? '' : l })}><Icon n="list" />{l}<span className="n">{objects.filter((o) => o.lists.includes(l)).length}</span></button>)}
      <button className="btn sm ghost" data-testid="ll-new" onClick={() => { const l = prompt('Nom de la nouvelle liste (ex. « Bureau », « Idées salon »)')?.trim(); if (l) void setMeta((m) => ({ ...m, lists: m.lists.includes(l) ? m.lists : [...m.lists, l] })); }}><Icon n="plus" />Nouvelle liste</button>
    </aside>
    <div className="libmain">
      <div className="libbar">
        <div className="search"><Icon n="search" /><input type="text" placeholder="Rechercher un objet, une marque, un matériau…" value={f.q} data-testid="lib-q" onChange={(e) => U({ q: e.target.value })} /></div>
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
          <label className="f">Hauteur max (cm)<input type="number" min={0} value={f.maxH ?? ''} onChange={(e) => U({ maxH: numF(e.target.value) })} /></label>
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
      <div className="muted small" style={{ marginBottom: 8 }} data-testid="lib-count">{list.length} objet{list.length > 1 ? 's' : ''}{onPlace ? ' · clique « Poser » ou fais glisser une carte dans le plan ou la 3D' : ''}</div>
      <div className="ogrid">{list.map((o) => <Card key={o.id} o={o} used={usage.get(o.id)?.length ?? 0} onOpen={() => setSheet({ o })} onPlace={onPlace ? () => onPlace(o) : undefined} sel={sel.includes(o.id)} onSel={() => setSel((s) => (s.includes(o.id) ? s.filter((x) => x !== o.id) : [...s, o.id].slice(-4)))} />)}</div>
      {!list.length && <div className="empty"><p>Aucun objet ne correspond.</p><button className="btn" onClick={() => setAdding('link')}><Icon n="link" />Importer depuis un lien</button></div>}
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
  </div>;
}
