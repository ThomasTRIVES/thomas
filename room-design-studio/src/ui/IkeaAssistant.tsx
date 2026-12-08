// Assistant IKEA : questionnaire → vrais produits IKEA (catalogue public) → cotes lues sur la fiche du fabricant →
// seuls les meubles qui tiennent dans la pièce et dans le budget sont proposés → bibliothèque + placement dans la 3D.
import { useEffect, useMemo, useState } from 'react';
import {
  type Brief, type Candidate, type IkeaHit, type Plan, type RoomKind, type StyleId, type Verified,
  COLOR_CHOICES, DEFAULT_NEEDS, NEEDS, ROOM_KINDS, STYLES, applyPose, candidatesFor, defaultBrief, needById, planLayout, shoppingCsv, verifiedDims,
} from '../model/ikeaAssistant';
import type { ProductInfo } from '../model/productExtract';
import { activeRoom } from '../model/defaults';
import { area, validateRoom } from '../model/geometry';
import { uid } from '../model/catalog';
import { useStore } from '../store/store';
import { ensureLibrary, useLibrary } from '../store/library';
import { itemFromLibrary } from '../store/actions';
import { objectFromProduct } from './library/importProduct';
import { fmtPrice } from './library/util';
import { Icon } from './common';
import type { Item } from '../model/types';

const LIST = 'Assistant IKEA';
const briefKey = (pid: string) => 'rds-ikea-brief:' + pid;
const cm = (v: number) => (v / 100).toFixed(2).replace('.', ',');

async function pool<T>(items: T[], n: number, fn: (x: T) => Promise<void>) {
  const q = [...items]; await Promise.all(Array.from({ length: Math.min(n, q.length) }, async () => { while (q.length) await fn(q.shift()!); }));
}

interface Search { cands: Record<string, Candidate[]>; failed: string[]; at: string }

