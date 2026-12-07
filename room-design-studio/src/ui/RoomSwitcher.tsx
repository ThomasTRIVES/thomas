// Sélecteur de pièce du projet (maison = plusieurs pièces, par niveau) + ajout / suppression de pièces.
import { useState } from 'react';
import { useStore } from '../store/store';
import { activeRoom, newRoom } from '../model/defaults';
import { freeSlot, levelName, levels } from '../model/house';
import { area } from '../model/geometry';
import { Modal, Num } from './common';

export function RoomSwitcher() {
  const p = useStore((s) => s.project)!; const room = activeRoom(p); const up = useStore((s) => s.update);
  const [add, setAdd] = useState(false);
  const go = (id: string) => { useStore.getState().select(null); up('Changer de pièce', (d) => { d.activeRoomId = id; }, { history: false }); };
  const lv = levels(p);
  return <>
    <select className="roomsel" data-testid="room-switch" value={room.id} title="Pièce affichée" onChange={(e) => (e.target.value === '+' ? setAdd(true) : go(e.target.value))}>
      {lv.map((l) => <optgroup key={l} label={levelName(l)}>{p.rooms.filter((r) => (r.level ?? 0) === l).map((r) => <option key={r.id} value={r.id}>{r.name} · {(area(r.outline) / 10000).toFixed(1)} m²</option>)}</optgroup>)}
      <option value="+">＋ Ajouter une pièce…</option>
    </select>
    {add && <AddRoom onClose={() => setAdd(false)} onAdd={(name, w, l, h, level) => {
      const r = newRoom(name, w, l, h, { width: false, length: false, height: false }); r.level = level;
      up('Nouvelle pièce', (d) => { r.pos = freeSlot(d as any, level); d.rooms.push(r); d.activeRoomId = r.id; });
      useStore.getState().select(null); setAdd(false);
    }} defaultLevel={room.level ?? 0} defaultH={room.height} />}
  </>;
}

function AddRoom({ onClose, onAdd, defaultLevel, defaultH }: { onClose: () => void; onAdd: (n: string, w: number, l: number, h: number, level: number) => void; defaultLevel: number; defaultH: number }) {
  const [name, setName] = useState('Nouvelle pièce'); const [w, setW] = useState(350); const [l, setL] = useState(300); const [h, setH] = useState(defaultH); const [level, setLevel] = useState(defaultLevel);
  return <Modal onClose={onClose}><h2>Ajouter une pièce</h2>
    <p className="muted" style={{ marginTop: 0 }}>Cotes provisoires, marquées <b>estimées</b> : dessine ensuite la forme exacte dans le Plan 2D. La pièce est placée à côté des autres du même niveau ; l'outil « Placer » du plan permet de l'accoler.</p>
    <div className="stack">
      <label className="f">Nom<input type="text" data-testid="ar-name" value={name} onChange={(e) => setName(e.target.value)} /></label>
      <div className="grid3"><Num label="Largeur" value={w} min={50} max={3000} onChange={setW} testid="ar-w" /><Num label="Longueur" value={l} min={50} max={3000} onChange={setL} testid="ar-l" /><Num label="Hauteur" value={h} min={150} max={600} onChange={setH} /></div>
      <label className="f">Niveau<select data-testid="ar-level" value={level} onChange={(e) => setLevel(+e.target.value)}>{[-1, 0, 1, 2, 3].map((n) => <option key={n} value={n}>{levelName(n)}</option>)}</select></label>
      <div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn" onClick={onClose}>Annuler</button><button className="btn primary" data-testid="ar-create" onClick={() => onAdd(name.trim() || 'Pièce', w, l, h, level)}>Ajouter</button></div>
    </div></Modal>;
}
