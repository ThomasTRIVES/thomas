import { useEffect, useMemo, useState } from 'react';
import { useStore } from '../store/store';
import { activeRoom } from '../model/defaults';
import { roomWalls, wallLabel, wallLength, gridOptions } from '../model/geometry';
import { buildJerseyWall, defaultJerseyParams, gridParamsFor, type Arrangement } from '../model/jerseyLayout';
import { Icon, Num, Seg } from './common';

export function JerseyPanel() {
  const p = useStore((s) => s.project)!; const room = activeRoom(p); const up = useStore((s) => s.update); const sel = useStore((s) => s.select);
  const [prm0, setPrm] = useState(() => defaultJerseyParams(room.outline[0].id));
  const prm = room.outline.some((v) => v.id === prm0.wall) ? prm0 : { ...prm0, wall: room.outline[0].id };
  const col = p.collection; const total = col.perso + col.joueurs;
  const len = wallLength(room, prm.wall);
  const gp = gridParamsFor(room, prm, len);
  const opts = useMemo(() => gridOptions(gp), [JSON.stringify(gp)]); // eslint-disable-line
  const cur = opts.find((o) => o.cols === prm.cols && o.rows === prm.rows);
  const set = (k: keyof typeof prm, v: any) => setPrm((x) => ({ ...x, [k]: v }));
  const maxOpt = opts[0];
  useEffect(() => { if (!cur && maxOpt) setPrm((x) => ({ ...x, cols: maxOpt.cols, rows: maxOpt.rows })); }, [cur, maxOpt]);
  const perWall = roomWalls(room).map((W) => { const w = W.id, l = Math.round(W.len); const o = gridOptions(gridParamsFor(room, prm, l)); return { w, lab: W.label.split(' ')[1], l, max: o[0]?.count ?? 0, best: o[0] }; });
  const existing = room.items.filter((i) => i.jersey);
  const apply = () => {
    const prev = existing; const res = buildJerseyWall(room, prm, col, prev);
    up('Mur de maillots', (d) => {
      const r = d.rooms.find((x) => x.id === d.activeRoomId)!;
      r.items = r.items.filter((i) => !(i.jersey && i.mount?.wall === prm.wall)); r.items.push(...res.items as any);
    });
  };
  const preview = cur ? buildJerseyWall(room, prm, col, []) : null;
  return (
    <div>
      <div className="sect"><h3>Ma collection</h3>
        <div className="grid3">
          <Num label="Personnels" value={col.perso} min={0} max={50} unit="" testid="col-perso" onChange={(v) => up('Collection', (d) => { d.collection.perso = Math.round(v); }, { coalesce: 'col' })} />
          <Num label="Joueurs" value={col.joueurs} min={0} max={50} unit="" testid="col-joueurs" onChange={(v) => up('Collection', (d) => { d.collection.joueurs = Math.round(v); }, { coalesce: 'col' })} />
          <Num label="Futurs" value={col.futurs} min={0} max={20} unit="" testid="col-futurs" onChange={(v) => up('Collection', (d) => { d.collection.futurs = Math.round(v); }, { coalesce: 'col' })} />
        </div>
        <div className="muted small" style={{ marginTop: 6 }}>{total} maillots aujourd'hui · {total + col.futurs} avec les futurs. Chaque cadre : zone visible {prm.innerW}×{prm.innerH} cm.</div></div>
      <div className="sect"><h3>Capacité de chaque mur</h3>
        <table className="t"><thead><tr><th>Mur</th><th>Largeur</th><th>Max</th><th>Meilleure grille</th></tr></thead><tbody>
          {perWall.map((r) => <tr key={r.w} style={r.w === prm.wall ? { background: 'var(--surface2)' } : {}}><td>{r.lab}</td><td className="mono">{r.l}</td><td><b>{r.max}</b></td><td className="mono">{r.best ? `${r.best.cols}×${r.best.rows}` : '—'}</td></tr>)}</tbody></table>
        <div className="muted small" style={{ marginTop: 6 }}>Calcul avec cadre extérieur (baguette incluse), écart et marges ci-dessous, hors prises/ouvertures.</div></div>
      <div className="sect"><h3>Composition</h3>
        <div className="stack">
          <label className="f">Mur d'exposition<select data-testid="jersey-wall" value={prm.wall} onChange={(e) => { const w = e.target.value; const o = gridOptions(gridParamsFor(room, { ...prm, wall: w }, wallLength(room, w)))[0]; setPrm((x) => ({ ...x, wall: w, cols: o?.cols ?? 1, rows: o?.rows ?? 1 })); }}>{roomWalls(room).map((w) => <option key={w.id} value={w.id}>{w.label} — {Math.round(w.len)} cm</option>)}</select></label>
          <div className="row"><span className="small muted">Orientation</span><Seg value={prm.landscape ? 'l' : 'p'} options={[{ v: 'p', label: 'Portrait' }, { v: 'l', label: 'Paysage' }]} onChange={(v) => set('landscape', v === 'l')} /></div>
          <div className="grid3"><Num label="Écart" value={prm.gap} min={0} max={60} step={0.5} testid="jersey-gap" onChange={(v) => set('gap', v)} />
            <Num label="Baguette" value={prm.moulding} min={0} max={8} step={0.5} testid="jersey-moulding" onChange={(v) => set('moulding', v)} />
            <Num label="Profondeur" value={prm.depth} min={1} max={10} step={0.5} onChange={(v) => set('depth', v)} /></div>
          <div className="grid3"><Num label="Marge côtés ≥" value={prm.minSide} min={0} testid="jersey-minside" onChange={(v) => set('minSide', v)} /><Num label="Marge haut ≥" value={prm.minTop} min={0} onChange={(v) => set('minTop', v)} /><Num label="Marge bas ≥" value={prm.minBottom} min={0} onChange={(v) => set('minBottom', v)} /></div>
          <Num label="Hauteur du centre de la composition (sol → centre)" value={prm.centerV} min={0} max={400} testid="jersey-center" onChange={(v) => set('centerV', v)} />
          <div className="muted small">Repère muséal : centre à 145–150 cm. Le bloc est borné par les marges.</div>
        </div></div>
      <div className="sect"><h3>Grilles possibles ({opts.length})</h3>
        {maxOpt ? <div className="stack">
          <div className="note"><b data-testid="jersey-max">Maximum : {maxOpt.count} cadres</b> ({maxOpt.cols} × {maxOpt.rows}) sur ce mur.{' '}
            {total > maxOpt.count ? <span>Il manque <b>{total - maxOpt.count}</b> emplacement(s) pour tes {total} maillots : prévoir un autre mur ou une rotation.</span> : <span>Tes {total} maillots tiennent{total + col.futurs > maxOpt.count ? `, mais pas les ${col.futurs} futur(s).` : `, futurs compris.`}</span>}</div>
          <div className="list" style={{ maxHeight: 180, overflow: 'auto' }}>{opts.slice(0, 12).map((o) => <button key={o.cols + 'x' + o.rows} className={'opt' + (cur === o ? ' on' : '')} data-testid={`grid-${o.cols}x${o.rows}`} onClick={() => setPrm((x) => ({ ...x, cols: o.cols, rows: o.rows }))}>
            <span><b>{o.cols} × {o.rows}</b> · {o.count} cadres</span><span className="muted mono small">bloc {o.blockW.toFixed(0)}×{o.blockH.toFixed(0)} · marges {o.marginSide.toFixed(1)}</span></button>)}</div>
          <Seg value={prm.arrangement} onChange={(v: Arrangement) => set('arrangement', v)} options={[{ v: 'perso-bas', label: 'Perso en bas' }, { v: 'perso-haut', label: 'Perso en haut' }, { v: 'perso-gauche', label: 'À gauche' }, { v: 'melange', label: 'Mélangé' }]} />
          {preview && <div className="muted small">Aperçu : {preview.placedPerso} perso + {preview.placedJoueurs} joueurs + {preview.futurs} futur(s) · {preview.unplaced > 0 ? <b style={{ color: 'var(--err)' }}>{preview.unplaced} maillot(s) non placé(s)</b> : 'tous placés'}</div>}
          <button className="btn primary" data-testid="jersey-apply" disabled={!cur} onClick={apply}><Icon n="frame" />Appliquer au {wallLabel(room, prm.wall)}</button>
        </div> : <div className="note err">Aucun cadre de cette taille ne tient sur ce mur avec ces marges.</div>}</div>
      <div className="sect"><h3>Mes cadres ({existing.length})</h3>
        <div className="list">{existing.map((i) => <button key={i.id} className="li" style={{ textAlign: 'left' }} onClick={() => sel(i.id)}><Icon n="frame" /><span className="grow">{i.name}</span>{i.jersey?.photo && <span className="badge ok">photo</span>}</button>)}
          {!existing.length && <div className="muted small">Aucun cadre. Applique une composition ou ajoute un « Cadre maillot » depuis la bibliothèque.</div>}</div></div>
    </div>
  );
}
