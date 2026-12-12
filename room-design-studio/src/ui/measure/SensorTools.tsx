import { useState } from 'react';
import { edgeAngle, flatTilt, fmtDeg, isFlat, norm180, offPlane, slopePct, type G3 } from '../../model/measure';
import { Icon, Seg } from '../common';
import { STATUS_TEXT, useCalib, useMotion, useSmooth } from './sensors';
import { PrecBadge, SaveDialog, Unsupported, type Pending } from './shared';
import { PhotoAngle } from './CameraTool';

const LEVEL_OK = 0.3; // ° : en dessous, on considère la surface de niveau

function SensorGate({ m, children, what }: { m: ReturnType<typeof useMotion>; children: React.ReactNode; what: string }) {
  if (m.status === 'on') return <>{children}</>;
  if (m.status === 'idle' || m.status === 'asking') return <div className="card mgate">
    <p>{what}</p>
    <button className="btn primary mbtn" data-testid="sensor-start" disabled={m.status === 'asking'} onClick={() => void m.start()}><Icon n="sparkle" />{m.status === 'asking' ? 'Connexion aux capteurs…' : 'Activer les capteurs'}</button>
    <p className="muted small">Sur iPhone, Safari demande l’autorisation « Mouvement et orientation » : accepte-la. Rien n’est enregistré ni envoyé.</p>
  </div>;
  return <Unsupported title="Capteurs indisponibles">{STATUS_TEXT[m.status]}<div style={{ marginTop: 8 }}><button className="btn sm" onClick={() => void m.start()}>Réessayer</button></div></Unsupported>;
}

/** Étalonnage par retournement : lecture A, on tourne le téléphone de 180° au même endroit, lecture B ; biais = (A + B) / 2. */
function useFlip<T>(read: () => T | null, avg: (a: T, b: T) => T, apply: (o: T) => void) {
  const [first, setFirst] = useState<T | null>(null);
  const step = () => { const v = read(); if (v == null) return; if (first == null) setFirst(v); else { apply(avg(first, v)); setFirst(null); } };
  return { step, waiting: first != null, cancel: () => setFirst(null) };
}

