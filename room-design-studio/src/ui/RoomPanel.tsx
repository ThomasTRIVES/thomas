import { useStore } from '../store/store';
import { activeRoom } from '../model/defaults';
import { uid } from '../model/catalog';
import { type Opening, type OpeningKind, type WallId } from '../model/types';
import { area, isRectangular, perimeter, roomWalls, validateRoom, wallColor, wallLength } from '../model/geometry';
import { setRect } from '../model/planOps';
import { levelName } from '../model/house';
import { OPENING_DEFAULT, OPENING_LABEL } from '../model/openings';
import { FLOORS, WALL_FINISHES } from '../three/textures';
import { allMaterials } from '../model/materials';
import { useLibrary } from '../store/library';
import { Icon, Num } from './common';

const KIND = OPENING_LABEL, DEF = OPENING_DEFAULT;
const AMBIANCES = [
  { n: 'Moderne', walls: '#ecebe8', floor: 'beton', fc: '#a9a49b' },
  { n: 'Chaleureux', walls: '#eadfce', floor: 'parquet', fc: '#c9a97c' },
  { n: 'Scandinave', walls: '#f5f3ee', floor: 'parquet', fc: '#dcc7a1' },
  { n: 'Sombre', walls: '#4a4a4c', floor: 'parquet-fonce', fc: '#7a5a3e' },
];

