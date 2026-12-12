import { useCallback, useEffect, useMemo, useState } from 'react';
import { compare, familyLabel, fmtEur, SOURCE_LABEL, normalizedUnitPrice, type PriceObs, type Unit } from '@tablee/core';
import { supabase } from './supabase';
import { scopeCols, withScope, type Scope } from './scope';

export interface Store { id: string; name: string; chain: string; address: string | null; distance_km: number | null; usual_days: number[] }
const CHAINS: Record<string, string> = { lidl: 'Lidl', carrefour: 'Carrefour', grand_frais: 'Grand Frais', other: 'Autre' };
const DAYS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];

export function useStores(scope: Scope) {
  const [stores, setStores] = useState<Store[]>([]);
  const reload = useCallback(async () => {
    const { data } = await withScope(supabase.from('stores').select('*'), scope).order('name');
    setStores((data ?? []).map((s: any) => ({ ...s, distance_km: s.distance_km == null ? null : Number(s.distance_km) })) as Store[]);
  }, [scope]);
  useEffect(() => { reload(); }, [reload]);
  return { stores, reload };
}

export function usePrices(scope: Scope) {
  const [prices, setPrices] = useState<PriceObs[]>([]);
  const reload = useCallback(async () => {
    const { data } = await withScope(supabase.from('price_observations').select('*'), scope).order('observed_on', { ascending: false }).limit(2000);
    setPrices((data ?? []).map((d: any) => ({
      id: d.id, store_id: d.store_id, label: d.label, brand: d.brand, pack_qty: Number(d.pack_qty), unit: d.unit,
      price_eur: Number(d.price_eur), unit_price: Number(d.unit_price), promo: d.promo, source: d.source, observed_on: d.observed_on,
    })) as PriceObs[]);
  }, [scope]);
  useEffect(() => { reload(); }, [reload]);
  return { prices, reload };
}

