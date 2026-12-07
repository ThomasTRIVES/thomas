import { useState } from 'react';
import { CATALOG, CATEGORIES, type CatId } from '../model/catalog';
import { addFromCatalog } from '../store/actions';
import { Icon } from './common';

export function LibraryPanel() {
  const [q, setQ] = useState(''); const [cat, setCat] = useState<CatId | 'all'>('all');
  const list = CATALOG.filter((c) => (cat === 'all' || c.cat === cat) && c.label.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="sect">
      <input type="text" placeholder="Rechercher un objet…" value={q} onChange={(e) => setQ(e.target.value)} data-testid="lib-search" />
      <div className="row" style={{ flexWrap: 'wrap', margin: '10px 0' }}>
        <button className={'chip' + (cat === 'all' ? ' on' : '')} onClick={() => setCat('all')}>Tout</button>
        {CATEGORIES.map((c) => <button key={c.id} className={'chip' + (cat === c.id ? ' on' : '')} onClick={() => setCat(c.id)}>{c.label}</button>)}</div>
      <div className="lib">{list.map((c) => (
        <button key={c.key} className="lcard" data-testid={'lib-' + c.key} onClick={() => addFromCatalog(c)} title="Cliquer pour ajouter">
          <div className="sw" style={{ background: c.color }} /><b>{c.label}</b><span className="mono">{c.w} × {c.d} × {c.h} cm</span></button>))}</div>
      {!list.length && <div className="muted small">Aucun objet.</div>}
      <div className="note" style={{ marginTop: 12 }}><Icon n="box" /> Import d'objets 3D personnels (.glb) : prévu en phase 5, pas encore disponible. Tous les objets ci-dessus sont paramétriques : les cotes se modifient en cm dans l'inspecteur.</div>
    </div>
  );
}
