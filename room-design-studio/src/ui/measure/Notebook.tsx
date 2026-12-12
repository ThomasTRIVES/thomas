import { useMemo, useState } from 'react';
import {
  KIND_LABEL, METHOD_LABEL, METHOD_PRECISION, fmtValue, measuresCSV, newMeasure, siteKey, siteLabel,
  type MKind, type Measure, type Method, type Site,
} from '../../model/measure';
import { useMeasures } from '../../store/measures';
import { Icon, Modal as Modalish, fmtDate } from '../common';
import { CmField, PrecBadge, SaveDialog, SiteFields, lastSite, rememberSite, useProjects, type Pending } from './shared';
import { Thumb, type OpenFn } from './RoomTools';
import { SendDialog } from './SendDialog';

const download = (name: string, data: string, type: string) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };

export function NotebookTool({ onOpenProject, onTool }: { onOpenProject: OpenFn; onTool: (t: string) => void }) {
  const { measures, remove } = useMeasures(); const projects = useProjects(); const pname = (id?: string) => projects.find((p) => p.id === id)?.name;
  const [f, setF] = useState({ project: '', building: '', floor: '', room: '', kind: '', q: '' });
  const [edit, setEdit] = useState<Measure | null>(null); const [add, setAdd] = useState<Pending | null>(null); const [quick, setQuick] = useState(false); const [send, setSend] = useState<Site | null>(null);
  const vals = (k: 'building' | 'floor' | 'room') => [...new Set(measures.map((m) => m.site[k]).filter(Boolean))].sort();
  const list = measures.filter((m) => (!f.project || m.site.projectId === f.project) && (!f.building || m.site.building === f.building) && (!f.floor || m.site.floor === f.floor) && (!f.room || m.site.room === f.room) && (!f.kind || m.kind === f.kind)
    && (!f.q || (m.label + ' ' + m.note).toLowerCase().includes(f.q.toLowerCase())));
  const groups = useMemo(() => { const g = new Map<string, { site: Site; items: Measure[] }>(); for (const m of list) { const k = siteKey(m.site); if (!g.has(k)) g.set(k, { site: m.site, items: [] }); g.get(k)!.items.push(m); } return [...g.values()]; }, [list]);
  const stamp = new Date().toISOString().slice(0, 10);
  return <div className="stack">
    <div className="mactions" style={{ justifyContent: 'flex-start' }}>
      <button className="btn primary mbtn" data-testid="nb-quick" onClick={() => setQuick(true)}><Icon n="ruler" />Relevé rapide d’une pièce</button>
      <button className="btn mbtn" data-testid="nb-add" onClick={() => setAdd({ kind: 'distance', value: NaN, method: 'metre' })}><Icon n="plus" />Ajouter une mesure</button>
      <button className="btn mbtn" data-testid="nb-csv" disabled={!list.length} onClick={() => download(`mesures-${stamp}.csv`, measuresCSV(list, pname), 'text/csv;charset=utf-8')}><Icon n="download" />CSV (Excel)</button>
      <button className="btn mbtn" disabled={!list.length} onClick={() => download(`mesures-${stamp}.json`, JSON.stringify({ schema: 'room-design-studio.measures', version: 1, measures: list }, null, 1), 'application/json')}><Icon n="download" />JSON</button>
    </div>
    <div className="mfilters">
      <select value={f.project} onChange={(e) => setF({ ...f, project: e.target.value })}><option value="">Tous les projets</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
      <select value={f.building} onChange={(e) => setF({ ...f, building: e.target.value })}><option value="">Tous les bâtiments</option>{vals('building').map((x) => <option key={x}>{x}</option>)}</select>
      <select value={f.floor} onChange={(e) => setF({ ...f, floor: e.target.value })}><option value="">Tous les étages</option>{vals('floor').map((x) => <option key={x}>{x}</option>)}</select>
      <select data-testid="nb-f-room" value={f.room} onChange={(e) => setF({ ...f, room: e.target.value })}><option value="">Toutes les pièces</option>{vals('room').map((x) => <option key={x}>{x}</option>)}</select>
      <select data-testid="nb-f-kind" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}><option value="">Tous les types</option>{(Object.keys(KIND_LABEL) as MKind[]).map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}</select>
      <input type="text" placeholder="Rechercher…" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} />
    </div>
    {!measures.length && <div className="card mgate"><Icon n="list" /><p>Le carnet est vide. Fais un <b>relevé rapide</b> de pièce, ou enregistre une mesure depuis n’importe quel outil.</p></div>}
    {groups.map((g) => <section key={siteKey(g.site)} className="mgroup" data-testid="nb-group">
      <div className="mgroup-h"><b>{siteLabel(g.site, pname(g.site.projectId))}</b><span className="muted small">{g.items.length} mesure(s)</span><div style={{ flex: 1 }} />
        {g.site.room && <button className="btn sm primary" data-testid="nb-send" onClick={() => setSend(g.site)}><Icon n="arrow" />Envoyer vers mon projet</button>}</div>
      {g.items.map((m) => <div key={m.id} className="mrow nb-row" data-testid="nb-row">
        <Thumb id={m.photoId} />
        <div className="grow"><div className="row" style={{ gap: 6, flexWrap: 'wrap' }}><b className="mono nb-val">{fmtValue(m)}</b><span>{m.label}</span><PrecBadge p={m.precision} tol={m.tolerance} unit={m.unit} /></div>
          <div className="muted small">{METHOD_LABEL[m.method]} · {fmtDate(m.date)}{m.note ? ' · ' + m.note : ''}</div></div>
        <button className="btn sm ghost" data-testid="nb-edit" onClick={() => setEdit(m)}><Icon n="edit" /></button>
        <button className="btn sm ghost danger" data-testid="nb-del" onClick={() => confirm('Supprimer « ' + m.label + ' » ?') && void remove(m.id)}><Icon n="trash" /></button>
      </div>)}
    </section>)}
    {edit && <SaveDialog existing={edit} onClose={() => setEdit(null)} />}
    {add && <SaveDialog pending={add} onClose={() => setAdd(null)} />}
    {quick && <QuickRoom onClose={() => setQuick(false)} onOpenings={() => { setQuick(false); onTool('openings'); }} onSend={(s) => { setQuick(false); setSend(s); }} />}
    {send && <SendDialog site={send} onClose={() => setSend(null)} onOpenProject={onOpenProject} />}
  </div>;
}

