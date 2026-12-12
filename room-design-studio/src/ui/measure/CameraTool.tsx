import { useEffect, useMemo, useRef, useState } from 'react';
import {
  REFERENCES, angle3, calibrateRect, calibrateSegment, fmtDeg, fmtLen, photoDistance, photoTolerance, type PhotoCal,
} from '../../model/measure';
import { Icon, Seg } from '../common';
import { CmField, PrecBadge, SaveDialog, Unsupported, type Pending } from './shared';

type P2 = [number, number];
interface Shot { blob: Blob; url: string; w: number; h: number }

/** Réduit la photo (2000 px max) : plus léger à stocker, assez précis pour pointer. */
async function toShot(file: Blob): Promise<Shot> {
  const bmp = await createImageBitmap(file); const k = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height); bmp.close?.();
  const blob: Blob = await new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('photo illisible'))), 'image/jpeg', 0.88));
  return { blob, url: URL.createObjectURL(blob), w: c.width, h: c.height };
}

/** Viseur caméra (getUserMedia) avec repli sur le sélecteur de photo du téléphone. */
function Capture({ onShot }: { onShot: (s: Shot) => void }) {
  const video = useRef<HTMLVideoElement>(null); const [err, setErr] = useState<string | null>(null); const [live, setLive] = useState(false); const stream = useRef<MediaStream | null>(null);
  const stop = () => { stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null; setLive(false); };
  useEffect(() => stop, []);
  const open = async () => {
    setErr(null);
    if (!navigator.mediaDevices?.getUserMedia) { setErr('Ce navigateur ne donne pas accès à la caméra en direct : utilise « Prendre / choisir une photo ».'); return; }
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1440 } }, audio: false });
      stream.current = s; setLive(true); requestAnimationFrame(() => { if (video.current) { video.current.srcObject = s; void video.current.play().catch(() => {}); } });
    } catch (e) { setErr((e as Error).name === 'NotAllowedError' ? 'Accès à la caméra refusé. Autorise-le dans les réglages du navigateur, ou utilise « Prendre / choisir une photo ».' : 'Caméra indisponible : ' + (e as Error).message); }
  };
  const snap = async () => {
    const v = video.current; if (!v || !v.videoWidth) return; const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight;
    c.getContext('2d')!.drawImage(v, 0, 0); const b: Blob | null = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.92)); stop(); if (b) onShot(await toShot(b));
  };
  return <div className="stack">
    {live ? <div className="viewfinder"><video ref={video} playsInline muted /><div className="cross" /><div className="vf-hint">Cadre l’objet de référence et ce que tu veux mesurer, <b>bien de face</b>.</div></div>
      : <div className="card mgate"><Icon n="camera" /><p>Prends une photo où l’on voit <b>un objet de taille connue</b> (feuille A4, carte bancaire, porte déjà mesurée) <b>posé dans le même plan</b> que ce que tu veux mesurer.</p></div>}
    <div className="mactions">
      {live ? <><button className="btn primary mbtn" data-testid="cam-snap" onClick={() => void snap()}><Icon n="camera" />Prendre la photo</button><button className="btn mbtn" onClick={stop}>Fermer la caméra</button></>
        : <button className="btn primary mbtn" data-testid="cam-open" onClick={() => void open()}><Icon n="camera" />Ouvrir la caméra</button>}
      <label className="btn mbtn"><Icon n="upload" />Prendre / choisir une photo<input hidden type="file" accept="image/*" capture="environment" data-testid="cam-file" onChange={(e) => { const f = e.target.files?.[0]; if (f) void toShot(f).then(onShot).catch((x) => setErr(String(x))); e.target.value = ''; }} /></label>
    </div>
    {err && <div className="note warn" data-testid="cam-err">{err}</div>}
  </div>;
}

