import { useEffect, useMemo, useState } from 'react';
import { ambiancePlan, seenOf, type Inspo } from '../../model/inspiration';
import { uid } from '../../model/catalog';
import type { Project } from '../../model/types';
import { itemFromLibrary } from '../../store/actions';
import { getInspoImg } from '../../store/inspirations';
import { useLibrary } from '../../store/library';
import { listProjects, putBlob, saveProject } from '../../store/storage';
import { Icon, Modal } from '../common';

/**
 * « Reproduire cette ambiance » : l'image reste une RÉFÉRENCE. On applique à une pièce existante
 * (ses vraies cotes) la palette mesurée, le sol si l'image le montre, et des objets de la bibliothèque
 * posés seulement s'ils tiennent. Le résultat est une COPIE du projet, entièrement éditable en 2D/3D.
 */
export function AmbianceDialog({ inspo, onClose, onOpenProject }: { inspo: Inspo; onClose: () => void; onOpenProject: (p: Project) => void }) {
  const { objects, meta } = useLibrary();
  const [projects, setProjects] = useState<Project[] | null>(null); const [pid, setPid] = useState(''); const [rid, setRid] = useState('');
  const [colors, setColors] = useState(true); const [floor, setFloor] = useState(true); const [skip, setSkip] = useState<string[]>([]); const [busy, setBusy] = useState(false);
  useEffect(() => { void listProjects().then((l) => { setProjects(l); if (l[0]) { setPid(l[0].id); setRid(l[0].activeRoomId); } }); }, []);
  const p = projects?.find((x) => x.id === pid); const room = p?.rooms.find((r) => r.id === rid) ?? p?.rooms[0];
  const plan = useMemo(() => (room ? ambiancePlan(inspo, room, objects, meta, (o, r) => itemFromLibrary(o, meta, r), { colors, floor, skip }) : null), [inspo, room, objects, meta, colors, floor, skip]);
  const all = useMemo(() => (room ? ambiancePlan(inspo, room, objects, meta, (o, r) => itemFromLibrary(o, meta, r), { colors: false, floor: false }) : null), [inspo, room, objects, meta]);
  const nSeen = seenOf(inspo).length;
  const create = async () => {
    if (!p || !room || !plan) return; setBusy(true);
    const copy: Project = JSON.parse(JSON.stringify(p)); copy.id = uid('prj'); copy.name = `${p.name} — ambiance « ${inspo.name} »`.slice(0, 120);
    copy.createdAt = copy.updatedAt = Date.now(); copy.versions = []; copy.activeRoomId = room.id; copy.thumb = undefined;
    copy.rooms = copy.rooms.map((r) => (r.id === room.id ? plan.room : r));
    const b = await getInspoImg(inspo.id); // l'inspiration reste jointe comme photo de référence
    if (b) { const ph = uid('ph'); await putBlob(ph, b); copy.photos = [...copy.photos, { id: ph, name: `Inspiration — ${inspo.name}${inspo.sourceUrl ? ` (${inspo.sourceUrl})` : ''}`, kind: 'image', angle: 'Inspiration', addedAt: Date.now() }]; }
    copy.notes = `${copy.notes ? copy.notes + '\n' : ''}Ambiance inspirée de « ${inspo.name} »${inspo.sourceUrl ? ` — ${inspo.sourceUrl}` : ''}. Référence visuelle : ce n’est pas une reconstruction exacte de la photo.`;
    await saveProject(copy); setBusy(false); onOpenProject(copy);
  };
  const ok = plan?.lines.filter((l) => l.ok) ?? [];
  return <Modal onClose={onClose} wide><div data-testid="ambiance">
    <h2>Reproduire cette ambiance</h2>
    <p className="muted small">L’image sert de <b>référence visuelle</b> : on ne reconstruit pas exactement la pièce de la photo. On applique sa palette, son sol (si l’analyse l’a vu) et des objets à <b>une pièce existante, à ses vraies cotes</b>, dans une <b>copie</b> du projet. Ta pièce d’origine n’est pas modifiée.</p>
    {projects && !projects.length && <div className="note warn">Aucun projet : crée d’abord ton espace (accueil → « Créer mon espace ») avec ses cotes.</div>}
    {!!projects?.length && <div className="grid2">
      <label className="f">Projet<select value={pid} data-testid="amb-project" onChange={(e) => { setPid(e.target.value); setRid(projects.find((x) => x.id === e.target.value)?.activeRoomId ?? ''); }}>{projects.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
      <label className="f">Pièce<select value={room?.id ?? ''} data-testid="amb-room" onChange={(e) => setRid(e.target.value)}>{p?.rooms.map((r) => <option key={r.id} value={r.id}>{r.name} — {Math.round(r.width)} × {Math.round(r.length)} cm, h {r.height} cm{r.measured.width && r.measured.length ? '' : ' (cotes estimées)'}</option>)}</select></label>
    </div>}
    {plan && room && <>
      <h4>1. Couleurs <span className="badge ok">mesurées sur l’image</span></h4>
      <label className="row small" style={{ gap: 6 }}><input type="checkbox" checked={colors} data-testid="amb-colors" onChange={(e) => setColors(e.target.checked)} />Appliquer aux murs</label>
      {plan.wall ? <div className="row small" style={{ gap: 8 }}><i className="swatch" style={{ background: plan.wall.hex }} />Murs : <b>{plan.wall.name}</b> <span className="muted">({plan.wall.why})</span></div> : colors && <div className="muted small">Pas de teinte claire assez présente dans l’image pour les murs : couleurs actuelles conservées.</div>}
      {plan.accent && <div className="row small" style={{ gap: 8 }}><i className="swatch" style={{ background: plan.accent.hex }} />Couleur d’accent suggérée : <b>{plan.accent.name}</b> <span className="muted">(pour textiles et objets)</span></div>}
      <h4>2. Sol</h4>
      {inspo.analysis?.floor ? <><label className="row small" style={{ gap: 6 }}><input type="checkbox" checked={floor} onChange={(e) => setFloor(e.target.checked)} />Appliquer</label>
        {plan.floor ? <div className="small">Sol : <b>{plan.floor.mat.label}</b> <span className="muted">({plan.floor.why})</span></div> : floor && <div className="muted small">« {inspo.analysis.floor.label} » : aucun matériau de sol correspondant, sol actuel conservé.</div>}</>
        : <div className="muted small">Sol non identifié (analyse IA non faite) : sol actuel conservé.</div>}
      <h4>3. Meubles et objets</h4>
      {!nSeen && <div className="note warn small" data-testid="amb-noitems">Aucun élément repéré sur cette image : lance l’analyse IA ou ajoute à la main les éléments que tu vois (fiche de l’inspiration → « Éléments repérés »). Seules les couleurs seront appliquées.</div>}
      <div className="stack" style={{ gap: 4 }} data-testid="amb-lines">{all?.lines.map((l0, n) => { const key = l0.match.seen.sub ?? l0.match.seen.label; const l = plan.lines.find((x) => (x.match.seen.sub ?? x.match.seen.label) === key); const off = skip.includes(key);
        return <label key={n} className={'ambl' + (l?.ok ? ' ok' : off ? '' : ' ko')} data-testid="amb-line"><input type="checkbox" checked={!off} disabled={!l0.match.sub} onChange={(e) => setSkip(e.target.checked ? skip.filter((x) => x !== key) : [...skip, key])} />
          <span><b>{l0.match.seen.label}</b>{l0.obj && <span className="muted"> → {l0.obj.name}</span>}<br /><span className="small">{off ? 'Non posé (décoché).' : l ? (l.ok ? '✓ ' : '✗ ') + l.why : ''}</span></span></label>; })}</div>
      <div className="row" style={{ justifyContent: 'space-between', marginTop: 14, flexWrap: 'wrap', gap: 8 }}>
        <span className="small muted" data-testid="amb-summary">{ok.length} objet{ok.length > 1 ? 's' : ''} posé{ok.length > 1 ? 's' : ''} dans « {room.name} » ({Math.round(room.width)} × {Math.round(room.length)} cm){plan.lines.length - ok.length ? ` · ${plan.lines.length - ok.length} écarté(s)` : ''}</span>
        <div className="row" style={{ gap: 6 }}><button className="btn" onClick={onClose}>Annuler</button><button className="btn primary" data-testid="amb-create" disabled={busy || (!ok.length && !plan.wall && !plan.floor)} onClick={() => void create()}><Icon n="cube" />{busy ? 'Création…' : 'Créer la copie 3D et l’ouvrir'}</button></div>
      </div>
    </>}
  </div></Modal>;
}