/** Relevé rapide : longueur, largeur, hauteur d'une pièce, chacune avec sa méthode. */
function QuickRoom({ onClose, onOpenings, onSend }: { onClose: () => void; onOpenings: () => void; onSend: (s: Site) => void }) {
  const save = useMeasures((s) => s.save); const [site, setSite] = useState<Site>(lastSite());
  const [v, setV] = useState({ longueur: null as number | null, largeur: null as number | null, hauteur: null as number | null });
  const [me, setMe] = useState<Record<string, Method>>({ longueur: 'metre', largeur: 'metre', hauteur: 'metre' }); const [done, setDone] = useState(false);
  const go = async () => {
    rememberSite(site); const t = Date.now();
    for (const [k, val] of Object.entries(v)) if (val && val > 0) await save(newMeasure({ kind: k as MKind, value: val, method: me[k], precision: METHOD_PRECISION[me[k]], site, date: t }));
    setDone(true);
  };
  const ok = !!site.room.trim() && Object.values(v).some((x) => x && x > 0);
  const F = (k: 'longueur' | 'largeur' | 'hauteur', label: string) => <div className="qr-row"><CmField big label={label} value={v[k]} onChange={(x) => setV({ ...v, [k]: x })} testid={'qr-' + k} />
    <select value={me[k]} onChange={(e) => setMe({ ...me, [k]: e.target.value as Method })}>{(['metre', 'laser', 'estimation'] as Method[]).map((x) => <option key={x} value={x}>{METHOD_LABEL[x]}</option>)}</select></div>;
  return <Modalish onClose={onClose}><h2>Relevé rapide d’une pièce</h2>
    {done ? <div className="stack" style={{ marginTop: 10 }} data-testid="qr-done"><div className="note">Mesures de <b>{site.room}</b> enregistrées dans le carnet.</div>
      <div className="mactions"><button className="btn mbtn" data-testid="qr-openings" onClick={onOpenings}><Icon n="door" />Ajouter portes et fenêtres</button><button className="btn primary mbtn" data-testid="qr-send" onClick={() => onSend(site)}><Icon n="arrow" />Envoyer vers mon projet</button><button className="btn mbtn" onClick={onClose}>Terminer</button></div></div>
      : <div className="stack" style={{ marginTop: 10 }}>
        <SiteFields site={site} onChange={setSite} compact />
        {F('longueur', 'Longueur')}{F('largeur', 'Largeur (mur A, en haut du plan)')}{F('hauteur', 'Hauteur sous plafond')}
        <div className="muted small">Valeurs <b>en centimètres</b> (4,20 m → 420). Laisse vide ce que tu n’as pas mesuré : rien ne sera inventé.</div>
        <div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn" onClick={onClose}>Annuler</button><button className="btn primary" data-testid="qr-save" disabled={!ok} onClick={() => void go()}><Icon n="check" />Enregistrer</button></div>
      </div>}
  </Modalish>;
}
