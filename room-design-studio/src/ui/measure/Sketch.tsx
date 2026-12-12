import { wallLetter } from '../../model/geometry';
import { fmtDeg, fmtLen, realAngles, type OpeningSheet, type Precision } from '../../model/measure';

/** Croquis coté d'un contour (cm) : lettres des murs, longueurs, angles non droits, ouvertures. */
export function Sketch({ pts, prec, openings = [], highlight, testid = 'sketch', showAngles = true }: {
  pts: { x: number; z: number }[]; prec?: Precision[]; openings?: OpeningSheet[]; highlight?: number; testid?: string; showAngles?: boolean;
}) {
  if (pts.length < 2) return <div className="sketch empty muted small" data-testid={testid}>Le croquis apparaît dès que les murs sont renseignés.</div>;
  const xs = pts.map((p) => p.x), zs = pts.map((p) => p.z), minX = Math.min(...xs), maxX = Math.max(...xs), minZ = Math.min(...zs), maxZ = Math.max(...zs);
  const span = Math.max(maxX - minX, maxZ - minZ, 1), pad = span * 0.16, fs = span * 0.045;
  const ang = pts.length >= 3 ? realAngles(pts) : [];
  const n = pts.length, closed = n >= 3;
  return <svg className="sketch" data-testid={testid} viewBox={`${minX - pad} ${minZ - pad} ${maxX - minX + 2 * pad} ${maxZ - minZ + 2 * pad}`}>
    {closed && <polygon points={pts.map((p) => `${p.x},${p.z}`).join(' ')} className="sk-floor" />}
    {pts.map((p, i) => {
      if (!closed && i === n - 1) return null;
      const q = pts[(i + 1) % n], len = Math.hypot(q.x - p.x, q.z - p.z), mx = (p.x + q.x) / 2, mz = (p.z + q.z) / 2, d = [(q.x - p.x) / (len || 1), (q.z - p.z) / (len || 1)], nn = [-d[1], d[0]];
      const est = prec && prec[i] !== 'mesure';
      return <g key={i}>
        <line x1={p.x} y1={p.z} x2={q.x} y2={q.z} className={'sk-wall' + (highlight === i ? ' hl' : '') + (est ? ' est' : '')} strokeWidth={span * 0.012} />
        <text x={mx - nn[0] * fs * 1.6} y={mz - nn[1] * fs * 1.6} fontSize={fs} textAnchor="middle" dominantBaseline="middle" className="sk-len">{fmtLen(len)}</text>
        <text x={mx + nn[0] * fs * 1.3} y={mz + nn[1] * fs * 1.3} fontSize={fs * 0.9} textAnchor="middle" dominantBaseline="middle" className="sk-letter">{wallLetter(i)}</text>
        {openings.filter((o) => (o.wall ?? 0) === i && o.w <= len).map((o, k) => { const u = o.offset ?? (len - o.w) / 2, a = [p.x + d[0] * u, p.z + d[1] * u], b = [a[0] + d[0] * o.w, a[1] + d[1] * o.w];
          return <line key={k} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} className={/porte|baie|placard|passage/.test(o.type) ? 'sk-door' : 'sk-win'} strokeWidth={span * 0.022} />; })}
      </g>;
    })}
    {showAngles && closed && pts.map((p, i) => Math.abs(ang[i] - 90) > 0.5 && <text key={'a' + i} x={p.x} y={p.z} fontSize={fs * 0.85} className="sk-ang" textAnchor="middle" dy={-fs * 0.5}>{fmtDeg(ang[i])}</text>)}
  </svg>;
}
