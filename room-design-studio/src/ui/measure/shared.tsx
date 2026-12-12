import { useEffect, useMemo, useState } from 'react';
import type { Project } from '../../model/types';
import { listProjects } from '../../store/storage';
import { useMeasures } from '../../store/measures';
import {
  KIND_LABEL, KIND_UNIT, METHOD_LABEL, METHOD_PRECISION, PRECISION_HINT, PRECISION_LABEL, emptySite, fmtValue, newMeasure, parseNum,
  type MKind, type Measure, type Method, type OpeningSheet, type Precision, type Site,
} from '../../model/measure';
import { Icon, Modal } from '../common';

export function useProjects() {
  const [list, setList] = useState<Project[]>([]);
  useEffect(() => { void listProjects().then(setList); }, []);
  return list;
}
const LAST = 'rds.mesure.site';
export const lastSite = (): Site => { try { return { ...emptySite(), ...JSON.parse(localStorage.getItem(LAST) ?? '{}') }; } catch { return emptySite(); } };
export const rememberSite = (s: Site) => localStorage.setItem(LAST, JSON.stringify(s));

const PCLASS: Record<Precision, string> = { mesure: 'ok', capteur: 'man', calibre: 'man', estime: 'est', calcule: 'man' };
export const PrecBadge = ({ p, tol, unit }: { p: Precision; tol?: number; unit?: string }) =>
  <span className={'badge ' + PCLASS[p]} title={PRECISION_HINT[p]} data-testid="prec">{PRECISION_LABEL[p]}{tol != null && tol > 0 ? ` ±${tol < 10 ? tol.toFixed(1).replace('.', ',') : Math.round(tol)}${unit === 'deg' ? '°' : unit === 'cm' ? ' cm' : ''}` : ''}</span>;

/** Champ de cote en cm : accepte « 4,20 » ; vide = non mesuré (null). */
export function CmField({ label, value, onChange, testid, unit = 'cm', big, placeholder }: { label: string; value: number | null; onChange: (v: number | null) => void; testid?: string; unit?: string; big?: boolean; placeholder?: string }) {
  const [t, setT] = useState(value == null ? '' : String(value).replace('.', ','));
  useEffect(() => { const v = parseNum(t); if (v !== value) setT(value == null ? '' : String(Math.round(value * 100) / 100).replace('.', ',')); /* eslint-disable-next-line */ }, [value]);
  return <label className={'f' + (big ? ' mbig' : '')}>{label}<div className="row" style={{ gap: 4 }}>
    <input type="text" inputMode="decimal" data-testid={testid} value={t} placeholder={placeholder ?? 'non mesuré'}
      onChange={(e) => { setT(e.target.value); const v = parseNum(e.target.value); onChange(e.target.value.trim() === '' ? null : v); }} />
    {unit && <span className="muted small">{unit}</span>}</div>
    {big && unit === 'cm' && value != null && value > 0 && value < 10 && <button type="button" className="btn sm munit" data-testid={testid ? testid + '-x100' : undefined} onClick={(e) => { e.preventDefault(); onChange(Math.round(value * 10000) / 100); }}>{String(value).replace('.', ',')} cm ? C’était des mètres → {String(Math.round(value * 10000) / 100).replace('.', ',')} cm</button>}
  </label>;
}

export function SiteFields({ site, onChange, compact }: { site: Site; onChange: (s: Site) => void; compact?: boolean }) {
  const projects = useProjects(); const ms = useMeasures((s) => s.measures);
  const opts = useMemo(() => ({ b: [...new Set(ms.map((m) => m.site.building).filter(Boolean))], f: [...new Set(ms.map((m) => m.site.floor).filter(Boolean))], r: [...new Set(ms.map((m) => m.site.room).filter(Boolean))] }), [ms]);
  return <div className={compact ? 'grid2' : 'mgrid4'}>
    <label className="f">Projet<select data-testid="site-project" value={site.projectId ?? ''} onChange={(e) => onChange({ ...site, projectId: e.target.value || undefined })}>
      <option value="">— aucun —</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
    <label className="f">Bâtiment<input type="text" list="ms-b" data-testid="site-building" value={site.building} placeholder="ex. Appartement Lyon" onChange={(e) => onChange({ ...site, building: e.target.value })} /></label>
    <label className="f">Étage<input type="text" list="ms-f" data-testid="site-floor" value={site.floor} placeholder="ex. 2e" onChange={(e) => onChange({ ...site, floor: e.target.value })} /></label>
    <label className="f">Pièce<input type="text" list="ms-r" data-testid="site-room" value={site.room} placeholder="ex. Chambre" onChange={(e) => onChange({ ...site, room: e.target.value })} /></label>
    <datalist id="ms-b">{opts.b.map((x) => <option key={x} value={x} />)}</datalist><datalist id="ms-f">{opts.f.map((x) => <option key={x} value={x} />)}</datalist><datalist id="ms-r">{opts.r.map((x) => <option key={x} value={x} />)}</datalist>
  </div>;
}

