// Fiche technique d'un objet : consultation et modification de toutes les informations.
import { useEffect, useMemo, useRef, useState } from 'react';
import { DIM_SOURCE, type DimSource, type LibObject, type Mount, type OwnStatus, REPR_LABEL, ROOMS, SHAPES, SPEC_SETS, STATUS_LABEL, allSubs, allTops, dimsLabel, nearestColorName, reprOf, subOf, libId } from '../../model/library';
import { MAT_FAMILIES, allMaterials, materialOf } from '../../model/materials';
import { previewItem } from './Thumb';
import { useLibrary, storeImage, usageMap } from '../../store/library';
import { putBlob, delBlob } from '../../store/storage';
import { Icon, Modal, fmtDate } from '../common';
import { Preview3D } from './Preview3D';
import { fmtPrice, useBlobUrl } from './util';
import { modelFormat, parseModel } from '../../three/models';

const numOrNull = (s: string) => { const v = parseFloat(s.replace(',', '.')); return isNaN(v) || v <= 0 ? null : v; };

function NumField({ label, value, onChange, unit = 'cm', testid }: { label: string; value: number | null; onChange: (v: number | null) => void; unit?: string; testid?: string }) {
  const [t, setT] = useState(value == null ? '' : String(value));
  useEffect(() => { if (numOrNull(t) !== value) setT(value == null ? '' : String(value)); /* eslint-disable-next-line */ }, [value]);
  return <label className="f">{label}<div className="row" style={{ gap: 4 }}><input type="text" inputMode="decimal" placeholder="—" data-testid={testid} value={t} onChange={(e) => { setT(e.target.value); onChange(numOrNull(e.target.value)); }} /><span className="muted small">{unit}</span></div></label>;
}

function Thumb({ id, main, onMain, onDel }: { id: string; main: boolean; onMain: () => void; onDel: () => void }) {
  const url = useBlobUrl(id);
  return <div className={'sthumb' + (main ? ' main' : '')}>{url && <img src={url} alt="" />}
    <div className="acts">{!main && <button className="btn sm" title="Photo principale" onClick={onMain}><Icon n="star" /></button>}<button className="btn sm danger" title="Retirer" onClick={onDel}><Icon n="x" /></button></div>{main && <span className="badge ok">Principale</span>}</div>;
}

export const sheetPreviewItem = previewItem;

