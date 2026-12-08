import { useEffect, useState } from 'react';
import { CATALOG, CATEGORIES, type CatId } from '../model/catalog';
import { addFromCatalog } from '../store/actions';
import { Icon, Modal, Seg } from './common';
import { ensureLibrary, useLibrary } from '../store/library';
import { allTops, dimsLabel, filterObjects, emptyFilter, type LibObject } from '../model/library';
import { LIB_MIME, placeLibObject, useBlobUrl } from './library/util';
import { LibraryView } from './library/LibraryView';

function Mini({ o }: { o: LibObject }) {
  const url = useBlobUrl(o.photos[0]);
  return <button className="lcard libmini" data-testid={'plib-' + o.id} draggable onDragStart={(e) => { e.dataTransfer.setData(LIB_MIME, o.id); e.dataTransfer.effectAllowed = 'copy'; }} onClick={() => placeLibObject(o.id)} title="Cliquer pour poser, ou glisser dans le plan / la 3D">
    {url ? <img src={url} alt="" /> : <div className="sw" style={{ background: o.color }} />}<b>{o.name}</b><span className="mono">{dimsLabel(o)}</span>{o.dimSource === 'inconnu' && <span className="badge err">cotes inconnues</span>}</button>;
}

export function LibraryPanel() {
  const [mode, setMode] = useState<'mine' | 'gen'>('mine');
  const [q, setQ] = useState(''); const [cat, setCat] = useState<CatId | 'all'>('all'); const [lcat, setLcat] = useState('all'); const [full, setFull] = useState(false);
  const { objects, meta, loaded } = useLibrary();
  useEffect(() => { void ensureLibrary(); }, []);
  const list = CATALOG.filter((c) => (cat === 'all' || c.cat === cat) && c.label.toLowerCase().includes(q.toLowerCase()));
  const mine = filterObjects(objects, { ...emptyFilter(), q, cat: lcat }, meta);
  return (
    <div className="sect">
      <div className="row" style={{ marginBottom: 10 }}><Seg tid="plib-mode" value={mode} onChange={setMode} options={[{ v: 'mine', label: 'Ma bibliothèque' }, { v: 'gen', label: 'Génériques' }]} />
        {mode === 'mine' && <button className="btn sm" data-testid="lib-open-full" onClick={() => setFull(true)} title="Ouvrir la bibliothèque complète"><Icon n="grid" />Tout voir</button>}</div>
      <input type="text" placeholder="Rechercher un objet…" value={q} onChange={(e) => setQ(e.target.value)} data-testid="lib-search" />
      {mode === 'mine' ? <>
        <select style={{ margin: '8px 0' }} value={lcat} data-testid="plib-cat" onChange={(e) => setLcat(e.target.value)}><option value="all">Toutes les catégories</option>{allTops(meta).map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</select>
        {!loaded ? <div className="muted small">Chargement…</div> : <div className="lib">{mine.map((o) => <Mini key={o.id} o={o} />)}</div>}
        {loaded && !mine.length && <div className="muted small">Aucun objet. Ajoute-en depuis « Tout voir » (photo, lien Internet ou fiche).</div>}
        <div className="note" style={{ marginTop: 12 }}><Icon n="box" /> Clique pour poser l'objet dans la pièce, ou fais-le glisser dans le plan 2D ou la vue 3D. Les cotes de la fiche sont respectées ; un objet sans cotes apparaît en volume indicatif translucide.</div>
      </> : <>
        <div className="row" style={{ flexWrap: 'wrap', margin: '10px 0' }}>
          <button className={'chip' + (cat === 'all' ? ' on' : '')} onClick={() => setCat('all')}>Tout</button>
          {CATEGORIES.map((c) => <button key={c.id} className={'chip' + (cat === c.id ? ' on' : '')} onClick={() => setCat(c.id)}>{c.label}</button>)}</div>
        <div className="lib">{list.map((c) => (
          <button key={c.key} className="lcard" data-testid={'lib-' + c.key} onClick={() => addFromCatalog(c)} title="Cliquer pour ajouter">
            <div className="sw" style={{ background: c.color }} /><b>{c.label}</b><span className="mono">{c.w} × {c.d} × {c.h} cm</span></button>))}</div>
        {!list.length && <div className="muted small">Aucun objet.</div>}
        <div className="note" style={{ marginTop: 12 }}><Icon n="box" /> Modèles génériques aux cotes standard du marché, modifiables en cm dans l'inspecteur.</div>
      </>}
      {full && <Modal wide onClose={() => setFull(false)}><div className="row" style={{ justifyContent: 'space-between', marginBottom: 10 }}><h2>Ma bibliothèque</h2><button className="btn icon ghost" data-testid="lib-full-close" onClick={() => setFull(false)}><Icon n="x" /></button></div>
        <LibraryView compact onPlace={(o) => { placeLibObject(o.id); setFull(false); }} /></Modal>}
    </div>
  );
}
