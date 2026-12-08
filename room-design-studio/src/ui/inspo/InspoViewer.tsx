import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { BUDGET_LABEL, CERTAINTY_LABEL, SOURCE_LABEL, STYLES, guessSub, libraryMatches, moveToBoard, pinterestSearchUrl, type Budget, type Certainty, type Inspo, type InspoAnalysis, type SeenItem, type SeenKind } from '../../model/inspiration';
import { ROOMS, allSubs, allTops, newObject, nearestColorName, type LibObject } from '../../model/library';
import { uid } from '../../model/catalog';
import type { PhotoMeta, Project } from '../../model/types';
import { getInspoImg, useInspo, putMoodImg } from '../../store/inspirations';
import { storeImage, useLibrary } from '../../store/library';
import { listProjects, putBlob, saveProject } from '../../store/storage';
import { notify } from '../../store/actions';
import { Icon, Modal } from '../common';
import { apiStatus, blobToB64 } from '../library/util';
import { ObjectSheet } from '../library/ObjectSheet';
import { ObjVisual } from '../library/Thumb';
import { forgetImg, useImg } from './shared';
import { AmbianceDialog } from './Ambiance';

const Badge = ({ s }: { s: Certainty }) => <span className={'badge ' + (s === 'reconnu' || s === 'mesure' ? 'ok' : s === 'toi' ? 'man' : 'est')} title={CERTAINTY_LABEL[s]}>{s === 'mesure' ? 'mesuré' : s === 'reconnu' ? 'reconnu' : s === 'toi' ? 'toi' : 'supposé'}</span>;
const KINDS: [SeenKind, string][] = [['meuble', 'Meuble'], ['luminaire', 'Luminaire'], ['plante', 'Plante'], ['textile', 'Textile'], ['deco', 'Décoration'], ['revetement', 'Revêtement']];
const kindOfCat = (cat: string): SeenKind => (cat === 'luminaires' ? 'luminaire' : cat === 'plantes' ? 'plante' : cat === 'deco' || cat === 'collections' ? 'deco' : cat === 'textiles' ? 'textile' : 'meuble');

