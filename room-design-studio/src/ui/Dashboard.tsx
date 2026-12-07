import { useCallback, useEffect, useRef, useState } from 'react';
import type { Project, SpaceKind } from '../model/types';
import { newProject, newRoom } from '../model/defaults';
import { attachProjectToHouse, levelName, totalArea } from '../model/house';
import { uid } from '../model/catalog';
import { deleteProject, deleteInspo, getInspoImg, listInspos, listProjects, saveInspo, saveProject, type Inspo } from '../store/storage';
import { Icon, Modal, Num, fmtDate, Seg } from './common';
import { parseProjectJSON } from '../three/exporters';

type Nav = 'home' | 'rooms' | 'apts' | 'house' | 'inspo' | 'saved';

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

function NewProject({ onClose, onCreate }: { onClose: () => void; onCreate: (p: Project) => void }) {
  const [name, setName] = useState('Ma chambre'); const [space, setSpace] = useState<SpaceKind>('appartement');
  const [w, setW] = useState(400), [l, setL] = useState(400), [h, setH] = useState(250); const [m, setM] = useState({ width: false, length: false, height: false });
  const [mode, setMode] = useState<'manual' | 'photos'>('manual');
  const create = () => { const r = newRoom(name, w, l, h, m); const p = newProject(name, space, r); onCreate(mode === 'photos' ? { ...p, notes: 'start:photos' } : p); };
  const B = (k: 'width' | 'length' | 'height') => <button className={'badge ' + (m[k] ? 'ok' : 'est')} style={{ border: 0, cursor: 'pointer' }} onClick={() => setM({ ...m, [k]: !m[k] })}>{m[k] ? 'cote mesurée' : 'estimation'}</button>;
  return (
    <Modal onClose={onClose}><h2>Nouveau projet</h2><p className="muted" style={{ marginTop: 0 }}>Une pièce rectangulaire pour commencer ; ouvertures, murs et meubles s'ajoutent ensuite.</p>
      <div className="stack">
        <label className="f">Nom<input type="text" data-testid="np-name" value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label className="f">Rangé dans<Seg value={space} onChange={setSpace} options={[{ v: 'appartement', label: 'Appartement' }, { v: 'maison', label: 'Future maison' }, { v: 'autre', label: 'Autre' }]} /></label>
        <div className="grid3">
          <div className="stack" style={{ gap: 4 }}><Num label="Largeur (cm)" value={w} min={100} max={3000} unit="" testid="np-w" onChange={setW} />{B('width')}</div>
          <div className="stack" style={{ gap: 4 }}><Num label="Longueur (cm)" value={l} min={100} max={3000} unit="" testid="np-l" onChange={setL} />{B('length')}</div>
          <div className="stack" style={{ gap: 4 }}><Num label="Hauteur (cm)" value={h} min={150} max={500} unit="" testid="np-h" onChange={setH} />{B('height')}</div>
        </div>
        <div className="note">Une cote marquée « estimation » est signalée partout : <b>seules les cotes mesurées font foi</b>. Tu pourras tout corriger plus tard.</div>
        <label className="f">Point de départ<Seg value={mode} onChange={setMode} options={[{ v: 'manual', label: 'Création manuelle' }, { v: 'photos', label: "Commencer par les photos" }]} /></label>
        <div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn" onClick={onClose}>Annuler</button><button className="btn primary" data-testid="np-create" onClick={create}>Créer le projet</button></div>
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
  const grid = (arr: Project[], showNew = true) => <div className="cards">{showNew && <button className="newcard" data-testid="new-project" onClick={() => setNp(true)}><div><Icon n="plus" /><div style={{ fontWeight: 600, marginTop: 6 }}>Nouveau projet</div><div className="muted small">Pièce, appartement ou maison</div></div></button>}
    {arr.map((p) => <Card key={p.id} p={p} all={list} onOpen={() => onOpen(p)} onChanged={load} />)}</div>;
  const NavBtn = ({ id, icon, label, n }: { id: Nav; icon: string; label: string; n?: number }) => <button className={'nav' + (nav === id ? ' on' : '')} data-testid={'nav-' + id} onClick={() => setNav(id)}><Icon n={icon} />{label}{n !== undefined && <span className="n">{n}</span>}</button>;
  return (
    <div className="dash">
      <aside className="side">
        <div className="brand"><i><Icon n="house" /></i>ROOM DESIGN STUDIO</div>
        <NavBtn id="home" icon="home" label="Accueil" /><NavBtn id="rooms" icon="cube" label="Mes pièces" n={list.length} /><NavBtn id="apts" icon="building" label="Mes appartements" n={apts.length} />
        <NavBtn id="house" icon="house" label="Ma future maison" n={house.length} /><NavBtn id="inspo" icon="image" label="Mes inspirations" /><NavBtn id="saved" icon="layers" label="Projets 3D sauvegardés" />
        <div style={{ flex: 1 }} /><button className="btn" onClick={() => importRef.current?.click()}><Icon n="upload" />Importer un projet (.rds.json)</button>
        <input ref={importRef} type="file" accept=".json,application/json" hidden data-testid="import-json" onChange={(e) => { const f = e.target.files?.[0]; if (f) void importJson(f); e.target.value = ''; }} />
        <div className="muted small" style={{ padding: '10px 10px 0' }}>Tout est stocké localement dans ce navigateur. Pense à exporter tes projets.</div>
      </aside>
      <main className="main">
        {nav === 'home' && <>
          <div className="hero"><div><h1>Bonjour 👋</h1><p>Transforme tes pièces en espaces 3D modifiables : cotes réelles, meubles, cadres de maillots, versions et exports.</p></div>
            <button className="btn primary" onClick={() => setNp(true)}><Icon n="plus" />Nouveau projet</button></div>
          <div className="stats"><div className="card stat"><b>{list.length}</b><span>pièces</span></div><div className="card stat"><b>{apts.length}</b><span>appartements</span></div><div className="card stat"><b>{list.reduce((a, p) => a + p.rooms.reduce((b, r) => b + r.items.length, 0), 0)}</b><span>objets placés</span></div><div className="card stat"><b>{list.reduce((a, p) => a + p.versions.length, 0)}</b><span>versions</span></div></div>
          <h2 className="sec">Mes derniers travaux</h2>{grid(list.slice(0, 5))}
        </>}
        {nav === 'rooms' && <><div className="hero"><div><h1>Mes pièces</h1></div></div>{grid(list)}</>}
        {nav === 'apts' && <><div className="hero"><div><h1>Mes appartements</h1><p>Pièces de ton logement actuel.</p></div></div>{grid(apts)}</>}
        {nav === 'house' && <><div className="hero"><div><h1>Ma future maison</h1><p>Une maison = un projet avec plusieurs pièces, rangées par niveau. Crée une maison puis ajoute ses pièces (menu des pièces dans l'éditeur), ou rattache une pièce existante avec le bouton <Icon n="house" /> de sa carte.</p></div></div>{grid(house)}
          <h2 className="sec">Feuille de route maison</h2><div className="card roadmap"><div><b>Disponible</b><div className="muted small">Plusieurs pièces par maison, niveaux, rattachement de pièces existantes, placement aimanté des pièces dans le plan 2D.</div></div><div><b>Ensuite</b><div className="muted small">3D de la maison entière, escaliers, terrain, garage, terrasse.</div></div><div><b>Plus tard</b><div className="muted small">Cuisine, salles de bain, garage, terrasse, extérieurs.</div></div></div></>}
        {nav === 'inspo' && <><div className="hero"><div><h1>Mes inspirations Pinterest</h1><p>Dépose tes captures par catégorie : elles nourriront ton identité visuelle.</p></div></div><InspoBoard /></>}
        {nav === 'saved' && <><div className="hero"><div><h1>Projets 3D sauvegardés</h1><p>Tous les projets enregistrés, reprenables à tout moment.</p></div></div>{grid(list, false)}{!list.length && <p className="muted">Rien d'enregistré pour l'instant.</p>}</>}
      </main>
      {np && <NewProject onClose={() => setNp(false)} onCreate={create} />}
    </div>
  );
}
