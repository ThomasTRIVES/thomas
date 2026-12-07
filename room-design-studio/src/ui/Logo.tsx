// Logo ROOM DESIGN STUDIO : coin de pièce isométrique, cadre de maillot au mur, cote d'architecte.
export function LogoMark({ size = 32, rx = 112 }: { size?: number; rx?: number }) {
  return <svg width={size} height={size} viewBox="0 0 512 512" aria-hidden="true" className="logomark">
    <rect width="512" height="512" rx={rx} fill="#1c1c1e" />
    <g transform="translate(256 230) scale(1.0) translate(-256 -256)">
  <polygon points="256.0,280.0 116.0,360.0 256.0,440.0 396.0,360.0" fill="#b89f7e"/>
  <polygon points="256.0,100.0 116.0,180.0 116.0,360.0 256.0,280.0" fill="#efe7da"/>
  <polygon points="256.0,100.0 396.0,180.0 396.0,360.0 256.0,280.0" fill="#d9ccb6"/>
  <polyline points="116.0,180.0 256.0,100.0 396.0,180.0" fill="none" stroke="#fbfaf7" strokeWidth="6" strokeLinejoin="round"/>
  <polygon points="298.0,164.0 348.4,192.8 348.4,292.8 298.0,264.0" fill="#1c1c1e"/>
  <polygon points="306.4,180.8 340.0,200.0 340.0,276.0 306.4,256.8" fill="#f6f1e8"/>
  <polygon points="314.8,195.6 320.4,196.8 323.2,204.4 326.0,200.0 331.6,205.2 336.5,218.0 333.7,223.4 331.6,218.2 331.6,261.2 314.8,251.6 314.8,208.6 312.7,211.4 309.9,202.8" fill="#c4572b"/>
  <line x1="103" y1="382" x2="243" y2="462" stroke="#e8dfd0" strokeWidth="6" strokeLinecap="round"/>
  <line x1="96" y1="394" x2="110" y2="370" stroke="#e8dfd0" strokeWidth="6" strokeLinecap="round"/>
  <line x1="236" y1="474" x2="250" y2="450" stroke="#e8dfd0" strokeWidth="6" strokeLinecap="round"/>
</g>
  </svg>;
}
export function Logo({ size = 34 }: { size?: number }) {
  return <span className="logo" data-testid="logo"><LogoMark size={size} /><span className="wm"><b>ROOM DESIGN</b><span>STUDIO</span></span></span>;
}
