import { useEffect, useRef, useState } from 'react';
import { ThemeToggle } from './ThemeToggle';
import { useStore, type ViewMode } from '../store/store';
import { activeRoom } from '../model/defaults';
import { roomWalls, validateRoom } from '../model/geometry';
import { deleteItem, duplicateItem, patchItem } from '../store/actions';
import { Viewport } from './Viewport';
import { Icon } from './common';
import { PlanEditor } from './PlanEditor';
import { RoomSwitcher } from './RoomSwitcher';
import { VideoPanel, VideoChip } from './VideoPanel';
import { WalkOverlay, LightingSwitch } from './WalkOverlay';
import { Inspector } from './Inspector';
import { RoomPanel } from './RoomPanel';
import { LibraryPanel } from './LibraryPanel';
import { JerseyPanel } from './JerseyPanel';
import { PhotosPanel } from './PhotosPanel';
import { VersionsPanel } from './VersionsPanel';
import { viewApi } from '../three/viewApi';
import { download, exportGLB, exportOBJ, exportProjectJSON, exportSTL, slug } from '../three/exporters';

type Tab = 'photos' | 'room' | 'lib' | 'jersey' | 'versions' | 'assistant';
const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'photos', label: 'Photos', icon: 'camera' }, { id: 'room', label: 'Pièce', icon: 'ruler' }, { id: 'lib', label: 'Objets', icon: 'sofa' },
  { id: 'jersey', label: 'Maillots', icon: 'frame' }, { id: 'versions', label: 'Versions', icon: 'layers' }, { id: 'assistant', label: 'Assistant', icon: 'sparkle' },
];
const VIEWS: { v: ViewMode; label: string; icon: string }[] = [
  { v: 'orbit', label: '3D', icon: 'cube' }, { v: 'top', label: 'Dessus', icon: 'top' }, { v: 'human', label: 'Humain', icon: 'eye' }, { v: 'walk', label: 'Visite', icon: 'walk' },
];

