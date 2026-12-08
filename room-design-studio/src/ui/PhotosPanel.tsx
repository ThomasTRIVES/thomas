import { useEffect, useRef, useState } from 'react';
import { useStore } from '../store/store';
import { uid } from '../model/catalog';
import type { PhotoMeta } from '../model/types';
import { delBlob, getBlob, putBlob } from '../store/storage';
import { Icon, Modal } from './common';

export const ANGLES = ['Non classé', "Vue d'ensemble (depuis la porte)", 'Mur A', 'Mur B', 'Mur C', 'Mur D', 'Coin A-B', 'Coin B-C', 'Coin C-D', 'Coin D-A', 'Fenêtre', 'Porte', 'Sol', 'Plafond', 'Meuble / détail', 'Inspiration'];
const REQUIRED = ['Mur A', 'Mur B', 'Mur C', 'Mur D', "Vue d'ensemble (depuis la porte)", 'Sol', 'Plafond', 'Fenêtre'];
const GUIDE = [
  ['Pièce rangée, lumière allumée + volets ouverts', 'Évite les ombres dures et les reflets.'],
  ["Photo d'ensemble depuis la porte", "Les 4 murs doivent apparaître si possible."],
  ['Un mur de face à plat, à 2–3 m', "Appareil à hauteur d'yeux, bien horizontal, sans zoom."],
  ['Chaque coin, du sol au plafond', 'Permet de contrôler les angles et la hauteur.'],
  ['Une règle ou un mètre visible dans le champ', "Une cote connue sert d'étalon d'échelle."],
  ['Fenêtre et porte de face', "Largeur et hauteur à noter à part (mètre)."],
  ['30 % de recouvrement entre deux photos', 'Pour une vidéo : tourner lentement sur soi-même.'],
];

function useUrl(id: string) {
  const [u, setU] = useState<string>();
  useEffect(() => { let url: string; getBlob(id).then((b) => { if (b) { url = URL.createObjectURL(b); setU(url); } }); return () => { if (url) URL.revokeObjectURL(url); }; }, [id]);
  return u;
}
function Thumb({ ph, onView }: { ph: PhotoMeta; onView: () => void }) {
  const url = useUrl(ph.id); const up = useStore((s) => s.update); const rep = useRef<HTMLInputElement>(null);
  const remove = async () => { await delBlob(ph.id); up('Suppression photo', (p) => { p.photos = p.photos.filter((x) => x.id !== ph.id); }); };
  return (
    <div className="thumb" data-testid="photo-thumb">
      <div className="im" onClick={onView}>{url ? (ph.kind === 'video' ? <video src={url} muted /> : <img src={url} alt={ph.name} />) : null}</div>
      <div className="x"><input ref={rep} type="file" hidden accept="image/*,video/*" onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; await putBlob(ph.id, f); up('Remplacement photo', (p) => { const x = p.photos.find((y) => y.id === ph.id); if (x) { x.name = f.name; x.kind = f.type.startsWith('video') ? 'video' : 'image'; } }); e.target.value = ''; }} />
        <button className="btn icon sm" title="Remplacer" onClick={() => rep.current?.click()}><Icon n="upload" /></button>
        <button className="btn icon sm danger" title="Supprimer" data-testid="photo-delete" onClick={remove}><Icon n="trash" /></button></div>
      <select value={ph.angle} onChange={(e) => up('Angle photo', (p) => { const x = p.photos.find((y) => y.id === ph.id); if (x) x.angle = e.target.value; })}>{ANGLES.map((a) => <option key={a}>{a}</option>)}</select>
    </div>
  );
}

