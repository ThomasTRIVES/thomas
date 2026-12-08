import { useCallback, useEffect, useRef, useState } from 'react';
import type { Project, SpaceKind } from '../model/types';
import { newProject, newRoom } from '../model/defaults';
import { attachProjectToHouse, levelName, totalArea } from '../model/house';
import { uid } from '../model/catalog';
import { deleteProject, deleteInspo, getInspoImg, listInspos, listProjects, saveInspo, saveProject, type Inspo } from '../store/storage';
import { Icon, Modal, Num, fmtDate, Seg } from './common';
import { parseProjectJSON } from '../three/exporters';
import { Logo } from './Logo';
import { ThemeToggle } from './ThemeToggle';
import { LibraryView } from './library/LibraryView';
import { fileToUnderlay } from '../model/underlay';

type Nav = 'home' | 'rooms' | 'apts' | 'house' | 'lib' | 'inspo' | 'saved';

function AttachModal({ src, houses, onClose, onDone }: { src: Project; houses: Project[]; onClose: () => void; onDone: () => void }) {
  const [target, setTarget] = useState<string>(houses[0]?.id ?? 'new'); const [newName, setNewName] = useState('Ma future maison'); const [level, setLevel] = useState(0); const [remove, setRemove] = useState(false);
  const go = async () => {
    let house = houses.find((h) => h.id === target);
    if (!house) { const r0 = src.rooms[0]; house = newProject(newName.trim() || 'Maison', 'maison', r0); house.rooms = []; }
    house = JSON.parse(JSON.stringify(house)) as Project; attachProjectToHouse(house, src, level);
    if (!house.rooms.some((r) => r.id === house!.activeRoomId)) house.activeRoomId = house.rooms[0].id;
    await saveProject(house); if (remove) await deleteProject(src); onDone();
  };
  return <Modal onClose={onClose}><h2>Rattacher à une maison</h2>
    <p className="muted" style={{ marginTop: 0 }}>{src.rooms.length > 1 ? `Les ${src.rooms.length} pièces` : `La pièce « ${src.rooms[0].name} »`} de « {src.name} » seront <b>copiées</b> dans la maison, avec leurs cotes, ouvertures et meubles. Tu pourras ensuite les placer les unes contre les autres dans le Plan 2D (outil « Placer »).</p>
    <div className="stack">
      <label className="f">Maison<select data-testid="attach-target" value={target} onChange={(e) => setTarget(e.target.value)}>{houses.map((h) => <option key={h.id} value={h.id}>{h.name} ({h.rooms.length} pièce{h.rooms.length > 1 ? 's' : ''})</option>)}<option value="new">＋ Nouvelle maison…</option></select></label>
      {target === 'new' && <label className="f">Nom de la maison<input type="text" data-testid="attach-new-name" value={newName} onChange={(e) => setNewName(e.target.value)} /></label>}
      <label className="f">Niveau<select value={level} onChange={(e) => setLevel(+e.target.value)}>{[-1, 0, 1, 2, 3].map((n) => <option key={n} value={n}>{levelName(n)}</option>)}</select></label>
      <label className="row small" style={{ gap: 8 }}><input type="checkbox" checked={remove} onChange={(e) => setRemove(e.target.checked)} />Supprimer ensuite le projet d'origine (sinon il est conservé tel quel)</label>
      <div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn" onClick={onClose}>Annuler</button><button className="btn primary" data-testid="attach-go" onClick={() => void go()}>Rattacher</button></div>
    </div></Modal>;
}

