import { useCallback, useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './supabase';

interface Member { user_id: string; role: string; left_at: string | null; name: string }
interface Household { id: string; name: string; members: Member[] }

export function HouseholdPage({ session, onChanged }: { session: Session; onChanged?: () => void }) {
  const uid = session.user.id;
  const [list, setList] = useState<Household[]>([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [invite, setInvite] = useState<{ hid: string; code: string } | null>(null);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const load = useCallback(async () => {
    const [h, m, p] = await Promise.all([
      supabase.from('households').select('id, name'),
      supabase.from('household_members').select('household_id, user_id, role, left_at'),
      supabase.from('profiles').select('id, display_name'),
    ]);
    const err = h.error ?? m.error ?? p.error;
    if (err) { setMsg({ kind: 'err', text: err.message }); setLoading(false); return; }
    const names = new Map((p.data ?? []).map(x => [x.id, x.display_name || 'Membre']));
    setList((h.data ?? []).map(hh => ({
      id: hh.id, name: hh.name,
      members: (m.data ?? []).filter(x => x.household_id === hh.id)
        .map(x => ({ user_id: x.user_id, role: x.role, left_at: x.left_at, name: names.get(x.user_id) ?? 'Membre' })),
    })).filter(hh => hh.members.some(x => x.user_id === uid && !x.left_at)));
    setLoading(false);
  }, [uid]);
  useEffect(() => { load(); }, [load]);

  async function run(fn: () => PromiseLike<{ error: { message: string } | null }>, ok: string) {
    setMsg(null);
    const { error } = await fn();
    if (error) setMsg({ kind: 'err', text: error.message === 'invalid or expired invite' ? 'Code invalide, expiré ou déjà utilisé.' : error.message });
    else { setMsg({ kind: 'ok', text: ok }); await load(); onChanged?.(); }
  }

  if (loading) return <p className="muted">Chargement…</p>;
  return (
    <div className="stack">
      <h2>Foyer</h2>
      <p className="muted">Tes données personnelles restent indépendantes. Seules les données du foyer sont partagées.</p>

      {list.map(h => (
        <section key={h.id} className="card stack">
          <h3>{h.name}</h3>
          <ul className="list">
            {h.members.filter(x => !x.left_at).map(x => (
              <li key={x.user_id}>{x.name}{x.user_id === uid ? ' (moi)' : ''} <span className="badge">{x.role === 'owner' ? 'créateur' : 'membre'}</span></li>
            ))}
          </ul>
          <div className="row">
            <button type="button" onClick={async () => {
              const { data, error } = await supabase.rpc('create_household_invite', { p_household: h.id });
              if (error) setMsg({ kind: 'err', text: error.message }); else setInvite({ hid: h.id, code: data as string });
            }}>Inviter quelqu'un</button>
            <button type="button" className="danger" onClick={() => { if (confirm(`Quitter « ${h.name} » ? Tu perds l'accès aux données du foyer (tes données perso restent).`)) run(() => supabase.rpc('leave_household', { p_household: h.id }), 'Foyer quitté.'); }}>Quitter</button>
          </div>
          {invite?.hid === h.id && (
            <p className="warnbox">Code d'invitation (valable 7 jours, usage unique) : <b className="code">{invite.code}</b></p>
          )}
        </section>
      ))}

      <section className="card stack">
        <h3>Créer un foyer</h3>
        <div className="row">
          <input value={name} placeholder="Notre foyer" onChange={e => setName(e.target.value)} />
          <button type="button" onClick={() => { if (name.trim()) { run(() => supabase.rpc('create_household', { p_name: name }), 'Foyer créé.'); setName(''); } }}>Créer</button>
        </div>
      </section>

      <section className="card stack">
        <h3>Rejoindre un foyer</h3>
        <div className="row">
          <input value={code} placeholder="Code d'invitation" autoCapitalize="characters" onChange={e => setCode(e.target.value)} />
          <button type="button" onClick={() => { if (code.trim()) { run(() => supabase.rpc('join_household', { p_code: code }), 'Foyer rejoint.'); setCode(''); } }}>Rejoindre</button>
        </div>
      </section>
      {msg && <p className={msg.kind === 'err' ? 'error' : 'ok'} role="status">{msg.text}</p>}
    </div>
  );
}