export function IkeaAssistant() {
  const p = useStore((s) => s.project)!; const room = activeRoom(p);
  const [brief, setBrief] = useState<Brief>(() => {
    try { const s = localStorage.getItem(briefKey(p.id)); if (s) return { ...defaultBrief(), ...JSON.parse(s) }; } catch { /* */ }
    return defaultBrief(/salon|séjour/i.test(room.name) ? 'salon' : /bureau/i.test(room.name) ? 'bureau' : /manger/i.test(room.name) ? 'salle-a-manger' : 'chambre');
  });
  useEffect(() => { try { localStorage.setItem(briefKey(p.id), JSON.stringify(brief)); } catch { /* */ } }, [brief, p.id]);
  useEffect(() => { void ensureLibrary(); }, []);
  const [busy, setBusy] = useState(''); const [err, setErr] = useState<string | null>(null);
  const [search, setSearch] = useState<Search | null>(null);
  const [ver, setVer] = useState<Map<string, { v: Verified | null; p?: ProductInfo }>>(new Map());
  const [forced, setForced] = useState<Record<string, string>>({}); const [skip, setSkip] = useState<Set<string>>(new Set());
  const [saveVersion, setSaveVersion] = useState(true); const [done, setDone] = useState<string | null>(null);
  const [frozen, setFrozen] = useState<{ plan: Plan; placed: boolean } | null>(null); // proposition appliquée : figée (la pièce a changé)
  const set = <K extends keyof Brief>(k: K, v: Brief[K]) => setBrief((b) => ({ ...b, [k]: v }));
  const toggle = (arr: string[], x: string) => (arr.includes(x) ? arr.filter((y) => y !== x) : [...arr, x]);
  const floor = area(room.outline);
  const roomKey = JSON.stringify([room.outline, room.height, room.openings, room.items.map((i) => [i.x, i.z, i.w, i.d, i.h, i.rotY, i.mount])]);

  const effBrief = useMemo(() => ({ ...brief, needs: brief.needs.filter((n) => !skip.has(n)) }), [brief, skip]);
  const live: Plan | null = useMemo(() => search && !frozen ? planLayout(room, effBrief, search.cands, (u) => ver.get(u)?.v, forced) : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [search, ver, forced, effBrief, roomKey, frozen]);
  const plan = frozen?.plan ?? live;

  /** Lit les fiches produit (cotes du fabricant). */
  const verify = async (urls: string[], map: Map<string, { v: Verified | null; p?: ProductInfo }>, label: string) => {
    let n = 0; const todo = urls.filter((u) => !map.has(u));
    await pool(todo, 4, async (u) => {
      try {
        const r = await fetch('api/product?url=' + encodeURIComponent(u)); const j = await r.json().catch(() => null);
        map.set(u, j?.ok && j.found ? { v: verifiedDims(j.product), p: j.product } : { v: null });
      } catch { map.set(u, { v: null }); }
      setBusy(`${label} : ${++n}/${todo.length}`);
    });
  };

  const run = async () => {
    setErr(null); setDone(null); setSearch(null); setFrozen(null); setForced({}); setSkip(new Set());
    const needs = brief.needs.map(needById).filter(Boolean) as NonNullable<ReturnType<typeof needById>>[];
    if (!needs.length) { setErr('Coche au moins un meuble ou objet à chercher.'); return; }
    const cands: Record<string, Candidate[]> = {}; const failed: string[] = []; let n = 0;
    setBusy(`Recherche dans le catalogue IKEA (0/${needs.length})…`);
    await pool(needs, 3, async (need) => {
      try {
        const r = await fetch('api/ikea/search?n=24&q=' + encodeURIComponent(need.q(brief))); const j = await r.json().catch(() => null);
        if (!j?.ok) throw new Error(j?.error); cands[need.id] = candidatesFor(need, j.hits as IkeaHit[], brief, floor);
      } catch { failed.push(need.id); cands[need.id] = []; }
      setBusy(`Recherche dans le catalogue IKEA (${++n}/${needs.length})…`);
    });
    if (failed.length === needs.length) { setBusy(''); setErr('Catalogue IKEA injoignable : vérifie ta connexion. Rien n’est proposé sans données réelles.'); return; }
    const map = new Map(ver);
    // lecture des fiches : d'abord les 4 meilleurs par besoin, puis davantage pour les besoins encore sans solution
    let depth = 4;
    for (let round = 0; round < 3; round++) {
      const urls = needs.flatMap((nd) => (cands[nd.id] ?? []).slice(0, depth).map((c) => c.hit.url));
      await verify(urls, map, 'Lecture des fiches produit (cotes du fabricant)');
      const pl = planLayout(room, brief, cands, (u) => map.get(u)?.v);
      const open = pl.unmet.filter((u) => u.reason !== 'hote' && u.reason !== 'aucun' && (cands[u.need.id]?.length ?? 0) > depth);
      if (!open.length) break;
      depth += 4;
    }
    setVer(map); setSearch({ cands, failed, at: new Date().toISOString() }); setBusy('');
  };

  /** Autres produits vérifiés qui tiendraient aussi à la place du choix actuel. */
  const alternatives = (needId: string): Candidate[] => {
    if (!plan || !search || frozen) return [];
    const cur = plan.lines.find((l) => l.need.id === needId)?.cand.hit.url;
    return (search.cands[needId] ?? []).filter((c) => c.hit.url !== cur && ver.get(c.hit.url)?.v).filter((c) => {
      const t = planLayout(room, effBrief, search.cands, (u) => ver.get(u)?.v, { ...forced, [needId]: c.hit.url });
      return t.lines.find((l) => l.need.id === needId)?.cand.hit.url === c.hit.url;
    }).slice(0, 4);
  };

  const exportCsv = () => {
    if (!plan) return; const blob = new Blob([shoppingCsv(plan)], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `liste-ikea-${room.name.replace(/[^\p{L}\p{N}]+/gu, '-').toLowerCase()}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  const copyList = async () => {
    if (!plan) return;
    const txt = plan.lines.map((l) => `${l.qty} × ${l.cand.hit.name} (${l.cand.hit.typeName}) — ${fmtPrice(l.total, 'EUR')} — ${l.cand.hit.url}`).join('\n') + `\nTotal : ${fmtPrice(plan.total, 'EUR')} (prix relevés sur ikea.com le ${new Date().toLocaleDateString('fr-FR')})`;
    try { await navigator.clipboard.writeText(txt); setDone('Liste copiée dans le presse-papiers.'); } catch { setDone('Copie refusée par le navigateur : utilise « Télécharger la liste ».'); }
  };

  /** Crée les fiches (à acheter, liste « Assistant IKEA ») et, si demandé, place les meubles dans la pièce. */
  const apply = async (place: boolean) => {
    if (!plan?.lines.length || frozen?.placed) return; setErr(null); setDone(null); setFrozen({ plan, placed: place });
    const lib = useLibrary.getState();
    if (!lib.meta.lists.includes(LIST)) await lib.setMeta((m) => ({ ...m, lists: [...m.lists, LIST] }));
    const meta = useLibrary.getState().meta; const items: Item[] = []; let i = 0;
    for (const l of plan.lines) {
      setBusy(`Création des fiches (${++i}/${plan.lines.length}) : ${l.cand.hit.name}`);
      const pinfo = ver.get(l.cand.hit.url)?.p; if (!pinfo) continue;
      const o = await objectFromProduct(pinfo, meta, {
        images: pinfo.images.slice(0, 2), take3d: true, sub: l.need.sub, onBusy: (s) => setBusy(`${l.cand.hit.name} — ${s}`),
        patch: {
          name: `${l.cand.hit.name} ${l.cand.hit.typeName}`.trim(), brand: 'IKEA', model: l.cand.hit.itemNo || pinfo.model || '', price: l.unit, currency: 'EUR', url: l.cand.hit.url,
          w: l.dims.round ? null : l.dims.w, d: l.dims.round ? null : l.dims.d, h: l.dims.h, diameter: l.dims.round ? l.dims.w : null, dimSource: 'fabricant',
          dimNote: `Cotes lues sur la fiche ikea.com (${l.dims.src === 'fiche' ? 'tableau des dimensions' : 'données structurées'}).${l.dims.note ? ' ' + l.dims.note : ''} Vérifie avant achat.`,
          colorName: l.cand.hit.color || pinfo.color || '', status: 'a-acheter', lists: [LIST], origin: 'lien',
          notes: `Proposé par l'assistant IKEA le ${new Date().toLocaleDateString('fr-FR')} pour « ${room.name} » (${l.poses.map((x) => x.note).join(' ; ')}). Prix relevé : ${fmtPrice(l.unit, 'EUR')}.`,
        },
      });
      await useLibrary.getState().save(o);
      if (place) for (const pose of l.poses) items.push(applyPose(itemFromLibrary(o, meta, room), pose, l.dims));
    }
    if (place) {
      const st = useStore.getState();
      if (saveVersion) st.update('Version enregistrée', (d) => { d.versions.push({ id: uid('ver'), name: `Avant assistant IKEA — ${room.name}`, createdAt: Date.now(), rooms: JSON.parse(JSON.stringify(d.rooms)) }); }, { history: false });
      st.updateRoom(`Assistant IKEA : ${items.length} objet(s)`, (r) => { r.items.push(...items); });
      const ids = new Set(items.map((x) => x.id));
      const errs = validateRoom(activeRoom(useStore.getState().project!)).filter((w) => w.itemId && ids.has(w.itemId) && w.level === 'error');
      setDone(`${items.length} objet(s) placé(s) dans « ${room.name} » et ${plan.lines.length} fiche(s) ajoutée(s) à ta bibliothèque (liste « ${LIST} », à acheter).${errs.length ? ` ⚠️ ${errs.length} conflit(s) détecté(s).` : ' Aucun conflit détecté.'}${saveVersion ? ' Version « Avant assistant IKEA » enregistrée (onglet Versions).' : ''}`);
    } else setDone(`${plan.lines.length} fiche(s) ajoutée(s) à ta bibliothèque (liste « ${LIST} », à acheter).`);
    setBusy('');
  };

  const kids = room.items.filter((i) => !i.hidden);
  const budgetPct = plan ? Math.min(100, (plan.total / Math.max(1, plan.budget)) * 100) : 0;
  return (
    <div className="sect ikea" data-testid="ikea-assistant">
      <h3>Assistant IKEA</h3>
      <div className="note small">Propose de <b>vrais produits du catalogue IKEA France</b>, avec leur lien et leur prix. Les cotes sont lues sur la fiche du fabricant ; un meuble n'est proposé que s'il <b>tient dans cette pièce</b> (emprise, hauteur, portes, fenêtres, dégagements) et dans ton budget. Pas d'image retouchée : la proposition est placée dans ta vraie 3D.</div>
      <div className="small muted" style={{ margin: '8px 0' }} data-testid="ia-room">Pièce « {room.name} » : {cm(room.width)} × {cm(room.length)} m, hauteur {cm(room.height)} m{!(room.measured.width && room.measured.length && room.measured.height) && <b style={{ color: 'var(--warn)' }}> (cotes estimées : vérifie-les avant d'acheter)</b>} · {kids.length} objet(s) déjà présent(s), conservé(s) et contourné(s).</div>

      {!search && <div className="ikea-form">
        <label className="f">Pièce<select value={brief.room} data-testid="ia-room-kind" onChange={(e) => { const r = e.target.value as RoomKind; setBrief((b) => ({ ...b, room: r, needs: [...DEFAULT_NEEDS[r]], bed: r === 'enfant' ? 90 : b.bed === 90 ? 140 : b.bed })); }}>{ROOM_KINDS.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}</select></label>
        <div className="row" style={{ gap: 8 }}>
          <label className="f" style={{ flex: 1 }}>Budget total (€)<input type="number" min={0} step={50} value={brief.budget} data-testid="ia-budget" onChange={(e) => set('budget', Math.max(0, Number(e.target.value) || 0))} /></label>
          <label className="f" style={{ flex: 1 }}>Style<select value={brief.style} data-testid="ia-style" onChange={(e) => set('style', e.target.value as StyleId)}>{STYLES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select></label>
        </div>
        <div className="f small muted" style={{ marginTop: 8 }}>Couleurs préférées <span className="muted">(sinon celles du style)</span></div>
        <div className="row wrap" style={{ gap: 6, marginTop: 4 }}>{COLOR_CHOICES.map((c) => <button key={c.id} className={'chip' + (brief.colors.includes(c.id) ? ' on' : '')} data-testid={'ia-color-' + c.id} onClick={() => set('colors', toggle(brief.colors, c.id))}><i className="dot" style={{ background: c.hex }} />{c.label}</button>)}</div>
        <div className="f small muted" style={{ marginTop: 10 }}>Ce que tu cherches</div>
        <div className="ikea-needs">{NEEDS.map((n) => <label key={n.id} className="row small" style={{ gap: 6 }}><input type="checkbox" style={{ width: 'auto' }} checked={brief.needs.includes(n.id)} data-testid={'ia-need-' + n.id} onChange={() => set('needs', toggle(brief.needs, n.id))} />{n.label}</label>)}</div>
        <div className="row" style={{ gap: 8, marginTop: 8 }}>
          {brief.needs.includes('lit') && <label className="f" style={{ flex: 1 }}>Couchage<select value={brief.bed} data-testid="ia-bed" onChange={(e) => set('bed', Number(e.target.value) as Brief['bed'])}>{[90, 140, 160, 180].map((x) => <option key={x} value={x}>{x} × 200 cm</option>)}</select></label>}
          {brief.needs.includes('chaises') && <label className="f" style={{ flex: 1 }}>Places à table<input type="number" min={1} max={10} value={brief.seats} data-testid="ia-seats" onChange={(e) => set('seats', Math.min(10, Math.max(1, Number(e.target.value) || 1)))} /></label>}
          <label className="f" style={{ flex: 1 }}>Passage devant les meubles (cm)<input type="number" min={40} max={120} step={5} value={brief.clearance} data-testid="ia-clear" onChange={(e) => set('clearance', Math.min(120, Math.max(40, Number(e.target.value) || 60)))} /></label>
        </div>
        <button className="btn primary" style={{ marginTop: 12, width: '100%' }} disabled={!!busy} data-testid="ia-go" onClick={() => void run()}><Icon n="search" />Chercher les produits IKEA</button>
      </div>}

      {busy && <div className="note small" style={{ marginTop: 10 }} data-testid="ia-progress">{busy}</div>}
      {err && <div className="note err small" style={{ marginTop: 10 }} data-testid="ia-err">{err}</div>}

      {search && plan && <div data-testid="ia-result">
        <div className="ikea-total" data-testid="ia-total">
          <div className="row" style={{ justifyContent: 'space-between' }}><b>{fmtPrice(plan.total, 'EUR')}</b><span className="small muted">budget {fmtPrice(plan.budget, 'EUR')}</span></div>
          <div className="bar"><i style={{ width: budgetPct + '%' }} /></div>
          <div className="small muted">{plan.lines.reduce((s, l) => s + l.qty, 0)} article(s) · prix relevés sur ikea.com le {new Date(search.at).toLocaleDateString('fr-FR')} à {new Date(search.at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })} — à vérifier avant achat (livraison et montage non compris).</div>
        </div>
        {plan.lines.map((l) => {
          const alts = alternatives(l.need.id);
          return <div key={l.need.id} className="ikea-line" data-testid={'ia-line-' + l.need.id}>
            <div className="row" style={{ gap: 10, alignItems: 'flex-start' }}>
              {l.cand.hit.image && <img src={l.cand.hit.image} alt="" referrerPolicy="no-referrer" loading="lazy" />}
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="small muted">{l.need.label}</div>
                <b>{l.cand.hit.name}</b> <span className="small">{l.cand.hit.typeName}{l.cand.hit.color ? ` · ${l.cand.hit.color}` : ''}</span>
                <div className="small">{l.qty > 1 ? `${l.qty} × ${fmtPrice(l.unit, 'EUR')} = ` : ''}<b>{fmtPrice(l.total, 'EUR')}</b> · {l.dims.round ? `Ø ${l.dims.w}` : `${l.dims.w} × ${l.dims.d}`} × H {l.dims.h} cm <span className="badge ok">cotes fabricant</span></div>
                <div className="small muted">{[...new Set(l.poses.map((x) => x.note))].join(' · ')}</div>
                {!!l.cand.reasons.length && <div className="small muted">{l.cand.reasons.join(' · ')}</div>}
                {l.notes.map((n) => <div key={n} className="small" style={{ color: 'var(--warn)' }}>{n}</div>)}
                <div className="row wrap" style={{ gap: 6, marginTop: 4 }}>
                  <a className="btn sm" href={l.cand.hit.url} target="_blank" rel="noreferrer noopener" data-testid={'ia-link-' + l.need.id}><Icon n="link" />Voir sur ikea.com</a>
                  {!!alts.length && <select className="sm" value="" data-testid={'ia-alt-' + l.need.id} onChange={(e) => e.target.value && setForced((f) => ({ ...f, [l.need.id]: e.target.value }))}>
                    <option value="">Autre choix qui tient ({alts.length})…</option>
                    {alts.map((a) => { const v = ver.get(a.hit.url)!.v!; return <option key={a.hit.url} value={a.hit.url}>{a.hit.name} {a.hit.typeName} — {fmtPrice(a.hit.price ?? 0, 'EUR')} — {v.w}×{v.d}×{v.h}</option>; })}
                  </select>}
                  {!frozen && <button className="btn sm ghost" data-testid={'ia-drop-' + l.need.id} onClick={() => setSkip((s) => new Set(s).add(l.need.id))}><Icon n="x" />Retirer</button>}
                </div>
              </div>
            </div>
          </div>;
        })}
        {frozen && <div className="small muted" style={{ marginTop: 8 }}>Proposition {frozen.placed ? 'placée' : 'enregistrée'} : elle reste affichée telle quelle. Pour une nouvelle proposition, « Modifier mes réponses ». Pour revenir en arrière : Annuler ou l'onglet Versions.</div>}
        {!!plan.unmet.length && <div className="note warn small" style={{ marginTop: 10 }}>
          <b>Non proposé (plutôt que de proposer quelque chose qui ne tient pas) :</b>
          {plan.unmet.map((u) => <div key={u.need.id} data-testid={'ia-unmet-' + u.need.id} style={{ marginTop: 4 }}>• <b>{u.need.label}</b> : {search.failed.includes(u.need.id) ? 'recherche impossible (catalogue injoignable).' : u.text}</div>)}
        </div>}
        {!!skip.size && <div className="small muted" style={{ marginTop: 6 }}>Retiré(s) : {[...skip].map((s) => needById(s)?.label).join(', ')} <button className="btn sm ghost" onClick={() => setSkip(new Set())}>Tout remettre</button></div>}
        {done && <div className="note small" style={{ marginTop: 10 }} data-testid="ia-done">{done}</div>}
        <label className="row small" style={{ gap: 6, marginTop: 10 }}><input type="checkbox" style={{ width: 'auto' }} checked={saveVersion} data-testid="ia-version" onChange={(e) => setSaveVersion(e.target.checked)} />Enregistrer d'abord une version « Avant assistant IKEA »</label>
        <div className="col" style={{ gap: 6, marginTop: 8 }}>
          <button className="btn primary" disabled={!!busy || !plan.lines.length || !!frozen?.placed} data-testid="ia-apply" onClick={() => void apply(true)}><Icon n="cube" />Placer dans la pièce + bibliothèque</button>
          <button className="btn" disabled={!!busy || !plan.lines.length || !!frozen} data-testid="ia-lib" onClick={() => void apply(false)}><Icon n="star" />Ajouter seulement à ma bibliothèque</button>
          <div className="row" style={{ gap: 6 }}>
            <button className="btn" style={{ flex: 1 }} disabled={!plan.lines.length} data-testid="ia-csv" onClick={exportCsv}><Icon n="download" />Liste (.csv)</button>
            <button className="btn" style={{ flex: 1 }} disabled={!plan.lines.length} data-testid="ia-copy" onClick={() => void copyList()}><Icon n="list" />Copier la liste</button>
          </div>
          <button className="btn ghost" disabled={!!busy} data-testid="ia-back" onClick={() => { setSearch(null); setDone(null); setFrozen(null); }}><Icon n="edit" />Modifier mes réponses</button>
        </div>
      </div>}
    </div>
  );
}
