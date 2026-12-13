import { useCallback, useEffect, useMemo, useState } from 'react';
import { basketsByStore, findPriceFor, estimateCost, fmtEur, planStores, searchFoods, type Food, type Unit } from '@tablee/core';
import { supabase } from './supabase';
import { loadCatalogue } from './catalogue';
import { scopeCols, withScope, type Scope } from './scope';
import { ReceiptImport } from './ReceiptImport';
import { ComparePanel, StoresPanel, usePrices, useStores } from './StoresAndPrices';

interface Item {
  id: string; label: string; food_code: number | null; quantity: number; unit: Unit; store_id: string | null;
  checked: boolean; est_price: number | null; paid_price: number | null;
}
const UNIT_LABEL: Record<Unit, string> = { g: 'g', ml: 'mL', piece: 'pièce(s)' };
type Sub = 'list' | 'compare' | 'budget' | 'receipt' | 'stores';

export function ShoppingPage({ scope }: { scope: Scope }) {
  const [sub, setSub] = useState<Sub>('list');
  const { stores, reload: reloadStores } = useStores(scope);
  const { prices, reload: reloadPrices } = usePrices(scope);
  return (
    <div className="stack">
      <h2>Courses · {scope.kind === 'user' ? 'perso' : scope.name}</h2>
      <div className="chips" role="tablist">
        {([['list', 'Liste'], ['compare', 'Comparateur'], ['budget', 'Budget'], ['receipt', 'Tickets'], ['stores', 'Magasins']] as const).map(([k, l]) => (
          <button key={k} role="tab" aria-selected={sub === k} className={sub === k ? 'chip on' : 'chip'} onClick={() => setSub(k)}>{l}</button>
        ))}
      </div>
      {sub === 'list' && <ListPanel scope={scope} stores={stores} prices={prices} onPricesChanged={reloadPrices} />}
      {sub === 'compare' && <ComparePanel scope={scope} stores={stores} prices={prices} reload={reloadPrices} />}
      {sub === 'budget' && <BudgetPanel scope={scope} prices={prices} />}
      {sub === 'receipt' && <ReceiptImport scope={scope} stores={stores} onSaved={() => { reloadStores(); reloadPrices(); setSub('compare'); }} />}
      {sub === 'stores' && <StoresPanel scope={scope} stores={stores} reload={reloadStores} />}
    </div>
  );
}

