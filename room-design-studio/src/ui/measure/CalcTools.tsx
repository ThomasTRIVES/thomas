import { useMemo, useState } from 'react';
import {
  AREA, LEN, UNIT_LABEL, VOL, circleArea, circlePerimeter, convAngle, convArea, convLen, convVol, feetInches, fmtArea, fmtLen, fmtVol, paintLiters, polygonArea,
  rectArea, rectOutlinePts, roomCalc, traverse, triAreaBH, triAreaSides, wallpaperRolls, withWaste, siteLabel,
  type AngleUnit, type AreaUnit, type LenUnit, type VolUnit,
} from '../../model/measure';
import { perimeter } from '../../model/geometry';
import { useMeasures } from '../../store/measures';
import { Icon, Seg } from '../common';
import { CmField, SaveDialog, type Pending } from './shared';

const nf = (v: number, d = 2) => v.toLocaleString('fr-FR', { maximumFractionDigits: d });
const Res = ({ label, v, sub, testid }: { label: string; v: string; sub?: string; testid?: string }) => <div className="mres"><span className="muted small">{label}</span><b className="mono" data-testid={testid}>{v}</b>{sub && <span className="muted small mono">{sub}</span>}</div>;

type Shape = 'rect' | 'carre' | 'tri' | 'cercle' | 'poly';
export function CalcTool() {
  const [tab, setTab] = useState<'piece' | 'formes'>('piece');
  return <div className="stack">
    <Seg value={tab} onChange={setTab} tid="calc-tab" options={[{ v: 'piece', label: 'Pièce : sol, murs, volume' }, { v: 'formes', label: 'Formes simples' }]} />
    {tab === 'piece' ? <RoomCalcView /> : <ShapesView />}
  </div>;
}

