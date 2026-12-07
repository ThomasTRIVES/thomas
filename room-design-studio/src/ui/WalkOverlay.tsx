// Commandes de la visite immersive (première personne) : clavier ZQSD/WASD, souris, joystick tactile, visite auto, ambiance lumineuse, VR.
import { useEffect, useRef, useState } from 'react';
import { Engine, type Lighting } from '../three/engine';
import { viewApi } from '../three/viewApi';
import { useStore } from '../store/store';
import { Icon } from './common';

export function LightingSwitch() {
  const [l, setL] = useState<Lighting>(viewApi.engine?.lighting ?? 'jour');
  const set = (x: Lighting) => { viewApi.engine?.setLighting(x); setL(x); };
  return <div className="lightsw" data-testid="lighting">{(['jour', 'soir', 'nuit'] as Lighting[]).map((x) => <button key={x} className={'btn sm' + (l === x ? ' on' : '')} data-testid={'light-' + x} onClick={() => set(x)}>{x === 'jour' ? 'Jour' : x === 'soir' ? 'Soir' : 'Nuit'}</button>)}</div>;
}

export function WalkOverlay() {
  const setView = useStore((s) => s.setView);
  const [st, setSt] = useState<{ touring: boolean } | null>(null);
  const [vr, setVr] = useState(false);
  const [touch] = useState(() => matchMedia('(hover: none)').matches);
  const joy = useRef<HTMLDivElement>(null), [knob, setKnob] = useState({ x: 0, y: 0 }), jid = useRef<number | null>(null);
  useEffect(() => { void Engine.vrSupported().then(setVr); const t = setInterval(() => setSt(viewApi.engine?.walkState() ?? null), 250); return () => clearInterval(t); }, []);
  const joyMove = (e: React.PointerEvent) => {
    if (jid.current !== e.pointerId) return; const r = joy.current!.getBoundingClientRect(), R = r.width / 2;
    let x = (e.clientX - r.left - R) / R, y = (e.clientY - r.top - R) / R; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    setKnob({ x, y }); viewApi.engine?.setJoystick(x, y);
  };
  const joyEnd = () => { jid.current = null; setKnob({ x: 0, y: 0 }); viewApi.engine?.setJoystick(0, 0); };
  return <>
    <div className="walkbar" data-testid="walk-bar">
      <b>Visite immersive</b>
      <button className={'btn sm' + (st?.touring ? ' on' : '')} data-testid="walk-tour" onClick={() => (st?.touring ? viewApi.engine?.stopTour() : viewApi.engine?.startTour())}><Icon n="walk" />{st?.touring ? 'Arrêter la visite' : 'Visite automatique'}</button>
      <LightingSwitch />
      {vr && <button className="btn sm" data-testid="walk-vr" onClick={() => void viewApi.engine?.enterVR()}><Icon n="eye" />Casque VR</button>}
      <button className="btn sm" data-testid="walk-exit" onClick={() => setView('orbit')}><Icon n="x" />Quitter</button>
    </div>
    <div className="walkhint">{touch
      ? <>Joystick : avancer · glisser ailleurs : regarder autour</>
      : <><span className="kbd">Z</span><span className="kbd">Q</span><span className="kbd">S</span><span className="kbd">D</span> ou flèches : marcher · <span className="kbd">Maj</span> : plus vite · clic dans la vue : regarder à la souris (<span className="kbd">Échap</span> pour libérer)</>}
      <div className="muted small">Hauteur des yeux 1,62 m · on ne traverse ni les murs ni les meubles.</div></div>
    {touch && <div className="joy" ref={joy} data-testid="walk-joy"
      onPointerDown={(e) => { jid.current = e.pointerId; try { (e.target as Element).setPointerCapture(e.pointerId); } catch { /* */ } joyMove(e); }} onPointerMove={joyMove} onPointerUp={joyEnd} onPointerCancel={joyEnd}>
      <i style={{ transform: `translate(${knob.x * 34}px, ${knob.y * 34}px)` }} /></div>}
  </>;
}