export function Editor({ onExit, toast, start }: { onExit: () => void; toast: (m: string) => void; start?: 'draw' | 'import' | 'photos' }) {
  const startTab: Tab | undefined = start === 'photos' ? 'photos' : undefined;
  const p = useStore((s) => s.project)!; const room = activeRoom(p);
  const sel = useStore((s) => s.selection), view = useStore((s) => s.view), setView0 = useStore((s) => s.setView);
  const setView = (v: ViewMode) => { if (v === 'walk') useStore.getState().select(null); setView0(v); };
  const saveState = useStore((s) => s.saveState); const canUndo = useStore((s) => s.past.length > 0), canRedo = useStore((s) => s.future.length > 0);
  const [tab, setTab] = useState<Tab>(startTab ?? (p.photos.length && !room.items.length ? 'photos' : 'room'));
  const [center, setCenterS] = useState<'plan' | '3d' | 'split'>(() => (start === 'draw' || start === 'import' ? 'plan' : (localStorage.getItem('rds.center') as any) || '3d'));
  const setCenter = (c: 'plan' | '3d' | 'split') => { setCenterS(c); localStorage.setItem('rds.center', c); };
  const [menu, setMenu] = useState(false); const [video, setVideo] = useState(false); const [compare, setCompare] = useState<string | null>(null); const [snap, setSnap] = useState(1);
  const up = useStore((s) => s.update);
  const warns = validateRoom(room);
  const cmpRoom = compare ? p.versions.find((v) => v.id === compare)?.rooms.find((r) => r.id === room.id) ?? p.versions.find((v) => v.id === compare)?.rooms[0] : null;

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement; if (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT') return;
      const st = useStore.getState(); const mod = e.ctrlKey || e.metaKey;
      if (st.view === 'walk' && !mod) return; // en visite, le clavier sert à marcher
      if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? st.redo() : st.undo(); }
      else if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); st.redo(); }
      else if (mod && e.key.toLowerCase() === 'd' && st.selection) { e.preventDefault(); duplicateItem(st.selection); }
      else if ((e.key === 'Delete' || e.key === 'Backspace') && st.selection) { e.preventDefault(); deleteItem(st.selection); }
      else if (e.key === 'Escape') st.select(null);
      else if (e.key.toLowerCase() === 'r' && st.selection) patchItem(st.selection, 'Rotation', (i) => { if (!i.mount) i.rotY = (i.rotY + (e.shiftKey ? 90 : 15)) % 360; });
      else if (e.key.startsWith('Arrow') && st.selection) {
        e.preventDefault(); const d = e.shiftKey ? 10 : 1;
        const dx = e.key === 'ArrowLeft' ? -d : e.key === 'ArrowRight' ? d : 0, dz = e.key === 'ArrowUp' ? -d : e.key === 'ArrowDown' ? d : 0;
        patchItem(st.selection, 'Déplacement précis', (i) => { if (i.mount) { i.mount.u += dx; i.mount.v -= dz; } else { i.x += dx; i.z += dz; } }, 'nudge');
      }
    };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, []);

  const exit = async () => {
    try { if (viewApi.engine) { const b = await viewApi.engine.capture(480, 'image/jpeg'); const url = await new Promise<string>((r) => { const fr = new FileReader(); fr.onload = () => r(fr.result as string); fr.readAsDataURL(b); }); up('Vignette', (d) => { d.thumb = url; }, { history: false }); } } catch { /* */ }
    onExit();
  };
  const png = async () => { const b = await viewApi.engine!.capture(1920); download(`${slug(p.name)}.png`, b); toast('Capture PNG exportée'); setMenu(false); };
  const jpg = async () => { const b = await viewApi.engine!.capture(1920, 'image/jpeg'); download(`${slug(p.name)}.jpg`, b); toast('Capture JPEG exportée'); setMenu(false); };
  const glb = async () => { const g = viewApi.engine?.exportGroup(); if (!g) return; download(`${slug(p.name)}.glb`, new Blob([await exportGLB(g, p)], { type: 'model/gltf-binary' })); toast('Export GLB (mètres) terminé'); setMenu(false); };
  const obj = () => { const g = viewApi.engine?.exportGroup(); if (!g) return; download(`${slug(p.name)}.obj`, exportOBJ(g), 'text/plain'); toast('Export OBJ terminé'); setMenu(false); };
  const stl = () => {
    const e = viewApi.engine; const id = sel; const g = id ? e?.itemGroup(id) : null;
    if (!g) { toast("STL : sélectionne d'abord un objet (impression 3D)"); setMenu(false); return; }
    const it = room.items.find((i) => i.id === id)!; download(`${slug(it.name)}.stl`, new Blob([exportSTL(g)], { type: 'model/stl' })); toast('Export STL (mm) terminé'); setMenu(false);
  };
  const json = async (withPhotos: boolean) => { download(`${slug(p.name)}${withPhotos ? '-complet' : ''}.rds.json`, await exportProjectJSON(p, withPhotos), 'application/json'); toast('Projet modifiable exporté (.rds.json)'); setMenu(false); };

  const ViewBtn = ({ v, label, icon }: (typeof VIEWS)[number]) => <button className={'btn' + (view === v ? ' on' : '')} data-testid={'view-' + v} onClick={() => setView(v)} title={v.startsWith('wall') ? 'Vue du mur ' + label : label}><Icon n={icon} />{v.startsWith('wall') ? 'Mur ' + label : label}</button>;
  return (
    <div className="editor">
      <div className="top">
        <button className="btn ghost icon" onClick={exit} title="Retour au tableau de bord" data-testid="back"><Icon n="back" /></button>
        <input className="title" value={p.name} data-testid="project-name" onChange={(e) => up('Renommer le projet', (d) => { d.name = e.target.value; }, { coalesce: 'name', history: false })} />
        <RoomSwitcher />
        <div className="cmode" data-testid="center-mode">{([['plan', 'Plan 2D', 'top'], ['split', 'Plan + 3D', 'cols'], ['3d', '3D', 'cube']] as const).map(([c, l, ic]) => <button key={c} className={'btn sm' + (center === c ? ' on' : '')} data-testid={'center-' + c} onClick={() => setCenter(c)} title={l}><Icon n={ic} /><span className="lbl">{l}</span></button>)}</div>
        <div className="sp" />
        <span className="status" data-testid="save-state"><i className={'dot' + (saveState === 'saved' ? '' : ' dirty')} />{saveState === 'saved' ? 'Enregistré' : 'Enregistrement…'}</span>
        <ThemeToggle />
        <button className="btn icon" onClick={() => useStore.getState().undo()} disabled={!canUndo} title="Annuler (Ctrl+Z)" data-testid="undo"><Icon n="undo" /></button>
        <button className="btn icon" onClick={() => useStore.getState().redo()} disabled={!canRedo} title="Rétablir (Ctrl+Y)" data-testid="redo"><Icon n="redo" /></button>
        <select style={{ width: 92 }} value={snap} onChange={(e) => setSnap(+e.target.value)} title="Aimantation"><option value={0}>Libre</option><option value={1}>1 cm</option><option value={5}>5 cm</option><option value={10}>10 cm</option></select>
        <VideoChip onOpen={() => setVideo(true)} />
        <button className="btn" data-testid="video-open" onClick={() => setVideo(true)} title="Vidéo « Du croquis à la réalité »"><Icon n="sparkle" /><span className="lbl">Vidéo</span></button>
        <div style={{ position: 'relative' }}>
          <button className="btn primary" data-testid="export-menu" onClick={() => setMenu(!menu)}><Icon n="download" />Exporter</button>
          {menu && <div className="card menu" data-testid="export-list">
            <button data-testid="export-glb" onClick={glb}><Icon n="cube" /><div>GLB<small>3D, mètres — Blender, Unity, web</small></div></button>
            <button data-testid="export-obj" onClick={obj}><Icon n="box" /><div>OBJ<small>géométries</small></div></button>
            <button data-testid="export-stl" onClick={stl}><Icon n="layers" /><div>STL de l'objet sélectionné<small>impression 3D, en mm</small></div></button>
            <button data-testid="export-png" onClick={png}><Icon n="image" /><div>PNG<small>capture de la vue actuelle</small></div></button>
            <button onClick={jpg}><Icon n="image" /><div>JPEG<small>capture de la vue actuelle</small></div></button>
            <button data-testid="export-json" onClick={() => json(false)}><Icon n="file" /><div>Projet modifiable (.rds.json)<small>toutes les pièces, cotes, objets</small></div></button>
            {typeof navigator !== 'undefined' && 'share' in navigator && <button data-testid="export-share" onClick={async () => { const f = new File([await exportProjectJSON(p, true)], `${slug(p.name)}-complet.rds.json`, { type: 'application/json' }); try { if ((navigator as any).canShare?.({ files: [f] })) await (navigator as any).share({ files: [f], title: p.name }); else toast('Partage de fichier non pris en charge ici'); } catch { /* annulé */ } setMenu(false); }}><Icon n="upload" /><div>Envoyer / partager…<small>vers ton PC, AirDrop, Drive…</small></div></button>}
            <button onClick={() => json(true)}><Icon n="file" /><div>Projet complet avec photos<small>fichier plus volumineux</small></div></button>
            <div className="muted small" style={{ padding: '6px 10px' }}>PDF coté et .blend : phase 7 (non disponibles).</div></div>}
        </div>
      </div>
      <div className={'work' + (sel && !compare ? '' : ' noInspector')} onClick={() => menu && setMenu(false)}>
        <div className="left">
          <div className="tabs">{TABS.map((t) => <button key={t.id} className={tab === t.id ? 'on' : ''} data-testid={'tab-' + t.id} disabled={false} onClick={() => setTab(t.id)}><Icon n={t.icon} />{t.label}</button>)}</div>
          {tab === 'photos' && <PhotosPanel onManual={() => setTab('room')} />}
          {tab === 'room' && <RoomPanel />}
          {tab === 'lib' && <LibraryPanel />}
          {tab === 'jersey' && <JerseyPanel />}
          {tab === 'versions' && <VersionsPanel compare={compare} setCompare={setCompare} />}
          {tab === 'assistant' && <div className="sect"><h3>Assistant d'aménagement</h3><div className="note warn"><b>Pas encore disponible (phase 6).</b> L'assistant IA qui modifie la scène n'est pas simulé. En attendant, utilise les ambiances (onglet Pièce), la composition automatique de murs (onglet Maillots) et l'historique de versions.</div><div className="muted small" style={{ marginTop: 10, lineHeight: 1.6 }}>Prévu : « optimise ma chambre », « propose 3 dispositions », « remplace mon armoire par un dressing », comparaison avant/après avant chaque modification.</div></div>}
        </div>
        <div className={'vp center-' + (cmpRoom ? '3d' : center)}>
          {cmpRoom ? <div className="split">
            <div className="vp"><span className="lab">Version : {p.versions.find((v) => v.id === compare)?.name}</span><Viewport room={cmpRoom} main={false} /></div>
            <div className="vp"><span className="lab">Actuel</span><Viewport room={room} main={false} /></div></div> : <>
            {center !== '3d' && <div className="vp planpane"><PlanEditor snap={snap} initialTool={start === 'draw' ? 'draw' : start === 'import' ? 'calibrate' : undefined} /></div>}
            <div className="vp vp3d">
            <Viewport room={room} snap={snap} />
            {view === 'walk' && <WalkOverlay />}
            <div className="vhint" style={view === 'walk' ? { display: 'none' } : undefined}>Glisser : orbiter · molette : zoom · clic droit : déplacer<br />Clic sur un objet : sélectionner, puis glisser pour le déplacer · <span className="kbd">R</span> pivoter · <span className="kbd">Suppr</span></div>
            {!!warns.length && <div className="vwarn" data-testid="warnings">{warns.slice(0, 4).map((w, i) => <div key={i} className={w.level === 'warn' ? 'warn' : ''}>{w.text}</div>)}{warns.length > 4 && <div className="warn">+ {warns.length - 4} autre(s) dans l'onglet Pièce</div>}</div>}
            {view !== 'walk' && <div className="vlight"><LightingSwitch /></div>}
            <div className="vbar">{[...VIEWS, ...roomWalls(room).map((w) => ({ v: `wall-${w.id}` as ViewMode, label: w.label.split(' ')[1], icon: 'wall' }))].map((v) => <ViewBtn key={v.v} {...v} />)}</div></div>
          </>}
        </div>
        {sel && !compare && <div className="right"><Inspector key={sel} id={sel} /></div>}
      </div>
      {video && <VideoPanel onClose={() => setVideo(false)} />}
    </div>
  );
}