function Card({ p, onOpen, onChanged, all }: { p: Project; onOpen: () => void; onChanged: () => void; all: Project[] }) {
  const [ren, setRen] = useState(false); const [name, setName] = useState(p.name); const [att, setAtt] = useState(false);
  const room = p.rooms[0];
  return (
    <div className="card pcard" data-testid="project-card" onClick={() => !ren && onOpen()}>
      <div className="th">{p.thumb ? <img src={p.thumb} alt="" /> : <Icon n="cube" className="" />}</div>
      <div className="acts" onClick={(e) => e.stopPropagation()}>
        <button className="btn icon sm" title="Renommer" data-testid="rename" onClick={() => setRen(true)}><Icon n="file" /></button>
        <button className="btn icon sm" title="Dupliquer" data-testid="duplicate" onClick={async () => { const c: Project = JSON.parse(JSON.stringify(p)); c.id = uid('prj'); c.name = p.name + ' (copie)'; c.createdAt = c.updatedAt = Date.now(); await saveProject(c); onChanged(); }}><Icon n="copy" /></button>
        <button className="btn icon sm" title="Rattacher à une maison" data-testid="attach" onClick={() => setAtt(true)}><Icon n="house" /></button>
        <button className="btn icon sm danger" title="Supprimer" data-testid="delete" onClick={async () => { if (confirm(`Supprimer « ${p.name} » définitivement ?`)) { await deleteProject(p); onChanged(); } }}><Icon n="trash" /></button>
      </div>
      <div className="meta">
        {ren ? <input autoFocus type="text" value={name} data-testid="rename-input" onChange={(e) => setName(e.target.value)} onClick={(e) => e.stopPropagation()}
          onBlur={async () => { setRen(false); if (name.trim() && name !== p.name) { await saveProject({ ...p, name: name.trim(), updatedAt: Date.now() }); onChanged(); } }} onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} /> : <b>{p.name}</b>}
        <span className="muted small">{p.rooms.length > 1 ? `${p.rooms.length} pièces · ${(totalArea(p) / 10000).toFixed(1)} m²` : `${room.name} · ${(room.width / 100).toFixed(2)} × ${(room.length / 100).toFixed(2)} m`} · {p.rooms.reduce((a, r) => a + r.items.length, 0)} objets · {fmtDate(p.updatedAt)}{p.versions.length ? ` · ${p.versions.length} version(s)` : ''}</span>
      </div>
      {att && <div onClick={(e) => e.stopPropagation()}><AttachModal src={p} houses={all.filter((h) => h.id !== p.id && h.space === 'maison')} onClose={() => setAtt(false)} onDone={() => { setAtt(false); onChanged(); }} /></div>}
    </div>
  );
}