/** Photo + points déplaçables, avec loupe pendant le déplacement. */
export function PointCanvas({ shot, points, onChange, max, children }: { shot: Shot; points: P2[]; onChange: (p: P2[]) => void; max: number; children?: (k: number) => React.ReactNode }) {
  const svg = useRef<SVGSVGElement>(null); const drag = useRef<number | null>(null); const [loupe, setLoupe] = useState<{ x: number; y: number; p: P2 } | null>(null);
  const toImg = (e: React.PointerEvent): P2 => { const m = svg.current!.getScreenCTM()!.inverse(), pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(m); return [Math.max(0, Math.min(shot.w, pt.x)), Math.max(0, Math.min(shot.h, pt.y))]; };
  const scale = () => { const r = svg.current!.getBoundingClientRect(); return r.width / shot.w; };
  const showLoupe = (e: React.PointerEvent, p: P2) => { const r = svg.current!.getBoundingClientRect(); setLoupe({ x: e.clientX - r.left, y: e.clientY - r.top, p }); };
  const down = (e: React.PointerEvent) => {
    const q = toImg(e), k = scale(); let best = -1, bd = 30 / k;
    points.forEach((p, i) => { const d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d < bd) { bd = d; best = i; } });
    (e.target as Element).setPointerCapture?.(e.pointerId);
    if (best >= 0) drag.current = best; else if (points.length < max) { drag.current = points.length; onChange([...points, q]); } else return;
    showLoupe(e, best >= 0 ? points[best] : q);
  };
  const move = (e: React.PointerEvent) => { if (drag.current == null) return; const q = toImg(e), n = [...points]; n[drag.current] = q; onChange(n); showLoupe(e, q); };
  const up = () => { drag.current = null; setLoupe(null); };
  const k = svg.current ? scale() : 1, R = 9 / k, Z = 3, L = 120;
  return <div className="pcanvas">
    <svg ref={svg} viewBox={`0 0 ${shot.w} ${shot.h}`} data-testid="pcanvas" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} style={{ touchAction: 'none' }}>
      <image href={shot.url} x={0} y={0} width={shot.w} height={shot.h} />
      {children?.(k)}
      {points.map((p, i) => <g key={i}><circle cx={p[0]} cy={p[1]} r={R * 1.8} className="pt-halo" /><circle cx={p[0]} cy={p[1]} r={R * 0.45} className="pt" /></g>)}
    </svg>
    {loupe && <div className="loupe" style={{ left: loupe.x - L / 2, top: loupe.y - L - 40, width: L, height: L, backgroundImage: `url(${shot.url})`,
      backgroundSize: `${shot.w * k * Z}px ${shot.h * k * Z}px`, backgroundPosition: `${L / 2 - loupe.p[0] * k * Z}px ${L / 2 - loupe.p[1] * k * Z}px` }}><div className="cross" /></div>}
  </div>;
}