function ShapesView() {
  const [s, setS] = useState<Shape>('rect'); const [a, setA] = useState<number | null>(null), [b, setB] = useState<number | null>(null), [c, setC] = useState<number | null>(null);
  const [triMode, setTriMode] = useState<'bh' | 'sides'>('bh'); const plans = useMeasures((x) => x.plans); const [planId, setPlanId] = useState('');
  const [save, setSave] = useState<Pending | null>(null);
  const r = useMemo(() => {
    if (s === 'rect' && a && b) return { area: rectArea(a, b), per: 2 * (a + b) };
    if (s === 'carre' && a) return { area: rectArea(a, a), per: 4 * a };
    if (s === 'tri' && triMode === 'bh' && a && b) return { area: triAreaBH(a, b), per: null };
    if (s === 'tri' && triMode === 'sides' && a && b && c) { const t = triAreaSides(a, b, c); return t == null ? { err: 'Ces trois côtés ne forment pas un triangle.' } : { area: t, per: a + b + c }; }
    if (s === 'cercle' && a) return { area: circleArea(a), per: circlePerimeter(a) };
    if (s === 'poly') { const p = plans.find((x) => x.id === planId); if (!p) return null; const t = traverse(p.walls); return t.error ? { err: t.error } : { area: polygonArea(t.pts), per: perimeter(t.pts) }; }
    return null;
  }, [s, a, b, c, triMode, plans, planId]);
  return <div className="stack">
    <Seg value={s} onChange={(v) => { setS(v); setA(null); setB(null); setC(null); }} tid="shape" options={[{ v: 'rect', label: 'Rectangle' }, { v: 'carre', label: 'Carré' }, { v: 'tri', label: 'Triangle' }, { v: 'cercle', label: 'Cercle' }, { v: 'poly', label: 'Polygone' }]} />
    <div className="card mcalc">
      {s === 'rect' && <div className="grid2"><CmField big label="Longueur" value={a} onChange={setA} testid="sh-a" /><CmField big label="Largeur" value={b} onChange={setB} testid="sh-b" /></div>}
      {s === 'carre' && <CmField big label="Côté" value={a} onChange={setA} testid="sh-a" />}
      {s === 'tri' && <><Seg value={triMode} onChange={setTriMode} options={[{ v: 'bh', label: 'Base × hauteur' }, { v: 'sides', label: '3 côtés' }]} />
        {triMode === 'bh' ? <div className="grid2"><CmField big label="Base" value={a} onChange={setA} testid="sh-a" /><CmField big label="Hauteur" value={b} onChange={setB} testid="sh-b" /></div>
          : <div className="grid3"><CmField big label="Côté 1" value={a} onChange={setA} testid="sh-a" /><CmField big label="Côté 2" value={b} onChange={setB} testid="sh-b" /><CmField big label="Côté 3" value={c} onChange={setC} testid="sh-c" /></div>}</>}
      {s === 'cercle' && <CmField big label="Diamètre" value={a} onChange={setA} testid="sh-a" />}
      {s === 'poly' && (plans.length ? <label className="f">Plan de mesure enregistré<select value={planId} onChange={(e) => setPlanId(e.target.value)}><option value="">— choisir —</option>{plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
        : <p className="muted">Pour une forme irrégulière, dessine-la mur par mur dans l’outil <b>Plan de mesure 2D</b> : sa surface apparaîtra ici.</p>)}
      {r && 'err' in r ? <div className="note err">{r.err}</div> : r && <div className="mresults">
        <Res label="Surface" v={fmtArea(r.area as number)} sub={nf((r.area as number) * 1e4, 0) + ' cm²'} testid="sh-area" />
        {r.per != null && <Res label={s === 'cercle' ? 'Circonférence' : 'Périmètre'} v={fmtLen(r.per)} />}
        <button className="btn" onClick={() => setSave({ kind: 'surface', value: Math.round((r.area as number) * 1000) / 1000, method: 'calcul', label: 'Surface ' + ({ rect: 'rectangle', carre: 'carré', tri: 'triangle', cercle: 'cercle', poly: 'polygone' } as const)[s] })}><Icon n="check" />Enregistrer</button>
      </div>}
    </div>
    {save && <SaveDialog pending={save} onClose={() => setSave(null)} />}
  </div>;
}

interface Op { w: number | null; h: number | null; label: string }
function RoomCalcView() {
  const { measures, plans } = useMeasures(); const [src, setSrc] = useState<'dims' | 'plan'>('dims'); const [planId, setPlanId] = useState('');
  const [L, setL] = useState<number | null>(null), [W, setW] = useState<number | null>(null), [H, setH] = useState<number | null>(null);
  const [ops, setOps] = useState<Op[]>([]); const [coats, setCoats] = useState(2), [cov, setCov] = useState(10), [ceil, setCeil] = useState(false), [waste, setWaste] = useState(10);
  const [roll, setRoll] = useState({ len: 1005 as number | null, width: 53 as number | null, rep: 0 as number | null }); const [save, setSave] = useState<Pending | null>(null);
  const groups = useMemo(() => { const m = new Map<string, typeof measures>(); for (const x of measures) if (x.site.room) { const k = siteLabel(x.site); m.set(k, [...(m.get(k) ?? []), x]); } return [...m]; }, [measures]);
  const fill = (k: string) => {
    const ms = groups.find((g) => g[0] === k)?.[1] ?? []; const last = (kind: string) => ms.filter((m) => m.kind === kind).sort((a, b) => b.date - a.date)[0]?.value ?? null;
    setL(last('longueur')); setW(last('largeur')); setH(last('hauteur')); setOps(ms.filter((m) => m.kind === 'ouverture' && m.opening).map((m) => ({ w: m.opening!.w, h: m.opening!.h, label: m.label })));
    const p = plans.find((x) => siteLabel(x.site) === k); if (p) { setSrc('plan'); setPlanId(p.id); if (p.height) setH(p.height); } else setSrc('dims');
  };
  const outline = useMemo(() => {
    if (src === 'dims') return L && W ? rectOutlinePts(W, L) : null;
    const p = plans.find((x) => x.id === planId); if (!p) return null; const t = traverse(p.walls); return t.error ? null : t.pts;
  }, [src, L, W, plans, planId]);
  const valid = ops.filter((o) => o.w && o.h) as { w: number; h: number; label: string }[];
  const c = outline && H ? roomCalc(outline, H, valid) : null;
  const paintArea = c ? c.wallsNet + (ceil ? c.ceiling : 0) : 0, liters = paintLiters(paintArea, coats, cov);
  const netPer = c ? c.perimeter - valid.reduce((s, o) => s + o.w, 0) : 0;
  const wp = c && H && roll.len && roll.width ? wallpaperRolls(netPer, H, { len: roll.len, width: roll.width }, roll.rep ?? 0) : null;
  return <div className="stack">
    {!!groups.length && <label className="f">Reprendre les mesures d’une pièce du carnet<select data-testid="calc-fill" value="" onChange={(e) => e.target.value && fill(e.target.value)}><option value="">— choisir une pièce —</option>{groups.map(([k]) => <option key={k} value={k}>{k}</option>)}</select></label>}
    <div className="card mcalc">
      <Seg value={src} onChange={setSrc} options={[{ v: 'dims', label: 'Pièce rectangulaire' }, { v: 'plan', label: 'D’après un plan de mesure' }]} />
      {src === 'dims' ? <div className="grid3"><CmField big label="Longueur" value={L} onChange={setL} testid="rc-l" /><CmField big label="Largeur" value={W} onChange={setW} testid="rc-w" /><CmField big label="Hauteur" value={H} onChange={setH} testid="rc-h" /></div>
        : <div className="grid2"><label className="f">Plan<select value={planId} onChange={(e) => setPlanId(e.target.value)}><option value="">— choisir —</option>{plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label><CmField big label="Hauteur" value={H} onChange={setH} testid="rc-h" /></div>}
      <div><div className="row"><b className="small">Ouvertures à déduire</b><div style={{ flex: 1 }} /><button className="btn sm" data-testid="rc-addop" onClick={() => setOps([...ops, { w: null, h: null, label: 'Ouverture ' + (ops.length + 1) }])}><Icon n="plus" />Porte / fenêtre</button></div>
        {ops.map((o, i) => <div key={i} className="row" style={{ alignItems: 'flex-end', marginTop: 6 }}><input type="text" value={o.label} onChange={(e) => setOps(ops.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
          <CmField label="Larg." value={o.w} onChange={(w) => setOps(ops.map((x, j) => (j === i ? { ...x, w } : x)))} testid={'rc-op-w' + i} /><CmField label="Haut." value={o.h} onChange={(h) => setOps(ops.map((x, j) => (j === i ? { ...x, h } : x)))} testid={'rc-op-h' + i} />
          <button className="btn icon ghost" onClick={() => setOps(ops.filter((_, j) => j !== i))}><Icon n="trash" /></button></div>)}</div>
      {c ? <div className="mresults" data-testid="rc-results">
        <Res label="Sol" v={fmtArea(c.floor)} sub={nf(c.floor * 1e4, 0) + ' cm²'} testid="rc-floor" /><Res label="Plafond" v={fmtArea(c.ceiling)} /><Res label="Périmètre" v={fmtLen(c.perimeter)} />
        <Res label="Murs (bruts)" v={fmtArea(c.wallsGross)} /><Res label="Ouvertures" v={'− ' + fmtArea(c.openings)} /><Res label="Murs (nets)" v={fmtArea(c.wallsNet)} testid="rc-walls" /><Res label="Volume" v={fmtVol(c.volume)} sub={nf(c.volume * 1000, 0) + ' L'} testid="rc-vol" />
      </div> : <p className="muted small">Renseigne {src === 'dims' ? 'longueur, largeur et hauteur' : 'un plan et la hauteur'} pour lancer le calcul.</p>}
      {c && <div className="mactions" style={{ justifyContent: 'flex-start' }}>
        <button className="btn sm" data-testid="rc-save-floor" onClick={() => setSave({ kind: 'surface', value: Math.round(c.floor * 1000) / 1000, method: 'calcul', label: 'Surface au sol' })}><Icon n="check" />Enregistrer la surface au sol</button>
        <button className="btn sm" onClick={() => setSave({ kind: 'surface', value: Math.round(c.wallsNet * 1000) / 1000, method: 'calcul', label: 'Surface des murs (nette)' })}><Icon n="check" />… des murs</button>
        <button className="btn sm" onClick={() => setSave({ kind: 'volume', value: Math.round(c.volume * 1000) / 1000, method: 'calcul', label: 'Volume de la pièce' })}><Icon n="check" />… le volume</button></div>}
    </div>
    {c && <div className="card mcalc"><b>Quantités</b> <span className="muted small">— estimations à partir de tes paramètres : vérifie les indications du fabricant.</span>
      <div className="mq"><div className="row" style={{ flexWrap: 'wrap', alignItems: 'flex-end' }}><b style={{ width: 110 }}>Peinture</b>
        <label className="f">Couches<input type="number" min={1} max={5} value={coats} onChange={(e) => setCoats(Math.max(1, +e.target.value || 1))} style={{ width: 70 }} /></label>
        <label className="f">Rendement (m²/L, sur le pot)<input type="number" min={1} step={0.5} value={cov} onChange={(e) => setCov(Math.max(0.5, +e.target.value || 10))} style={{ width: 90 }} /></label>
        <label className="row small"><input type="checkbox" checked={ceil} onChange={(e) => setCeil(e.target.checked)} />avec le plafond</label>
        <b className="mono" data-testid="rc-paint">{nf(liters, 1)} L</b><span className="muted small">pour {fmtArea(paintArea)}</span></div></div>
      <div className="mq"><div className="row" style={{ flexWrap: 'wrap', alignItems: 'flex-end' }}><b style={{ width: 110 }}>Papier peint</b>
        <div style={{ width: 110 }}><CmField label="Long. rouleau" value={roll.len} onChange={(v) => setRoll({ ...roll, len: v })} /></div><div style={{ width: 100 }}><CmField label="Laize" value={roll.width} onChange={(v) => setRoll({ ...roll, width: v })} /></div><div style={{ width: 100 }}><CmField label="Raccord" value={roll.rep} onChange={(v) => setRoll({ ...roll, rep: v })} /></div>
        {wp ? <><b className="mono" data-testid="rc-rolls">{wp.rolls} rouleaux</b><span className="muted small">{wp.strips} lés, {wp.perRoll} par rouleau</span></> : <span className="muted small">rouleau trop court pour cette hauteur</span>}</div></div>
      <div className="mq"><div className="row" style={{ flexWrap: 'wrap', alignItems: 'flex-end' }}><b style={{ width: 110 }}>Sol</b>
        <label className="f">Chute (%)<input type="number" min={0} max={40} value={waste} onChange={(e) => setWaste(Math.max(0, +e.target.value || 0))} style={{ width: 70 }} /></label>
        <b className="mono" data-testid="rc-flooring">{fmtArea(withWaste(c.floor, waste))}</b><span className="muted small">à commander (pose droite : 5–10 %, diagonale : ~15 %)</span></div></div>
    </div>}
    {save && <SaveDialog pending={save} onClose={() => setSave(null)} />}
  </div>;
}

type CType = 'len' | 'area' | 'vol' | 'angle';
export function ConverterTool() {
  const [t, setT] = useState<CType>('len'); const [v, setV] = useState<number | null>(1); const [from, setFrom] = useState<string>('m'); const [ft, setFt] = useState<number | null>(null), [inch, setInch] = useState<number | null>(null);
  const units: string[] = t === 'len' ? Object.keys(LEN) : t === 'area' ? Object.keys(AREA) : t === 'vol' ? Object.keys(VOL) : ['deg', 'rad', 'pct'];
  const conv = (u: string): string => {
    if (v == null) return '—';
    const r = t === 'len' ? convLen(v, from as LenUnit, u as LenUnit) : t === 'area' ? convArea(v, from as AreaUnit, u as AreaUnit) : t === 'vol' ? convVol(v, from as VolUnit, u as VolUnit) : convAngle(v, from as AngleUnit, u as AngleUnit);
    return r == null ? 'infini (vertical)' : r.toLocaleString('fr-FR', { maximumSignificantDigits: 8 });
  };
  return <div className="stack">
    <Seg value={t} tid="conv" onChange={(x) => { setT(x); setFrom(x === 'len' ? 'm' : x === 'area' ? 'm2' : x === 'vol' ? 'm3' : 'deg'); }} options={[{ v: 'len', label: 'Longueurs' }, { v: 'area', label: 'Surfaces' }, { v: 'vol', label: 'Volumes' }, { v: 'angle', label: 'Angles / pentes' }]} />
    <div className="card mcalc"><div className="grid2"><CmField big label="Valeur" value={v} onChange={setV} unit="" testid="conv-v" placeholder="valeur" />
      <label className="f">Unité<select data-testid="conv-from" value={from} onChange={(e) => setFrom(e.target.value)}>{units.map((u) => <option key={u} value={u}>{UNIT_LABEL[u]}</option>)}</select></label></div>
      <div className="mresults">{units.filter((u) => u !== from).map((u) => <Res key={u} label={UNIT_LABEL[u]} v={conv(u)} testid={'conv-' + u} />)}</div>
      {t === 'len' && <div className="row" style={{ alignItems: 'flex-end', marginTop: 8 }}><b className="small">Pieds + pouces</b><CmField label="pieds" value={ft} onChange={setFt} unit="ft" /><CmField label="pouces" value={inch} onChange={setInch} unit="in" />
        <b className="mono" data-testid="conv-ftin">{ft != null || inch != null ? fmtLen(feetInches(ft ?? 0, inch ?? 0)) : '—'}</b></div>}
    </div>
  </div>;
}
