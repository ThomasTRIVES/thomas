import { useEffect, useMemo, useState } from 'react';
import { wallLetter } from '../../model/geometry';
import { uid } from '../../model/catalog';
import {
  METHOD_LABEL, METHOD_PRECISION, OPENING_TYPES, PRECISION_LABEL, SWING_LABEL, fmtDeg, fmtLen, newMeasure, rectOutlinePts, siteKey, siteLabel, traverse,
  type Measure, type Method, type OpeningSheet, type OpeningType, type Precision, type Site, type SurveyPlan, type SurveyWall, type Swing,
} from '../../model/measure';
import { useMeasures, getMeasurePhoto } from '../../store/measures';
import { Icon, Seg, fmtDate } from '../common';
import { CmField, PrecBadge, SiteFields, lastSite, rememberSite } from './shared';
import { Sketch } from './Sketch';
import { SendDialog } from './SendDialog';

/** Contour connu pour une pièce : son plan 2D, sinon longueur × largeur du carnet. */
export function outlineFor(site: Site, ms: Measure[], plans: SurveyPlan[]) {
  const k = siteKey(site), plan = plans.find((p) => siteKey(p.site) === k);
  if (plan) { const t = traverse(plan.walls); if (!t.error) return { pts: t.pts, from: 'plan' as const, plan }; }
  const mine = ms.filter((m) => siteKey(m.site) === k), last = (kind: string) => mine.filter((m) => m.kind === kind).sort((a, b) => b.date - a.date)[0];
  const L = last('longueur'), W = last('largeur'); if (L && W) return { pts: rectOutlinePts(W.value, L.value), from: 'dims' as const, plan: undefined };
  return null;
}

// ─── Plan de mesure 2D ─────────────────────────────────────────────────────
const PRESETS: Record<string, SurveyWall[]> = {
  rect: Array.from({ length: 4 }, () => ({ len: null, angle: 90, precision: 'mesure' as Precision })),
  l: Array.from({ length: 6 }, (_, i) => ({ len: null, angle: i === 3 ? 270 : 90, precision: 'mesure' as Precision })),
};
const blankPlan = (): SurveyPlan => ({ id: uid('plan'), name: 'Nouveau plan', site: lastSite(), height: null, heightPrecision: 'mesure', walls: PRESETS.rect.map((w) => ({ ...w })), createdAt: Date.now(), updatedAt: Date.now() });

export function PlanTool({ onOpenProject }: { onOpenProject: OpenFn }) {
  const { plans, removePlan } = useMeasures(); const [edit, setEdit] = useState<SurveyPlan | null>(null);
  if (edit) return <PlanEditor key={edit.id} init={edit} onClose={() => setEdit(null)} onOpenProject={onOpenProject} />;
  return <div className="stack">
    <div className="row"><p className="muted" style={{ margin: 0, flex: 1 }}>Relève le contour mur par mur : longueur au mètre, angle intérieur. Le plan s’ouvre ensuite dans l’éditeur 2D et la 3D du projet.</p>
      <button className="btn primary mbtn" data-testid="plan-new" onClick={() => setEdit(blankPlan())}><Icon n="plus" />Nouveau plan</button></div>
    <div className="mlist">{plans.map((p) => { const t = traverse(p.walls); return <div key={p.id} className="mrow card" style={{ padding: 10 }}>
      <div style={{ width: 70 }}>{t.error ? <Icon n="x" /> : <Sketch pts={t.pts} showAngles={false} testid="plan-thumb" />}</div>
      <div className="grow"><b>{p.name}</b><div className="muted small">{siteLabel(p.site)} · {p.walls.length} murs · {fmtDate(p.updatedAt)}</div>{t.error && <div className="small" style={{ color: 'var(--err)' }}>{t.error}</div>}</div>
      <button className="btn sm" onClick={() => setEdit(p)}><Icon n="edit" />Ouvrir</button><button className="btn sm ghost danger" onClick={() => confirm('Supprimer ce plan ?') && void removePlan(p.id)}><Icon n="trash" /></button></div>; })}
      {!plans.length && <p className="muted small">Aucun plan pour l’instant.</p>}</div>
  </div>;
}

