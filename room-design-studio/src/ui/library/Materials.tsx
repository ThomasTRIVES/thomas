// Bibliothèque de matériaux : consultation et ajout de matériaux personnels (sans modifier le code).
import { useState } from 'react';
import { MAT_FAMILIES, type Material, type MatUse, allMaterials } from '../../model/materials';
import { libId } from '../../model/library';
import { useLibrary } from '../../store/library';
import { FLOORS, WALL_FINISHES } from '../../three/textures';
import { Icon, Modal } from '../common';
import { ShapeThumb } from './Thumb';
import type { Item } from '../../model/types';

const sample = (m: Material): Item => ({ id: 'mat', type: 'cube', name: m.label, w: 40, d: 40, h: 40, x: 0, y: 0, z: 0, rotY: 0, color: m.color, finish: m.finish });
const USE_LABEL: Record<MatUse, string> = { objet: 'Objets', sol: 'Sols', mur: 'Murs' };

export function MaterialsDialog({ onClose }: { onClose: () => void }) {
  const { meta, setMeta } = useLibrary(); const mats = allMaterials(meta.customMaterials);
  const [fam, setFam] = useState('');
  const [n, setN] = useState<Material>({ id: '', label: '', family: 'Bois', color: '#b89f7e', finish: 'mat', uses: ['objet'], custom: true });
  const list = mats.filter((m) => !fam || m.family === fam);
  return <Modal wide onClose={onClose}><div data-testid="materials">
    <div className="row" style={{ justifyContent: 'space-between' }}><h2>Bibliothèque de matériaux</h2><button className="btn icon ghost" onClick={onClose}><Icon n="x" /></button></div>
    <p className="muted small">Un matériau s'applique aux objets compatibles (fiche objet → « Matériau ») et aux surfaces de la pièce (onglet Pièce → sol et murs). Rendu 3D simplifié : couleur, brillance et motif.</p>
    <div className="row" style={{ flexWrap: 'wrap', gap: 4, margin: '8px 0' }}><button className={'chip' + (!fam ? ' on' : '')} onClick={() => setFam('')}>Tous ({mats.length})</button>{MAT_FAMILIES.map((f) => <button key={f} className={'chip' + (fam === f ? ' on' : '')} onClick={() => setFam(f)}>{f}</button>)}</div>
    <div className="matgrid">{list.map((m) => <div key={m.id} className="matcard card" data-testid={'mat-' + m.id}>
      <ShapeThumb item={sample(m)} alt={m.label} /><b>{m.label}</b><span className="muted small">{m.family} · {m.uses.map((u) => USE_LABEL[u]).join(', ')}</span>
      {m.custom && <button className="btn sm ghost danger" onClick={() => void setMeta((x) => ({ ...x, customMaterials: (x.customMaterials ?? []).filter((y) => y.id !== m.id) }))}><Icon n="trash" /></button>}</div>)}</div>
    <div className="dimsbox" style={{ marginTop: 12 }}><b className="small">Ajouter mon matériau</b>
      <div className="grid3">
        <label className="f">Nom<input type="text" value={n.label} data-testid="nm-label" onChange={(e) => setN({ ...n, label: e.target.value })} placeholder="Ex. Chêne fumé de ma cuisine" /></label>
        <label className="f">Famille<select value={n.family} onChange={(e) => setN({ ...n, family: e.target.value })}>{MAT_FAMILIES.map((f) => <option key={f}>{f}</option>)}</select></label>
        <label className="f">Couleur<input type="color" value={n.color} data-testid="nm-color" onChange={(e) => setN({ ...n, color: e.target.value })} /></label>
        <label className="f">Rendu<select value={n.finish} onChange={(e) => setN({ ...n, finish: e.target.value })}>{['mat', 'bois', 'laque', 'metal', 'tissu', 'ceramique', 'verre'].map((f) => <option key={f}>{f}</option>)}</select></label>
        <label className="f">Motif au sol<select value={n.floor ?? ''} onChange={(e) => setN({ ...n, floor: e.target.value || undefined })}><option value="">—</option>{FLOORS.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}</select></label>
        <label className="f">Motif mural<select value={n.wall ?? ''} onChange={(e) => setN({ ...n, wall: e.target.value || undefined })}><option value="">—</option>{WALL_FINISHES.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}</select></label>
      </div>
      <div className="row" style={{ gap: 4 }}>{(['objet', 'sol', 'mur'] as MatUse[]).map((u) => <button key={u} className={'chip' + (n.uses.includes(u) ? ' on' : '')} onClick={() => setN({ ...n, uses: n.uses.includes(u) ? n.uses.filter((x) => x !== u) : [...n.uses, u] })}>{USE_LABEL[u]}</button>)}
        <span className="grow" /><button className="btn primary" disabled={!n.label.trim() || !n.uses.length} data-testid="nm-add" onClick={() => { const m = { ...n, id: libId('mat'), label: n.label.trim() }; void setMeta((x) => ({ ...x, customMaterials: [...(x.customMaterials ?? []), m] })); setN({ ...n, label: '' }); }}><Icon n="plus" />Ajouter</button></div>
    </div>
  </div></Modal>;
}
