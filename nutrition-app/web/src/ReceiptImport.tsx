import { useEffect, useMemo, useState } from 'react';
import { fmtEur, matchStore, parseReceipt, suggestStoreName, type ParsedReceipt, type Unit } from '@tablee/core';
import { supabase } from './supabase';
import { scopeCols, withScope, type Scope } from './scope';
import type { Store } from './StoresAndPrices';

interface Row { on: boolean; label: string; qty: string; unit: Unit | ''; price: string; note: string; doubt: string | null; unknownFormat: boolean }
type Msg = { kind: 'ok' | 'err'; text: string } | null;
const CHAIN_LABEL: Record<string, string> = { lidl: 'Lidl', carrefour: 'Carrefour', grand_frais: 'Grand Frais', other: 'Autre' };

export function ReceiptImport({ scope, stores, onSaved }: { scope: Scope; stores: Store[]; onSaved: () => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [pasted, setPasted] = useState('');
  const [rawText, setRawText] = useState<string | null>(null);
  const [msg, setMsg] = useState<Msg>(null);

  async function onFiles(list: FileList | null) {
    if (!list?.length) return;
    const files = [...list];            // copie immédiate : la liste est vidée quand on réinitialise le champ
    setMsg(null); setBusy('Préparation du moteur de lecture…'); setProgress(0);
    try {
      const { readTicketImages } = await import('./ocr');          // chargé seulement à la première utilisation
      const text = await readTicketImages(files, (p, l) => { setProgress(p); setBusy(l); });
      setRawText(text);
    } catch (e: any) {
      setMsg({ kind: 'err', text: `Lecture impossible : ${e?.message ?? e}. Tu peux coller le texte du ticket ci-dessous, ou saisir les prix à la main.` });
    } finally { setBusy(null); }
  }

  if (rawText != null) {
    return <Review scope={scope} stores={stores} raw={rawText} onCancel={() => setRawText(null)} onSaved={() => { setRawText(null); onSaved(); }} />;
  }
  return (
    <div className="stack">
      <section className="card stack">
        <h3>Importer un ticket de caisse</h3>
        <p className="muted small">Choisis la capture ou la photo du ticket (plusieurs images si le ticket est long). L'appli lit le magasin, la date et chaque article, puis tu vérifies avant que quoi que ce soit soit enregistré. La lecture se fait sur ton téléphone : l'image n'est envoyée nulle part.</p>
        <label className="primary" style={{ display: 'block', textAlign: 'center', padding: 12, borderRadius: 12, cursor: 'pointer' }}>
          📷 Choisir un ticket
          <input type="file" accept="image/*" multiple hidden disabled={!!busy} onChange={e => { onFiles(e.target.files); e.target.value = ''; }} />
        </label>
        {busy && <p className="muted" role="status">{busy} {progress > 0 ? `${Math.round(progress * 100)} %` : ''}</p>}
        {msg && <p className={msg.kind === 'err' ? 'error' : 'ok'} role="status">{msg.text}</p>}
        <p className="muted small">La première lecture télécharge le moteur (≈ 5 Mo), puis il reste disponible.</p>
      </section>
      <section className="card stack">
        <h3>Ou coller le texte du ticket</h3>
        <textarea rows={5} value={pasted} onChange={e => setPasted(e.target.value)} placeholder="Colle ici le texte du ticket (ticket numérique, e-mail…)" aria-label="Texte du ticket" />
        <button disabled={pasted.trim().length < 20} onClick={() => setRawText(pasted)}>Lire ce texte</button>
      </section>
    </div>
  );
}

function Review({ scope, stores, raw, onCancel, onSaved }: { scope: Scope; stores: Store[]; raw: string; onCancel: () => void; onSaved: () => void }) {
  const parsed: ParsedReceipt = useMemo(() => parseReceipt(raw), [raw]);
  const matched = useMemo(() => matchStore(parsed.header, parsed.chain, stores), [parsed, stores]);
  const [date, setDate] = useState(parsed.date ?? '');
  const [total, setTotal] = useState(parsed.total != null ? String(parsed.total).replace('.', ',') : '');
  const [storeId, setStoreId] = useState<string>(matched?.id ?? 'new');
  const [newName, setNewName] = useState(suggestStoreName(parsed.header, parsed.chain));
  const [rows, setRows] = useState<Row[]>(() => parsed.lines.map(l => ({
    on: !l.nonFood, label: l.label, qty: String(l.packQty ?? 1), unit: l.unit ?? 'piece',
    price: l.price.toFixed(2).replace('.', ','),
    note: [l.discount ? `remise ${l.discount.toFixed(2).replace('.', ',')} €` : '', l.discountNote ?? ''].filter(Boolean).join(' · '),
    doubt: l.doubt, unknownFormat: l.packQty == null,
  })));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);
  const [already, setAlready] = useState(false);
  const [sameDay, setSameDay] = useState<Array<{ id: string; total_paid: number }>>([]);
  const [link, setLink] = useState<string>('');
  const [existingPrices, setExistingPrices] = useState(0);
  const [skipPrices, setSkipPrices] = useState(false);

  // doublons : même ticket déjà importé, achat du même jour déjà enregistré, prix déjà présents ce jour-là
  useEffect(() => {
    (async () => {
      const r1 = await withScope(supabase.from('purchases').select('id', { count: 'exact', head: true }).eq('receipt_ref', parsed.ref), scope);
      setAlready((r1.count ?? 0) > 0);
      if (storeId !== 'new' && date) {
        const r2 = await withScope(supabase.from('purchases').select('id,total_paid,receipt_ref').eq('store_id', storeId).eq('purchased_on', date), scope);
        const free = ((r2.data ?? []) as any[]).filter(x => !x.receipt_ref).map(x => ({ id: x.id, total_paid: Number(x.total_paid) }));
        setSameDay(free); setLink(free[0]?.id ?? '');
        const r3 = await withScope(supabase.from('price_observations').select('id', { count: 'exact', head: true }).eq('store_id', storeId).eq('observed_on', date).eq('source', 'receipt'), scope);
        setExistingPrices(r3.count ?? 0); setSkipPrices((r3.count ?? 0) > 0);
      } else { setSameDay([]); setLink(''); setExistingPrices(0); setSkipPrices(false); }
    })();
  }, [parsed.ref, scope, storeId, date]);

  const num = (s: string) => Number(String(s).replace(',', '.'));
  const chosen = rows.filter(r => r.on);
  const sum = chosen.reduce((s, r) => s + (num(r.price) || 0), 0);
  const setRow = (i: number, p: Partial<Row>) => setRows(rs => rs.map((r, k) => (k === i ? { ...r, ...p } : r)));

  async function save() {
    setMsg(null);
    const t = num(total);
    if (!(t >= 0) || total.trim() === '') return setMsg({ kind: 'err', text: 'Indique le total payé.' });
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return setMsg({ kind: 'err', text: 'Date invalide.' });
    if (storeId === 'new' && newName.trim().length < 2) return setMsg({ kind: 'err', text: 'Donne un nom au magasin.' });
    const lines = skipPrices ? [] : chosen.map(r => ({
      label: r.label.trim(), pack_qty: num(r.qty) > 0 ? num(r.qty) : 1, unit: r.unit || 'piece', price: num(r.price),
      promo: r.note.includes('remise') || /lidl plus|rem |coupon|baisse/i.test(r.note),
      note: `ticket ${CHAIN_LABEL[parsed.chain]} ${date.split('-').reverse().join('/')}${r.unknownFormat && !r.qty ? '' : ''}${r.unknownFormat ? ' (format non précisé sur le ticket)' : ''}${r.note ? ' · ' + r.note : ''}`,
    }));
    if (lines.some(l => !l.label || !(l.price >= 0) || Number.isNaN(l.price))) return setMsg({ kind: 'err', text: 'Un libellé ou un prix est invalide : corrige les lignes en rouge.' });
    setBusy(true);
    let sid = storeId; let created = false;
    try {
      if (sid === 'new') {
        const ins = await supabase.from('stores').insert({ ...scopeCols(scope), name: newName.trim(), chain: parsed.chain }).select('id').single();
        if (ins.error) throw ins.error; sid = ins.data.id; created = true;
      }
      const { error } = await supabase.rpc('import_receipt', {
        p_household: scope.kind === 'household' ? scope.id : null, p_store: sid, p_date: date, p_total: t, p_ref: parsed.ref, p_lines: lines,
        p_link_purchase: link || null,
      });
      if (error) { if (created) await supabase.from('stores').delete().eq('id', sid); throw error; }
      onSaved();
    } catch (e: any) {
      const m = String(e?.message ?? e);
      setMsg({ kind: 'err', text: m.includes('already imported') ? 'Ce ticket a déjà été importé.' : m.includes('does not exist') || m.includes('Could not find the function') ? `${m}. As-tu appliqué la migration 0004 ?` : m });
    } finally { setBusy(false); }
  }

  return (
    <div className="stack">
      <section className="card stack">
        <h3>Vérifie le ticket</h3>
        <p className="muted small">Rien n'est enregistré avant « Enregistrer ». Corrige ce qui est mal lu, décoche ce qui n'est pas de l'alimentaire.</p>
        {already && <p className="error" role="alert">Ce ticket est déjà importé (même référence). L'enregistrer à nouveau est refusé.</p>}
        {parsed.warnings.map(w => <p key={w} className="badge warn">{w}</p>)}
        <div className="row small" style={{ flexWrap: 'wrap', gap: 8 }}>
          <span className="badge">{CHAIN_LABEL[parsed.chain]}</span>
          <label>Date <input type="date" value={date} onChange={e => setDate(e.target.value)} /></label>
          <label>Total payé € <input inputMode="decimal" style={{ width: 90 }} value={total} onChange={e => setTotal(e.target.value)} /></label>
        </div>
        <label className="small">Magasin{' '}
          <select value={storeId} onChange={e => setStoreId(e.target.value)}>
            {stores.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
            <option value="new">➕ Nouveau magasin…</option>
          </select>
        </label>
        {storeId === 'new' && <input value={newName} onChange={e => setNewName(e.target.value)} aria-label="Nom du nouveau magasin" placeholder="Nom du magasin" />}
        {parsed.header && <p className="muted small">Adresse lue : {parsed.header}</p>}
        {sameDay.length > 0 && (
          <label className="small">Tu as déjà un achat enregistré ce jour-là dans ce magasin ({sameDay.map(s => fmtEur(s.total_paid)).join(', ')}) :{' '}
            <select value={link} onChange={e => setLink(e.target.value)}>
              <option value={sameDay[0].id}>Rattacher le ticket à cet achat (total corrigé, pas de double dépense)</option>
              <option value="">Créer un nouvel achat (autre passage)</option>
            </select>
          </label>)}
        {existingPrices > 0 && (
          <label className="small"><input type="checkbox" checked={skipPrices} onChange={e => setSkipPrices(e.target.checked)} /> {existingPrices} prix de ticket existent déjà pour ce magasin ce jour-là : ne pas enregistrer les prix en double</label>)}
      </section>

      <section className="stack">
        <h3>Articles ({chosen.length}/{rows.length})</h3>
        {rows.map((r, i) => (
          <div key={i} className={`card sitem${r.on ? '' : ' done'}`} style={r.doubt ? { outline: '2px solid var(--danger, #c0392b)' } : undefined}>
            <div className="row">
              <input type="checkbox" checked={r.on} aria-label={`Garder ${r.label}`} onChange={e => setRow(i, { on: e.target.checked })} />
              <input style={{ flex: 1 }} value={r.label} aria-label="Libellé" onChange={e => setRow(i, { label: e.target.value })} />
            </div>
            <div className="row small">
              <input style={{ width: 70 }} inputMode="decimal" value={r.qty} aria-label="Taille du format" onChange={e => setRow(i, { qty: e.target.value, unknownFormat: false })} />
              <select value={r.unit} aria-label="Unité du format" onChange={e => setRow(i, { unit: e.target.value as Unit, unknownFormat: false })}>
                <option value="g">g</option><option value="ml">mL</option><option value="piece">pièce(s)</option>
              </select>
              <input style={{ width: 80 }} inputMode="decimal" value={r.price} aria-label="Prix €" onChange={e => setRow(i, { price: e.target.value })} /> €
            </div>
            {r.unknownFormat && r.on && <span className="muted small">Format non lu sur le ticket : renseigne-le (ex. 500 g) pour pouvoir comparer au kilo.</span>}
            {r.note && <span className="muted small">{r.note}</span>}
            {r.doubt && <span className="error small">À vérifier : {r.doubt}</span>}
          </div>
        ))}
        <p className="muted small">Somme des articles gardés : {fmtEur(sum)} (prix affichés, avant remises). Total du ticket : {total ? fmtEur(num(total)) : '—'}.</p>
      </section>
      <details><summary className="muted small">Texte lu sur le ticket</summary><pre style={{ whiteSpace: 'pre-wrap', fontSize: 11 }}>{raw}</pre></details>
      {msg && <p className={msg.kind === 'err' ? 'error' : 'ok'} role="status">{msg.text}</p>}
      <div className="chips">
        <button className="primary" onClick={save} disabled={busy || already}>{busy ? 'Enregistrement…' : 'Enregistrer'}</button>
        <button className="chip" onClick={onCancel} disabled={busy}>Annuler</button>
      </div>
    </div>
  );
}
