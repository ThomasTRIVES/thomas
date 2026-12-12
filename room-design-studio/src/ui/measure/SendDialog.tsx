import { useMemo, useState } from 'react';
import type { Project, SpaceKind } from '../../model/types';
import { newProject } from '../../model/defaults';
import { freeSlot } from '../../model/house';
import { migrateProject } from '../../model/planOps';
import { PRECISION_LABEL, fmtLen, roomFromSurvey, siteKey, siteLabel, surveyFromMeasures, type Site } from '../../model/measure';
import { wallLetter } from '../../model/geometry';
import { loadProject, saveProject } from '../../store/storage';
import { useMeasures } from '../../store/measures';
import { Icon, Modal, Seg } from '../common';
import { Sketch } from './Sketch';
import { useProjects } from './shared';
import type { OpenFn } from './RoomTools';

/** « Envoyer vers mon projet » : le relevé devient une pièce du modèle existant (même éditeur 2D, même 3D). */
export function SendDialog({ site, onClose, onOpenProject }: { site: Site; onClose: () => void; onOpenProject: OpenFn }) {
  const { measures, plans, save } = useMeasures(); const projects = useProjects();
  const k = siteKey(site), mine = measures.filter((m) => siteKey(m.site) === k), plan = plans.find((p) => siteKey(p.site) === k);
  const name = site.room.trim() || 'Pièce relevée';
  const { survey, issues } = useMemo(() => surveyFromMeasures(name, mine, plan), [name, mine, plan]);
  const [target, setTarget] = useState<'new' | 'existing'>(site.projectId ? 'existing' : 'new');
  const [pid, setPid] = useState(site.projectId ?? ''); const [pname, setPname] = useState([site.building, name].filter(Boolean).join(' – ')); const [space, setSpace] = useState<SpaceKind>('appartement');
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  const go = async () => {
    if (!survey) return; setBusy(true); setErr(null);
    try {
      const { room } = roomFromSurvey(survey); let p: Project;
      if (target === 'new') p = newProject(pname.trim() || name, space, room);
      else {
        const raw = await loadProject(pid); if (!raw) throw new Error('Projet introuvable.');
        p = migrateProject(raw); room.pos = freeSlot(p, room.level ?? 0, room.wallThickness);
        if (p.rooms.some((r) => r.name === room.name)) room.name += ' (relevé ' + new Date().toLocaleDateString('fr-FR') + ')';
        p.rooms.push(room); p.activeRoomId = room.id; p.updatedAt = Date.now();
      }
      await saveProject(p);
      // les mesures de la pièce sont désormais rattachées à ce projet
      for (const m of mine) if (m.site.projectId !== p.id) await save({ ...m, site: { ...m.site, projectId: p.id } });
      onClose(); onOpenProject(p, 'plan');
    } catch (e) { setErr((e as Error).message); setBusy(false); }
  };
  const errs = issues.filter((i) => i.level === 'err'), warns = issues.filter((i) => i.level === 'warn');
  return <Modal onClose={onClose} wide><h2>Envoyer vers mon projet</h2>
    <div className="stack" style={{ marginTop: 10 }} data-testid="send">
      <div className="muted small">{siteLabel(site)} · {mine.length} mesure(s){plan ? ' · plan 2D « ' + plan.name + ' »' : ''}</div>
      {survey ? <div className="mplan">
        <div className="card mplan-sk"><Sketch pts={survey.outline} prec={survey.wallPrecision} openings={survey.openings.map((o) => o.sheet)} testid="send-sketch" /></div>
        <div className="stack small">
          <div><b>Géométrie :</b> {survey.outline.length} murs ({survey.outline.map((p, i) => { const q = survey.outline[(i + 1) % survey.outline.length]; return `${wallLetter(i)} ${fmtLen(Math.hypot(q.x - p.x, q.z - p.z))}`; }).join(' · ')})</div>
          <div><b>Hauteur :</b> {fmtLen(survey.height ?? 0)} <span className={'badge ' + (survey.heightPrecision === 'mesure' ? 'ok' : 'est')}>{PRECISION_LABEL[survey.heightPrecision]}</span></div>
          <div><b>Ouvertures :</b> {survey.openings.length ? survey.openings.map((o) => o.label).join(', ') : 'aucune'}</div>
          <div className="muted">Dans le projet, seules les cotes relevées au mètre ou au laser sont marquées « mesurées » ; les autres restent « estimées ».</div>
        </div></div> : null}
      {errs.map((i, n) => <div key={n} className="note err small" data-testid="send-err">{i.text}</div>)}
      {warns.map((i, n) => <div key={n} className="note warn small" data-testid="send-warn">{i.text}</div>)}
      {survey && <>
        <Seg value={target} onChange={setTarget} tid="send-target" options={[{ v: 'new', label: 'Nouveau projet' }, { v: 'existing', label: 'Ajouter à un projet existant' }]} />
        {target === 'new' ? <div className="grid2"><label className="f">Nom du projet<input type="text" data-testid="send-name" value={pname} onChange={(e) => setPname(e.target.value)} /></label>
          <label className="f">Rangé dans<Seg value={space} onChange={setSpace} options={[{ v: 'appartement', label: 'Appartement' }, { v: 'maison', label: 'Future maison' }, { v: 'autre', label: 'Autre' }]} /></label></div>
          : <label className="f">Projet<select data-testid="send-project" value={pid} onChange={(e) => setPid(e.target.value)}><option value="">— choisir —</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.rooms.length} pièce{p.rooms.length > 1 ? 's' : ''})</option>)}</select></label>}
        {target === 'existing' && <div className="muted small">La pièce est <b>ajoutée</b> au projet, à côté des pièces existantes : aucune pièce existante n’est modifiée.</div>}
      </>}
      {err && <div className="note err">{err}</div>}
      <div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn" onClick={onClose}>Fermer</button>
        <button className="btn primary" data-testid="send-go" disabled={!survey || busy || (target === 'existing' && !pid)} onClick={() => void go()}><Icon n="arrow" />{busy ? 'Création…' : 'Créer la pièce et ouvrir le plan'}</button></div>
    </div></Modal>;
}