type StartMode = 'rect' | 'draw' | 'import' | 'photos';
const MODES: { v: StartMode; icon: string; t: string; d: string }[] = [
  { v: 'rect', icon: 'ruler', t: 'Je connais les cotes', d: 'Pièce rectangulaire à partir de 3 mesures. Tu ajoutes ensuite portes, fenêtres et meubles.' },
  { v: 'draw', icon: 'top', t: 'Dessiner mon plan', d: 'Plan 2D mur par mur : longueurs au clavier, angles, formes en L, ouvertures. La 3D se génère toute seule.' },
  { v: 'import', icon: 'upload', t: 'Importer un croquis / plan / PDF', d: 'Photo d’un croquis, plan scanné ou PDF en fond, étalonné avec une cote connue, puis décalqué.' },
  { v: 'photos', icon: 'camera', t: 'Partir de mes photos', d: 'Importe photos et vidéos de la pièce, classe-les par mur, puis saisis les cotes en t’aidant des images.' },
];
function NewProject({ onClose, onCreate }: { onClose: () => void; onCreate: (p: Project) => void }) {
  const [name, setName] = useState('Ma chambre'); const [space, setSpace] = useState<SpaceKind>('appartement');
  const [w, setW] = useState(400), [l, setL] = useState(400), [h, setH] = useState(250); const [m, setM] = useState({ width: false, length: false, height: false });
  const [mode, setMode] = useState<StartMode>('rect'); const [file, setFile] = useState<File | null>(null); const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  const create = async () => {
    const r = newRoom(name, w, l, h, mode === 'rect' ? m : { width: false, length: false, height: m.height }); const p = newProject(name, space, r);
    if (mode === 'import') {
      if (!file) { setErr('Choisis d’abord le fichier (image ou PDF).'); return; }
      try { setBusy(true); r.underlay = await fileToUnderlay(file, r); } catch (e) { setBusy(false); setErr('Lecture impossible : ' + (e as Error).message); return; }
    }
    onCreate(mode === 'rect' ? p : { ...p, notes: 'start:' + mode });
  };
  const B = (k: 'width' | 'length' | 'height') => <button className={'badge ' + (m[k] ? 'ok' : 'est')} style={{ border: 0, cursor: 'pointer' }} onClick={() => setM({ ...m, [k]: !m[k] })}>{m[k] ? 'cote mesurée' : 'estimation'}</button>;
  return (
    <Modal onClose={onClose} wide><h2>Créer mon espace</h2>
      <div className="stack">
        <div className="modes" data-testid="start-modes">{MODES.map((x) => <button key={x.v} className={'mode' + (mode === x.v ? ' on' : '')} data-testid={'mode-' + x.v} onClick={() => { setMode(x.v); setErr(null); }}><Icon n={x.icon} /><b>{x.t}</b><span>{x.d}</span></button>)}</div>
        <div className="grid2">
          <label className="f">Nom<input type="text" data-testid="np-name" value={name} onChange={(e) => setName(e.target.value)} /></label>
          <label className="f">Rangé dans<Seg value={space} onChange={setSpace} options={[{ v: 'appartement', label: 'Appartement' }, { v: 'maison', label: 'Future maison' }, { v: 'autre', label: 'Autre' }]} /></label>
        </div>
        {mode === 'rect' ? <div className="grid3">
          <div className="stack" style={{ gap: 4 }}><Num label="Largeur (cm)" value={w} min={100} max={3000} unit="" testid="np-w" onChange={setW} />{B('width')}</div>
          <div className="stack" style={{ gap: 4 }}><Num label="Longueur (cm)" value={l} min={100} max={3000} unit="" testid="np-l" onChange={setL} />{B('length')}</div>
          <div className="stack" style={{ gap: 4 }}><Num label="Hauteur (cm)" value={h} min={150} max={500} unit="" testid="np-h" onChange={setH} />{B('height')}</div>
        </div> : <div className="grid3"><div className="stack" style={{ gap: 4 }}><Num label="Hauteur sous plafond (cm)" value={h} min={150} max={500} unit="" testid="np-h" onChange={setH} />{B('height')}</div></div>}
        {mode === 'draw' && <div className="note">Le plan s’ouvre avec l’outil <b>Dessiner</b> : clique le premier angle, tape chaque longueur puis <span className="kbd">Entrée</span>. Les cotes sont marquées « estimées » jusqu’à ce que tu les confirmes comme mesurées.</div>}
        {mode === 'import' && <>
          <label className="btn" style={{ alignSelf: 'flex-start' }}><Icon n="upload" />{file ? file.name : 'Choisir une image ou un PDF…'}<input hidden type="file" accept="image/*,application/pdf,.pdf" data-testid="np-file" onChange={(e) => { setFile(e.target.files?.[0] ?? null); setErr(null); }} /></label>
          <div className="note warn"><b>Honnêtement :</b> la reconnaissance automatique des murs sur un croquis n’est pas encore disponible. Tu étalonnes l’échelle (2 clics + une cote connue), puis tu décalques le plan. <b>Aucune cote n’est déduite ni inventée.</b></div>
        </>}
        {mode === 'photos' && <div className="note warn"><b>Honnêtement :</b> la reconstruction 3D automatique à partir de photos n’est pas encore disponible (elle demande un service de photogrammétrie ou d’IA, voir l’audit). Les photos servent de référence, classées par mur ; les cotes restent saisies par toi.</div>}
        {err && <div className="note err" data-testid="np-err">{err}</div>}
        <div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn" onClick={onClose}>Annuler</button><button className="btn primary" data-testid="np-create" disabled={busy} onClick={() => void create()}>{busy ? 'Lecture…' : 'Créer'}</button></div>
      </div></Modal>
  );
}