export interface Pending { kind: MKind; value: number; method: Method; tolerance?: number; label?: string; note?: string; opening?: OpeningSheet; photo?: Blob; precision?: Precision }
const KINDS_FOR: Record<string, MKind[]> = { cm: ['longueur', 'largeur', 'hauteur', 'distance', 'ouverture'], deg: ['angle', 'pente', 'niveau'], m2: ['surface'], m3: ['volume'], '%': ['pente'] };
/** Fenêtre d'enregistrement dans le carnet (nouvelle mesure ou modification). */
export function SaveDialog({ pending, existing, onClose, onSaved }: { pending?: Pending; existing?: Measure; onClose: () => void; onSaved?: (m: Measure) => void }) {
  const save = useMeasures((s) => s.save);
  const base = existing ?? newMeasure({ kind: pending!.kind, value: pending!.value, method: pending!.method, tolerance: pending!.tolerance, opening: pending!.opening, site: lastSite(), ...(pending!.label ? { label: pending!.label } : {}), ...(pending!.precision ? { precision: pending!.precision } : {}) });
  const [m, setM] = useState<Measure>({ ...base, note: existing?.note ?? pending?.note ?? '' });
  const kinds = KINDS_FOR[KIND_UNIT[m.kind]] ?? [m.kind];
  const editableValue = m.method === 'metre' || m.method === 'laser' || m.method === 'estimation';
  const ok = Number.isFinite(m.value) && (m.unit !== 'cm' || m.value > 0);
  const go = async () => { rememberSite(m.site); const s = await save(m, pending?.photo); onSaved?.(s); onClose(); };
  return <Modal onClose={onClose}><h2>{existing ? 'Modifier la mesure' : 'Enregistrer dans le carnet'}</h2>
    <div className="stack" style={{ marginTop: 10 }}>
      <div className="mval" data-testid="save-value">{fmtValue(m)} <PrecBadge p={m.precision} tol={m.tolerance} unit={m.unit} /></div>
      <div className="muted small">{METHOD_LABEL[m.method]} · {PRECISION_HINT[m.precision]}</div>
      {editableValue && m.unit === 'cm' && <CmField label="Valeur" value={m.value} onChange={(v) => setM({ ...m, value: v ?? NaN })} testid="save-edit-value" />}
      <div className="grid2">
        <label className="f">Type<select data-testid="save-kind" value={m.kind} onChange={(e) => { const k = e.target.value as MKind; setM({ ...m, kind: k, label: m.label === KIND_LABEL[m.kind] ? KIND_LABEL[k] : m.label }); }}>{kinds.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}</select></label>
        <label className="f">Libellé<input type="text" data-testid="save-label" value={m.label} onChange={(e) => setM({ ...m, label: e.target.value })} /></label>
      </div>
      {(m.method === 'metre' || m.method === 'laser' || m.method === 'estimation') && <label className="f">Méthode<select data-testid="save-method" value={m.method} onChange={(e) => { const me = e.target.value as Method; setM({ ...m, method: me, precision: METHOD_PRECISION[me] }); }}>
        {(['metre', 'laser', 'estimation'] as Method[]).map((x) => <option key={x} value={x}>{METHOD_LABEL[x]}</option>)}</select></label>}
      <SiteFields site={m.site} onChange={(site) => setM({ ...m, site })} compact />
      <label className="f">Commentaire<textarea rows={2} data-testid="save-note" value={m.note} onChange={(e) => setM({ ...m, note: e.target.value })} /></label>
      <div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn" onClick={onClose}>Annuler</button><button className="btn primary" data-testid="save-ok" disabled={!ok} onClick={() => void go()}><Icon n="check" />Enregistrer</button></div>
    </div></Modal>;
}

export function ToolHead({ title, onBack, children }: { title: string; onBack: () => void; children?: React.ReactNode }) {
  return <div className="mhead"><button className="btn" data-testid="tool-back" onClick={onBack}><Icon n="back" />Outils</button><h2>{title}</h2><div style={{ flex: 1 }} />{children}</div>;
}
export const Unsupported = ({ title, children }: { title: string; children: React.ReactNode }) => <div className="note warn" data-testid="unsupported"><b>{title}</b><div style={{ marginTop: 4 }}>{children}</div></div>;
