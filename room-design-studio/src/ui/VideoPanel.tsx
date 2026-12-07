// « Générer ma vidéo » : options, aperçu en direct du vrai modèle 3D, rendu MP4 local en arrière-plan.
import { useEffect, useRef, useState } from 'react';
import { useStore } from '../store/store';
import { activeRoom } from '../model/defaults';
import { Director, STAGES, defaultVideoOptions, type StageId, type VideoOptions } from '../video/director';
import { loadUnderlayImage, useVideoJob } from '../video/job';
import { canEncodeMp4 } from '../video/encode';
import { download, slug } from '../three/exporters';
import { Icon, Modal, Seg } from './common';

const fmtT = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export function VideoPanel({ onClose }: { onClose: () => void }) {
  const p = useStore((s) => s.project)!; const room = activeRoom(p);
  const job = useVideoJob();
  const [o, setO] = useState<VideoOptions>(() => job.opts ?? defaultVideoOptions(p.name.trim() === room.name.trim() ? p.name : `${p.name} — ${room.name}`));
  const set = <K extends keyof VideoOptions>(k: K, v: VideoOptions[K]) => setO((x) => ({ ...x, [k]: v }));
  const box = useRef<HTMLDivElement>(null), dir = useRef<Director | null>(null);
  const [t, setT] = useState(0), [playing, setPlaying] = useState(true), [rate, setRate] = useState(1), [stage, setStage] = useState('');
  const tRef = useRef(0); tRef.current = t;

  // aperçu : un Director dédié, reconstruit quand la pièce ou les options changent
  useEffect(() => {
    let alive = true, raf = 0, last = performance.now();
    const build = async () => {
      const img = await loadUnderlayImage(room); if (!alive) return;
      dir.current?.dispose(); const d = new Director(room, o, img); dir.current = d;
      d.out.className = 'vprev-canvas'; d.out.dataset.testid = 'video-preview'; box.current!.replaceChildren(d.out);
      await d.ready;
      const loop = () => {
        if (!alive) return; const now = performance.now(), dt = (now - last) / 1000; last = now;
        let tt = tRef.current; if (playingRef.current) { tt += dt * rateRef.current; if (tt >= d.total) tt = 0; setT(tt); }
        d.render(tt); setStage(d.current(tt).label); raf = requestAnimationFrame(loop);
      };
      loop();
    };
    void build();
    return () => { alive = false; cancelAnimationFrame(raf); };
  }, [room, JSON.stringify(o)]); // eslint-disable-line
  useEffect(() => () => { dir.current?.dispose(); dir.current = null; }, []);
  const playingRef = useRef(playing); playingRef.current = playing; const rateRef = useRef(rate); rateRef.current = rate;
  const segs = dir.current?.stages ?? [];

  return <Modal onClose={onClose} wide>
    <div className="row"><h2 className="grow" style={{ margin: 0 }}>Du croquis à la réalité — ma vidéo</h2><button className="btn icon ghost" onClick={onClose} title="Fermer (le rendu continue)"><Icon n="x" /></button></div>
    <p className="muted small" style={{ marginTop: 6 }}>La vidéo est filmée dans <b>le vrai modèle 3D</b> de « {room.name} » (cotes, ouvertures, meubles, cadres) — aucune image n’est inventée par une IA. Elle se régénère après chaque modification.</p>
    <div className="vpanel">
      <div className="stack">
        <label className="f">Titre<input type="text" value={o.title} onChange={(e) => set('title', e.target.value)} /></label>
        <label className="f">Durée<Seg value={String(o.duration)} onChange={(v) => set('duration', +v as any)} options={[15, 30, 60, 90].map((d) => ({ v: String(d), label: d + ' s' }))} /></label>
        <label className="f">Format<Seg value={o.format} onChange={(v) => set('format', v as any)} options={[{ v: '16:9', label: '16:9' }, { v: '9:16', label: '9:16 (story)' }, { v: '1:1', label: '1:1' }]} /></label>
        <label className="f">Caméra<Seg value={o.camera} onChange={(v) => set('camera', v as any)} options={[{ v: 'cine', label: 'Cinématique' }, { v: 'tech', label: 'Technique' }]} /></label>
        <div className="row" style={{ flexWrap: 'wrap', gap: 12 }}>
          {([['music', 'Musique libre de droits'], ['titles', 'Titres'], ['dims', 'Cotes']] as const).map(([k, l]) => <label key={k} className="row small" style={{ gap: 6 }}><input type="checkbox" data-testid={'vopt-' + k} checked={o[k]} onChange={(e) => set(k, e.target.checked)} />{l}</label>)}
        </div>
        <div className="f"><span>Étapes</span><div className="stack" style={{ gap: 4 }}>{STAGES.map((s) => <label key={s.id} className="row small" style={{ gap: 6 }}><input type="checkbox" data-testid={'vstage-' + s.id} checked={o.stages.includes(s.id)} disabled={o.stages.length === 1 && o.stages.includes(s.id)} onChange={(e) => set('stages', e.target.checked ? STAGES.map((x) => x.id).filter((x) => x === s.id || o.stages.includes(x)) as StageId[] : o.stages.filter((x) => x !== s.id))} />{s.label}</label>)}</div></div>
        {!room.underlay && o.stages.includes('sketch') && <div className="note small">Pas de croquis importé : l’étape « croquis » trace le contour au crayon à partir de ton plan.</div>}
      </div>
      <div className="stack">
        <div className={'vprev f' + o.format.replace(':', 'x')} ref={box} />
        <div className="row" style={{ gap: 6 }}>
          <button className="btn icon sm" data-testid="vp-rewind" title="Revenir au début" onClick={() => setT(0)}><Icon n="undo" /></button>
          <button className="btn sm" data-testid="vp-play" onClick={() => setPlaying(!playing)}>{playing ? 'Pause' : 'Lecture'}</button>
          <input type="range" className="grow" min={0} max={o.duration} step={0.05} value={t} data-testid="vp-scrub" onChange={(e) => { setT(+e.target.value); }} />
          <span className="mono small">{fmtT(t)} / {fmtT(o.duration)}</span>
          <select value={rate} onChange={(e) => setRate(+e.target.value)} title="Vitesse de l’aperçu" style={{ width: 70 }}><option value={0.5}>×0,5</option><option value={1}>×1</option><option value={2}>×2</option></select>
        </div>
        <div className="row" style={{ flexWrap: 'wrap', gap: 4 }}>{segs.map((s) => <button key={s.id} className={'chip' + (stage === s.label ? ' on' : '')} onClick={() => setT(s.t0 + 0.01)}>{s.label}</button>)}</div>
      </div>
    </div>
    <div className="vjob">
      {job.status === 'rendering' ? <>
        <div className="grow"><div className="bar"><i style={{ width: `${Math.round(job.progress * 100)}%` }} /></div><div className="muted small" data-testid="video-progress">Rendu {job.method === 'webcodecs' ? 'image par image' : 'en temps réel'} : {Math.round(job.progress * 100)} % — tu peux fermer ce panneau et continuer à modifier, la vidéo utilise l’état de la pièce au lancement.</div></div>
        <button className="btn" onClick={() => job.cancel()}>Annuler</button>
      </> : <>
        <div className="grow muted small">{canEncodeMp4() ? 'MP4 H.264 encodé sur ton appareil (WebCodecs), rien n’est envoyé sur Internet.' : 'Ce navigateur ne sait pas encoder en MP4 image par image : enregistrement en temps réel (MP4 ou WebM selon le navigateur).'}{job.status === 'error' && <div className="note err" style={{ marginTop: 6 }}>Échec du rendu : {job.error}</div>}</div>
        <button className="btn primary" data-testid="video-generate" onClick={() => void job.start(room, o)}><Icon n="sparkle" />{job.status === 'done' ? 'Régénérer' : 'Générer ma vidéo'}</button>
      </>}
    </div>
    {job.status === 'done' && job.url && <div className="vresult" data-testid="video-result">
      <video src={job.url} controls playsInline data-testid="video-player" />
      <div className="stack">
        <b>Vidéo prête</b>
        <span className="muted small">{job.opts?.format} · {job.opts?.duration} s · {(job.blob!.size / 1e6).toFixed(1)} Mo · {job.audio ? 'avec musique' : 'sans musique'} · rendue en {((job.ms ?? 0) / 1000).toFixed(0)} s</span>
        <button className="btn primary" data-testid="video-download" onClick={() => download(`${slug(job.roomName ?? 'video')}-${job.opts?.format.replace(':', 'x')}.${job.blob!.type.includes('webm') ? 'webm' : 'mp4'}`, job.blob!)}><Icon n="download" />Télécharger</button>
        {'share' in navigator && <button className="btn" onClick={async () => { const f = new File([job.blob!], `${slug(job.roomName ?? 'video')}.mp4`, { type: job.blob!.type }); try { if ((navigator as any).canShare?.({ files: [f] })) await navigator.share({ files: [f], title: job.opts?.title }); } catch { /* annulé */ } }}><Icon n="upload" />Partager</button>}
      </div>
    </div>}
  </Modal>;
}

/** Pastille dans la barre du haut : suit le rendu même panneau fermé. */
export function VideoChip({ onOpen }: { onOpen: () => void }) {
  const job = useVideoJob(); if (job.status === 'idle') return null;
  return <button className={'btn sm vchip ' + job.status} data-testid="video-chip" onClick={onOpen}>{job.status === 'rendering' ? `Vidéo ${Math.round(job.progress * 100)} %` : job.status === 'done' ? 'Vidéo prête' : 'Vidéo : erreur'}</button>;
}