type Ref = { mode: 'rect'; id: string; w: number | null; h: number | null } | { mode: 'segment'; cm: number | null };
export function PhotoMeasure({ onBack }: { onBack?: () => void }) {
  const [shot, setShot] = useState<Shot | null>(null); const [step, setStep] = useState<'calib' | 'measure'>('calib');
  const [ref, setRef] = useState<Ref>({ mode: 'rect', id: 'a4', w: 21, h: 29.7 }); const [rp, setRp] = useState<P2[]>([]); const [cal, setCal] = useState<PhotoCal | null>(null); const [err, setErr] = useState<string | null>(null);
  const [mp, setMp] = useState<P2[]>([]); const [save, setSave] = useState<Pending | null>(null);
  useEffect(() => () => { if (shot) URL.revokeObjectURL(shot.url); }, [shot]);
  const need = ref.mode === 'rect' ? 4 : 2;
  const validate = () => {
    const c = ref.mode === 'rect' ? calibrateRect(rp, ref.w ?? 0, ref.h ?? 0) : calibrateSegment(rp[0], rp[1], ref.cm ?? 0);
    if (typeof c === 'string') { setErr(c); return; } setErr(null); setCal(c); setStep('measure');
  };
  const segs = useMemo(() => { if (!cal) return []; const out: { a: P2; b: P2; d: number; tol: number }[] = []; for (let i = 1; i < mp.length; i += 2) out.push({ a: mp[i - 1], b: mp[i], d: photoDistance(cal, mp[i - 1], mp[i]), tol: Math.max(0.1, photoTolerance(cal, mp[i - 1], mp[i])) }); return out; }, [cal, mp]);
  const method = cal?.kind === 'rect' ? 'photo-rect' : 'photo-segment';
  if (!shot) return <Capture onShot={(s) => { setShot(s); setStep('calib'); setRp([]); setMp([]); setCal(null); }} />;
  return <div className="stack">
    <div className="mactions">
      <button className="btn" onClick={() => { setShot(null); setCal(null); }}><Icon n="camera" />Autre photo</button>
      {step === 'measure' && <button className="btn" onClick={() => { setStep('calib'); setCal(null); }}><Icon n="ruler" />Refaire l’étalonnage</button>}
      {onBack && <button className="btn ghost" onClick={onBack}>Retour</button>}
    </div>
    {step === 'calib' ? <>
      <div className="card" style={{ padding: 12 }}><b>1. Étalonnage</b> — {ref.mode === 'rect' ? 'touche les 4 coins de l’objet de référence (l’ordre n’a pas d’importance), puis ajuste-les avec la loupe.' : 'touche les 2 extrémités d’une longueur connue.'}
        <div className="row" style={{ flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
          <Seg value={ref.mode} tid="cal-mode" onChange={(m) => { setRp([]); setRef(m === 'rect' ? { mode: 'rect', id: 'a4', w: 21, h: 29.7 } : { mode: 'segment', cm: null }); }} options={[{ v: 'rect', label: 'Rectangle de référence (recommandé)' }, { v: 'segment', label: 'Une cote connue' }]} />
          {ref.mode === 'rect' && <select data-testid="cal-ref" value={ref.id} style={{ width: 'auto' }} onChange={(e) => { const r = REFERENCES.find((x) => x.id === e.target.value)!; setRef({ mode: 'rect', id: r.id, w: r.w || null, h: r.h || null }); }}>{REFERENCES.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}</select>}
        </div>
        {ref.mode === 'rect' && ref.id === 'custom' && <div className="grid2" style={{ marginTop: 8 }}><CmField label="Largeur réelle" value={ref.w} onChange={(w) => setRef({ ...ref, w })} testid="cal-w" /><CmField label="Hauteur réelle" value={ref.h} onChange={(h) => setRef({ ...ref, h })} testid="cal-h" /></div>}
        {ref.mode === 'segment' && <div style={{ marginTop: 8, maxWidth: 220 }}><CmField label="Longueur réelle (mesurée au mètre)" value={ref.cm} onChange={(cm) => setRef({ ...ref, cm })} testid="cal-cm" /></div>}
        <div className={'note small ' + (ref.mode === 'rect' ? '' : 'warn')} style={{ marginTop: 8 }}>{ref.mode === 'rect'
          ? <>Le rectangle corrige la perspective : les mesures sont justes <b>pour des points situés dans le même plan que l’objet</b> (le même mur, le même sol). Hors de ce plan, le résultat est faux.</>
          : <>Une seule cote ne corrige pas la perspective : valable seulement pour des longueurs <b>parallèles à la référence, à la même distance</b>, photo prise bien de face. Résultat marqué « estimé ».</>}</div>
      </div>
      <PointCanvas shot={shot} points={rp} onChange={setRp} max={need}>{(k) => rp.length >= 2 && <polygon points={rp.map((p) => p.join(',')).join(' ')} className={rp.length === 4 ? 'refpoly' : 'refline'} strokeWidth={2 / k} />}</PointCanvas>
      {err && <div className="note err" data-testid="cal-err">{err}</div>}
      <div className="mactions"><button className="btn mbtn" onClick={() => setRp(rp.slice(0, -1))} disabled={!rp.length}><Icon n="undo" />Annuler le point</button>
        <button className="btn primary mbtn" data-testid="cal-ok" disabled={rp.length !== need} onClick={validate}><Icon n="check" />Valider l’étalonnage ({rp.length}/{need})</button></div>
    </> : <>
      <div className="card" style={{ padding: 12 }}><b>2. Mesure</b> — touche deux points pour chaque longueur à mesurer (plusieurs à la suite). La tolérance tient compte de la taille de la référence et de la précision du pointage (±3 px). Plus la référence est <b>grande et proche</b> de ce que tu mesures (porte déjà mesurée, feuille A3), plus le résultat est fiable.</div>
      <PointCanvas shot={shot} points={mp} onChange={setMp} max={40}>{(k) => <>
        {cal?.kind === 'rect' && <polygon points={cal.quad.map((p) => p.join(',')).join(' ')} className="refpoly" strokeWidth={2 / k} />}
        {cal?.kind === 'segment' && <line x1={cal.a[0]} y1={cal.a[1]} x2={cal.b[0]} y2={cal.b[1]} className="refline" strokeWidth={2 / k} />}
        {segs.map((s, i) => <g key={i}><line x1={s.a[0]} y1={s.a[1]} x2={s.b[0]} y2={s.b[1]} className="mline" strokeWidth={3 / k} />
          <text x={(s.a[0] + s.b[0]) / 2} y={(s.a[1] + s.b[1]) / 2 - 10 / k} fontSize={16 / k} className="mlabel" textAnchor="middle">{fmtLen(s.d)}</text></g>)}
      </>}</PointCanvas>
      <div className="mlist" data-testid="photo-segs">{segs.map((s, i) => <div key={i} className="mrow"><b className="mono">{fmtLen(s.d)}</b><PrecBadge p={cal?.kind === 'rect' ? 'calibre' : 'estime'} tol={s.tol} unit="cm" />
        {s.tol > s.d * 0.1 && <span className="badge err">peu fiable</span>}<div style={{ flex: 1 }} />
        <button className="btn sm" data-testid={'photo-save-' + i} onClick={() => setSave({ kind: 'distance', value: Math.round(s.d * 10) / 10, method, tolerance: Math.round(s.tol * 10) / 10, photo: shot.blob, note: cal?.kind === 'rect' ? `étalonné sur ${REFERENCES.find((r) => r.id === (ref as any).id)?.label ?? 'un rectangle'}` : `étalonné sur une cote de ${fmtLen((ref as any).cm)}` })}><Icon n="check" />Enregistrer</button>
        <button className="btn sm ghost" onClick={() => setMp(mp.filter((_, j) => j !== 2 * i && j !== 2 * i + 1))}><Icon n="trash" /></button></div>)}
        {!segs.length && <p className="muted small">Aucune mesure : touche deux points sur la photo.</p>}</div>
      <div className="mactions"><button className="btn mbtn" onClick={() => setMp(mp.slice(0, -1))} disabled={!mp.length}><Icon n="undo" />Annuler le point</button><button className="btn mbtn" onClick={() => setMp([])} disabled={!mp.length}>Tout effacer</button></div>
    </>}
    {save && <SaveDialog pending={save} onClose={() => setSave(null)} />}
  </div>;
}

/** Rapporteur sur photo : 3 points (le sommet au milieu). Valable seulement pour une photo prise bien de face. */
export function PhotoAngle() {
  const [shot, setShot] = useState<Shot | null>(null); const [p, setP] = useState<P2[]>([]); const [save, setSave] = useState<Pending | null>(null);
  if (!shot) return <Capture onShot={(s) => { setShot(s); setP([]); }} />;
  const a = p.length === 3 ? angle3(p[0], p[1], p[2]) : null;
  return <div className="stack">
    <div className="note warn small">Touche 3 points : une extrémité, <b>le sommet</b>, l’autre extrémité. Une photo déforme les angles dès qu’elle est prise de biais : valeur <b>estimée</b>, à prendre bien en face (ou de dessus pour un sol).</div>
    <PointCanvas shot={shot} points={p} onChange={setP} max={3}>{(k) => p.length >= 2 && <polyline points={p.map((q) => q.join(',')).join(' ')} className="mline" strokeWidth={3 / k} fill="none" />}</PointCanvas>
    <div className="mbigval mono" data-testid="photo-angle">{a == null ? '—' : fmtDeg(a)}</div>
    <div className="mactions"><button className="btn mbtn" onClick={() => setShot(null)}><Icon n="camera" />Autre photo</button><button className="btn mbtn" onClick={() => setP([])}><Icon n="undo" />Recommencer</button>
      <button className="btn primary mbtn" disabled={a == null} onClick={() => a != null && setSave({ kind: 'angle', value: Math.round(a * 10) / 10, method: 'rapporteur', precision: 'estime', label: 'Angle (photo)', photo: shot.blob })}><Icon n="check" />Enregistrer</button></div>
    {save && <SaveDialog pending={save} onClose={() => setSave(null)} />}
  </div>;
}

function ArMeasure({ onExit }: { onExit: () => void }) {
  const overlay = useRef<HTMLDivElement>(null); const sess = useRef<import('./ar').ArSession | null>(null);
  const [state, setState] = useState({ tracking: false, live: null as number | null, segs: [] as number[], pending: false });
  const [chain, setChain] = useState(false); const [err, setErr] = useState<string | null>(null); const [running, setRunning] = useState(false); const [save, setSave] = useState<Pending | null>(null);
  const begin = async () => {
    setErr(null);
    try {
      const { startAR } = await import('./ar');
      sess.current = await startAR(overlay.current!, {
        onTrack: (tracking, live) => setState((s) => (s.tracking === tracking && Math.round(s.live ?? -1) === Math.round(live ?? -1) ? s : { ...s, tracking, live })),
        onPoints: (segs, pending) => setState((s) => ({ ...s, segs, pending })), onEnd: () => { setRunning(false); sess.current = null; },
      });
      sess.current.setChain(chain); setRunning(true);
    } catch (e) { setErr('La session de réalité augmentée n’a pas pu démarrer : ' + (e as Error).message); }
  };
  useEffect(() => () => sess.current?.end(), []);
  const tol = (d: number) => Math.max(1, d * 0.02);
  return <div className="stack">
    <div ref={overlay} className={running ? 'ar-overlay on' : 'ar-overlay'}>
      {running && <>
        <div className="ar-top"><span className="badge man">{state.tracking ? 'Surface détectée' : 'Balaye lentement le sol ou le mur…'}</span>{state.live != null && <b className="mono ar-live">{fmtLen(state.live)}</b>}</div>
        <div className="ar-segs">{state.segs.map((d, i) => <div key={i} className="mono">{i + 1}. {fmtLen(d)} <small>±{Math.round(tol(d))} cm</small></div>)}</div>
        <div className="ar-bar">
          <button className="btn mbtn" onClick={() => sess.current?.undo()}><Icon n="undo" /></button>
          <button className="btn primary ar-place" disabled={!state.tracking} onClick={() => sess.current?.place()}>{state.pending ? 'Point suivant' : 'Premier point'}</button>
          <button className="btn mbtn" onClick={() => sess.current?.end()}>Terminer</button>
        </div></>}
    </div>
    {!running && <>
      <div className="card" style={{ padding: 12 }}>Vise une surface (sol, mur), attends le cercle, puis pose les points. Chaque paire de points donne une longueur ; en mode « à la suite », chaque point prolonge la mesure précédente.
        <div style={{ marginTop: 8 }}><Seg value={chain ? 'c' : 'p'} onChange={(v) => setChain(v === 'c')} options={[{ v: 'p', label: 'Mesures séparées' }, { v: 'c', label: 'À la suite' }]} /></div>
        <div className="note warn small" style={{ marginTop: 8 }}>Précision variable selon la lumière, la texture des surfaces et la distance (souvent de l’ordre du centimètre sur 1 à 2 m). Valeurs marquées « capteur » : vérifie au mètre les cotes qui comptent (commande de meuble, découpe).</div></div>
      <div className="mactions"><button className="btn primary mbtn" data-testid="ar-start" onClick={() => void begin()}><Icon n="cube" />{state.segs.length ? 'Reprendre la RA' : 'Lancer la réalité augmentée'}</button><button className="btn mbtn" onClick={onExit}>Retour</button></div>
      {err && <div className="note err">{err}</div>}
      {!!state.segs.length && <div className="mlist">{state.segs.map((d, i) => <div key={i} className="mrow"><b className="mono">{fmtLen(d)}</b><PrecBadge p="capteur" tol={tol(d)} unit="cm" /><div style={{ flex: 1 }} />
        <button className="btn sm" onClick={() => setSave({ kind: 'distance', value: Math.round(d * 10) / 10, method: 'ar', tolerance: Math.round(tol(d) * 10) / 10 })}><Icon n="check" />Enregistrer</button></div>)}</div>}
    </>}
    {save && <SaveDialog pending={save} onClose={() => setSave(null)} />}
  </div>;
}

export function CameraTool() {
  const [ar, setAr] = useState<boolean | null>(null); const [mode, setMode] = useState<'choose' | 'ar' | 'photo'>('choose');
  useEffect(() => { void import('./ar').then((m) => m.arSupported()).then(setAr).catch(() => setAr(false)); }, []);
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (mode === 'photo') return <PhotoMeasure onBack={() => setMode('choose')} />;
  if (mode === 'ar') return <ArMeasure onExit={() => setMode('choose')} />;
  return <div className="stack">
    <div className="mtools two">
      <button className="mtool" data-testid="cam-ar" disabled={!ar} onClick={() => setMode('ar')}><Icon n="cube" /><b>Réalité augmentée</b>
        <span>{ar == null ? 'Vérification…' : ar ? 'Disponible sur cet appareil : vise et pose des points dans l’espace.' : 'Non disponible dans ce navigateur.'}</span>
        {ar === true && <span className="badge man">Capteur</span>}</button>
      <button className="mtool" data-testid="cam-photo" onClick={() => setMode('photo')}><Icon n="camera" /><b>Photo calibrée</b><span>Fonctionne partout : une photo + un objet de taille connue (feuille A4, carte bancaire…) dans le même plan.</span><span className="badge man">Photo calibrée</span></button>
    </div>
    {ar === false && <Unsupported title="Pourquoi pas de réalité augmentée ici ?">
      {ios ? <>Safari sur iPhone ne donne pas accès à la réalité augmentée ni au LiDAR aux sites web (l’API WebXR n’y est pas proposée). L’app « Mesure » d’Apple, elle, est native : un site ne peut pas l’intégrer. Ici, utilise la <b>photo calibrée</b>, ou mesure avec l’app Mesure / un mètre et saisis la valeur dans le carnet.</>
        : <>La réalité augmentée web (WebXR) fonctionne sur Android avec Chrome et les « Services Google Play pour la RA ». Sur ordinateur et sur ce navigateur, elle n’est pas disponible : utilise la <b>photo calibrée</b>.</>}
    </Unsupported>}
    <div className="note small">Deux points sur une photo <b>ne donnent jamais</b> une distance réelle sans étalonnage : l’outil exige toujours une référence de taille connue et affiche la tolérance de chaque mesure.</div>
    <QuickInput />
  </div>;
}
/** Saisie directe d'une mesure prise au mètre / laser / app Mesure. */
function QuickInput() {
  const [v, setV] = useState<number | null>(null); const [save, setSave] = useState<Pending | null>(null); const [t, setT] = useState('');
  return <div className="card" style={{ padding: 12 }}><b>Mesuré avec un vrai mètre ?</b> <span className="muted small">Saisis la valeur, c’est la plus fiable.</span>
    <div className="row" style={{ marginTop: 8, alignItems: 'flex-end' }}><div style={{ maxWidth: 200 }}><CmField label="Distance" value={v} onChange={setV} testid="quick-v" /></div>
      <input type="text" placeholder="libellé (ex. mur fenêtre)" value={t} onChange={(e) => setT(e.target.value)} />
      <button className="btn primary" data-testid="quick-save" disabled={!(v && v > 0)} onClick={() => setSave({ kind: 'distance', value: v as number, method: 'metre', label: t.trim() || undefined })}><Icon n="check" />Enregistrer</button></div>
    {save && <SaveDialog pending={save} onClose={() => { setSave(null); setV(null); setT(''); }} />}
  </div>;
}