export function ObjectSheet({ initial, isNew, onClose, onPlace }: { initial: LibObject; isNew?: boolean; onClose: () => void; onPlace?: (o: LibObject) => void }) {
  const { meta, save, remove, setMeta } = useLibrary();
  const [o, setO] = useState<LibObject>(initial);
  const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  const [usage, setUsage] = useState<{ project: string; room: string }[]>([]);
  const [newList, setNewList] = useState('');
  const photoRef = useRef<HTMLInputElement>(null), camRef = useRef<HTMLInputElement>(null), modelRef = useRef<HTMLInputElement>(null);
  const up = (p: Partial<LibObject>) => setO((x) => ({ ...x, ...p }));
  const tops = allTops(meta), subs = allSubs(meta).filter((s) => s.cat === o.cat);
  const dirty = JSON.stringify(o) !== JSON.stringify(initial);
  useEffect(() => { void usageMap().then((m) => setUsage(m.get(o.id) ?? [])); }, [o.id]);
  const prevItem = useMemo(() => sheetPreviewItem(o, meta), [o, meta]);
  const dimsChanged = (p: Partial<LibObject>) => up({ ...p, dimSource: o.dimSource === 'inconnu' ? 'manuel' : o.dimSource });

  const addPhotos = async (files: FileList | null) => {
    const list = files ? Array.from(files) : []; if (!list.length) return; setBusy(true);
    const ids: string[] = []; for (const f of list) if (f.type.startsWith('image/')) ids.push(await storeImage(f));
    setO((x) => ({ ...x, photos: [...x.photos, ...ids] })); setBusy(false);
  };
  const addModel = async (f?: File) => {
    if (!f) return; const fmt = modelFormat(f.name); setErr(null);
    if (!fmt) { setErr('Format non pris en charge : utilise un fichier .glb, .gltf (intégré) ou .obj.'); return; }
    setBusy(true);
    try { await parseModel(await f.arrayBuffer(), fmt); } catch (e) { setBusy(false); setErr(`Modèle 3D illisible (${e instanceof Error ? e.message.slice(0, 120) : 'erreur'}). Un .gltf doit contenir ses textures (version « embedded ») ou utilise un .glb.`); return; }
    const id = libId('lmd'); await putBlob(id, f); if (o.model3d && o.model3d.blobId !== initial.model3d?.blobId) await delBlob(o.model3d.blobId);
    up({ model3d: { blobId: id, name: f.name, format: fmt } }); setBusy(false);
  };
  const submit = async () => {
    if (!o.name.trim()) { setErr("Donne un nom à l'objet."); return; }
    if (o.dimSource !== 'inconnu' && !o.w && !o.d && !o.h && !o.diameter) { setErr('Aucune cote saisie : choisis « Dimensions inconnues » ou renseigne les cotes.'); return; }
    const fixed: LibObject = { ...o, name: o.name.trim(), dimSource: !o.w && !o.d && !o.h && !o.diameter ? 'inconnu' : o.dimSource };
    // photos retirées : libérées du stockage
    for (const b of initial.photos) if (!fixed.photos.includes(b)) await delBlob(b);
    if (initial.model3d && initial.model3d.blobId !== fixed.model3d?.blobId) await delBlob(initial.model3d.blobId);
    await save(fixed); onClose();
  };
  const sub = subOf(meta, o.sub);
  const spec = sub?.spec ? SPEC_SETS[sub.spec] : undefined, mats = allMaterials(meta.customMaterials);
  const curMat = materialOf(o.materialId, meta.customMaterials), rooms = o.rooms?.length ? o.rooms : sub?.rooms ?? [];
  const setSpec = (k: string, v: string) => up({ specs: { ...(o.specs ?? {}), [k]: v } });

  return <Modal onClose={onClose} wide>
    <div className="sheet" data-testid="object-sheet">
      <div className="row" style={{ justifyContent: 'space-between', marginBottom: 12 }}>
        <div><h2>{isNew ? 'Nouvel objet' : 'Fiche objet'}</h2><div className="muted small">{o.demo ? <span className="badge est">Objet de démonstration</span> : null} Ajouté le {fmtDate(o.addedAt)} · origine : {({ manuel: 'saisie manuelle', photo: 'photo', lien: 'lien Internet', demo: 'démonstration', import: 'import de bibliothèque' } as const)[o.origin]}</div></div>
        <button className={'btn icon' + (o.favorite ? ' fav' : '')} title={o.favorite ? 'Retirer des favoris' : 'Ajouter aux favoris'} data-testid="sheet-fav" onClick={() => up({ favorite: !o.favorite })}><Icon n="heart" /></button>
      </div>
      <div className="sheet-grid">
        <div className="stack">
          <div className="sphotos">{o.photos.map((p, i) => <Thumb key={p} id={p} main={i === 0} onMain={() => up({ photos: [p, ...o.photos.filter((x) => x !== p)] })} onDel={() => up({ photos: o.photos.filter((x) => x !== p) })} />)}
            <div className="sadd"><button className="btn sm" onClick={() => photoRef.current?.click()} data-testid="sheet-add-photo"><Icon n="image" />Photos</button><button className="btn sm" onClick={() => camRef.current?.click()}><Icon n="camera" />Appareil photo</button></div></div>
          <input ref={photoRef} type="file" accept="image/*" multiple hidden data-testid="sheet-photo-input" onChange={(e) => { void addPhotos(e.target.files); e.target.value = ''; }} />
          <input ref={camRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { void addPhotos(e.target.files); e.target.value = ''; }} />
          <div className="card" style={{ overflow: 'hidden' }}>
            <Preview3D item={prevItem} />
            <div className="small muted" style={{ padding: '6px 10px', lineHeight: 1.5 }}>
              {o.model3d ? <>Modèle 3D importé « {o.model3d.name} », mis aux cotes de la fiche.</> : <>Représentation géométrique simplifiée aux proportions de la fiche — <b>pas une reproduction exacte du produit</b>.</>}
              {prevItem.dimsUnknown && <div className="note warn" style={{ marginTop: 6 }}>Dimensions à renseigner : le volume affiché est seulement indicatif ({dimsLabel({ w: prevItem.w, d: prevItem.d, h: prevItem.h, diameter: null })}).</div>}
            </div>
          </div>
          <div className="grid2">
            <label className="f">Forme 3D<select value={o.shape} data-testid="sheet-shape" onChange={(e) => up({ shape: e.target.value })}>{SHAPES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select></label>
            <label className="f">Pose<select value={o.mount} onChange={(e) => up({ mount: e.target.value as Mount })}><option value="floor">Au sol / posé</option><option value="wall">Au mur</option><option value="ceiling">Au plafond</option></select></label>
          </div>
          <div className="row" style={{ flexWrap: 'wrap' }}>
            <label className="f">Couleur 3D<input type="color" value={o.color} data-testid="sheet-color" onChange={(e) => up({ color: e.target.value, colorName: o.colorName || nearestColorName(e.target.value) })} /></label>
            <label className="f grow">Rendu<select value={o.finish ?? ''} onChange={(e) => up({ finish: e.target.value || undefined })}><option value="">Automatique</option>{['mat', 'bois', 'laque', 'metal', 'tissu', 'ceramique', 'verre'].map((f) => <option key={f}>{f}</option>)}</select></label>
          </div>
          <label className="f">Matériau (bibliothèque de matériaux)<select value={o.materialId ?? ''} data-testid="sheet-matlib" onChange={(e) => { const m = materialOf(e.target.value, meta.customMaterials); up(m ? { materialId: m.id, material: m.label, color: m.color, colorName: nearestColorName(m.color), finish: m.finish } : { materialId: undefined }); }}>
            <option value="">— Aucun —</option>{MAT_FAMILIES.map((f) => <optgroup key={f} label={f}>{mats.filter((m) => m.family === f).map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</optgroup>)}
            {mats.some((m) => m.custom) && <optgroup label="Mes matériaux">{mats.filter((m) => m.custom).map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</optgroup>}</select></label>
          <label className="f">Représentation 3D<select value={o.repr ?? ''} data-testid="sheet-repr" onChange={(e) => up({ repr: (e.target.value || undefined) as LibObject['repr'] })}>
            <option value="">Automatique ({REPR_LABEL[reprOf({ model3d: o.model3d })].short})</option><option value="simple">{REPR_LABEL.simple.label}</option><option value="detaille">{REPR_LABEL.detaille.label}</option>{o.model3d && <option value="fidele">{REPR_LABEL.fidele.label}</option>}</select>
            <span className="muted small" data-testid="sheet-repr-help">{REPR_LABEL[reprOf(o)].help}</span></label>
          <div className="row" style={{ flexWrap: 'wrap' }}>
            <button className="btn sm" onClick={() => modelRef.current?.click()} data-testid="sheet-model-btn"><Icon n="cube" />{o.model3d ? 'Remplacer le modèle 3D' : 'Importer un modèle 3D (.glb, .gltf, .obj)'}</button>
            {o.model3d && <button className="btn sm ghost" onClick={() => up({ model3d: undefined })}>Revenir à la forme simple</button>}
            <input ref={modelRef} type="file" accept=".glb,.gltf,.obj,model/gltf-binary" hidden data-testid="sheet-model-input" onChange={(e) => { void addModel(e.target.files?.[0]); e.target.value = ''; }} />
          </div>
        </div>
        <div className="stack">
          <label className="f">Nom<input type="text" value={o.name} data-testid="sheet-name" onChange={(e) => up({ name: e.target.value })} placeholder="Ex. Bureau MICKE blanc" /></label>
          <div className="grid2">
            <label className="f">Catégorie<select value={o.cat} data-testid="sheet-cat" onChange={(e) => { const s = allSubs(meta).find((x) => x.cat === e.target.value); up({ cat: e.target.value, sub: s?.id ?? '', ...(s ? { shape: s.shape, mount: s.mount } : {}) }); }}>{tops.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</select></label>
            <label className="f">Sous-catégorie<select value={o.sub} data-testid="sheet-sub" onChange={(e) => { const s = subOf(meta, e.target.value); up({ sub: e.target.value, ...(s ? { shape: s.shape, mount: s.mount, ...(s.finish && !o.finish ? { finish: s.finish } : {}) } : {}) }); }}>{[...new Set(subs.map((s) => s.group ?? ''))].map((g) => g ? <optgroup key={g} label={g}>{subs.filter((s) => s.group === g).map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</optgroup> : subs.filter((s) => !s.group).map((s) => <option key={s.id} value={s.id}>{s.label}</option>))}{!subs.length && <option value="">—</option>}</select></label>
          </div>
          <div className="grid2">
            <label className="f">Marque<input type="text" value={o.brand} data-testid="sheet-brand" onChange={(e) => up({ brand: e.target.value })} /></label>
            <label className="f">Modèle / référence<input type="text" value={o.model} onChange={(e) => up({ model: e.target.value })} /></label>
          </div>
          <div className="grid2">
            <NumField label="Prix" value={o.price} unit="€" testid="sheet-price" onChange={(v) => up({ price: v })} />
            <label className="f">Lien d'achat / lien d'origine<input type="url" value={o.url} data-testid="sheet-url" onChange={(e) => up({ url: e.target.value })} placeholder="https://…" /></label>
          </div>
          {o.url && /^https?:/.test(o.url) && <a className="small" href={o.url} target="_blank" rel="noreferrer noopener"><Icon n="link" /> Ouvrir la page du produit</a>}
          <div className="dimsbox">
            <div className="row" style={{ justifyContent: 'space-between' }}><b className="small">Dimensions</b><span className="muted small mono">{dimsLabel(o)}</span></div>
            <div className="grid3">
              <NumField label="Largeur" value={o.w} testid="sheet-w" onChange={(v) => dimsChanged({ w: v })} />
              <NumField label="Profondeur" value={o.d} testid="sheet-d" onChange={(v) => dimsChanged({ d: v })} />
              <NumField label="Hauteur" value={o.h} testid="sheet-h" onChange={(v) => dimsChanged({ h: v })} />
            </div>
            <div className="grid2">
              <NumField label={`Diamètre${sub?.round ? ' (objet rond)' : ''}`} value={o.diameter} testid="sheet-diam" onChange={(v) => dimsChanged({ diameter: v })} />
              <NumField label="Poids" value={o.weight} unit="kg" onChange={(v) => up({ weight: v })} />
            </div>
            <label className="f">Fiabilité des dimensions<select value={o.dimSource} data-testid="sheet-dimsource" onChange={(e) => up({ dimSource: e.target.value as DimSource })}>{(Object.keys(DIM_SOURCE) as DimSource[]).map((k) => <option key={k} value={k}>{DIM_SOURCE[k].label}</option>)}</select></label>
            {o.dimNote && <div className="muted small">{o.dimNote}</div>}
            {o.dimSource === 'inconnu' && <div className="note warn small">Dimensions à renseigner. Elles ne sont jamais déduites d'une photo : mesure l'objet ou recopie la fiche du fabricant.</div>}
          </div>
          <div className="grid3">
            <label className="f">Matériau<input type="text" value={o.material} data-testid="sheet-material" onChange={(e) => up({ material: e.target.value })} placeholder="Bois, métal…" /></label>
            <label className="f">Couleur<input type="text" value={o.colorName} onChange={(e) => up({ colorName: e.target.value })} /></label>
            <label className="f">Style<input type="text" value={o.style} data-testid="sheet-style" onChange={(e) => up({ style: e.target.value })} placeholder="Scandinave…" /></label>
          </div>
          {sub?.kind === 'porte' || sub?.kind === 'fenetre' ? <div className="note small" data-testid="sheet-kind-note"><Icon n="door" /> Élément d'architecture : à la pose, il devient une vraie ouverture dans un mur (largeur × hauteur de la fiche{sub.kind === 'fenetre' ? ', allège de la fiche technique' : ''}), seulement s'il tient dans le mur.</div>
            : sub?.kind === 'sol' || sub?.kind === 'mur' ? <div className="note small" data-testid="sheet-kind-note"><Icon n="layers" /> Revêtement : à la pose, il s'applique {sub.kind === 'sol' ? 'au sol de la pièce' : 'aux murs (ou au mur sur lequel tu le déposes)'}. Les cotes sont celles d'un élément (lame, carreau, rouleau…).</div> : null}
          {spec && <div className="dimsbox" data-testid="sheet-specs"><b className="small">Fiche technique — {spec.label}</b>
            <div className="grid2">{spec.fields.map((fd) => <label key={fd.k} className="f">{fd.label}{fd.unit ? ` (${fd.unit})` : ''}
              {fd.type === 'select' ? <select value={o.specs?.[fd.k] ?? ''} data-testid={'spec-' + fd.k} onChange={(e) => setSpec(fd.k, e.target.value)}><option value="">—</option>{fd.options!.map((x) => <option key={x}>{x}</option>)}</select>
                : <input type="text" inputMode={fd.type === 'num' ? 'decimal' : undefined} value={o.specs?.[fd.k] ?? ''} data-testid={'spec-' + fd.k} onChange={(e) => setSpec(fd.k, e.target.value)} placeholder="—" />}</label>)}</div></div>}
          <div className="f">Pièces<div className="row" style={{ flexWrap: 'wrap', gap: 4 }}>{ROOMS.map((r) => <button key={r.id} className={'chip' + (rooms.includes(r.id) ? ' on' : '')} data-testid={'sheet-room-' + r.id} onClick={() => up({ rooms: rooms.includes(r.id) ? rooms.filter((x) => x !== r.id) : [...rooms, r.id] })}>{r.label}</button>)}</div></div>
          {o.description && <label className="f">Description<textarea rows={3} value={o.description} onChange={(e) => up({ description: e.target.value })} /></label>}
          <label className="f">Notes personnelles<textarea rows={2} value={o.notes} data-testid="sheet-notes" onChange={(e) => up({ notes: e.target.value })} /></label>
          <div className="grid2">
            <label className="f">Ma collection<select value={o.status} data-testid="sheet-status" onChange={(e) => up({ status: e.target.value as OwnStatus })}>{(Object.keys(STATUS_LABEL) as OwnStatus[]).map((k) => <option key={k} value={k}>{STATUS_LABEL[k]}</option>)}</select></label>
            <div className="f">Listes<div className="row" style={{ flexWrap: 'wrap', gap: 4 }}>{meta.lists.map((l) => <button key={l} className={'chip' + (o.lists.includes(l) ? ' on' : '')} data-testid={'sheet-list-' + l} onClick={() => up({ lists: o.lists.includes(l) ? o.lists.filter((x) => x !== l) : [...o.lists, l] })}>{l}</button>)}</div>
              <div className="row" style={{ marginTop: 4 }}><input type="text" placeholder="Nouvelle liste…" value={newList} data-testid="sheet-newlist" onChange={(e) => setNewList(e.target.value)} /><button className="btn sm" disabled={!newList.trim()} onClick={() => { const l = newList.trim(); void setMeta((m) => ({ ...m, lists: m.lists.includes(l) ? m.lists : [...m.lists, l] })); up({ lists: [...new Set([...o.lists, l])] }); setNewList(''); }}><Icon n="plus" /></button></div></div>
          </div>
          {!isNew && <div className="muted small">{usage.length ? <>Utilisé dans : {usage.map((u) => `${u.project} › ${u.room}`).join(' · ')}</> : 'Pas encore utilisé dans un projet.'}</div>}
        </div>
      </div>
      {err && <div className="note err" style={{ marginTop: 10 }} data-testid="sheet-err">{err}</div>}
      <div className="row" style={{ marginTop: 16, justifyContent: 'space-between', flexWrap: 'wrap' }}>
        <div className="row">{!isNew && <button className="btn danger" data-testid="sheet-delete" onClick={async () => { if (confirm(`Supprimer « ${o.name} » de la bibliothèque ? Les objets déjà posés dans tes pièces restent en place.`)) { await remove(o.id); onClose(); } }}><Icon n="trash" />Supprimer</button>}
          {!isNew && <button className="btn" onClick={async () => { const c: LibObject = { ...o, id: libId(), name: o.name + ' (copie)', addedAt: Date.now(), demo: false, origin: 'manuel' }; await save(c); onClose(); }}><Icon n="copy" />Dupliquer</button>}</div>
        <div className="row">
          {onPlace && !isNew && <button className="btn" data-testid="sheet-place" onClick={async () => { if (dirty) await save(o); onPlace(o); onClose(); }}><Icon n="plus" />Poser dans la pièce</button>}
          <button className="btn" onClick={onClose}>Annuler</button>
          <button className="btn primary" data-testid="sheet-save" disabled={busy} onClick={() => void submit()}><Icon n="check" />{isNew ? 'Ajouter à la bibliothèque' : 'Enregistrer'}</button>
        </div>
      </div>
      {o.price != null && <div className="muted small" style={{ textAlign: 'right' }}>{fmtPrice(o.price, o.currency)}</div>}
    </div>
  </Modal>;
}