export function PhotosPanel({ onManual }: { onManual: () => void }) {
  const p = useStore((s) => s.project)!; const up = useStore((s) => s.update);
  const [over, setOver] = useState(false); const [view, setView] = useState<PhotoMeta | null>(null); const [guide, setGuide] = useState(false); const [reco, setReco] = useState(false);
  const input = useRef<HTMLInputElement>(null); const cam = useRef<HTMLInputElement>(null); const camVid = useRef<HTMLInputElement>(null);
  const add = async (files: FileList | File[]) => {
    const metas: PhotoMeta[] = [];
    for (const f of Array.from(files)) {
      if (!f.type.startsWith('image/') && !f.type.startsWith('video/')) continue;
      const id = uid('ph'); await putBlob(id, f);
      metas.push({ id, name: f.name, kind: f.type.startsWith('video') ? 'video' : 'image', angle: 'Non classé', addedAt: Date.now() });
    }
    if (metas.length) up('Import de photos', (d) => { d.photos.push(...metas); });
  };
  const covered = REQUIRED.filter((a) => p.photos.some((ph) => ph.angle === a));
  const pct = Math.round((covered.length / REQUIRED.length) * 100);
  const vurl = useUrl(view?.id ?? '');
  return (
    <div>
      <div className="sect"><h3>Photos et vidéos de la pièce</h3>
        <div className={'drop' + (over ? ' over' : '')} data-testid="dropzone"
          onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); void add(e.dataTransfer.files); }}>
          <Icon n="upload" /><div style={{ margin: '8px 0' }}>Glisse tes photos ou vidéos ici</div>
          <input ref={input} data-testid="photo-input" type="file" multiple accept="image/*,video/*" hidden onChange={(e) => { if (e.target.files) void add(e.target.files); e.target.value = ''; }} />
          <input ref={cam} data-testid="camera-input" type="file" accept="image/*" capture="environment" hidden onChange={(e) => { if (e.target.files) void add(e.target.files); e.target.value = ''; }} />
          <input ref={camVid} type="file" accept="video/*" capture="environment" hidden onChange={(e) => { if (e.target.files) void add(e.target.files); e.target.value = ''; }} />
          <div className="row" style={{ justifyContent: 'center', flexWrap: 'wrap' }}>
            <button className="btn sm primary" data-testid="take-photo" onClick={() => cam.current?.click()}><Icon n="camera" />Prendre une photo</button>
            <button className="btn sm" onClick={() => camVid.current?.click()}><Icon n="camera" />Filmer la pièce</button>
            <button className="btn sm" onClick={() => input.current?.click()}>Choisir des fichiers</button></div></div>
        <button className="btn sm ghost" style={{ marginTop: 8 }} onClick={() => setGuide(true)}><Icon n="camera" />Guide de prise de vue</button></div>
      <div className="sect"><h3>Angles ({p.photos.length})</h3>
        <div className="thumbs">{p.photos.map((ph) => <Thumb key={ph.id} ph={ph} onView={() => setView(ph)} />)}</div>
        {!p.photos.length && <div className="muted small">Aucune photo pour l'instant.</div>}</div>
      <div className="sect"><h3>Couverture</h3>
        <div className="meter"><i style={{ width: pct + '%' }} /></div>
        <div className="small muted" style={{ marginTop: 6 }}>{covered.length}/{REQUIRED.length} angles essentiels couverts. Manquent : {REQUIRED.filter((a) => !covered.includes(a)).join(', ') || 'aucun'}.</div></div>
      <div className="sect"><h3>Assistant de reconstruction</h3>
        <div className="note warn">Reconstruction automatique à partir des photos : <b>pas encore disponible</b> (phase 4). Rien n'est simulé : tes photos sont stockées et classées, et la pièce se crée aujourd'hui <b>manuellement avec tes cotes</b>, qui seront de toute façon prioritaires sur toute estimation.</div>
        <div className="row" style={{ marginTop: 10 }}><button className="btn primary sm" onClick={onManual} data-testid="goto-manual"><Icon n="ruler" />Créer / corriger la pièce manuellement</button>
          <button className="btn sm" onClick={() => setReco(true)}>Pourquoi ?</button></div></div>
      {guide && <Modal onClose={() => setGuide(false)}><h2>Guide de prise de vue</h2><p className="muted">Pour une reconstruction fiable (et pour que je puisse analyser ta pièce) :</p>
        <ol className="stack" style={{ paddingLeft: 18 }}>{GUIDE.map(([a, b]) => <li key={a}><b>{a}</b><div className="muted small">{b}</div></li>)}</ol><button className="btn primary" onClick={() => setGuide(false)}>Compris</button></Modal>}
      {reco && <Modal onClose={() => setReco(false)}><h2>Reconstruction : où on en est</h2>
        <p>Une reconstruction 3D fiable depuis des photos exige de la photogrammétrie (COLMAP/OpenMVG) ou un modèle de profondeur, avec beaucoup de photos recouvrantes. Les murs blancs unis sont difficiles à reconstruire, et l'échelle n'est jamais connue sans une cote réelle.</p>
        <p>Prévu en phase 4 : traitement local (Python/OpenCV) avec estimation de l'échelle à partir de tes cotes. Tant que la confiance est insuffisante, l'application te le dira et restera en mode manuel.</p>
        <button className="btn primary" onClick={() => setReco(false)}>Fermer</button></Modal>}
      {view && <Modal wide onClose={() => setView(null)}>{vurl && (view.kind === 'video' ? <video src={vurl} controls style={{ width: '100%', borderRadius: 10 }} /> : <img src={vurl} style={{ width: '100%', borderRadius: 10 }} />)}<div className="muted small" style={{ marginTop: 8 }}>{view.name} · {view.angle}</div></Modal>}
    </div>
  );
}