export function LevelTool() {
  const m = useMotion(); const [cal, setCal] = useCalib('level', { x: 0, y: 0, p: 0, l: 0 });
  const [hold, setHold] = useState<{ flat: boolean; x: number; y: number; e: number } | null>(null); const [save, setSave] = useState<Pending | null>(null);
  const g = m.g, flat = g ? isFlat(g) : true, portrait = g ? Math.abs(g.y) >= Math.abs(g.x) : true;
  const raw = (gg: G3 | null) => { if (!gg) return null; const t = flatTilt(gg); return { x: t.x, y: t.y, e: isFlat(gg) ? 0 : edgeAngle(gg, !(Math.abs(gg.y) >= Math.abs(gg.x))) }; };
  const r = raw(g);
  const sx = useSmooth(r ? r.x - cal.x : null), sy = useSmooth(r ? r.y - cal.y : null), se = useSmooth(r ? norm180(r.e - (portrait ? cal.p : cal.l)) : null);
  const cur = hold ?? (sx != null ? { flat, x: sx, y: sy as number, e: se as number } : null);
  const total = cur ? (cur.flat ? Math.hypot(cur.x, cur.y) : Math.abs(cur.e)) : 0, level = cur != null && total < LEVEL_OK, calibrated = cal.x !== 0 || cal.y !== 0 || cal.p !== 0 || cal.l !== 0;
  const flip = useFlip(() => raw(m.g), (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, e: (a.e + b.e) / 2 }), (o) => setCal(flat ? { ...cal, x: o.x, y: o.y } : portrait ? { ...cal, p: o.e } : { ...cal, l: o.e }));
  const K = 9, bx = cur ? Math.max(-1, Math.min(1, cur.x / K)) : 0, by = cur ? Math.max(-1, Math.min(1, cur.y / K)) : 0;
  return <SensorGate m={m} what="Le niveau utilise l’accéléromètre du téléphone. Pose-le à plat sur la surface (étagère, sol, plan de travail) ou debout contre elle (cadre, montant de porte).">
    <div className={'card mlevel' + (level ? ' ok' : '')} data-testid="level">
      {cur?.flat ? <div className="bubble-plate"><div className="ring" /><div className="ring r2" /><div className="bubble" data-testid="bubble" style={{ transform: `translate(${bx * 90}px, ${-by * 90}px)` }} /></div>
        : <div className="bubble-tube"><div className="mark" /><div className="bubble" style={{ transform: `translateX(${Math.max(-1, Math.min(1, (cur?.e ?? 0) / K)) * 110}px)` }} /></div>}
      <div className="mbigval mono" data-testid="level-value">{level ? 'De niveau' : fmtDeg(total)}</div>
      {cur?.flat ? <div className="mono muted">Gauche-droite {fmtDeg(cur.x)} · Avant-arrière {fmtDeg(cur.y)}</div> : <div className="mono muted">{cur ? 'Écart à l’horizontale ' + fmtDeg(cur.e) : ''} · posé {portrait ? 'sur la petite tranche' : 'sur la grande tranche'}</div>}
      <div className="row" style={{ justifyContent: 'center', marginTop: 8 }}><PrecBadge p="capteur" tol={calibrated ? 0.2 : 0.5} unit="deg" /><span className="muted small">{calibrated ? 'calibré' : 'non calibré'} · tolérance indicative</span></div>
    </div>
    <div className="mactions">
      <button className={'btn mbtn' + (hold ? ' on' : '')} data-testid="level-hold" onClick={() => setHold(hold ? null : cur)}><Icon n="lock" />{hold ? 'Reprendre' : 'Figer'}</button>
      <button className="btn mbtn" data-testid="level-zero" onClick={() => { if (!r) return; setCal(flat ? { ...cal, x: r.x, y: r.y } : portrait ? { ...cal, p: r.e } : { ...cal, l: r.e }); }}><Icon n="ruler" />Zéro ici</button>
      <button className="btn mbtn" data-testid="level-flip" onClick={flip.step}><Icon n="rotate" />{flip.waiting ? 'Lecture 2 (après demi-tour)' : 'Calibrer par retournement'}</button>
      {calibrated && <button className="btn mbtn ghost" onClick={() => setCal({ x: 0, y: 0, p: 0, l: 0 })}>Réinitialiser</button>}
      <button className="btn primary mbtn" data-testid="level-save" disabled={!cur} onClick={() => cur && setSave({ kind: 'niveau', value: Math.round(total * 10) / 10, method: 'niveau', tolerance: calibrated ? 0.2 : 0.5, label: cur.flat ? 'Niveau (à plat)' : 'Niveau (sur tranche)', note: cur.flat ? `gauche-droite ${fmtDeg(cur.x)}, avant-arrière ${fmtDeg(cur.y)}` : '' })}><Icon n="check" />Enregistrer</button>
    </div>
    {flip.waiting && <div className="note">Lecture 1 prise. Fais faire un <b>demi-tour</b> au téléphone (180°) <b>au même endroit</b>, puis appuie à nouveau. Le biais du capteur est la moyenne des deux lectures.</div>}
    {save && <SaveDialog pending={save} onClose={() => setSave(null)} />}
  </SensorGate>;
}

