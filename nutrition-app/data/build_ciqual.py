#!/usr/bin/env python3
"""
Construit web/public/data/ciqual.json à partir de la table Ciqual 2025 (ANSES), licence CC BY 4.0.
Source : https://zenodo.org/records/17550133  (fichiers alim_*.xml, alim_grp_*.xml, compo_*.xml)

Usage : python3 data/build_ciqual.py <dossier contenant alim.xml alim_grp.xml compo.xml> web/public/data/ciqual.json

Règles de conversion (documentées, aucune valeur inventée) :
  - « - » (non renseigné)  -> null  (valeur inconnue, jamais remplacée par 0)
  - « traces »             -> 0
  - « < x »                -> 0 et l'aliment reçoit le drapeau censored=1 (la vraie valeur est < x)
  - virgule décimale       -> point
"""
import json, re, sys, xml.etree.ElementTree as ET
from pathlib import Path

src, out = Path(sys.argv[1]), Path(sys.argv[2])
CONST = {  # code Ciqual -> champ
    '328': 'kcal', '25000': 'protein', '25003': 'protein_n625', '31000': 'carbs',
    '40000': 'fat', '34100': 'fiber', '32000': 'sugars', '40302': 'sat_fat', '10004': 'salt',
}

def parse_val(raw):
    t = (raw or '').strip()
    if t in ('', '-'): return None, False
    if t == 'traces': return 0.0, False
    cens = t.startswith('<')
    t = t.lstrip('<').strip().replace(',', '.')
    try: v = float(t)
    except ValueError: return None, False
    return (0.0, True) if cens else (v, False)

groups = {}
for g in ET.parse(src / 'alim_grp.xml').getroot().iter('ALIM_GRP'):
    groups.setdefault(g.findtext('alim_grp_code').strip(), g.findtext('alim_grp_nom_fr').strip())

foods = {}
for a in ET.parse(src / 'alim.xml').getroot().iter('ALIM'):
    code = int(a.findtext('alim_code').strip())
    foods[code] = {
        'code': code, 'fr': (a.findtext('alim_nom_fr') or '').strip(), 'en': (a.findtext('alim_nom_eng') or '').strip(),
        'grp': (a.findtext('alim_grp_code') or '').strip(), 'v': {}, 'censored': 0,
    }

for _, el in ET.iterparse(src / 'compo.xml', events=('end',)):
    if el.tag != 'COMPO': continue
    cc = el.findtext('const_code').strip()
    if cc in CONST:
        code = int(el.findtext('alim_code').strip())
        v, cens = parse_val(el.findtext('teneur'))
        f = foods.get(code)
        if f is not None:
            f['v'][CONST[cc]] = v
            f['censored'] |= int(cens)
    el.clear()

FIELDS = ['kcal', 'protein', 'carbs', 'fat', 'fiber', 'sugars', 'sat_fat', 'salt']
rows = []
for f in sorted(foods.values(), key=lambda x: x['code']):
    v = f['v']
    protein = v.get('protein') if v.get('protein') is not None else v.get('protein_n625')
    vals = [v.get('kcal'), protein, v.get('carbs'), v.get('fat'), v.get('fiber'), v.get('sugars'), v.get('sat_fat'), v.get('salt')]
    rows.append([f['code'], f['fr'], f['en'], f['grp'], f['censored']] + [None if x is None else round(x, 3) for x in vals])

doc = {
    'source': 'Anses. 2025. Table de composition nutritionnelle des aliments Ciqual.',
    'url': 'https://ciqual.anses.fr/', 'licence': 'CC BY 4.0', 'version': '2025-11-03',
    'unit': 'pour 100 g de partie comestible',
    'groups': groups,
    'fields': ['code', 'fr', 'en', 'grp', 'censored'] + FIELDS,
    'foods': rows,
}
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text(json.dumps(doc, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
complete = sum(1 for r in rows if None not in r[5:9])
print(f'{len(rows)} aliments, {complete} avec kcal+protéines+glucides+lipides complets, taille {out.stat().st_size/1024:.0f} Ko')
