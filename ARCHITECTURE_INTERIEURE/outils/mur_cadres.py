#!/usr/bin/env python3
"""Calculateur de mur de cadres (cm). Usage :
  python3 mur_cadres.py --largeur 300 --hauteur 250 [--cadre 50 70] [--ecart 8]
        [--marge-min 20] [--centre-oeil 145] [--paysage] [--obstacle x y l h]... [--svg-dir DIR]
Lister toutes les grilles possibles, calculer écarts/marges, produire des SVG cotés.
Les obstacles (prise, radiateur...) : x,y = coin bas-gauche depuis le coin bas-gauche du mur."""
import argparse, os

def grilles(W, H, fw, fh, gap, marge, n_min):
    out = []
    for c in range(1, int(W // fw) + 1):
        for r in range(1, int(H // fh) + 1):
            tw, th = c*fw + (c-1)*gap, r*fh + (r-1)*gap
            mx, my = (W - tw)/2, (H - th)/2
            if mx < marge or my < marge: continue
            out.append(dict(c=c, r=r, n=c*r, tw=tw, th=th, mx=mx, my=my))
    return sorted(out, key=lambda g: (-g['n'], g['r']))

def svg_grille(W, H, fw, fh, gap, g, titre, obstacles, centre_oeil, nperso=0, nplayers=0, nfut=0, path="out.svg"):
    S = 2.0  # px par cm
    pad = 60
    w, h = W*S + 2*pad, H*S + 2*pad
    def X(x): return pad + x*S
    def Y(y): return pad + (H - y)*S   # y mesuré depuis le sol
    s = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" font-family="sans-serif" font-size="11">',
         f'<rect width="100%" height="100%" fill="#fafafa"/>',
         f'<text x="{pad}" y="22" font-size="14" font-weight="bold">{titre}</text>',
         f'<rect x="{X(0)}" y="{Y(H)}" width="{W*S}" height="{H*S}" fill="#fff" stroke="#222" stroke-width="2"/>']
    for (ox, oy, ow, oh) in obstacles:
        s.append(f'<rect x="{X(ox)}" y="{Y(oy+oh)}" width="{ow*S}" height="{oh*S}" fill="#f3c6c6" stroke="#a33"/>')
    x0 = g['mx']; y0 = g['my']   # grille centrée dans le mur
    idx = 0
    for r in range(g['r']):
        for c in range(g['c']):
            x = x0 + c*(fw+gap); ytop = H - (y0 + r*(fh+gap))  # haut du cadre depuis le sol
            y = ytop - fh
            idx += 1
            if idx <= nperso: col, lab = "#c9d7f2", "P"
            elif idx <= nperso + nplayers: col, lab = "#d9ead3", "J"
            elif idx <= nperso + nplayers + nfut: col, lab = "#fff2cc", "J+"
            else: col, lab = "#eeeeee", "libre"
            s.append(f'<rect x="{X(x)}" y="{Y(y+fh)}" width="{fw*S}" height="{fh*S}" fill="{col}" stroke="#333"/>')
            s.append(f'<text x="{X(x)+fw*S/2}" y="{Y(y+fh)+fh*S/2}" text-anchor="middle">{idx} · {lab}</text>')
    if centre_oeil:
        s.append(f'<line x1="{X(0)}" x2="{X(W)}" y1="{Y(centre_oeil)}" y2="{Y(centre_oeil)}" stroke="#d33" stroke-dasharray="6 4"/>')
        s.append(f'<text x="{X(W)-4}" y="{Y(centre_oeil)-4}" text-anchor="end" fill="#d33">{centre_oeil} cm (centre visuel)</text>')
    s.append(f'<text x="{X(W/2)}" y="{Y(0)+30}" text-anchor="middle">Mur : {W} × {H} cm · écart {gap} cm · marges G/D {g["mx"]:.1f} · haut/bas {g["my"]:.1f}</text>')
    s.append('</svg>')
    open(path, 'w').write("\n".join(s))

def main():
    p = argparse.ArgumentParser()
    p.add_argument('--largeur', type=float, required=True)
    p.add_argument('--hauteur', type=float, required=True)
    p.add_argument('--cadre', type=float, nargs=2, default=[50, 70])
    p.add_argument('--paysage', action='store_true')
    p.add_argument('--ecart', type=float, default=8)
    p.add_argument('--marge-min', type=float, default=20)
    p.add_argument('--centre-oeil', type=float, default=145)
    p.add_argument('--min', type=int, default=12)
    p.add_argument('--obstacle', type=float, nargs=4, action='append', default=[])
    p.add_argument('--perso', type=int, default=4)
    p.add_argument('--joueurs', type=int, default=8)
    p.add_argument('--futurs', type=int, default=1)
    p.add_argument('--svg-dir')
    a = p.parse_args()
    fw, fh = a.cadre
    if a.paysage: fw, fh = fh, fw
    gs = grilles(a.largeur, a.hauteur, fw, fh, a.ecart, a.marge_min, a.min)
    print(f"Mur {a.largeur}×{a.hauteur} cm, cadre {fw}×{fh}, écart {a.ecart}, marge min {a.marge_min}")
    print("Max théorique (sans écart ni marge) :", int(a.largeur//fw) * int(a.hauteur//fh))
    if not gs: print("Aucune grille ≥ contraintes. Réduire écart/marge ou changer d'orientation."); return
    for g in gs[:8]:
        print(f"  {g['c']} col × {g['r']} lig = {g['n']:>2} cadres | bloc {g['tw']:.0f}×{g['th']:.0f} | marges G/D {g['mx']:.1f}, H/B {g['my']:.1f}")
    if a.svg_dir:
        os.makedirs(a.svg_dir, exist_ok=True)
        for i, g in enumerate(gs[:3], 1):
            svg_grille(a.largeur, a.hauteur, fw, fh, a.ecart, g, f"Option {i} : grille {g['c']}×{g['r']} ({g['n']} cadres)",
                       [tuple(o) for o in a.obstacle], a.centre_oeil, a.perso, a.joueurs, a.futurs,
                       os.path.join(a.svg_dir, f"option_{i}_{g['c']}x{g['r']}.svg"))
        print("SVG écrits dans", a.svg_dir)
if __name__ == '__main__': main()