const INCLINE_USES = [
  { v: 'plafond', label: 'Pente de plafond', kind: 'pente' as const }, { v: 'escalier', label: 'Escalier', kind: 'pente' as const },
  { v: 'surface', label: 'Surface oblique', kind: 'pente' as const }, { v: 'mur', label: 'Aplomb d’un mur', kind: 'angle' as const },
];
export function InclinoTool() {
  const m = useMotion(); const [long, setLong] = useState(true); const [use, setUse] = useState('plafond');
  const [cal, setCal] = useCalib('incline', { l: 0, s: 0 }); const [hold, setHold] = useState<number | null>(null); const [save, setSave] = useState<Pending | null>(null);
  const raw = m.g ? edgeAngle(m.g, long) : null, off = long ? cal.l : cal.s;
  const sm = useSmooth(raw == null ? null : norm180(raw - off)); const a = hold ?? sm;
  const tilt = m.g ? offPlane(m.g) : 0, u = INCLINE_USES.find((x) => x.v === use)!;
  const flip = useFlip(() => (m.g ? edgeAngle(m.g, long) : null), (x, y) => (x + y) / 2, (o) => setCal(long ? { ...cal, l: o } : { ...cal, s: o }));
  const abs = a == null ? 0 : Math.abs(a), fromV = 90 - abs, calibrated = cal.l !== 0 || cal.s !== 0;
  return <SensorGate m={m} what="Pose la tranche du téléphone sur la surface à mesurer (rampant de plafond, marche, plan incliné, mur), écran bien vertical.">
    <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
      <Seg value={use} onChange={setUse} tid="incl-use" options={INCLINE_USES.map((x) => ({ v: x.v, label: x.label }))} />
      <Seg value={long ? 'l' : 's'} onChange={(v) => setLong(v === 'l')} tid="incl-edge" options={[{ v: 'l', label: 'Grande tranche' }, { v: 's', label: 'Petite tranche' }]} />
    </div>
    <div className="card mlevel" data-testid="incline">
      <div className="protractor"><svg viewBox="-110 -110 220 120"><path d="M-100 0A100 100 0 0 1 100 0" className="arc" />{[0, 15, 30, 45, 60, 75, 90, 105, 120, 135, 150, 165, 180].map((t) => { const r = (t * Math.PI) / 180; return <line key={t} x1={-Math.cos(r) * 92} y1={-Math.sin(r) * 92} x2={-Math.cos(r) * 100} y2={-Math.sin(r) * 100} className="tick" />; })}
        <line x1="0" y1="0" x2={Math.cos(((a ?? 0) * Math.PI) / 180) * 96} y2={-Math.sin(((a ?? 0) * Math.PI) / 180) * 96} className="needle" /><line x1="-100" y1="0" x2="100" y2="0" className="base" /></svg></div>
      <div className="mbigval mono" data-testid="incline-value">{use === 'mur' ? fmtDeg(fromV) : fmtDeg(abs)}</div>
      <div className="mono muted">{use === 'mur' ? `Écart à la verticale (aplomb) · ${fmtDeg(abs)} depuis l’horizontale` : `depuis l’horizontale · ${fmtDeg(fromV)} depuis la verticale · pente ${abs < 89.5 ? Math.round(slopePct(abs)) + ' %' : '—'}`}</div>
      {tilt > 0.26 && <div className="note warn small" style={{ marginTop: 8 }} data-testid="incline-tilt">Écran trop penché ({Math.round((Math.asin(Math.min(1, tilt)) * 180) / Math.PI)}°) : redresse le téléphone pour que la mesure reste fiable.</div>}
      <div className="row" style={{ justifyContent: 'center', marginTop: 8 }}><PrecBadge p="capteur" tol={calibrated ? 0.2 : 0.5} unit="deg" /><span className="muted small">tolérance indicative</span></div>
    </div>
    <div className="mactions">
      <button className={'btn mbtn' + (hold != null ? ' on' : '')} data-testid="incline-hold" onClick={() => setHold(hold != null ? null : sm)}><Icon n="lock" />{hold != null ? 'Reprendre' : 'Figer'}</button>
      <button className="btn mbtn" onClick={() => raw != null && setCal(long ? { ...cal, l: raw } : { ...cal, s: raw })}><Icon n="ruler" />Zéro ici</button>
      <button className="btn mbtn" onClick={flip.step}><Icon n="rotate" />{flip.waiting ? 'Lecture 2 (après demi-tour)' : 'Calibrer par retournement'}</button>
      <button className="btn primary mbtn" data-testid="incline-save" disabled={a == null} onClick={() => setSave({ kind: u.kind, value: Math.round((use === 'mur' ? fromV : abs) * 10) / 10, method: 'inclinometre', tolerance: calibrated ? 0.2 : 0.5, label: u.label, note: use === 'mur' ? 'écart à la verticale' : `pente ${abs < 89.5 ? Math.round(slopePct(abs)) + ' %' : ''}` })}><Icon n="check" />Enregistrer</button>
    </div>
    {flip.waiting && <div className="note">Lecture 1 prise. Retourne le téléphone bout pour bout sur <b>la même surface</b>, puis appuie à nouveau.</div>}
    {save && <SaveDialog pending={save} onClose={() => setSave(null)} />}
  </SensorGate>;
}

