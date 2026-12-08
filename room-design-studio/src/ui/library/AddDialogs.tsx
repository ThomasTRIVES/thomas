// Ajout d'un objet depuis des photos ou depuis un lien Internet.
import { useEffect, useRef, useState } from 'react';
import { type LibObject, allSubs, colorFamily, nearestColorName, newObject, subOf } from '../../model/library';
import type { ProductInfo } from '../../model/productExtract';
import { storeImage, useLibrary } from '../../store/library';
import { putBlob } from '../../store/storage';
import { libId } from '../../model/library';
import { Icon, Modal } from '../common';
import { apiStatus, blobToB64, dominantColor, fmtPrice } from './util';
import { parseModel } from '../../three/models';

// ── Depuis une photo ───────────────────────────────────────────────────────
interface Analysis { color?: string; ai?: Record<string, unknown>; aiError?: string }

export function AddFromPhoto({ onClose, onReady }: { onClose: () => void; onReady: (o: LibObject) => void }) {
  const meta = useLibrary((s) => s.meta);
  const [files, setFiles] = useState<File[]>([]); const [urls, setUrls] = useState<string[]>([]);
  const [ai, setAi] = useState<boolean | null>(null); const [busy, setBusy] = useState(''); const [res, setRes] = useState<Analysis | null>(null);
  const [hint, setHint] = useState(''); const [sub, setSub] = useState('');
  const pick = useRef<HTMLInputElement>(null), cam = useRef<HTMLInputElement>(null);
  useEffect(() => { void apiStatus().then((s) => setAi(s.ai)); }, []);
  useEffect(() => { const u = files.map((f) => URL.createObjectURL(f)); setUrls(u); return () => u.forEach(URL.revokeObjectURL); }, [files]);
  const add = (l: FileList | null) => { if (!l) return; const arr = Array.from(l).filter((x) => x.type.startsWith('image/')); setFiles((f) => [...f, ...arr].slice(0, 8)); setRes(null); };

  const analyse = async () => {
    setBusy('Analyse des couleurs…'); const r: Analysis = {};
    r.color = (await dominantColor(files[0])) ?? undefined;
    if (ai) {
      setBusy("Analyse IA des photos…");
      try {
        const images = [];
        for (const f of files.slice(0, 4)) { const small = await shrink(f); images.push({ media_type: 'image/jpeg', data: await blobToB64(small) }); }
        const subcats = allSubs(meta).map((s) => `${s.id}: ${s.label}`).join(' ; ');
        const resp = await fetch('api/analyze', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ images, subcats, hint }) });
        const j = await resp.json(); if (j.ok) r.ai = j.sheet; else r.aiError = j.error;
      } catch { r.aiError = 'Service IA injoignable.'; }
    }
    setRes(r); setBusy('');
    if (r.ai?.subcategory && subOf(meta, String(r.ai.subcategory))) setSub(String(r.ai.subcategory));
  };

  const create = async () => {
    setBusy('Enregistrement des photos…');
    const photos: string[] = []; for (const f of files) photos.push(await storeImage(f));
    const s = subOf(meta, sub) ?? subOf(meta, 'objets-deco')!;
    const a = res?.ai as Record<string, any> | undefined;
    const dimsRead = a?.dims_visible && (a.width_cm || a.depth_cm || a.height_cm || a.diameter_cm);
    const color = (a?.color_hex && /^#[0-9a-f]{6}$/i.test(a.color_hex) ? a.color_hex : res?.color) ?? s.color;
    const o = newObject(meta, s.id, {
      origin: 'photo', photos, color, colorName: a?.color_name || (res?.color ? nearestColorName(res.color) : ''),
      name: a?.name || '', material: a?.material || '', style: a?.style || '', brand: a?.brand || '', model: a?.model || '',
      price: typeof a?.price_eur === 'number' ? a.price_eur : null,
      w: dimsRead ? a.width_cm ?? null : null, d: dimsRead ? a.depth_cm ?? null : null, h: dimsRead ? a.height_cm ?? null : null, diameter: dimsRead ? a.diameter_cm ?? null : null,
      dimSource: dimsRead ? 'estime' : 'inconnu',
      dimNote: dimsRead ? `Lues sur l'image par l'IA (« ${a.dims_text} ») — à vérifier avant de t'en servir.` : undefined,
      notes: a ? `Fiche préremplie par l'IA (confiance ${a.confidence}) — vérifie chaque champ.${a.remarks ? ' ' + a.remarks : ''}` : '',
    });
    setBusy(''); onReady(o);
  };

  return <Modal onClose={onClose} wide>
    <div data-testid="add-photo">
      <h2>Ajouter depuis une photo</h2>
      <p className="muted small">Photos de l'objet, capture d'écran d'un produit ou photo prise avec ton téléphone. Plusieurs photos du même objet sont possibles.</p>
      <div className="row" style={{ flexWrap: 'wrap', margin: '10px 0' }}>
        <button className="btn" onClick={() => pick.current?.click()} data-testid="ap-pick"><Icon n="image" />Choisir des photos / captures</button>
        <button className="btn" onClick={() => cam.current?.click()}><Icon n="camera" />Prendre une photo</button>
        <input ref={pick} type="file" accept="image/*" multiple hidden data-testid="ap-input" onChange={(e) => { add(e.target.files); e.target.value = ''; }} />
        <input ref={cam} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { add(e.target.files); e.target.value = ''; }} />
      </div>
      {!!urls.length && <div className="sphotos">{urls.map((u, i) => <div key={u} className={'sthumb' + (i === 0 ? ' main' : '')}><img src={u} alt="" /><div className="acts"><button className="btn sm danger" onClick={() => setFiles(files.filter((_, k) => k !== i))}><Icon n="x" /></button></div></div>)}</div>}
      <div className={'note' + (ai ? '' : ' warn')} style={{ marginTop: 10 }} data-testid="ap-ai-state">
        {ai === null ? 'Vérification des services…' : ai
          ? <>Analyse IA disponible : elle propose le type, la catégorie, la forme, la couleur, le matériau, le style, et la marque seulement si elle est lisible. Les dimensions ne sont reprises que si elles sont <b>écrites</b> sur l'image.</>
          : <><b>Analyse IA non configurée</b> sur ce serveur : l'app calcule seulement la couleur dominante sur ton appareil. Tu remplis le reste de la fiche (type, matériau, marque…). Pour activer l'IA, il faut ajouter une clé API au serveur Cloudflare (voir la documentation).</>}
      </div>
      {ai && <label className="f" style={{ marginTop: 8 }}>Indication facultative pour l'IA<input type="text" value={hint} onChange={(e) => setHint(e.target.value)} placeholder="Ex. « fauteuil de mon salon », « capture du site Maisons du Monde »" /></label>}
      {res && <div className="card" style={{ padding: 12, marginTop: 10 }} data-testid="ap-result">
        {res.color && <div className="row small"><span className="sw" style={{ background: res.color, width: 22, height: 22, borderRadius: 6, border: '1px solid var(--line)' }} />Couleur dominante (calcul local) : <b>{nearestColorName(res.color)}</b> <span className="muted">({colorFamily(res.color)}, {res.color})</span></div>}
        {res.aiError && <div className="note warn small" style={{ marginTop: 6 }}>IA : {res.aiError} — tu peux remplir la fiche à la main.</div>}
        {res.ai && <div className="small" style={{ marginTop: 6, lineHeight: 1.6 }}>IA : <b>{String(res.ai.name)}</b> · {String(res.ai.object_type)} · {String(res.ai.material)} · {String(res.ai.style)}{res.ai.brand ? ` · marque lisible : ${res.ai.brand}` : ''} · confiance {String(res.ai.confidence)}<br />{res.ai.dims_visible ? `Dimensions lues sur l'image : ${res.ai.dims_text}` : 'Dimensions à renseigner (non visibles sur la photo).'}</div>}
        {!res.ai && <div className="muted small" style={{ marginTop: 6 }}>Dimensions à renseigner.</div>}
      </div>}
      <label className="f" style={{ marginTop: 10 }}>Catégorie de l'objet<select value={sub} data-testid="ap-sub" onChange={(e) => setSub(e.target.value)}><option value="">— choisir —</option>{allSubs(meta).map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select></label>
      {busy && <div className="muted small" style={{ marginTop: 8 }}>{busy}</div>}
      <div className="row" style={{ justifyContent: 'flex-end', marginTop: 14 }}>
        <button className="btn" onClick={onClose}>Annuler</button>
        <button className="btn" disabled={!files.length || !!busy} data-testid="ap-analyse" onClick={() => void analyse()}><Icon n="sparkle" />Analyser</button>
        <button className="btn primary" disabled={!files.length || !!busy} data-testid="ap-next" onClick={() => void create()}><Icon n="edit" />Compléter la fiche</button>
      </div>
    </div>
  </Modal>;
}

