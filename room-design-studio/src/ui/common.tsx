import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

const P: Record<string, string> = {
  leaf: 'M5 19c0-9 6-14 15-15-1 9-6 15-15 15zM5 19l8-8', tv: 'M3 6h18v11H3zM8 21h8M12 17v4', star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z', link: 'M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1', search: 'M11 18a7 7 0 100-14 7 7 0 000 14zM20 20l-4-4', filter: 'M4 5h16l-6 8v6l-4-2v-4z', compare: 'M9 4v16M15 4v16M4 8h5M15 16h5M4 16h5M15 8h5', edit: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4', heart: 'M12 20s-7-4.4-7-10a4 4 0 017-2.6A4 4 0 0119 10c0 5.6-7 10-7 10z', tag: 'M3 12V4h8l10 10-8 8zM7.5 8.5h.01', list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01', drag: 'M9 5h.01M15 5h.01M9 12h.01M15 12h.01M9 19h.01M15 19h.01',
  sun: 'M12 16a4 4 0 100-8 4 4 0 000 8M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4', moon: 'M20 14.5A8 8 0 019.5 4a8 8 0 1010.5 10.5z',
  home: 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10', plus: 'M12 5v14M5 12h14', box: 'M21 8l-9-5-9 5v8l9 5 9-5zM3 8l9 5 9-5M12 13v8',
  image: 'M4 5h16v14H4zM4 15l5-5 4 4 3-3 4 4M9 9.5h.01', house: 'M3 12l9-9 9 9M5 10v10h14V10M10 20v-6h4v6', building: 'M5 21V4h9v17M14 9h5v12M8 8h3M8 12h3M8 16h3M3 21h18',
  undo: 'M9 14L4 9l5-5M4 9h10a6 6 0 010 12h-3', redo: 'M15 14l5-5-5-5M20 9H10a6 6 0 000 12h3', trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  copy: 'M9 9h11v11H9zM5 15V4h11', download: 'M12 4v12m-5-5l5 5 5-5M4 20h16', upload: 'M12 16V4m-5 5l5-5 5 5M4 20h16', camera: 'M4 8h4l2-3h4l2 3h4v12H4zM12 17a3.5 3.5 0 100-7 3.5 3.5 0 000 7',
  layers: 'M12 3l9 5-9 5-9-5zM3 13l9 5 9-5M3 17l9 5 9-5', frame: 'M4 4h16v16H4zM8 8h8v8H8z', sofa: 'M4 11V8a3 3 0 013-3h10a3 3 0 013 3v3M2 15a2 2 0 014 0v1h12v-1a2 2 0 014 0v4H2zM6 19v2M18 19v2',
  ruler: 'M3 17L17 3l4 4L7 21zM8 12l2 2M11 9l2 2M14 6l2 2', clock: 'M12 7v5l3 2M12 21a9 9 0 100-18 9 9 0 000 18', sparkle: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 17l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 100-6 3 3 0 000 6', lock: 'M6 11h12v9H6zM8 11V8a4 4 0 118 0v3', rotate: 'M20 11a8 8 0 10-2.3 5.7M20 4v7h-7',
  cube: 'M12 3l8 4.5v9L12 21l-8-4.5v-9zM12 12l8-4.5M12 12v9M12 12L4 7.5', grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z', top: 'M4 4h16v16H4zM4 10h8v10',
  walk: 'M13 4a1.5 1.5 0 110 3 1.5 1.5 0 010-3zM9 21l2-7-2-3 3-3 3 3h3M11 14l4 2v5', wall: 'M3 5h18v14H3zM3 9.5h18M3 14.5h18M9 5v4.5M15 9.5v5M9 14.5V19', check: 'M5 12l5 5 9-10',
  x: 'M6 6l12 12M18 6L6 18', back: 'M15 5l-7 7 7 7', file: 'M7 3h7l5 5v13H7zM14 3v5h5', cols: 'M4 4h16v16H4zM9.5 4v16M15 4v16', arrow: 'M5 12h14M13 6l6 6-6 6',
  light: 'M9 18h6M10 21h4M12 3a6 6 0 00-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0012 3z', door: 'M6 21V4h12v17M3 21h18M14 12h.01', pin: 'M12 21s7-6 7-12a7 7 0 10-14 0c0 6 7 12 7 12zM12 11a2 2 0 100-4 2 2 0 000 4',
};
export const Icon = ({ n, className = '' }: { n: string; className?: string }) => (
  <svg className={'ic ' + className} viewBox="0 0 24 24"><path d={P[n] ?? P.box} /></svg>
);

export function Modal({ children, onClose, wide }: { children: React.ReactNode; onClose: () => void; wide?: boolean }) {
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);
  return createPortal(<div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()} onClick={(e) => e.stopPropagation()}><div className={'card modal' + (wide ? ' wide' : '')}>{children}</div></div>, document.body);
}

/** Champ numérique : on peut taper librement, la valeur est validée à chaque frappe valide. */
export function Num({ label, value, onChange, min = -1e6, max = 1e6, step = 1, unit = 'cm', testid, disabled }: {
  label?: string; value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number; unit?: string; testid?: string; disabled?: boolean;
}) {
  const fmt = (v: number) => String(Math.round(v * 100) / 100);
  const [t, setT] = useState(fmt(value));
  useEffect(() => { if (parseFloat(t) !== Math.round(value * 100) / 100) setT(fmt(value)); /* eslint-disable-next-line */ }, [value]);
  const inner = (
    <div className="row" style={{ gap: 4 }}>
      <input type="number" data-testid={testid} disabled={disabled} value={t} step={step}
        onChange={(e) => { setT(e.target.value); const v = parseFloat(e.target.value); if (!isNaN(v) && v >= min && v <= max) onChange(v); }}
        onBlur={() => { const v = parseFloat(t); if (isNaN(v)) setT(fmt(value)); else { const c = Math.min(max, Math.max(min, v)); setT(fmt(c)); if (c !== value) onChange(c); } }} />
      {unit && <span className="muted small">{unit}</span>}
    </div>
  );
  return label ? <label className="f">{label}{inner}</label> : inner;
}
export const Seg = <T extends string>({ value, options, onChange, tid }: { value: T; options: { v: T; label: React.ReactNode }[]; onChange: (v: T) => void; tid?: string }) => (
  <div className="seg">{options.map((o) => <button key={o.v} className={o.v === value ? 'on' : ''} data-testid={tid ? tid + '-' + o.v : undefined} onClick={() => onChange(o.v)}>{o.label}</button>)}</div>
);
export const fmtDate = (t: number) => new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
export function Toast({ msg }: { msg: string | null }) { return msg ? <div className="toast" role="status">{msg}</div> : null; }