export function StoresPanel({ scope, stores, reload }: { scope: Scope; stores: Store[]; reload: () => void }) {
  const [name, setName] = useState('');
  const [chain, setChain] = useState('lidl');
  const [dist, setDist] = useState('');
  const [days, setDays] = useState<number[]>([]);
  const [err, setErr] = useState<string | null>(null);

  async function add(e: React.FormEvent) {
    e.preventDefault(); setErr(null);
    if (!name.trim()) return setErr('Donne un nom au magasin.');
    const { error } = await supabase.from('stores').insert({
      ...scopeCols(scope), name: name.trim(), chain, distance_km: dist ? Number(dist.replace(',', '.')) : null, usual_days: days,
    });
    if (error) return setErr(error.message);
    setName(''); setDist(''); setDays([]); reload();
  }
  async function del(s: Store) {
    if (!confirm(`Supprimer « ${s.name} » ? Les prix déjà saisis sont conservés.`)) return;
    const { error } = await supabase.from('stores').delete().eq('id', s.id);
    if (error) setErr(error.message); else reload();
  }

  return (
    <div className="stack">
      <ul className="list">
        {stores.map(s => (
          <li key={s.id} className="card food">
            <span><strong>{s.name}</strong> <span className="badge">{CHAINS[s.chain]}</span>
              <span className="muted small" style={{ display: 'block' }}>
                {s.distance_km != null ? `${s.distance_km} km` : 'distance non renseignée'}
                {s.usual_days.length ? ` · ${s.usual_days.map(d => DAYS[d - 1]).join(', ')}` : ''}
              </span></span>
            <button type="button" aria-label={`Supprimer ${s.name}`} onClick={() => del(s)}>×</button>
          </li>
        ))}
        {stores.length === 0 && <li className="muted">Aucun magasin. Ajoute Lidl, Carrefour, Grand Frais…</li>}
      </ul>
      <form onSubmit={add} className="card stack">
        <h3>Ajouter un magasin</h3>
        <label>Nom<input value={name} onChange={e => setName(e.target.value)} placeholder="ex. Lidl centre-ville" /></label>
        <div className="grid2">
          <label>Enseigne
            <select value={chain} onChange={e => setChain(e.target.value)}>
              {Object.entries(CHAINS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
          <label>Distance (km)<input inputMode="decimal" value={dist} onChange={e => setDist(e.target.value)} /></label>
        </div>
        <div className="chips" role="group" aria-label="Jours de courses habituels">
          {DAYS.map((d, i) => (
            <button type="button" key={d} className={days.includes(i + 1) ? 'chip on' : 'chip'}
              onClick={() => setDays(x => (x.includes(i + 1) ? x.filter(v => v !== i + 1) : [...x, i + 1]))}>{d}</button>
          ))}
        </div>
        <button className="primary">Ajouter</button>
        {err && <p className="error">{err}</p>}
      </form>
    </div>
  );
}

export function ComparePanel({ scope, stores, prices, reload }: { scope: Scope; stores: Store[]; prices: PriceObs[]; reload: () => void }) {
  const [q, setQ] = useState('');
  const storeName = (id: string | null) => stores.find(s => s.id === id)?.name ?? 'Magasin non précisé';
  const groups = useMemo(() => (q.trim() ? compare(prices, q) : []), [prices, q]);

  async function del(id: string) {
    if (!confirm('Supprimer ce relevé de prix ?')) return;
    await supabase.from('price_observations').delete().eq('id', id); reload();
  }

  return (
    <div className="stack">
      <input type="search" value={q} placeholder="Comparer un produit : fromage blanc, riz, poulet…" onChange={e => setQ(e.target.value)} aria-label="Produit à comparer" />
      {!q.trim() && <p className="muted small">Les prix viennent uniquement de ce que vous saisissez (ou des tickets validés) : rien n'est inventé. Chaque prix garde sa date et sa source.</p>}
      {q.trim() && groups.length === 0 && <p className="muted">Aucun prix enregistré pour « {q} ». Ajoute-en un ci-dessous.</p>}
      {groups.map(g => (
        <section key={g.family} className="card stack">
          <h3>Comparaison ({familyLabel(g.family)})</h3>
          <ul className="list">
            {g.rows.map(r => (
              <li key={r.id} className="row" style={{ alignItems: 'flex-start' }}>
                <div style={{ flex: 1 }}>
                  <strong>{storeName(r.store_id)}</strong> {r.best && <span className="badge ok-badge">le moins cher</span>} {r.promo && <span className="badge warn">promo</span>}
                  <div className="small">{r.label}{r.brand ? ` · ${r.brand}` : ''} — {r.pack_qty} {r.unit === 'piece' ? 'pièce(s)' : r.unit} à {fmtEur(r.price_eur)}</div>
                  <div className="muted small">
                    {SOURCE_LABEL[r.source]} · relevé du {new Date(r.observed_on + 'T00:00:00').toLocaleDateString('fr-FR')}
                    {r.stale && <span className="badge warn">ancien</span>}
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <b>{fmtEur(r.unit_price)}</b><div className="muted small">{familyLabel(g.family)}</div>
                  {!r.best && <div className="muted small">+{r.deltaPct} %</div>}
                  <button type="button" className="link" onClick={() => del(r.id)}>suppr.</button>
                </div>
              </li>
            ))}
          </ul>
          <p className="muted small">Comparaison au prix au {g.family === 'kg' ? 'kilo' : g.family === 'l' ? 'litre' : 'pièce'}, pas au prix affiché. Les prix « anciens » ont plus de 45 jours.</p>
        </section>
      ))}
      <AddPrice scope={scope} stores={stores} initialLabel={q} onAdded={reload} />
    </div>
  );
}

function AddPrice({ scope, stores, initialLabel, onAdded }: { scope: Scope; stores: Store[]; initialLabel: string; onAdded: () => void }) {
  const [label, setLabel] = useState('');
  const [brand, setBrand] = useState('');
  const [store, setStore] = useState('');
  const [qty, setQty] = useState('');
  const [unit, setUnit] = useState<Unit>('g');
  const [price, setPrice] = useState('');
  const [promo, setPromo] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  useEffect(() => { if (initialLabel && !label) setLabel(initialLabel); }, [initialLabel]); // eslint-disable-line

  const preview = useMemo(() => {
    const p = Number(price.replace(',', '.')), n = Number(qty.replace(',', '.'));
    if (!(p >= 0) || !(n > 0) || price === '') return null;
    return normalizedUnitPrice(p, n, unit);
  }, [price, qty, unit]);

  async function add(e: React.FormEvent) {
    e.preventDefault(); setErr(null); setOk(null);
    if (!label.trim()) return setErr('Nom du produit manquant.');
    if (preview == null) return setErr('Quantité et prix valides requis.');
    const { error } = await supabase.from('price_observations').insert({
      ...scopeCols(scope), label: label.trim(), brand: brand.trim() || null, store_id: store || null,
      pack_qty: Number(qty.replace(',', '.')), unit, price_eur: Number(price.replace(',', '.')), promo, source: 'manual',
    });
    if (error) return setErr(error.message);
    setOk('Prix enregistré.'); setPrice(''); setQty(''); setBrand(''); setPromo(false); onAdded();
  }

  return (
    <details className="card">
      <summary><strong>+ Saisir un prix relevé</strong></summary>
      <form onSubmit={add} className="stack" style={{ marginTop: 10 }}>
        <label>Produit<input value={label} onChange={e => setLabel(e.target.value)} placeholder="ex. Fromage blanc nature 0 %" /></label>
        <div className="grid2">
          <label>Marque (facultatif)<input value={brand} onChange={e => setBrand(e.target.value)} /></label>
          <label>Magasin
            <select value={store} onChange={e => setStore(e.target.value)}>
              <option value="">— non précisé —</option>
              {stores.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </label>
          <label>Quantité du paquet<input inputMode="decimal" value={qty} onChange={e => setQty(e.target.value)} /></label>
          <label>Unité
            <select value={unit} onChange={e => setUnit(e.target.value as Unit)}>
              <option value="g">grammes</option><option value="ml">millilitres</option><option value="piece">pièces</option>
            </select>
          </label>
          <label>Prix payé (€)<input inputMode="decimal" value={price} onChange={e => setPrice(e.target.value)} /></label>
          <label className="row" style={{ alignSelf: 'end' }}><input type="checkbox" checked={promo} onChange={e => setPromo(e.target.checked)} /><span>En promotion</span></label>
        </div>
        {preview != null && <p className="small">Soit <b>{fmtEur(preview)}</b> {unit === 'piece' ? 'la pièce' : unit === 'g' ? 'le kilo' : 'le litre'}.</p>}
        <button className="primary">Enregistrer ce prix</button>
        {err && <p className="error">{err}</p>}{ok && <p className="ok">{ok}</p>}
      </form>
    </details>
  );
}