type PMode = 'surfaces' | 'murs' | 'photo';
export function ProtractorTool() {
  const [mode, setMode] = useState<PMode>('surfaces');
  return <div className="stack">
    <Seg value={mode} onChange={setMode} tid="prot-mode" options={[{ v: 'surfaces', label: 'Deux surfaces (capteur)' }, { v: 'murs', label: 'Angle entre deux murs' }, { v: 'photo', label: 'Sur une photo' }]} />
    {mode === 'surfaces' && <TwoReadings key="s" kind="surfaces" />}
    {mode === 'murs' && <TwoReadings key="m" kind="murs" />}
    {mode === 'photo' && <PhotoAngle />}
  </div>;
}
function TwoReadings({ kind }: { kind: 'surfaces' | 'murs' }) {
  const m = useMotion(); const [a, setA] = useState<number | null>(null); const [b, setB] = useState<number | null>(null); const [save, setSave] = useState<Pending | null>(null);
  const read = () => (kind === 'surfaces' ? (m.g ? edgeAngle(m.g, true) : null) : m.alpha);
  const cur = read(), diff = a != null && b != null ? Math.abs(kind === 'surfaces' ? a - b : norm180(b - a)) : null;
  const inner = diff == null ? null : kind === 'surfaces' ? 180 - diff : diff;
  const noAlpha = kind === 'murs' && m.status === 'on' && m.alpha == null;
  return <SensorGate m={m} what={kind === 'surfaces' ? 'Pose la grande tranche du téléphone sur la première surface, enregistre, puis sur la seconde (dans le même plan vertical : rampant et mur, marche et contremarche…).' : 'Pose le téléphone à plat au sol, sa tranche contre le premier mur, enregistre ; puis contre le second mur.'}>
    {noAlpha ? <Unsupported title="Gyroscope indisponible">Ce navigateur ne fournit pas l’orientation horizontale (cap). Mesure l’angle des murs avec le Plan de mesure 2D (longueurs + diagonale) ou un rapporteur physique.</Unsupported> : <>
      <div className="card mlevel" data-testid="prot">
        <div className="grid2"><div><div className="muted small">Lecture 1</div><div className="mono mval">{a == null ? '—' : fmtDeg(a)}</div></div><div><div className="muted small">Lecture 2</div><div className="mono mval">{b == null ? '—' : fmtDeg(b)}</div></div></div>
        <div className="mbigval mono" data-testid="prot-value">{inner == null ? (cur == null ? '…' : fmtDeg(cur)) : fmtDeg(inner)}</div>
        <div className="muted small">{inner == null ? 'lecture en direct' : kind === 'surfaces' ? `angle entre les deux surfaces (son supplément : ${fmtDeg(diff as number)})` : `angle entre les deux murs (complément à 180° : ${fmtDeg(180 - inner)})`}</div>
        <div className="row" style={{ justifyContent: 'center', marginTop: 8 }}>{kind === 'surfaces' ? <PrecBadge p="capteur" tol={1} unit="deg" /> : <PrecBadge p="estime" tol={5} unit="deg" />}</div>
        {kind === 'murs' && <div className="note warn small" style={{ marginTop: 8 }}>Le cap horizontal vient du gyroscope et peut dériver (et la boussole est perturbée par le métal) : valeur <b>estimée</b>. Pour un angle de mur précis, relève les deux longueurs et la diagonale dans le Plan de mesure 2D.</div>}
      </div>
      <div className="mactions">
        <button className="btn mbtn primary" data-testid="prot-read" disabled={cur == null || (a != null && b != null)} onClick={() => (a == null ? setA(cur) : setB(cur))}><Icon n="check" />{a == null ? 'Lecture 1' : 'Lecture 2'}</button>
        <button className="btn mbtn" onClick={() => { setA(null); setB(null); }}><Icon n="undo" />Recommencer</button>
        <button className="btn mbtn" data-testid="prot-save" disabled={inner == null} onClick={() => setSave({ kind: 'angle', value: Math.round((inner as number) * 10) / 10, method: 'rapporteur', precision: kind === 'surfaces' ? 'capteur' : 'estime', tolerance: kind === 'surfaces' ? 1 : 5, label: kind === 'surfaces' ? 'Angle entre surfaces' : 'Angle entre murs' })}><Icon n="check" />Enregistrer</button>
      </div></>}
    {save && <SaveDialog pending={save} onClose={() => setSave(null)} />}
  </SensorGate>;
}
