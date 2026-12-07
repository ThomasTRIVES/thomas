import { useState } from 'react';
import { useStore } from '../store/store';
import { uid } from '../model/catalog';
import { Icon, fmtDate } from './common';

export function VersionsPanel({ compare, setCompare }: { compare: string | null; setCompare: (id: string | null) => void }) {
  const p = useStore((s) => s.project)!; const up = useStore((s) => s.update); const past = useStore((s) => s.past);
  const undoTo = useStore((s) => s.undoTo); const [name, setName] = useState('');
  const save = () => { const n = name.trim() || `Version ${p.versions.length + 1}`; up('Version enregistrée', (d) => { d.versions.push({ id: uid('ver'), name: n, createdAt: Date.now(), rooms: JSON.parse(JSON.stringify(d.rooms)) }); }, { history: false }); setName(''); };
  return (
    <div>
      <div className="sect"><h3>Versions de la pièce</h3>
        <div className="row"><input type="text" placeholder={`Version ${p.versions.length + 1}`} value={name} onChange={(e) => setName(e.target.value)} data-testid="version-name" />
          <button className="btn primary" data-testid="version-save" onClick={save}><Icon n="plus" />Enregistrer</button></div>
        <div className="list" style={{ marginTop: 10 }}>{p.versions.map((v) => (
          <div key={v.id} className={'li' + (compare === v.id ? ' on' : '')} data-testid="version-item">
            <div className="grow"><b>{v.name}</b><div className="muted small">{fmtDate(v.createdAt)} · {v.rooms[0]?.items.length ?? 0} objets</div></div>
            <button className="btn sm" onClick={() => setCompare(compare === v.id ? null : v.id)} data-testid="version-compare">{compare === v.id ? 'Fermer' : 'Comparer'}</button>
            <button className="btn sm" data-testid="version-restore" onClick={() => { up('Retour à « ' + v.name + ' »', (d) => { d.rooms = JSON.parse(JSON.stringify(v.rooms)); }); setCompare(null); }}>Restaurer</button>
            <button className="btn icon sm ghost danger" onClick={() => up('Suppression version', (d) => { d.versions = d.versions.filter((x) => x.id !== v.id); }, { history: false })}><Icon n="trash" /></button>
          </div>))}{!p.versions.length && <div className="muted small">Enregistre une version avant un gros changement pour pouvoir comparer et revenir en arrière.</div>}</div></div>
      <div className="sect"><h3>Historique des modifications</h3>
        <div className="list" style={{ maxHeight: 360, overflow: 'auto' }}>{[...past].map((h, i) => ({ h, i })).reverse().map(({ h, i }) => (
          <button key={i} className="li" style={{ textAlign: 'left' }} title="Revenir à l'état précédant cette modification" onClick={() => undoTo(i)}><Icon n="clock" /><span className="grow">{h.label}</span><span className="muted small">{new Date(h.t).toLocaleTimeString('fr-FR')}</span></button>))}
          {!past.length && <div className="muted small">Aucune modification pour l'instant. Ctrl+Z / Ctrl+Y pour annuler / rétablir. Sauvegarde automatique active.</div>}</div></div>
    </div>
  );
}
