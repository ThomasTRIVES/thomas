import { useCallback, useEffect, useMemo, useState } from 'react';
import { searchFoods, normalizeText, type Food } from '@tablee/core';
import { supabase } from './supabase';
import { loadCatalogue, fmt } from './catalogue';
import { scopeCols, withScope, type Scope } from './scope';

type Unit = 'g' | 'ml' | 'piece';
interface Item {
  id: string; label: string; brand: string | null; quantity: number; unit: Unit;
  expires_on: string | null; food_code: number | null; archived_at: string | null;
}
interface Move { id: number; delta: number; qty_after: number; reason: string; note: string | null; at: string }

const UNIT_LABEL: Record<Unit, string> = { g: 'g', ml: 'mL', piece: 'pièce(s)' };
const REASON_LABEL: Record<string, string> = {
  initial: 'Ajout', purchase: 'Achat', cook: 'Cuisiné', manual_adjust: 'Ajustement', waste: 'Jeté / perdu', correction: 'Correction',
};

function daysLeft(d: string | null): number | null {
  if (!d) return null;
  const t = new Date(d + 'T00:00:00Z').getTime();
  const n = new Date(); const today = Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate());
  return Math.round((t - today) / 86400000);
}

export function FridgePage({ scope }: { scope: Scope }) {
  const [items, setItems] = useState<Item[] | null>(null);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [open, setOpen] = useState<Item | null>(null);
  const [filter, setFilter] = useState('');

  const load = useCallback(async () => {
    const { data, error } = await withScope(supabase.from('inventory_items').select('*').is('archived_at', null), scope)
      .order('expires_on', { ascending: true, nullsFirst: false }).order('label');
    if (error) { setMsg({ kind: 'err', text: `${error.message}. As-tu appliqué la migration 0002 ?` }); setItems([]); return; }
    setItems((data ?? []).map((d: any) => ({ ...d, quantity: Number(d.quantity) })) as Item[]);
  }, [scope]);
  useEffect(() => { setItems(null); load(); }, [load]);

  useEffect(() => {
    const ch = supabase.channel(`inv-${scope.kind}-${scope.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'inventory_items' }, () => load())
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [scope, load]);

  const shown = useMemo(() => {
    const f = normalizeText(filter);
    return (items ?? []).filter(i => !f || normalizeText(i.label + ' ' + (i.brand ?? '')).includes(f));
  }, [items, filter]);

  return (
    <div className="stack">
      <h2>Frigo · {scope.kind === 'user' ? 'perso' : scope.name}</h2>
      <p className="muted small">{scope.kind === 'user'
        ? 'Ton frigo personnel, séparé du frigo commun.'
        : 'Frigo commun du foyer : visible et modifiable par ses membres.'}</p>
      <AddItem scope={scope} onAdded={() => { setMsg({ kind: 'ok', text: 'Produit ajouté.' }); load(); }} onError={t => setMsg({ kind: 'err', text: t })} />
      {msg && <p className={msg.kind === 'err' ? 'error' : 'ok'} role="status">{msg.text}</p>}

      <input type="search" value={filter} placeholder="Filtrer le frigo…" onChange={e => setFilter(e.target.value)} aria-label="Filtrer le frigo" />
      {items === null && <p className="muted">Chargement…</p>}
      {items !== null && shown.length === 0 && <p className="muted">{items.length ? 'Aucun résultat.' : 'Le frigo est vide. Ajoute un produit ci-dessus, ou termine une liste de courses.'}</p>}
      <ul className="list">
        {shown.map(i => {
          const d = daysLeft(i.expires_on);
          return (
            <li key={i.id}>
              <button type="button" className="card food rowbtn" onClick={() => setOpen(i)}>
                <span>
                  <strong>{i.label}</strong>{i.brand ? <span className="muted"> · {i.brand}</span> : null}
                  <span className="muted small" style={{ display: 'block' }}>
                    {d == null ? 'sans date' : d < 0 ? `périmé depuis ${-d} j` : d === 0 ? "périme aujourd'hui" : `encore ${d} j`}
                  </span>
                </span>
                <span className="qty">
                  {i.quantity === 0 ? <span className="badge warn">épuisé</span> : null} {fmt(i.quantity, 2)} {UNIT_LABEL[i.unit]}
                  {d != null && d <= 3 && <span className="badge warn">{d < 0 ? 'périmé' : 'bientôt'}</span>}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {open && <ItemSheet item={open} onClose={() => setOpen(null)} onChanged={() => { setOpen(null); load(); }} onError={t => setMsg({ kind: 'err', text: t })} />}
    </div>
  );
}

function AddItem({ scope, onAdded, onError }: { scope: Scope; onAdded: () => void; onError: (t: string) => void }) {
  const [label, setLabel] = useState('');
  const [food, setFood] = useState<Food | null>(null);
  const [qty, setQty] = useState('');
  const [unit, setUnit] = useState<Unit>('g');
  const [exp, setExp] = useState('');
  const [foods, setFoods] = useState<Food[]>([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => { loadCatalogue().then(c => setFoods(c.foods)).catch(() => {}); }, []);
  const sugg = useMemo(() => (label.trim().length >= 2 && !food ? searchFoods(foods, label, 5) : []), [foods, label, food]);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const q = Number(qty.replace(',', '.'));
    if (!label.trim()) return onError('Indique un nom de produit.');
    if (!(q >= 0)) return onError('Quantité invalide.');
    setBusy(true);
    const { error } = await supabase.from('inventory_items').insert({
      ...scopeCols(scope), label: label.trim(), food_code: food?.code ?? null, quantity: q, unit, expires_on: exp || null, source: 'manual',
    });
    setBusy(false);
    if (error) return onError(error.message);
    setLabel(''); setFood(null); setQty(''); setExp(''); onAdded();
  }

  return (
    <details className="card">
      <summary><strong>+ Ajouter un produit</strong></summary>
      <form onSubmit={add} className="stack" style={{ marginTop: 10 }}>
        <label>Produit
          <input value={label} onChange={e => { setLabel(e.target.value); setFood(null); }} placeholder="ex. poulet, riz, fromage blanc" />
        </label>
        {sugg.length > 0 && (
          <ul className="list sugg">
            {sugg.map(f => <li key={f.code}><button type="button" onClick={() => { setFood(f); setLabel(f.fr); }}>{f.fr}</button></li>)}
          </ul>
        )}
        {food && <p className="muted small">Lié au catalogue Ciqual (valeurs nutritionnelles connues).</p>}
        <div className="grid2">
          <label>Quantité<input inputMode="decimal" value={qty} onChange={e => setQty(e.target.value)} /></label>
          <label>Unité
            <select value={unit} onChange={e => setUnit(e.target.value as Unit)}>
              <option value="g">grammes</option><option value="ml">millilitres</option><option value="piece">pièces</option>
            </select>
          </label>
        </div>
        <label>À consommer avant (facultatif)<input type="date" value={exp} onChange={e => setExp(e.target.value)} /></label>
        <button className="primary" disabled={busy}>{busy ? '…' : 'Ajouter au frigo'}</button>
      </form>
    </details>
  );
}

function ItemSheet({ item, onClose, onChanged, onError }: { item: Item; onClose: () => void; onChanged: () => void; onError: (t: string) => void }) {
  const [moves, setMoves] = useState<Move[]>([]);
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState<'manual_adjust' | 'waste' | 'correction'>('manual_adjust');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    supabase.from('inventory_movements').select('id, delta, qty_after, reason, note, at').eq('item_id', item.id).order('at', { ascending: false }).limit(10)
      .then(({ data }) => setMoves((data ?? []) as Move[]));
  }, [item.id]);

  async function adjust(sign: 1 | -1) {
    const a = Number(amount.replace(',', '.'));
    if (!(a > 0)) return onError('Indique une quantité supérieure à 0.');
    setBusy(true);
    const { error } = await supabase.rpc('adjust_inventory', { p_item: item.id, p_delta: sign * a, p_reason: reason, p_note: null });
    setBusy(false);
    if (error) return onError(error.message === 'insufficient stock' ? 'Stock insuffisant : tu ne peux pas retirer plus que ce qu\'il y a.' : error.message);
    onChanged();
  }
  async function archive() {
    if (!confirm(`Retirer « ${item.label} » du frigo ? (l'historique est conservé)`)) return;
    const { error } = await supabase.from('inventory_items').update({ archived_at: new Date().toISOString() }).eq('id', item.id);
    if (error) return onError(error.message);
    onChanged();
  }

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <section className="sheet stack" role="dialog" aria-modal="true" aria-label={item.label} onClick={e => e.stopPropagation()}>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <h3>{item.label}</h3><button type="button" onClick={onClose}>Fermer</button>
        </div>
        <p>En stock : <b>{fmt(item.quantity, 2)} {UNIT_LABEL[item.unit]}</b></p>
        <label>Quantité à ajuster ({UNIT_LABEL[item.unit]})<input inputMode="decimal" value={amount} onChange={e => setAmount(e.target.value)} /></label>
        <label>Motif
          <select value={reason} onChange={e => setReason(e.target.value as typeof reason)}>
            <option value="manual_adjust">Ajustement manuel</option><option value="waste">Jeté / perdu</option><option value="correction">Correction d'erreur</option>
          </select>
        </label>
        <div className="row">
          <button type="button" disabled={busy} onClick={() => adjust(-1)}>− Retirer</button>
          <button type="button" disabled={busy} onClick={() => adjust(1)}>+ Ajouter</button>
        </div>
        <p className="muted small">La déduction automatique après une recette se fera uniquement quand tu valides « Préparer ».</p>
        <h3>Historique</h3>
        <ul className="list small">
          {moves.map(m => (
            <li key={m.id}>{new Date(m.at).toLocaleDateString('fr-FR')} · {REASON_LABEL[m.reason] ?? m.reason} · {m.delta > 0 ? '+' : ''}{fmt(Number(m.delta), 2)} → {fmt(Number(m.qty_after), 2)}</li>
          ))}
          {moves.length === 0 && <li className="muted">Aucun mouvement.</li>}
        </ul>
        <button type="button" className="danger" onClick={archive}>Retirer du frigo</button>
      </section>
    </div>
  );
}