async function shrink(f: Blob, max = 1100): Promise<Blob> {
  const bmp = await createImageBitmap(f); const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height); bmp.close();
  return new Promise((res) => c.toBlob((b) => res(b ?? f), 'image/jpeg', 0.85));
}

// ── Depuis un lien ─────────────────────────────────────────────────────────
const SRC_LABEL: Record<string, string> = { jsonld: 'données structurées de la page', og: 'métadonnées de partage', meta: 'en-tête de la page', texte: 'texte de la page' };

/** Devine la sous-catégorie à partir du nom / de la catégorie du site (simple correspondance de mots). */
function guessSub(p: ProductInfo, subs: ReturnType<typeof allSubs>): string {
  const t = `${p.category ?? ''} ${p.name ?? ''}`.toLowerCase();
  const rules: [RegExp, string][] = [[/bureau|desk/, 'bureaux'], [/table basse|coffee/, 'tables-basses'], [/chevet/, 'chevets'], [/table/, 'tables-manger'], [/fauteuil|armchair/, 'fauteuils'], [/chaise|tabouret|chair/, 'chaises'],
    [/canap|sofa/, 'canapes'], [/\blit\b|lits|bed\b|sommier/, 'lits'], [/commode/, 'commodes'], [/armoire|penderie|wardrobe/, 'armoires'], [/biblioth/, 'bibliotheques'], [/étagère|etagere|shelf/, 'etageres'],
    [/meuble tv|banc tv|tv bench/, 'meubles-tv'], [/rangement|caisson|storage/, 'rangements'], [/miroir|mirror/, 'miroirs'], [/cadre|frame/, 'cadres'], [/tableau|toile|poster|affiche/, 'tableaux'],
    [/suspension|pendant/, 'suspensions'], [/lampadaire|floor lamp/, 'luminaires'], [/lampe|lamp/, 'lampes'], [/bougie|candle/, 'bougies'], [/vase/, 'vases'], [/sculpture|statue/, 'sculptures'],
    [/cactus|succulente/, 'cactus'], [/plante|plant/, 'interieur'], [/jardinière/, 'jardinieres'], [/cache-pot|pot de fleur|\bpot\b/, 'pots'], [/tapis|rug/, 'tapis'], [/rideau|voilage|curtain/, 'rideaux'],
    [/coussin|cushion/, 'coussins'], [/plaid|throw/, 'plaids'], [/housse de couette|drap|parure|linge de lit/, 'linge-lit'], [/télévi|televi|\btv\b/, 'televisions'], [/écran|monitor/, 'ecrans'],
    [/ordinateur|computer|pc\b/, 'ordinateurs'], [/enceinte|speaker|audio/, 'audio'], [/réfrigérateur|lave|four|frigo|micro-ondes/, 'electromenager'], [/parasol/, 'parasols']];
  for (const [re, id] of rules) if (re.test(t) && subs.some((s) => s.id === id)) return id;
  return 'objets-deco';
}