function PlanEditor({ init, onClose, onOpenProject }: { init: SurveyPlan; onClose: () => void; onOpenProject: OpenFn }) {
  const { measures, savePlan } = useMeasures(); const [p, setP] = useState<SurveyPlan>(init); const [sel, setSel] = useState<number | undefined>(); const [send, setSend] = useState(false); const [saved, setSaved] = useState(false);
  const t = useMemo(() => traverse(p.walls), [p.walls]);
  const openings = measures.filter((m) => m.kind === 'ouverture' && m.opening && siteKey(m.site) === siteKey(p.site)).map((m) => m.opening!);
  const setWall = (i: number, w: Partial<SurveyWall>) => { setSaved(false); setP({ ...p, walls: p.walls.map((x, j) => (j === i ? { ...x, ...w } : x)) }); };
  const persist = async () => { const q = { ...p, updatedAt: Date.now() }; rememberSite(q.site); await savePlan(q); setP(q); setSaved(true); return q; };
  const prec = p.walls.map((w, i) => (t.computed?.wall === i ? 'calcule' : w.precision)) as Precision[];
  return <div className="stack">
    <div className="row" style={{ flexWrap: 'wrap' }}><button className="btn" onClick={onClose}><Icon n="back" />Plans</button>
      <input type="text" data-testid="plan-name" value={p.name} onChange={(e) => { setSaved(false); setP({ ...p, name: e.target.value }); }} style={{ maxWidth: 260, fontWeight: 600 }} />
      <div style={{ flex: 1 }} /><button className="btn primary" data-testid="plan-save" onClick={() => void persist()}><Icon n="check" />{saved ? 'Enregistré' : 'Enregistrer'}</button>
      <button className="btn" data-testid="plan-send" disabled={!!t.error} onClick={() => void persist().then(() => setSend(true))}><Icon n="arrow" />Envoyer vers mon projet</button></div>
    <SiteFields site={p.site} onChange={(site) => { setSaved(false); setP({ ...p, site }); }} />
    <div className="mplan">
      <div className="card mplan-sk"><Sketch pts={t.pts} prec={prec} openings={openings} highlight={sel} />
        {t.error ? <div className="note err small" data-testid="plan-err">{t.error}</div> : <div className="small muted">
          {t.computed && <div data-testid="plan-computed">Mur {wallLetter(t.computed.wall)} calculé : <b>{fmtLen(t.computed.len)}</b>{t.computed.angle != null ? ` (angle ${fmtDeg(t.computed.angle)})` : ''}</div>}
          {t.adjusted && <div data-testid="plan-adjusted" style={{ color: 'var(--warn)' }}>Écart de fermeture de {fmtLen(t.gap)} réparti sur les murs : vérifie une mesure si c’est beaucoup.</div>}
          {!!t.assumedAngles.length && <div style={{ color: 'var(--warn)' }}>Angle supposé 90° : {t.assumedAngles.map((i) => wallLetter(i)).join(', ')}</div>}
          {!t.computed && !t.adjusted && !t.error && t.pts.length > 0 && <div style={{ color: 'var(--ok)' }} data-testid="plan-closed">Le plan se referme.</div>}</div>}</div>
      <div className="stack">
        <div className="row" style={{ flexWrap: 'wrap' }}><span className="small muted">Modèle :</span><button className="btn sm" onClick={() => setP({ ...p, walls: PRESETS.rect.map((w) => ({ ...w })) })}>Rectangle</button><button className="btn sm" onClick={() => setP({ ...p, walls: PRESETS.l.map((w) => ({ ...w })) })}>En L</button></div>
        <div className="mwalls">{p.walls.map((w, i) => <div key={i} className={'mwall' + (sel === i ? ' on' : '')} onFocus={() => setSel(i)} data-testid={'wall-' + i}>
          <b className="mono">{wallLetter(i)}</b>
          <CmField label="Longueur" value={w.len} onChange={(len) => setWall(i, { len })} testid={'wall-len-' + i} placeholder={t.computed?.wall === i ? 'calculée' : 'vide = calculée'} />
          <CmField label="Angle au début" value={w.angle} onChange={(angle) => setWall(i, { angle })} unit="°" testid={'wall-ang-' + i} placeholder="90 supposé" />
          <label className="f">Précision<select value={w.precision} onChange={(e) => setWall(i, { precision: e.target.value as Precision })}>{(['mesure', 'capteur', 'calibre', 'estime'] as Precision[]).map((x) => <option key={x} value={x}>{PRECISION_LABEL[x]}</option>)}</select></label>
          <button className="btn icon ghost" title="Supprimer ce mur" disabled={p.walls.length <= 3} onClick={() => setP({ ...p, walls: p.walls.filter((_, j) => j !== i) })}><Icon n="trash" /></button></div>)}</div>
        <button className="btn" data-testid="wall-add" onClick={() => setP({ ...p, walls: [...p.walls, { len: null, angle: 90, precision: 'mesure' }] })}><Icon n="plus" />Ajouter un mur</button>
        <div className="grid2"><CmField big label="Hauteur sous plafond" value={p.height} onChange={(height) => setP({ ...p, height })} testid="plan-h" />
          <label className="f">Précision<select value={p.heightPrecision} onChange={(e) => setP({ ...p, heightPrecision: e.target.value as Precision })}>{(['mesure', 'capteur', 'estime'] as Precision[]).map((x) => <option key={x} value={x}>{PRECISION_LABEL[x]}</option>)}</select></label></div>
        <div className="note small">Angle <b>intérieur</b>, mesuré côté pièce : 90° pour un angle droit, 270° pour un angle rentrant (pièce en L). Laisse <b>une</b> longueur vide pour qu’elle soit calculée par fermeture ; sinon l’écart de fermeture est contrôlé (au-delà de 10 cm, le plan est refusé). Ajoute portes et fenêtres avec l’outil <b>Portes et fenêtres</b> (même pièce).</div>
      </div>
    </div>
    {send && <SendDialog site={p.site} onClose={() => setSend(false)} onOpenProject={onOpenProject} />}
  </div>;
}