async function analyzeAI(i: Inspo, subsList: string): Promise<{ ok: true; a: InspoAnalysis } | { ok: false; error: string }> {
  const b = await getInspoImg(i.id); if (!b) return { ok: false, error: 'Image introuvable.' };
  const bmp = await createImageBitmap(b); const k = Math.min(1, 1200 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k); c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height); bmp.close();
  const jpg = await new Promise<Blob>((res) => c.toBlob((x) => res(x!), 'image/jpeg', 0.85));
  const r = await fetch('api/analyze-inspiration', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ image: { media_type: 'image/jpeg', data: await blobToB64(jpg) }, subcats: subsList }) }).catch(() => null);
  const d = r ? await r.json().catch(() => null) : null; if (!d?.ok) return { ok: false, error: d?.error ?? 'Service IA injoignable.' };
  const s = d.sheet; const L = (x: { label: string; sure: 'reconnu' | 'suppose' }) => ({ label: x.label, sure: x.sure as Certainty });
  return { ok: true, a: { at: Date.now(), by: 'ia', style: L(s.style), roomType: L(s.room_type), materials: s.materials.map(L), floor: L(s.floor), walls: L(s.walls), lighting: s.lighting, layout: s.layout, remarks: s.remarks,
    items: s.items.map((x: any) => ({ label: x.label, kind: x.kind, sub: x.subcategory || undefined, color: /^#[0-9a-f]{6}$/i.test(x.color_hex) ? x.color_hex : undefined, material: x.material || undefined, sure: x.sure })) } };
}

export function InspoViewer({ id, list, onClose, onNavigate, onOpenProject, onMood }: { id: string; list: Inspo[]; onClose: () => void; onNavigate: (id: string) => void; onOpenProject: (p: Project) => void; onMood: () => void }) {
  const { inspos, boards, save, remove, saveBoard, saveMood } = useInspo(); const { objects, meta } = useLibrary();
  const i = inspos.find((x) => x.id === id); const u = useImg(id);
  const [ai, setAi] = useState<boolean | null>(null); const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  const [sheet, setSheet] = useState<LibObject | null>(null); const [proj, setProj] = useState<Project[] | null>(null); const [amb, setAmb] = useState(false);
  const [newEl, setNewEl] = useState(''); const [tag, setTag] = useState('');
  useEffect(() => { void apiStatus().then((s) => setAi(s.ai)); }, []);
  const k = list.findIndex((x) => x.id === id);
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if ((e.target as HTMLElement)?.closest?.('input,textarea,select')) return; if (e.key === 'Escape') onClose(); if (e.key === 'ArrowRight' && list[k + 1]) onNavigate(list[k + 1].id); if (e.key === 'ArrowLeft' && list[k - 1]) onNavigate(list[k - 1].id); };
    window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h);
  }, [k, list, onClose, onNavigate]);
  const matches = useMemo(() => (i ? libraryMatches(i, objects, meta) : []), [i, objects, meta]);
  const subs = allSubs(meta).filter((s) => s.kind !== 'porte' && s.kind !== 'fenetre');
  if (!i) return null;
  const S = (p: Partial<Inspo>) => { const cur = useInspo.getState().inspos.find((x) => x.id === id) ?? i; void save({ ...cur, ...p }); }; // toujours la dernière version (saisies rapides)
  const toggleBoard = (b: string) => S({ boards: i.boards?.includes(b) ? i.boards.filter((x) => x !== b) : [...(i.boards ?? []), b] });
  const runAI = async () => {
    setBusy(true); setErr(null);
    const list = subs.filter((s) => ['mobilier', 'deco', 'luminaires', 'plantes', 'textiles', 'collections', 'exterieur'].includes(s.cat)).map((s) => `${s.id}: ${s.label}`).join(' | ');
    const r = await analyzeAI(i, list); setBusy(false);
    if (!r.ok) { setErr(r.error); return; }
    const valid = new Set(subs.map((s) => s.id)); r.a.items = r.a.items.map((x) => ({ ...x, sub: x.sub && valid.has(x.sub) ? x.sub : guessSub(x.label, meta, x.kind)?.id }));
    const style = STYLES.find((s) => r.a.style?.label.toLowerCase().includes(s.toLowerCase()));
    S({ analysis: r.a, style: i.style || style || '' });
  };
  const addEl = () => { const s = subs.find((x) => x.id === newEl); if (!s) return; const el: SeenItem = { label: s.label, kind: s.kind === 'sol' || s.kind === 'mur' ? 'revetement' : kindOfCat(s.cat), sub: s.id, sure: 'toi' }; S({ manual: [...(i.manual ?? []), el] }); setNewEl(''); };
  const toLibrary = async (sub?: string) => {
    const b = await getInspoImg(i.id); const ph = b ? await storeImage(b) : undefined;
    const s = sub ?? matches.find((m) => m.sub)?.sub?.id ?? 'objets-deco';
    setSheet(newObject(meta, s, { name: '', photos: ph ? [ph] : [], url: i.sourceUrl ?? '', status: 'inspiration', origin: i.sourceUrl ? 'lien' : 'photo', notes: `Repéré sur l’inspiration « ${i.name} »${i.sourceUrl ? ` (${i.sourceUrl})` : ''}.`, color: matches.find((m) => m.sub?.id === s)?.seen.color ?? i.palette?.[0]?.hex ?? '#c9a97c' }));
  };
  const toProject = async (p: Project) => {
    const b = await getInspoImg(i.id); if (!b) return; const pid = uid('ph'); await putBlob(pid, b);
    const ph: PhotoMeta = { id: pid, name: `Inspiration — ${i.name}`, kind: 'image', angle: 'Inspiration', addedAt: Date.now() };
    await saveProject({ ...p, photos: [...p.photos, ph], updatedAt: Date.now() }); setProj(null); notify(`Ajoutée aux photos de référence de « ${p.name} ».`);
  };
  const toMood = async () => {
    const mid = uid('mb'); await saveMood({ id: mid, name: `Moodboard — ${i.name}`, w: 1600, h: 1000, bg: '#f4f1ea', createdAt: Date.now(), updatedAt: Date.now(),
      items: [{ id: uid('mi'), kind: 'inspo', ref: i.id, x: 60, y: 60, w: 620, h: Math.round(620 * ((i.imgH ?? 5) / (i.imgW ?? 4))) > 880 ? 880 : Math.round(620 * ((i.imgH ?? 5) / (i.imgW ?? 4))), z: 1 },
        ...(i.palette ?? []).slice(0, 5).map((c, n) => ({ id: uid('mi'), kind: 'color' as const, color: c.hex, label: nearestColorName(c.hex), x: 740 + n * 160, y: 60, w: 140, h: 140, z: 2 }))] });
    void putMoodImg; notify('Moodboard créé : ajoute meubles, matériaux et notes.'); onMood();
  };
  const del = async () => { if (!confirm('Supprimer cette inspiration ?')) return; const next = list[k + 1] ?? list[k - 1]; await remove(i.id); forgetImg(i.id); if (next && next.id !== i.id) onNavigate(next.id); else onClose(); };
  const a = i.analysis;

  return createPortal(<div className="pview" data-testid="insp-viewer">
    <div className="pview-img">
      {u ? <img src={u} alt={i.name} /> : null}
      <button className="btn icon pv-close" data-testid="iv-close" onClick={onClose} title="Fermer (Échap)"><Icon n="x" /></button>
      {list[k - 1] && <button className="btn icon pv-prev" data-testid="iv-prev" onClick={() => onNavigate(list[k - 1].id)}><Icon n="back" /></button>}
      {list[k + 1] && <button className="btn icon pv-next" data-testid="iv-next" onClick={() => onNavigate(list[k + 1].id)}><Icon n="arrow" /></button>}
    </div>
    <aside className="pview-side">
      <input className="pv-title" value={i.name} data-testid="iv-name" onChange={(e) => S({ name: e.target.value })} />
      <div className="muted small">{SOURCE_LABEL[i.source ?? 'fichier']}{i.author ? ` · ${i.author}` : ''} · ajoutée le {new Date(i.addedAt).toLocaleDateString('fr-FR')}{i.sourceUrl && <> · <a href={i.sourceUrl} target="_blank" rel="noreferrer noopener" data-testid="iv-source">voir l’original ↗</a></>}</div>
      <div className="row" style={{ gap: 6, flexWrap: 'wrap', margin: '10px 0' }}>
        <button className={'btn sm' + (i.favorite ? ' on' : '')} data-testid="iv-fav" onClick={() => S({ favorite: !i.favorite })}><Icon n="heart" />{i.favorite ? 'Favori' : 'Ajouter aux favoris'}</button>
        <button className="btn sm primary" data-testid="iv-ambiance" onClick={() => setAmb(true)}><Icon n="sparkle" />Reproduire cette ambiance</button>
        <button className="btn sm" data-testid="iv-tolib" onClick={() => void toLibrary()}><Icon n="sofa" />Ajouter à ma bibliothèque</button>
        <button className="btn sm" data-testid="iv-toproject" onClick={() => void listProjects().then(setProj)}><Icon n="box" />Ajouter à un projet</button>
        <button className="btn sm" data-testid="iv-tomood" onClick={() => void toMood()}><Icon n="layers" />Créer un moodboard</button>
        <button className="btn sm ghost danger" data-testid="iv-delete" onClick={() => void del()}><Icon n="trash" /></button>
      </div>

      <h4>Tableaux</h4>
      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>{boards.map((b) => <button key={b.id} className={'chip' + (i.boards?.includes(b.id) ? ' on' : '')} data-testid={'iv-board-' + b.name} onClick={() => toggleBoard(b.id)}>{b.name}</button>)}
        <button className="chip" onClick={() => { const n = prompt('Nom du nouveau tableau')?.trim(); if (n) { const b = { id: uid('bd'), name: n, order: [], createdAt: Date.now() }; void saveBoard(b).then(() => S({ boards: [...(i.boards ?? []), b.id] })); } }}><Icon n="plus" />Nouveau</button></div>
      {!!i.boards?.length && <label className="f small" style={{ marginTop: 6 }}>Déplacer de « {boards.find((b) => b.id === i.boards![0])?.name} » vers<select data-testid="iv-move" value="" onChange={(e) => e.target.value && void save(moveToBoard(i, i.boards![0], e.target.value))}><option value="">—</option>{boards.filter((b) => !i.boards!.includes(b.id)).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>}

      <h4>Notes et étiquettes</h4>
      <textarea rows={3} placeholder="Ce qui me plaît : la tête de lit, les tons sable…" value={i.note} data-testid="iv-note" onChange={(e) => S({ note: e.target.value })} />
      <div className="row" style={{ gap: 6, flexWrap: 'wrap', marginTop: 6 }}>{(i.tags ?? []).map((t) => <span key={t} className="chip on">{t} <button className="x0" onClick={() => S({ tags: i.tags!.filter((x) => x !== t) })}>×</button></span>)}
        <input className="tagin" placeholder="+ étiquette" value={tag} data-testid="iv-tag" onChange={(e) => setTag(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && tag.trim()) { S({ tags: [...new Set([...(i.tags ?? []), tag.trim()])] }); setTag(''); } }} /></div>
      <div className="grid2" style={{ marginTop: 8 }}>
        <label className="f">Pièce<select value={i.room ?? ''} data-testid="iv-room" onChange={(e) => S({ room: e.target.value })}><option value="">—</option>{ROOMS.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}</select></label>
        <label className="f">Style<select value={i.style ?? ''} data-testid="iv-style" onChange={(e) => S({ style: e.target.value })}><option value="">—</option>{STYLES.map((s) => <option key={s}>{s}</option>)}</select></label>
        <label className="f">Budget indicatif<select value={i.budget ?? ''} data-testid="iv-budget" onChange={(e) => S({ budget: e.target.value as Budget })}>{(Object.keys(BUDGET_LABEL) as Budget[]).map((b) => <option key={b} value={b}>{BUDGET_LABEL[b]}</option>)}</select></label>
        <label className="f">Surface (m², si connue)<input type="number" min={0} step={0.5} value={i.surface ?? ''} data-testid="iv-surface" onChange={(e) => S({ surface: e.target.value === '' ? undefined : +e.target.value })} /></label>
      </div>

      <h4>Analyse</h4>
      <div className="small"><b>Couleurs dominantes</b> <Badge s="mesure" /></div>
      <div className="pv-pal" data-testid="iv-palette">{(i.palette ?? []).map((c) => <div key={c.hex} title={c.hex}><i style={{ background: c.hex }} /><span>{nearestColorName(c.hex)}</span><span className="muted">{Math.round(c.share * 100)} %</span></div>)}</div>
      {ai === false && !a && <div className="note warn small" data-testid="iv-ai-off">Analyse IA non configurée sur le serveur : la palette ci-dessus est mesurée sur les pixels ; le style, les matériaux et les meubles se renseignent à la main (ci-dessous). Rien n’est deviné.</div>}
      {ai && <button className="btn sm" data-testid="iv-analyze" disabled={busy} onClick={() => void runAI()}><Icon n="sparkle" />{busy ? 'Analyse…' : a ? 'Relancer l’analyse IA' : 'Analyser avec l’IA'}</button>}
      {err && <div className="note err small">{err}</div>}
      {a && <div className="pv-ana" data-testid="iv-analysis">
        {a.roomType && <div>Pièce : <b>{a.roomType.label}</b> <Badge s={a.roomType.sure} /></div>}
        {a.style && <div>Style : <b>{a.style.label}</b> <Badge s={a.style.sure} /></div>}
        {!!a.materials.length && <div>Matériaux : {a.materials.map((m) => <span key={m.label} className="nowrap">{m.label} <Badge s={m.sure} /> </span>)}</div>}
        {a.floor && <div>Sol : {a.floor.label} <Badge s={a.floor.sure} /></div>}
        {a.walls && <div>Murs : {a.walls.label} <Badge s={a.walls.sure} /></div>}
        {a.lighting && <div>Éclairage : {a.lighting}</div>}
        {a.layout && <div>Organisation : {a.layout}</div>}
        {a.remarks && <div className="muted">Limites : {a.remarks}</div>}
      </div>}

      <h4>Éléments repérés et ma bibliothèque</h4>
      <div className="row" style={{ gap: 6 }}><select value={newEl} data-testid="iv-el-sub" onChange={(e) => setNewEl(e.target.value)} style={{ flex: 1 }}><option value="">+ Ajouter un élément que je vois…</option>
        {allTops(meta).map((t) => <optgroup key={t.id} label={t.label}>{subs.filter((s) => s.cat === t.id).map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</optgroup>)}</select>
        <button className="btn sm" data-testid="iv-el-add" disabled={!newEl} onClick={addEl}><Icon n="plus" /></button></div>
      {!matches.length && <p className="muted small">Aucun élément repéré pour l’instant{ai ? ' : lance l’analyse IA ou ajoute-les à la main' : ' : ajoute-les à la main'}.</p>}
      <div className="pv-matches" data-testid="iv-matches">{matches.map((m, n) => <div key={n} className="pv-match" data-testid="iv-match">
        <div className="row" style={{ justifyContent: 'space-between', gap: 6 }}><span><b>{m.seen.label}</b> <Badge s={m.seen.sure} />{m.sub && m.sub.label.toLowerCase() !== m.seen.label.toLowerCase() && <span className="muted small"> → {m.sub.label}</span>}</span>
          {m.seen.sure === 'toi' && <button className="btn sm ghost" onClick={() => S({ manual: (i.manual ?? []).filter((x) => x !== i.manual?.find((y) => (y.sub ?? y.label) === (m.seen.sub ?? m.seen.label))) })}><Icon n="x" /></button>}</div>
        {m.own.length ? <div className="pv-own"><span className="small muted">Dans ma bibliothèque :</span>{m.own.slice(0, 3).map((o) => <div key={o.id} className="pv-mini" title={o.name}><ObjVisual o={o} meta={meta} /><span>{o.name}</span></div>)}</div>
          : <div className="small muted">Pas encore dans ma bibliothèque{m.generic ? ' (modèle générique disponible, cotes estimées)' : ''}.</div>}
        <div className="row" style={{ gap: 4, flexWrap: 'wrap', marginTop: 4 }}>
          {m.sub && <button className="btn sm ghost" data-testid="iv-el-tolib" onClick={() => void toLibrary(m.sub!.id)}><Icon n="plus" />Ajouter à ma bibliothèque</button>}
          <a className="btn sm ghost" href={`https://www.ikea.com/fr/fr/search/?q=${encodeURIComponent(m.sub?.label ?? m.seen.label)}`} target="_blank" rel="noreferrer noopener">IKEA ↗</a>
          <a className="btn sm ghost" href={`https://www.google.com/search?tbm=shop&q=${encodeURIComponent(`${m.seen.label} ${m.seen.material ?? ''}`.trim())}`} target="_blank" rel="noreferrer noopener">Similaires sur Internet ↗</a>
          <a className="btn sm ghost" href={pinterestSearchUrl(`${m.seen.label} ${i.style ?? ''}`)} target="_blank" rel="noreferrer noopener">Pinterest ↗</a>
        </div></div>)}</div>
      <p className="muted small" style={{ marginTop: 8 }}>Les liens « ↗ » ouvrent une recherche sur le site concerné : aucun résultat n’est inventé ici.</p>
    </aside>
    {sheet && <ObjectSheet initial={sheet} isNew onClose={() => setSheet(null)} />}
    {proj && <Modal onClose={() => setProj(null)}><h2>Ajouter à un projet</h2><p className="muted small">L’image rejoint les photos de référence du projet (onglet Photos), avec le lien d’origine dans son nom.</p>
      <div className="stack" data-testid="iv-projects">{proj.length ? proj.map((p) => <button key={p.id} className="btn" style={{ justifyContent: 'flex-start' }} onClick={() => void toProject(p)}><Icon n="box" />{p.name} <span className="muted small">· {p.rooms.length} pièce{p.rooms.length > 1 ? 's' : ''}</span></button>) : <p className="muted">Aucun projet : crée d’abord un espace depuis l’accueil.</p>}</div></Modal>}
    {amb && <AmbianceDialog inspo={i} onClose={() => setAmb(false)} onOpenProject={(p) => { setAmb(false); onClose(); onOpenProject(p); }} />}
  </div>, document.body);
}
export const KIND_LABELS = KINDS;