function InspoBoard() {
  const [items, setItems] = useState<(Inspo & { url?: string })[]>([]); const [cat, setCat] = useState('Chambre'); const input = useRef<HTMLInputElement>(null);
  const load = useCallback(async () => { const l = await listInspos(); setItems(await Promise.all(l.map(async (i) => { const b = await getInspoImg(i.id); return { ...i, url: b ? URL.createObjectURL(b) : undefined }; }))); }, []);
  useEffect(() => { void load(); }, [load]);
  const add = async (files: FileList | File[]) => { for (const f of Array.from(files)) if (f.type.startsWith('image/')) await saveInspo({ id: uid('in'), name: f.name, category: cat, note: '', addedAt: Date.now() }, f); await load(); };
  const cats = ['Chambre', 'Salon', 'Cuisine', 'Maillots / galerie', 'Maison / extérieur', 'Mobilier', 'Couleurs'];
  return (
    <div>
      <div className="row" style={{ marginBottom: 16, flexWrap: 'wrap' }}><span className="muted">Classer dans :</span>{cats.map((c) => <button key={c} className={'chip' + (cat === c ? ' on' : '')} onClick={() => setCat(c)}>{c}</button>)}</div>
      <div className="drop" data-testid="inspo-drop" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void add(e.dataTransfer.files); }}>
        Glisse ici des captures Pinterest ou des photos <input ref={input} type="file" multiple accept="image/*" hidden data-testid="inspo-input" onChange={(e) => e.target.files && add(e.target.files)} /> <button className="btn sm" onClick={() => input.current?.click()}>Parcourir</button>
        <div className="small" style={{ marginTop: 6 }}>Stockage local uniquement (aucune connexion à Pinterest).</div></div>
      <div className="inspo-grid" style={{ marginTop: 20 }}>{items.map((i) => <div key={i.id} className="card inspo" data-testid="inspo-item">{i.url && <img src={i.url} alt={i.name} />}<div className="cap"><b>{i.category}</b>
        <button className="btn icon sm ghost danger" style={{ float: 'right' }} onClick={async () => { await deleteInspo(i.id); void load(); }}><Icon n="trash" /></button></div></div>)}</div>
      {!items.length && <p className="muted">Aucune inspiration. Commence par déposer quelques images.</p>}
    </div>
  );
}

