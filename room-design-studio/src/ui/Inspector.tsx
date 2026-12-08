import { useRef } from 'react';
import { useStore } from '../store/store';
import { activeRoom } from '../model/defaults';
import { outerSize, roomWalls, validateRoom, wallLength } from '../model/geometry';
import { type Item } from '../model/types';
import { CATALOG, CATEGORIES } from '../model/catalog';
import { deleteItem, duplicateItem, moveItemToRoom, patchItem, resizePhoto } from '../store/actions';
import { useLibrary } from '../store/library';
import { DIM_SOURCE, sceneDims } from '../model/library';
import { Icon, Num } from './common';

export function Inspector({ id }: { id: string }) {
  const p = useStore((s) => s.project)!; const room = activeRoom(p);
  const it = room.items.find((i) => i.id === id); const fileRef = useRef<HTMLInputElement>(null);
  const libObjs = useLibrary((s) => s.objects), libMeta = useLibrary((s) => s.meta);
  if (!it) return null;
  const cat = CATALOG.find((c) => c.type === it.type);
  const min = it.libId ? [1, 0.5, 0.5] : cat?.min ?? [5, 1, 1], max = it.libId ? [2000, 2000, 800] : cat?.max ?? [1000, 1000, 500];
  const P = (label: string, fn: (i: Item) => void) => patchItem(id, label, fn);
  const o = outerSize(it);
  const warnings = validateRoom(room).filter((w) => w.itemId === id);
  const isFrame = it.type === 'jersey-frame' || it.type === 'art-frame';
  const lib = it.libId ? libObjs.find((o) => o.id === it.libId) : undefined;
  return (
    <div data-testid="inspector">
      <div className="sect">
        <div className="row"><input type="text" value={it.name} onChange={(e) => P('Renommer', (i) => { i.name = e.target.value; })} style={{ fontWeight: 600 }} />
          <button className="btn icon ghost" title="Dupliquer (Ctrl+D)" onClick={() => duplicateItem(id)}><Icon n="copy" /></button>
          <button className="btn icon ghost mobile-only" title="Fermer" onClick={() => useStore.getState().select(null)}><Icon n="x" /></button>
          <button className="btn icon ghost danger" title="Supprimer (Suppr)" data-testid="delete-item" onClick={() => deleteItem(id)}><Icon n="trash" /></button></div>
        <div className="muted small" style={{ marginTop: 6 }}>{lib ? <>Bibliothèque : <b>{lib.name}</b>{lib.brand ? ` · ${lib.brand}` : ''} · <span className={'badge ' + DIM_SOURCE[lib.dimSource].cls}>{DIM_SOURCE[lib.dimSource].short}</span></> : it.libId ? 'Objet de bibliothèque (fiche supprimée)' : CATEGORIES.find((c) => c.id === cat?.cat)?.label ?? it.type}</div>
        {it.dimsUnknown && <div className="note warn small" style={{ marginTop: 8 }} data-testid="dims-unknown">Dimensions à renseigner : ce volume translucide est seulement indicatif. Saisis les vraies cotes ci-dessous ou dans la fiche.</div>}
        {lib && (() => { const sd = sceneDims(lib, libMeta); const differs = !sd.indicative && (Math.abs(sd.w - it.w) > 0.05 || Math.abs(sd.d - it.d) > 0.05 || Math.abs(sd.h - it.h) > 0.05); return differs ? <button className="btn sm" style={{ marginTop: 8 }} data-testid="sync-lib" onClick={() => P('Cotes de la fiche', (i) => { i.w = sd.w; i.d = sd.d; i.h = sd.h; i.dimsUnknown = undefined; })}><Icon n="rotate" />Reprendre les cotes de la fiche ({sd.w} × {sd.d} × {sd.h})</button> : null; })()}
        {p.rooms.length > 1 && <label className="f" style={{ marginTop: 8 }}>Changer de pièce<select value="" data-testid="move-room" onChange={(e) => e.target.value && moveItemToRoom(id, e.target.value)}><option value="">— déplacer vers… —</option>{p.rooms.filter((r) => r.id !== room.id).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>}
        {warnings.map((w, k) => <div key={k} className={'note ' + (w.level === 'error' ? 'err' : 'warn')} style={{ marginTop: 8 }}>{w.text}</div>)}
      </div>
      <div className="sect"><h3>Dimensions {isFrame ? '(zone visible)' : ''}</h3>
        <div className="grid3">
          <Num label="Largeur" testid="dim-w" value={it.w} min={min[0]} max={max[0]} onChange={(v) => P('Largeur', (i) => { i.w = v; i.dimsUnknown = undefined; })} unit="" />
          <Num label="Profondeur" testid="dim-d" value={it.d} min={min[1]} max={max[1]} onChange={(v) => P('Profondeur', (i) => { i.d = v; i.dimsUnknown = undefined; })} unit="" />
          <Num label="Hauteur" testid="dim-h" value={it.h} min={min[2]} max={max[2]} onChange={(v) => P('Hauteur', (i) => { i.h = v; i.dimsUnknown = undefined; })} unit="" />
        </div>
        <div className="muted small" style={{ marginTop: 6 }}>en cm{isFrame ? ` · cadre extérieur : ${o.w.toFixed(1)} × ${o.h.toFixed(1)} cm` : ''}</div>
        {isFrame && <div className="grid2" style={{ marginTop: 8 }}>
          <Num label="Baguette" value={it.moulding ?? 0} min={0.5} max={10} step={0.5} onChange={(v) => P('Baguette', (i) => { i.moulding = v; })} />
          <button className="btn sm" style={{ alignSelf: 'end' }} data-testid="swap-orientation" onClick={() => P('Orientation', (i) => { const w = i.w; i.w = i.h; i.h = w; })}><Icon n="rotate" />Portrait / paysage</button>
        </div>}
      </div>
      <div className="sect"><h3>Position</h3>
        {it.mount ? <div className="stack">
          <label className="f">Mur<select value={it.mount.wall} data-testid="mount-wall" onChange={(e) => P('Changer de mur', (i) => { i.mount!.wall = e.target.value; })}>{roomWalls(room).map((w) => <option key={w.id} value={w.id}>{w.label} — {Math.round(w.len)} cm</option>)}</select></label>
          <div className="grid2">
            <Num label="Centre le long du mur" testid="pos-u" value={it.mount.u} onChange={(v) => P('Position', (i) => { i.mount!.u = v; })} />
            <Num label="Hauteur du centre / sol" testid="pos-v" value={it.mount.v} onChange={(v) => P('Position', (i) => { i.mount!.v = v; })} />
          </div>
          <div className="muted small mono">Marges : gauche {(it.mount.u - o.w / 2).toFixed(1)} · droite {(wallLength(room, it.mount.wall) - it.mount.u - o.w / 2).toFixed(1)} · bas {(it.mount.v - o.h / 2).toFixed(1)} · haut {(room.height - it.mount.v - o.h / 2).toFixed(1)} cm</div>
        </div> : <div className="stack">
          <div className="grid3">
            <Num label="X" testid="pos-x" value={it.x} onChange={(v) => P('Position', (i) => { i.x = v; })} unit="" />
            <Num label="Z" testid="pos-z" value={it.z} onChange={(v) => P('Position', (i) => { i.z = v; })} unit="" />
            <Num label="Élévation" value={it.y} min={0} onChange={(v) => P('Élévation', (i) => { i.y = v; })} unit="" />
          </div>
          <div className="row"><Num label="Rotation" testid="rot" value={it.rotY} min={-360} max={360} onChange={(v) => P('Rotation', (i) => { i.rotY = v; })} unit="°" />
            <button className="btn sm" style={{ alignSelf: 'end' }} onClick={() => P('Rotation', (i) => { i.rotY = (i.rotY + 90) % 360; })}>+90°</button>
            <button className="btn sm" style={{ alignSelf: 'end' }} onClick={() => P('Rotation', (i) => { i.rotY = (i.rotY + 15) % 360; })}>+15°</button></div>
          <div className="muted small mono">Distance aux murs : A {(it.z - it.d / 2).toFixed(0)} · B {(room.width - it.x - it.w / 2).toFixed(0)} · C {(room.length - it.z - it.d / 2).toFixed(0)} · D {(it.x - it.w / 2).toFixed(0)} cm (hors rotation)</div>
        </div>}
      </div>
      <div className="sect"><h3>Apparence</h3>
        <div className="row"><label className="f">Couleur<input type="color" value={it.color} onChange={(e) => P('Couleur', (i) => { i.color = e.target.value; })} /></label>
          {(it.color2 !== undefined) && <label className="f">{isFrame ? 'Fond' : 'Accent'}<input type="color" value={it.color2} onChange={(e) => P('Couleur 2', (i) => { i.color2 = e.target.value; })} /></label>}
          <label className="f grow">Finition<select value={it.finish ?? 'mat'} onChange={(e) => P('Finition', (i) => { i.finish = e.target.value; })}>
            {['mat', 'bois', 'laque', 'metal', 'tissu', 'ceramique', 'verre'].map((f) => <option key={f}>{f}</option>)}</select></label></div>
      </div>
      {it.light && <div className="sect"><h3>Éclairage</h3>
        <div className="stack"><label className="row"><input type="checkbox" checked={it.light.on} onChange={(e) => P('Lumière', (i) => { i.light!.on = e.target.checked; })} style={{ width: 'auto' }} />Allumé</label>
          <label className="f">Intensité {it.light.level.toFixed(1)}<input type="range" min={0} max={3} step={0.1} value={it.light.level} onChange={(e) => P('Intensité', (i) => { i.light!.level = +e.target.value; })} /></label>
          <label className="f">Teinte<input type="color" value={it.light.color} onChange={(e) => P('Teinte lumière', (i) => { i.light!.color = e.target.value; })} /></label></div></div>}
      {it.jersey && <div className="sect"><h3>Maillot</h3>
        <div className="stack">
          <label className="f">Catégorie<select value={it.jersey.kind} onChange={(e) => P('Catégorie maillot', (i) => { i.jersey!.kind = e.target.value as any; i.color = e.target.value === 'perso' ? '#c9a97c' : '#1c1c1e'; })}>
            <option value="perso">Maillot personnel</option><option value="joueur">Maillot de joueur</option><option value="futur">Emplacement futur</option></select></label>
          <input ref={fileRef} type="file" accept="image/*" hidden data-testid="jersey-photo" onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; const url = await resizePhoto(f, 900); P('Photo du maillot', (i) => { i.jersey!.photo = url; if (i.jersey!.kind === 'futur') i.jersey!.kind = 'joueur'; }); e.target.value = ''; }} />
          <div className="row"><button className="btn sm" onClick={() => fileRef.current?.click()}><Icon n="upload" />{it.jersey.photo ? 'Remplacer la photo' : 'Ajouter la photo du maillot'}</button>
            {it.jersey.photo && <button className="btn sm ghost" onClick={() => P('Retirer photo', (i) => { i.jersey!.photo = undefined; })}>Retirer</button>}</div>
        </div></div>}
      <div className="sect"><div className="row"><label className="row small"><input type="checkbox" style={{ width: 'auto' }} checked={!!it.locked} onChange={(e) => P('Verrouillage', (i) => { i.locked = e.target.checked; })} />Verrouillé</label>
        </div></div>
    </div>
  );
}