// ─── Portes et fenêtres ────────────────────────────────────────────────────
interface Form { id?: string; type: OpeningType; w: number | null; h: number | null; depth: number | null; sill: number | null; wall: number; offset: number | null; swing: Swing; method: Method; note: string; photo?: Blob; photoId?: string }
const blankForm = (): Form => ({ type: 'fenetre', w: null, h: null, depth: null, sill: null, wall: 0, offset: null, swing: 'gauche-poussant', method: 'metre', note: '' });
export function OpeningsTool() {
  const { measures, plans, save, remove } = useMeasures(); const [site, setSite] = useState<Site>(lastSite()); const [f, setF] = useState<Form>(blankForm()); const [msg, setMsg] = useState<string | null>(null);
  const known = outlineFor(site, measures, plans); const nWalls = known?.pts.length ?? 4;
  const mine = measures.filter((m) => m.kind === 'ouverture' && m.opening && siteKey(m.site) === siteKey(site));
  const ty = OPENING_TYPES.find((x) => x.v === f.type)!;
  const ok = !!(f.w && f.w > 0 && f.h && f.h > 0 && site.room.trim());
  const sheet = (): OpeningSheet => ({ type: f.type, w: f.w as number, h: f.h as number, wall: f.wall, swing: f.swing, ...(f.depth != null ? { depth: f.depth } : {}), ...(f.sill != null ? { sill: f.sill } : ty.door ? { sill: 0 } : {}), ...(f.offset != null ? { offset: f.offset } : {}) });
  const add = async () => {
    if (!ok) return; rememberSite(site);
    const base = f.id ? measures.find((m) => m.id === f.id) : undefined;
    const m = { ...(base ?? newMeasure({ kind: 'ouverture', value: f.w as number, method: f.method })), value: f.w as number, method: f.method, precision: METHOD_PRECISION[f.method], site, note: f.note, opening: sheet(), label: `${ty.label} ${f.w}×${f.h}` };
    await save(m, f.photo); setMsg(`${m.label} enregistrée sur le mur ${wallLetter(f.wall)}.`); setF({ ...blankForm(), type: f.type, wall: f.wall });
  };
  const edit = async (m: Measure) => { const o = m.opening!; setF({ id: m.id, type: o.type, w: o.w, h: o.h, depth: o.depth ?? null, sill: o.sill ?? null, wall: o.wall ?? 0, offset: o.offset ?? null, swing: o.swing ?? 'aucun', method: m.method, note: m.note, photoId: m.photoId }); };
  return <div className="stack">
    <SiteFields site={site} onChange={setSite} />
    {!site.room.trim() && <div className="note warn small">Indique la <b>pièce</b> : les ouvertures s’y rattachent pour être envoyées vers le projet.</div>}
    <div className="mplan">
      <div className="card mplan-sk">{known ? <Sketch pts={known.pts} openings={[...mine.filter((m) => m.id !== f.id).map((m) => m.opening!), ...(f.w && f.h ? [sheet()] : [])]} highlight={f.wall} testid="op-sketch" /> : <div className="muted small" style={{ padding: 10 }}>Pas encore de dimensions pour cette pièce. Murs nommés dans l’ordre : <b>A</b> = premier mur relevé (en rectangle : le mur de la <b>largeur</b>, en haut du plan), puis B, C, D en tournant dans le sens des aiguilles d’une montre.</div>}
        {known && <div className="muted small">Murs d’après {known.from === 'plan' ? 'le plan de mesure' : 'la longueur × largeur du carnet'}.</div>}</div>
      <div className="card stack mcalc" data-testid="op-form">
        <div className="grid2"><label className="f">Type<select data-testid="op-type" value={f.type} onChange={(e) => setF({ ...f, type: e.target.value as OpeningType })}>{OPENING_TYPES.map((x) => <option key={x.v} value={x.v}>{x.label}</option>)}</select></label>
          <label className="f">Sur le mur<select data-testid="op-wall" value={f.wall} onChange={(e) => setF({ ...f, wall: +e.target.value })}>{Array.from({ length: nWalls }, (_, i) => <option key={i} value={i}>Mur {wallLetter(i)}</option>)}</select></label></div>
        <div className="grid2"><CmField big label="Largeur" value={f.w} onChange={(w) => setF({ ...f, w })} testid="op-w" /><CmField big label="Hauteur" value={f.h} onChange={(h) => setF({ ...f, h })} testid="op-h" /></div>
        <div className="grid3"><CmField label={ty.door ? 'Hauteur d’appui (seuil)' : 'Hauteur d’appui'} value={f.sill} onChange={(sill) => setF({ ...f, sill })} testid="op-sill" placeholder={ty.door ? '0' : 'non mesurée'} />
          <CmField label="Profondeur du tableau" value={f.depth} onChange={(depth) => setF({ ...f, depth })} testid="op-depth" />
          <CmField label="Depuis le bord gauche du mur" value={f.offset} onChange={(offset) => setF({ ...f, offset })} testid="op-offset" placeholder="inconnue = centrée" /></div>
        <div className="grid2"><label className="f">Sens d’ouverture<select value={f.swing} onChange={(e) => setF({ ...f, swing: e.target.value as Swing })}>{Object.entries(SWING_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <label className="f">Mesuré avec<select data-testid="op-method" value={f.method} onChange={(e) => setF({ ...f, method: e.target.value as Method })}>{(['metre', 'laser', 'estimation'] as Method[]).map((x) => <option key={x} value={x}>{METHOD_LABEL[x]}</option>)}</select></label></div>
        <label className="f">Commentaire<textarea rows={2} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="ex. allège en pierre, volet roulant, poignée à droite" /></label>
        <div className="row"><label className="btn"><Icon n="camera" />{f.photo || f.photoId ? 'Photo jointe ✓' : 'Ajouter une photo'}<input hidden type="file" accept="image/*" capture="environment" onChange={(e) => { const x = e.target.files?.[0]; if (x) setF({ ...f, photo: x }); e.target.value = ''; }} /></label>
          <div style={{ flex: 1 }} />{f.id && <button className="btn" onClick={() => setF(blankForm())}>Annuler</button>}
          <button className="btn primary mbtn" data-testid="op-save" disabled={!ok} onClick={() => void add()}><Icon n="check" />{f.id ? 'Mettre à jour' : 'Ajouter l’ouverture'}</button></div>
        <div className="muted small">La position se mesure <b>depuis le coin gauche du mur vu de l’intérieur</b> jusqu’au bord du dormant. Sans position, l’ouverture sera centrée et marquée « estimée » dans le projet.</div>
      </div>
    </div>
    {msg && <div className="note" data-testid="op-msg">{msg}</div>}
    <h3 className="msec">Ouvertures de {site.room || 'cette pièce'} ({mine.length})</h3>
    <div className="mlist" data-testid="op-list">{mine.map((m) => { const o = m.opening!; return <div key={m.id} className="mrow card" style={{ padding: 10 }}>
      <Thumb id={m.photoId} /><div className="grow"><b>{m.label}</b> <PrecBadge p={m.precision} /><div className="muted small">Mur {wallLetter(o.wall ?? 0)}{o.offset != null ? ` à ${fmtLen(o.offset)}` : ' (position non relevée)'}{o.sill != null ? ` · appui ${fmtLen(o.sill)}` : ''}{o.depth != null ? ` · tableau ${fmtLen(o.depth)}` : ''} · {SWING_LABEL[o.swing ?? 'aucun']}</div>{m.note && <div className="small">{m.note}</div>}</div>
      <button className="btn sm" onClick={() => void edit(m)}><Icon n="edit" /></button><button className="btn sm ghost danger" onClick={() => confirm('Supprimer cette ouverture ?') && void remove(m.id)}><Icon n="trash" /></button></div>; })}</div>
  </div>;
}

export function Thumb({ id }: { id?: string }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => { let u: string | null = null; if (id) void getMeasurePhoto(id).then((b) => { if (b) { u = URL.createObjectURL(b); setUrl(u); } }); return () => { if (u) URL.revokeObjectURL(u); }; }, [id]);
  return id ? <a className="mthumb" href={url ?? undefined} target="_blank" rel="noopener">{url && <img src={url} alt="" />}</a> : null;
}
export type OpenFn = (p: import('../../model/types').Project, start?: 'plan') => void;