export function Dashboard({ onOpen }: { onOpen: (p: Project) => void }) {
  const [nav, setNav] = useState<Nav>('home'); const [list, setList] = useState<Project[]>([]); const [np, setNp] = useState(false);
  const importRef = useRef<HTMLInputElement>(null);
  const load = useCallback(async () => setList(await listProjects()), []);
  useEffect(() => { void load(); }, [load]);
  const create = async (p: Project) => { await saveProject(p); setNp(false); onOpen(p); };
  const importJson = async (f: File) => {
    try { const p = await parseProjectJSON(await f.text()); if (list.some((x) => x.id === p.id)) p.id = uid('prj'); p.updatedAt = Date.now(); await saveProject(p); await load(); alert('Projet importé : ' + p.name); } catch (e) { alert((e as Error).message); }
  };
  const apts = list.filter((p) => p.space === 'appartement'), house = list.filter((p) => p.space === 'maison');
  const grid = (arr: Project[], showNew = true) => <div className="cards">{showNew && <button className="newcard" data-testid="new-project" onClick={() => setNp(true)}><div><Icon n="plus" /><div style={{ fontWeight: 600, marginTop: 6 }}>Créer mon espace</div><div className="muted small">Dessin, croquis, photos ou cotes</div></div></button>}
    {arr.map((p) => <Card key={p.id} p={p} all={list} onOpen={() => onOpen(p)} onChanged={load} />)}</div>;
  const NavBtn = ({ id, icon, label, n }: { id: Nav; icon: string; label: string; n?: number }) => <button className={'nav' + (nav === id ? ' on' : '')} data-testid={'nav-' + id} onClick={() => setNav(id)}><Icon n={icon} />{label}{n !== undefined && <span className="n">{n}</span>}</button>;
  return (
    <div className="dash">
      <aside className="side">
        <div className="brand"><Logo size={36} /></div>
        <NavBtn id="home" icon="home" label="Accueil" /><NavBtn id="rooms" icon="cube" label="Mes pièces" n={list.length} /><NavBtn id="apts" icon="building" label="Mes appartements" n={apts.length} />
        <NavBtn id="house" icon="house" label="Ma future maison" n={house.length} /><NavBtn id="lib" icon="sofa" label="Bibliothèque d'objets" /><NavBtn id="inspo" icon="image" label="Mes inspirations" /><NavBtn id="saved" icon="layers" label="Projets 3D sauvegardés" />
        <div style={{ flex: 1 }} /><ThemeToggle label /><button className="btn" onClick={() => importRef.current?.click()}><Icon n="upload" />Importer un projet (.rds.json)</button>
        <input ref={importRef} type="file" accept=".json,application/json" hidden data-testid="import-json" onChange={(e) => { const f = e.target.files?.[0]; if (f) void importJson(f); e.target.value = ''; }} />
        <div className="muted small" style={{ padding: '10px 10px 0' }}>Tout est stocké localement dans ce navigateur. Pense à exporter tes projets.</div>
      </aside>
      <main className="main">
        {nav === 'home' && <>
          <div className="hero"><div><h1>Bonjour 👋</h1><p>Transforme tes pièces en espaces 3D modifiables : cotes réelles, meubles, cadres de maillots, versions et exports.</p></div>
            <button className="btn primary" onClick={() => setNp(true)}><Icon n="plus" />Créer mon espace</button></div>
          <div className="stats"><div className="card stat"><b>{list.length}</b><span>pièces</span></div><div className="card stat"><b>{apts.length}</b><span>appartements</span></div><div className="card stat"><b>{list.reduce((a, p) => a + p.rooms.reduce((b, r) => b + r.items.length, 0), 0)}</b><span>objets placés</span></div><div className="card stat"><b>{list.reduce((a, p) => a + p.versions.length, 0)}</b><span>versions</span></div></div>
          <h2 className="sec">Mes derniers travaux</h2>{grid(list.slice(0, 5))}
        </>}
        {nav === 'rooms' && <><div className="hero"><div><h1>Mes pièces</h1></div></div>{grid(list)}</>}
        {nav === 'apts' && <><div className="hero"><div><h1>Mes appartements</h1><p>Pièces de ton logement actuel.</p></div></div>{grid(apts)}</>}
        {nav === 'house' && <><div className="hero"><div><h1>Ma future maison</h1><p>Une maison = un projet avec plusieurs pièces, rangées par niveau. Crée une maison puis ajoute ses pièces (menu des pièces dans l'éditeur), ou rattache une pièce existante avec le bouton <Icon n="house" /> de sa carte.</p></div></div>{grid(house)}
          <h2 className="sec">Feuille de route maison</h2><div className="card roadmap"><div><b>Disponible</b><div className="muted small">Plusieurs pièces par maison, niveaux, rattachement de pièces existantes, placement aimanté des pièces dans le plan 2D.</div></div><div><b>Ensuite</b><div className="muted small">3D de la maison entière, escaliers, terrain, garage, terrasse.</div></div><div><b>Plus tard</b><div className="muted small">Cuisine, salles de bain, garage, terrasse, extérieurs.</div></div></div></>}
        {nav === 'lib' && <><div className="hero"><div><h1>Bibliothèque d'objets</h1><p>Ton catalogue personnel de mobilier, déco, plantes et équipements : importe un produit depuis un lien ou une photo, garde ses vraies dimensions et pose-le dans toutes tes pièces.</p></div></div><LibraryView /></>}
        {nav === 'inspo' && <><div className="hero"><div><h1>Mes inspirations Pinterest</h1><p>Dépose tes captures par catégorie : elles nourriront ton identité visuelle.</p></div></div><InspoBoard /></>}
        {nav === 'saved' && <><div className="hero"><div><h1>Projets 3D sauvegardés</h1><p>Tous les projets enregistrés, reprenables à tout moment.</p></div></div>{grid(list, false)}{!list.length && <p className="muted">Rien d'enregistré pour l'instant.</p>}</>}
      </main>
      {np && <NewProject onClose={() => setNp(false)} onCreate={create} />}
    </div>
  );
}