export function RoomPanel() {
  const mats = allMaterials(useLibrary((st) => st.meta.customMaterials));
  const p = useStore((s) => s.project)!; const room = activeRoom(p); const up = useStore((s) => s.updateRoom);
  const warn = validateRoom(room); const walls = roomWalls(room); const rect = isRectangular(room);
  const M = (k: 'width' | 'length' | 'height') => (
    <button className={'badge ' + (room.measured[k] ? 'ok' : 'est')} style={{ border: 0, cursor: 'pointer' }} title="Basculer mesuré / estimé"
      onClick={() => up('Cote mesurée', (r) => { r.measured[k] = !r.measured[k]; })}>{room.measured[k] ? 'mesuré' : 'estimé'}</button>);
  const setOp = (id: string, fn: (o: Opening) => void) => up('Ouverture', (r) => { const o = r.openings.find((x) => x.id === id); if (o) fn(o as Opening); }, { coalesce: 'op' + id });
  return (
    <div>
      <div className="sect"><h3>Pièce</h3>
        <div className="stack">
          <label className="f">Nom<input type="text" value={room.name} onChange={(e) => up('Nom de la pièce', (r) => { r.name = e.target.value; }, { coalesce: 'rn' })} /></label>
          <div className="row"><label className="f grow">Niveau<select data-testid="room-level" value={room.level ?? 0} onChange={(e) => up('Niveau de la pièce', (r) => { r.level = +e.target.value; })}>{[-1, 0, 1, 2, 3].map((n) => <option key={n} value={n}>{levelName(n)}</option>)}</select></label>
            {p.rooms.length > 1 && <button className="btn sm danger" style={{ alignSelf: 'flex-end' }} data-testid="room-delete" onClick={() => { if (confirm(`Supprimer la pièce « ${room.name} » de ce projet ?`)) { useStore.getState().select(null); useStore.getState().update('Suppression de pièce', (d) => { d.rooms = d.rooms.filter((r) => r.id !== room.id); d.activeRoomId = d.rooms[0].id; }); } }}><Icon n="trash" />Supprimer la pièce</button>}</div>
          <div className="grid3">
            <div className="stack" style={{ gap: 4 }}><Num label={rect ? 'Largeur (A/C)' : 'Emprise X'} testid="room-w" value={room.width} min={100} max={3000} disabled={!rect} onChange={(v) => up('Largeur pièce', (r) => { setRect(r, v, r.length); }, { coalesce: 'rw' })} />{M('width')}</div>
            <div className="stack" style={{ gap: 4 }}><Num label={rect ? 'Longueur (B/D)' : 'Emprise Z'} testid="room-l" value={room.length} min={100} max={3000} disabled={!rect} onChange={(v) => up('Longueur pièce', (r) => { setRect(r, r.width, v); }, { coalesce: 'rl' })} />{M('length')}</div>
            <div className="stack" style={{ gap: 4 }}><Num label="Hauteur" testid="room-h" value={room.height} min={150} max={500} onChange={(v) => up('Hauteur pièce', (r) => { r.height = v; }, { coalesce: 'rh' })} />{M('height')}</div>
          </div>
          <div className="muted small">Surface : <b className="mono">{(area(room.outline) / 10000).toFixed(2)} m²</b> · Périmètre <b className="mono">{(perimeter(room.outline) / 100).toFixed(2)} m</b> · {walls.length} murs{!rect && ' · forme libre : modifie les murs dans l’onglet Plan'} · Les cotes « mesurées » priment toujours sur les estimations.</div>
        </div></div>
      <div className="sect"><h3>Ambiances (préréglages)</h3>
        <div className="row" style={{ flexWrap: 'wrap' }}>{AMBIANCES.map((a) => <button key={a.n} className="chip" onClick={() => up('Ambiance ' + a.n, (r) => { r.wallColors = { '*': a.walls }; r.floor = { material: a.floor, color: a.fc }; })}>{a.n}</button>)}</div></div>
      <div className="sect"><h3>Murs et plafond</h3>
        <div className="row" style={{ flexWrap: 'wrap' }}>
          {walls.map((w) => <label key={w.id} className="f" style={{ alignItems: 'center' }}>{w.label.split(' ')[1]}<input type="color" data-testid={'wallcolor-' + w.id} value={wallColor(room, w.id)} onChange={(e) => up('Couleur mur', (r) => { r.wallColors[w.id] = e.target.value; }, { coalesce: 'wc' + w.id })} /></label>)}
          <label className="f" style={{ alignItems: 'center' }}>Plafond<input type="color" value={room.ceilingColor} onChange={(e) => up('Plafond', (r) => { r.ceilingColor = e.target.value; }, { coalesce: 'cc' })} /></label>
          <button className="btn sm" onClick={() => up('Tous les murs', (r) => { r.wallColors = { '*': wallColor(r, r.outline[0].id) }; })}>Murs = A</button></div>
        <div className="stack" style={{ gap: 6, marginTop: 8 }}>
          <label className="f">Revêtement de tous les murs<select data-testid="wall-finish-all" value={room.wallFinish?.['*'] ?? 'peinture'} onChange={(e) => up('Revêtement murs', (r) => { r.wallFinish = { '*': e.target.value }; })}>{WALL_FINISHES.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}</select></label>
          <div className="row" style={{ flexWrap: 'wrap', gap: 4 }}>{walls.map((w) => <label key={w.id} className="f small" style={{ minWidth: 110 }}>{w.label}<select data-testid={'wall-finish-' + w.id} value={room.wallFinish?.[w.id] ?? room.wallFinish?.['*'] ?? 'peinture'} onChange={(e) => up('Revêtement ' + w.label, (r) => { r.wallFinish = { ...(r.wallFinish ?? {}), [w.id]: e.target.value }; })}>{WALL_FINISHES.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}</select></label>)}</div>
          <label className="f">Matériau des murs<select data-testid="wall-material" value="" onChange={(e) => { const m = mats.find((x) => x.id === e.target.value); if (m) up('Matériau murs : ' + m.label, (r) => { r.wallColors = { '*': m.color }; r.wallFinish = { '*': m.wall ?? 'peinture' }; }); }}><option value="">Appliquer un matériau…</option>{mats.filter((m) => m.uses.includes('mur')).map((m) => <option key={m.id} value={m.id}>{m.family} — {m.label}</option>)}</select></label>
        </div></div>
      <div className="sect"><h3>Sol</h3>
        <div className="row"><select value={room.floor.material} data-testid="floor-material" onChange={(e) => { const f = FLOORS.find((x) => x.id === e.target.value)!; up('Sol', (r) => { r.floor = { material: f.id, color: f.color }; }); }}>{FLOORS.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}</select>
          <input type="color" value={room.floor.color} onChange={(e) => up('Couleur sol', (r) => { r.floor.color = e.target.value; }, { coalesce: 'fc' })} /></div>
        <label className="f" style={{ marginTop: 6 }}>Matériau du sol<select data-testid="floor-matlib" value="" onChange={(e) => { const m = mats.find((x) => x.id === e.target.value); if (m) up('Sol : ' + m.label, (r) => { r.floor = { material: m.floor ?? 'uni', color: m.color, label: m.label }; }); }}><option value="">Appliquer un matériau…</option>{mats.filter((m) => m.uses.includes('sol')).map((m) => <option key={m.id} value={m.id}>{m.family} — {m.label}</option>)}</select></label>
        {room.floor.label && <div className="muted small" data-testid="floor-label">Revêtement : {room.floor.label}</div>}</div>
      <div className="sect"><h3>Portes, fenêtres, radiateurs, prises</h3>
        <div className="row" style={{ flexWrap: 'wrap', marginBottom: 10 }}>{(Object.keys(KIND) as OpeningKind[]).map((k) => <button key={k} className="btn sm" data-testid={'add-' + k} onClick={() => up('Ajout ' + KIND[k], (r) => { const d = DEF[k], w0 = r.outline[0].id; r.openings.push({ id: uid('op'), kind: k, wall: w0, u: Math.max(0, (wallLength(r, w0) - d[2]) / 2), v: d[1], w: d[2], h: Math.min(d[3], r.height - 4), measured: false }); })}><Icon n="plus" />{KIND[k]}</button>)}</div>
        <div className="list">{room.openings.map((o) => <div key={o.id} className="li" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 6 }}>
          <div className="row"><b className="grow">{KIND[o.kind]}</b>
            <button className={'badge ' + (o.measured ? 'ok' : 'est')} style={{ border: 0 }} onClick={() => setOp(o.id, (x) => { x.measured = !x.measured; })}>{o.measured ? 'mesuré' : 'estimé'}</button>
            <button className="btn icon sm ghost danger" onClick={() => up('Suppression ouverture', (r) => { r.openings = r.openings.filter((x) => x.id !== o.id); })}><Icon n="trash" /></button></div>
          <select value={o.wall} onChange={(e) => setOp(o.id, (x) => { x.wall = e.target.value as WallId; })}>{walls.map((w) => <option key={w.id} value={w.id}>{w.label} — {Math.round(w.len)} cm</option>)}</select>
          <div className="grid2"><Num label="Depuis la gauche (u)" value={o.u} onChange={(v) => setOp(o.id, (x) => { x.u = v; })} /><Num label="Bas / sol (v)" value={o.v} onChange={(v) => setOp(o.id, (x) => { x.v = v; })} />
            <Num label="Largeur" value={o.w} min={1} onChange={(v) => setOp(o.id, (x) => { x.w = v; })} /><Num label="Hauteur" value={o.h} min={1} onChange={(v) => setOp(o.id, (x) => { x.h = v; })} /></div>
        </div>)}{!room.openings.length && <div className="muted small">Aucune ouverture. Ajoute au moins la porte et la fenêtre pour que les contrôles de passage fonctionnent.</div>}</div></div>
      <div className="sect"><h3>Contrôles de cohérence</h3>
        {warn.length ? <div className="stack">{warn.map((w, i) => <div key={i} className={'note ' + (w.level === 'error' ? 'err' : 'warn')}>{w.text}</div>)}</div> : <div className="note">Aucun conflit détecté : tous les objets tiennent dans la pièce.</div>}</div>
    </div>
  );
}