function ListPanel({ scope, stores, prices, onPricesChanged }: { scope: Scope; stores: ReturnType<typeof useStores>['stores']; prices: ReturnType<typeof usePrices>['prices']; onPricesChanged: () => void }) {
  const [listId, setListId] = useState<string | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [finishing, setFinishing] = useState(false);
  const [rev, setRev] = useState(0);
  const [foods, setFoods] = useState<Food[]>([]);
  useEffect(() => { loadCatalogue().then(c => setFoods(c.foods)).catch(() => {}); }, []);

  const loadItems = useCallback(async (id: string) => {
    const { data, error } = await supabase.from('shopping_items').select('*').eq('list_id', id).order('created_at');
    if (error) { setMsg({ kind: 'err', text: error.message }); return; }
    setItems((data ?? []).map(d => ({
      ...d, quantity: Number(d.quantity), est_price: d.est_price == null ? null : Number(d.est_price), paid_price: d.paid_price == null ? null : Number(d.paid_price),
    })) as Item[]);
  }, []);

  // Une seule liste ouverte par espace : on la retrouve ou on la crée.
  useEffect(() => {
    let alive = true;
    setListId(null); setItems([]);
    (async () => {
      const found = await withScope(supabase.from('shopping_lists').select('id').eq('status', 'open'), scope).order('created_at').limit(1);
      if (found.error) { setMsg({ kind: 'err', text: `${found.error.message}. As-tu appliqué la migration 0002 ?` }); return; }
      let id = found.data?.[0]?.id as string | undefined;
      if (!id) {
        const ins = await supabase.from('shopping_lists').insert({ ...scopeCols(scope), name: 'Courses' }).select('id').single();
        if (ins.error) { setMsg({ kind: 'err', text: ins.error.message }); return; }
        id = ins.data.id as string;
      }
      if (!alive) return;
      setListId(id); loadItems(id);
    })();
    return () => { alive = false; };
  }, [scope, loadItems, rev]);

  // Synchronisation en direct entre les téléphones.
  useEffect(() => {
    if (!listId) return;
    const ch = supabase.channel(`items-${listId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'shopping_items', filter: `list_id=eq.${listId}` }, () => loadItems(listId))
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [listId, loadItems]);

  const storeName = (id: string | null) => stores.find(s => s.id === id)?.name ?? 'Sans magasin';
  const [groupBy, setGroupBy] = useState<'store' | 'aisle'>('store');
  const foodGroup = useMemo(() => new Map(foods.map(f => [f.code, f.group])), [foods]);
  const groups = useMemo(() => {
    const m = new Map<string, Item[]>();
    for (const i of items) {
      const k = groupBy === 'store' ? storeName(i.store_id) : (i.food_code != null ? foodGroup.get(i.food_code) : null) || 'Autres';
      m.set(k, [...(m.get(k) ?? []), i]);
    }
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [items, stores, groupBy, foodGroup]); // eslint-disable-line
  const baskets = useMemo(() => basketsByStore(items.filter(i => !i.checked).map(i => ({ id: i.id, label: i.label, unit: i.unit, quantity: i.quantity })), prices), [items, prices]);

  const planned = items.reduce((s, i) => s + (i.est_price ?? 0), 0);
  const inCart = items.filter(i => i.checked);
  const paidSoFar = inCart.reduce((s, i) => s + (i.paid_price ?? i.est_price ?? 0), 0);
  const unpriced = items.filter(i => i.est_price == null && i.paid_price == null).length;

  async function patch(id: string, p: Partial<Item>) {
    setItems(xs => xs.map(x => (x.id === id ? { ...x, ...p } : x)));
    const { error } = await supabase.from('shopping_items').update(p).eq('id', id);
    if (error) { setMsg({ kind: 'err', text: error.message }); if (listId) loadItems(listId); }
  }
  async function remove(id: string) {
    setItems(xs => xs.filter(x => x.id !== id));
    const { error } = await supabase.from('shopping_items').delete().eq('id', id);
    if (error) { setMsg({ kind: 'err', text: error.message }); if (listId) loadItems(listId); }
  }

  const [maxStores, setMaxStores] = useState<string>(() => localStorage.getItem('tablee.maxStores') ?? '0');
  async function optimise() {
    const todo = items.filter(i => !i.checked);
    const sp = planStores(todo.map(i => ({ id: i.id, label: i.label, unit: i.unit, quantity: i.quantity })), prices, { maxStores: Number(maxStores) || null });
    if (!sp.assignments.length) { setMsg({ kind: 'err', text: 'Aucun prix connu pour ces articles : saisis des prix dans Comparateur.' }); return; }
    for (const a of sp.assignments) {
      const { error } = await supabase.from('shopping_items').update({ store_id: a.storeId, est_price: a.cost }).eq('id', a.lineId);
      if (error) { setMsg({ kind: 'err', text: error.message }); return; }
    }
    if (listId) await loadItems(listId);
    const names = sp.storeIds.map(id => stores.find(s => s.id === id)?.name ?? '?').join(', ');
    setMsg({ kind: 'ok', text: `Magasin le moins cher choisi pour ${sp.assignments.length} article(s) (${names}) : ${fmtEur(sp.total)}`
      + `${sp.extraVsCheapest > 0 ? `, dont ${fmtEur(sp.extraVsCheapest)} de plus qu'en allant partout` : ''}.`
      + `${sp.uncovered.length ? ` ${sp.uncovered.length} article(s) non vendus dans ces magasins.` : ''}${sp.unpriced.length ? ` ${sp.unpriced.length} sans prix connu (inchangés).` : ''}` });
  }

  if (!listId) return <p className="muted">{msg ? '' : 'Chargement…'}{msg && <span className="error">{msg.text}</span>}</p>;

  return (
    <div className="stack">
      <AddShoppingItem scope={scope} listId={listId} stores={stores} prices={prices} foods={foods}
        onAdded={() => loadItems(listId)} onError={t => setMsg({ kind: 'err', text: t })} />
      {items.length > 0 && (
        <div className="card stack">
          <button onClick={optimise}>Choisir le magasin le moins cher</button>
          <label className="small muted">Nombre de magasins maximum{' '}
            <select value={maxStores} onChange={e => { setMaxStores(e.target.value); localStorage.setItem('tablee.maxStores', e.target.value); }}>
              <option value="0">pas de limite</option><option value="1">1</option><option value="2">2</option><option value="3">3</option>
            </select></label>
          <p className="muted small">Basé uniquement sur les prix que tu as saisis ou validés (avec leur date). Un article sans prix reste sans magasin.</p>
        </div>)}
      {msg && <p className={msg.kind === 'err' ? 'error' : 'ok'} role="status">{msg.text}</p>}

      {items.length > 0 && (
        <div className="chips" role="radiogroup" aria-label="Organisation de la liste">
          <button role="radio" aria-checked={groupBy === 'store'} className={groupBy === 'store' ? 'chip on' : 'chip'} onClick={() => setGroupBy('store')}>Par magasin</button>
          <button role="radio" aria-checked={groupBy === 'aisle'} className={groupBy === 'aisle' ? 'chip on' : 'chip'} onClick={() => setGroupBy('aisle')}>Par rayon</button>
        </div>)}
      {items.length === 0 && <p className="muted">La liste est vide.</p>}
      {groups.map(([name, its]) => (
        <section key={name} className="stack">
          <h3 className="muted">{name}</h3>
          <ul className="list">
            {its.map(i => (
              <li key={i.id} className={i.checked ? 'card sitem done' : 'card sitem'}>
                <div className="row">
                  <input type="checkbox" checked={i.checked} aria-label={`Acheté : ${i.label}`} onChange={e => patch(i.id, { checked: e.target.checked })} />
                  <span style={{ flex: 1 }}><strong>{i.label}</strong></span>
                  <button type="button" aria-label={`Supprimer ${i.label}`} onClick={() => remove(i.id)}>×</button>
                </div>
                <div className="row small">
                  <input style={{ width: 80 }} inputMode="decimal" aria-label="Quantité" defaultValue={String(i.quantity)}
                    onBlur={e => { const q = Number(e.target.value.replace(',', '.')); if (q > 0 && q !== i.quantity) patch(i.id, { quantity: q }); }} />
                  <span>{UNIT_LABEL[i.unit]}</span>
                  <select aria-label="Magasin" value={i.store_id ?? ''} onChange={e => patch(i.id, { store_id: e.target.value || null })} style={{ flex: 1 }}>
                    <option value="">Sans magasin</option>
                    {stores.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </div>
                <div className="row small">
                  <span className="muted">{i.est_price != null ? `≈ ${fmtEur(i.est_price)} (estimé)` : 'Prix à renseigner'}</span>
                  {i.checked && (
                    <input style={{ width: 96, marginLeft: 'auto' }} inputMode="decimal" placeholder="Payé €" aria-label="Prix payé" defaultValue={i.paid_price ?? ''}
                      onBlur={e => { const v = e.target.value.trim(); patch(i.id, { paid_price: v === '' ? null : Number(v.replace(',', '.')) }); }} />
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}

      {items.length > 0 && baskets.length > 0 && (
        <section className="card stack">
          <h3>Comparer les enseignes</h3>
          <p className="muted small">Total de ta liste dans chaque magasin, sur les articles dont tu connais le prix là-bas. Un article sans prix n'est jamais estimé.</p>
          {baskets.map(b => (
            <div key={b.storeId} className="row" style={{ justifyContent: 'space-between' }}>
              <span><strong>{stores.find(s => s.id === b.storeId)?.name ?? '?'}</strong>
                <span className="muted small"> · prix connus pour {b.covered}/{b.total} article(s){b.hasStale ? ' · certains anciens' : ''}</span></span>
              <b>{fmtEur(b.coveredTotal)}</b>
            </div>))}
        </section>)}

      {items.length > 0 && (
        <section className="card stack">
          <div className="kpis" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
            <div><b>{fmtEur(planned)}</b><span>prévu (estimé)</span></div>
            <div><b>{inCart.length}/{items.length}</b><span>dans le chariot</span></div>
            <div><b>{fmtEur(paidSoFar)}</b><span>chariot</span></div>
          </div>
          {unpriced > 0 && <p className="muted small">{unpriced} article{unpriced > 1 ? 's' : ''} sans prix connu : le total est un minimum. Saisis des prix dans l'onglet Comparateur.</p>}
          <button className="primary" disabled={inCart.length === 0} onClick={() => setFinishing(true)}>Terminer les courses ({inCart.length})</button>
        </section>
      )}
      {finishing && (
        <FinishSheet scope={scope} listId={listId} stores={stores} suggested={inCart.every(i => i.paid_price != null) ? inCart.reduce((s, i) => s + (i.paid_price ?? 0), 0) : null}
          planned={planned} count={inCart.length}
          onClose={() => setFinishing(false)}
          onDone={text => { setFinishing(false); setMsg({ kind: 'ok', text }); onPricesChanged(); setRev(r => r + 1); }} />
      )}
    </div>
  );
}

function AddShoppingItem({ scope, listId, stores, prices, foods, onAdded, onError }: {
  scope: Scope; listId: string; stores: ReturnType<typeof useStores>['stores']; prices: ReturnType<typeof usePrices>['prices'];
  foods: Food[]; onAdded: () => void; onError: (t: string) => void;
}) {
  const [label, setLabel] = useState('');
  const [food, setFood] = useState<Food | null>(null);
  const [qty, setQty] = useState('1');
  const [unit, setUnit] = useState<Unit>('piece');
  const [store, setStore] = useState('');
  const sugg = useMemo(() => (label.trim().length >= 2 && !food ? searchFoods(foods, label, 5) : []), [foods, label, food]);
  const q = Number(qty.replace(',', '.'));
  const ref = useMemo(() => (label.trim() && q > 0 ? findPriceFor(prices, label, unit) : null), [prices, label, unit, q]);
  const est = ref ? estimateCost(ref, q, unit) : null;

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!label.trim()) return onError('Indique un produit.');
    if (!(q > 0)) return onError('Quantité invalide.');
    const { error } = await supabase.from('shopping_items').insert({
      list_id: listId, ...scopeCols(scope), label: label.trim(), food_code: food?.code ?? null, quantity: q, unit,
      store_id: store || ref?.store_id || null, est_price: est,
    });
    if (error) return onError(error.message);
    setLabel(''); setFood(null); setQty('1'); onAdded();
  }

  return (
    <form onSubmit={add} className="card stack">
      <input value={label} onChange={e => { setLabel(e.target.value); setFood(null); }} placeholder="Ajouter un produit…" aria-label="Produit à ajouter" />
      {sugg.length > 0 && <ul className="list sugg">{sugg.map(f => <li key={f.code}><button type="button" onClick={() => { setFood(f); setLabel(f.fr); }}>{f.fr}</button></li>)}</ul>}
      <div className="grid2">
        <label>Quantité<input inputMode="decimal" value={qty} onChange={e => setQty(e.target.value)} /></label>
        <label>Unité
          <select value={unit} onChange={e => setUnit(e.target.value as Unit)}>
            <option value="piece">pièces</option><option value="g">grammes</option><option value="ml">millilitres</option>
          </select>
        </label>
      </div>
      <label>Magasin
        <select value={store} onChange={e => setStore(e.target.value)}>
          <option value="">{ref?.store_id ? 'Auto : le moins cher connu' : '— aucun —'}</option>
          {stores.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </label>
      {ref && est != null && (
        <p className="muted small">Prix connu : ≈ {fmtEur(est)} d'après un relevé du {new Date(ref.observed_on + 'T00:00:00').toLocaleDateString('fr-FR')}{ref.stale ? ' (ancien)' : ''}.</p>
      )}
      {label.trim() && !ref && <p className="muted small">Aucun prix connu pour ce produit : il sera ajouté sans estimation.</p>}
      <button className="primary">Ajouter à la liste</button>
    </form>
  );
}

function FinishSheet({ scope, listId, stores, suggested, planned, count, onClose, onDone }: {
  scope: Scope; listId: string; stores: ReturnType<typeof useStores>['stores']; suggested: number | null; planned: number; count: number;
  onClose: () => void; onDone: (t: string) => void;
}) {
  const [store, setStore] = useState('');
  const [total, setTotal] = useState(suggested != null ? String(Math.round(suggested * 100) / 100) : '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function go() {
    const t = Number(total.replace(',', '.'));
    if (!(t >= 0) || total.trim() === '') return setErr('Indique le total réellement payé (ticket).');
    setBusy(true);
    const { error } = await supabase.rpc('complete_shopping', { p_list: listId, p_store: store || null, p_total: t });
    setBusy(false);
    if (error) return setErr(error.message === 'list already completed' ? 'Cette liste est déjà terminée.' : error.message);
    onDone(`Courses enregistrées : ${count} produit${count > 1 ? 's' : ''} ajouté${count > 1 ? 's' : ''} au frigo ${scope.kind === 'user' ? 'perso' : 'commun'}, ${fmtEur(t)} dépensés.`);
  }
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <section className="sheet stack" role="dialog" aria-modal="true" aria-label="Terminer les courses" onClick={e => e.stopPropagation()}>
        <div className="row" style={{ justifyContent: 'space-between' }}><h3>Terminer les courses</h3><button type="button" onClick={onClose}>Fermer</button></div>
        <p className="muted small">Les {count} articles cochés vont dans le frigo {scope.kind === 'user' ? 'personnel' : 'commun'}, les prix payés sont enregistrés, et la dépense est comptée une seule fois.</p>
        <label>Magasin
          <select value={store} onChange={e => setStore(e.target.value)}>
            <option value="">— non précisé —</option>{stores.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
        <label>Total payé sur le ticket (€)<input inputMode="decimal" value={total} onChange={e => setTotal(e.target.value)} /></label>
        {total && Number(total.replace(',', '.')) >= 0 && planned > 0 && (
          <p className="small">Prévu {fmtEur(planned)} · payé {fmtEur(Number(total.replace(',', '.')))} · écart {fmtEur(Number(total.replace(',', '.')) - planned)}</p>
        )}
        <button className="primary" disabled={busy} onClick={go}>{busy ? '…' : 'Valider les courses'}</button>
        {err && <p className="error">{err}</p>}
      </section>
    </div>
  );
}

function BudgetPanel({ scope, prices }: { scope: Scope; prices: ReturnType<typeof usePrices>['prices'] }) {
  const [rows, setRows] = useState<Array<{ total_paid: number; purchased_on: string }>>([]);
  const [err, setErr] = useState<string | null>(null);
  const [persons, setPersons] = useState(() => localStorage.getItem('tablee.persons') ?? (scope.kind === 'household' ? '2' : '1'));
  const [perPerson, setPerPerson] = useState(() => localStorage.getItem('tablee.budgetPP') ?? '190');
  useEffect(() => {
    (async () => {
      const since = new Date(); since.setMonth(since.getMonth() - 5); since.setDate(1);
      const { data, error } = await withScope(supabase.from('purchases').select('total_paid, purchased_on'), scope).gte('purchased_on', since.toISOString().slice(0, 10));
      if (error) { setErr(error.message); return; }
      setRows((data ?? []).map((r: any) => ({ total_paid: Number(r.total_paid), purchased_on: r.purchased_on })));
    })();
  }, [scope]);
  void prices;
  const target = (Number(perPerson.replace(',', '.')) || 0) * (Number(persons) || 1);
  const key = (d: string) => d.slice(0, 7);
  const byMonth = new Map<string, number>();
  for (const r of rows) byMonth.set(key(r.purchased_on), (byMonth.get(key(r.purchased_on)) ?? 0) + r.total_paid);
  const now = new Date(); const cur = key(now.toISOString());
  const spent = byMonth.get(cur) ?? 0;
  const dim = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const pct = target > 0 ? Math.min(100, Math.round((spent / target) * 100)) : 0;
  const months = [...byMonth.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  return (
    <div className="stack">
      {err && <p className="error">{err}</p>}
      <section className="card stack">
        <h3>Budget courses · ce mois-ci</h3>
        <div className="row small">
          <label>Personnes <select value={persons} onChange={e => { setPersons(e.target.value); localStorage.setItem('tablee.persons', e.target.value); }}><option>1</option><option>2</option><option>3</option><option>4</option></select></label>
          <label>€ / personne / mois <input style={{ width: 80 }} inputMode="decimal" value={perPerson} onChange={e => { setPerPerson(e.target.value); localStorage.setItem('tablee.budgetPP', e.target.value); }} /></label>
        </div>
        <div className="kpis" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
          <div><b>{fmtEur(spent)}</b><span>dépensé</span></div>
          <div><b>{fmtEur(target)}</b><span>budget</span></div>
          <div><b>{fmtEur(Math.max(0, target - spent))}</b><span>restant</span></div>
        </div>
        <div style={{ background: 'var(--border, #ddd)', borderRadius: 8, height: 10 }} role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
          <div style={{ width: `${pct}%`, height: 10, borderRadius: 8, background: spent > target ? 'var(--danger, #c0392b)' : 'var(--accent, #6b8f71)' }} />
        </div>
        {target > 0 && dim - now.getDate() > 0 && <p className="muted small">Il reste {dim - now.getDate()} jour(s) : environ {fmtEur(Math.max(0, target - spent) / Math.max(1, (dim - now.getDate()) / 7))} par semaine pour rester dans le budget.</p>}
        <p className="muted small">Seules les courses terminées comptent, une fois chacune : une dépense n'est jamais comptée deux fois. Les repas au restaurant ne sont pas inclus.</p>
      </section>
      <section className="card stack">
        <h3>Mois précédents</h3>
        {months.length === 0 && <p className="muted">Aucune course terminée pour l'instant.</p>}
        {months.map(([m, v]) => <div key={m} className="row" style={{ justifyContent: 'space-between' }}><span>{m}</span><b>{fmtEur(v)}</b></div>)}
      </section>
    </div>
  );
}