export function AddFromLink({ onClose, onReady }: { onClose: () => void; onReady: (o: LibObject) => void }) {
  const meta = useLibrary((s) => s.meta);
  const [url, setUrl] = useState(''); const [busy, setBusy] = useState(''); const [err, setErr] = useState<{ msg: string; blocked?: boolean } | null>(null);
  const [p, setP] = useState<ProductInfo | null>(null); const [keep, setKeep] = useState<Set<string>>(new Set()); const [take3d, setTake3d] = useState(true);
  const fetchIt = async () => {
    setErr(null); setP(null); setBusy('Lecture de la page produit…');
    try {
      const r = await fetch('api/product?url=' + encodeURIComponent(url.trim())); const j = await r.json().catch(() => null);
      if (!j) setErr({ msg: "Service d'import indisponible (es-tu hors connexion ?)." });
      else if (!j.ok) setErr({ msg: j.error, blocked: j.blocked });
      else if (!j.found) setErr({ msg: "Aucune information produit exploitable n'a été trouvée sur cette page.", blocked: true });
      else { setP(j.product); setKeep(new Set(j.product.images.slice(0, 4))); }
    } catch { setErr({ msg: "Service d'import indisponible (es-tu hors connexion ?)." }); }
    setBusy('');
  };
  const manual = () => onReady(newObject(meta, 'objets-deco', { url: url.trim(), origin: 'lien', notes: "Saisie manuelle : la récupération automatique n'a pas fonctionné pour ce site." }));
  const create = async () => {
    if (!p) return; const photos: string[] = []; const fails: string[] = [];
    let i = 0;
    for (const im of p.images.filter((x) => keep.has(x))) {
      setBusy(`Téléchargement des photos (${++i}/${keep.size})…`);
      try { const r = await fetch('api/image?url=' + encodeURIComponent(im)); if (!r.ok) throw 0; photos.push(await storeImage(await r.blob())); } catch { fails.push(im); }
    }
    let model3d: LibObject['model3d'];
    if (take3d && p.models3d.length) {
      setBusy('Téléchargement du modèle 3D…');
      try {
        const r = await fetch('api/model?url=' + encodeURIComponent(p.models3d[0])); if (!r.ok) throw 0;
        const b = await r.blob(); await parseModel(await b.arrayBuffer(), 'glb');
        const id = libId('lmd'); await putBlob(id, b); model3d = { blobId: id, name: `Modèle 3D publié par ${p.site}`, format: 'glb' };
      } catch { fails.push('modèle 3D'); }
    }
    const sub = guessSub(p, allSubs(meta)); const s = subOf(meta, sub)!;
    const hasD = !!(p.w || p.d || p.h || p.diameter);
    const o = newObject(meta, sub, {
      origin: 'lien', url: p.url, name: p.name ?? '', brand: p.brand ?? '', model: p.model ?? '', description: p.description ?? '',
      price: p.price ?? null, currency: p.currency || 'EUR', material: p.material ?? '', colorName: p.color ?? '', photos, model3d,
      w: p.w ?? null, d: p.d ?? null, h: p.h ?? null, diameter: p.diameter ?? null, weight: p.weight ?? null,
      dimSource: !hasD ? 'inconnu' : p.sources.dims === 'jsonld' ? 'fabricant' : p.dimsNote ? 'estime' : 'fabricant',
      dimNote: hasD ? `Récupérées depuis ${p.site} (${SRC_LABEL[p.sources.dims ?? 'texte']}).${p.dimsNote ? ' ' + p.dimsNote : ''} Vérifie avant achat.` : undefined,
      color: photos[0] ? (await dominantFromId(photos[0])) ?? s.color : s.color,
      notes: fails.length ? `Éléments non récupérés : ${fails.length}.` : '',
    });
    setBusy(''); onReady(o);
  };
  const inp = useRef<HTMLInputElement>(null); useEffect(() => inp.current?.focus(), []);
  return <Modal onClose={onClose} wide>
    <div data-testid="add-link">
      <h2>Importer depuis un lien</h2>
      <p className="muted small">Colle le lien d'une page produit (IKEA, Maisons du Monde, Amazon, Leroy Merlin, La Redoute…). L'app lit les données publiques de la page : données structurées, métadonnées, puis texte. Le lien d'origine est toujours conservé.</p>
      <div className="row" style={{ marginTop: 8 }}>
        <input ref={inp} type="url" placeholder="https://www.exemple.fr/produit/…" value={url} data-testid="al-url" onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && url.trim() && void fetchIt()} />
        <button className="btn primary" disabled={!url.trim() || !!busy} data-testid="al-go" onClick={() => void fetchIt()}><Icon n="download" />Récupérer</button>
      </div>
      {busy && <div className="muted small" style={{ marginTop: 8 }} data-testid="al-busy">{busy}</div>}
      {err && <div className="note warn" style={{ marginTop: 10 }} data-testid="al-err"><b>Import automatique impossible.</b> {err.msg}{err.blocked ? ' Certains sites bloquent la lecture automatique de leurs pages.' : ''}
        <div style={{ marginTop: 8 }}><button className="btn sm" data-testid="al-manual" onClick={manual}><Icon n="edit" />Saisir la fiche à la main (lien conservé)</button></div></div>}
      {p && <div className="card" style={{ padding: 14, marginTop: 12 }} data-testid="al-result">
        <b>{p.name ?? 'Sans nom'}</b> <span className="muted small">— {p.site}</span>
        <table className="ktable small"><tbody>
          <tr><td>Marque</td><td>{p.brand || <i className="muted">non trouvée</i>}</td></tr>
          <tr><td>Référence</td><td>{p.model || <i className="muted">non trouvée</i>}</td></tr>
          <tr><td>Prix</td><td data-testid="al-price">{p.price != null ? fmtPrice(p.price, p.currency) : <i className="muted">non trouvé</i>}</td></tr>
          <tr><td>Dimensions</td><td data-testid="al-dims">{p.w || p.d || p.h || p.diameter ? `${p.w ?? '?'} × ${p.d ?? '?'} × ${p.h ?? '?'} cm${p.diameter ? ` · Ø ${p.diameter} cm` : ''} (${SRC_LABEL[p.sources.dims ?? 'texte']})` : <i className="muted">Dimensions à renseigner (absentes des données de la page)</i>}</td></tr>
          <tr><td>Poids</td><td>{p.weight ? `${p.weight} kg` : <i className="muted">non trouvé</i>}</td></tr>
          <tr><td>Matériau / couleur</td><td>{[p.material, p.color].filter(Boolean).join(' · ') || <i className="muted">non trouvés</i>}</td></tr>
          <tr><td>Modèle 3D</td><td>{p.models3d.length ? <label className="row"><input type="checkbox" style={{ width: 'auto' }} checked={take3d} data-testid="al-3d" onChange={(e) => setTake3d(e.target.checked)} />Modèle 3D publié par le site, à importer</label> : <i className="muted">aucun</i>}</td></tr>
        </tbody></table>
        {p.description && <p className="muted small" style={{ maxHeight: 60, overflow: 'auto' }}>{p.description}</p>}
        {!!p.images.length && <><div className="small" style={{ margin: '8px 0 4px' }}>Photos à garder ({keep.size}/{p.images.length})</div>
          <div className="sphotos">{p.images.map((im) => <button key={im} className={'sthumb pick' + (keep.has(im) ? ' main' : '')} onClick={() => { const k = new Set(keep); if (k.has(im)) k.delete(im); else k.add(im); setKeep(k); }}><img src={im} alt="" referrerPolicy="no-referrer" loading="lazy" /></button>)}</div></>}
        <div className="row" style={{ justifyContent: 'flex-end', marginTop: 12 }}><button className="btn primary" disabled={!!busy} data-testid="al-create" onClick={() => void create()}><Icon n="edit" />Vérifier et compléter la fiche</button></div>
      </div>}
    </div>
  </Modal>;
}

async function dominantFromId(id: string) {
  const { getBlob } = await import('../../store/storage'); const b = await getBlob(id); return b ? dominantColor(b) : null;
}
