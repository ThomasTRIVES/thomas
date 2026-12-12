import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { METHOD_NOTES } from '@tablee/core';
import { supabase, configured } from './supabase';
import { Auth, NewPassword } from './Auth';
import { ProfilePage } from './ProfilePage';
import { HouseholdPage } from './HouseholdPage';
import { FoodsPage } from './FoodsPage';
import { FridgePage } from './FridgePage';
import { ShoppingPage } from './ShoppingPage';
import { RepasPage } from './RepasPage';
import { Logo } from './Logo';
import { scopeKey, type Scope } from './scope';

type Tab = 'meals' | 'fridge' | 'shopping' | 'foods' | 'profile' | 'more';
type More = 'profile' | 'household' | 'method';

export function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [recovery, setRecovery] = useState(false);
  const [tab, setTab] = useState<Tab>('meals');
  const [more, setMore] = useState<More>('profile');
  const [online, setOnline] = useState(navigator.onLine);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true); });
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s);
      if (event === 'PASSWORD_RECOVERY') setRecovery(true);
    });
    const on = () => setOnline(true), off = () => setOnline(false);
    addEventListener('online', on); addEventListener('offline', off);
    return () => { sub.subscription.unsubscribe(); removeEventListener('online', on); removeEventListener('offline', off); };
  }, []);

  if (!configured) return <main className="auth"><p className="error">Configuration Supabase manquante (VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY).</p></main>;
  if (!ready) return <main className="auth"><p className="muted">Chargement…</p></main>;
  if (recovery && session) return <NewPassword onDone={() => setRecovery(false)} />;
  if (!session) return <Auth />;
  return <Shell session={session} online={online} tab={tab} setTab={setTab} more={more} setMore={setMore} />;
}

function useScopes(session: Session) {
  const uid = session.user.id;
  const [households, setHouseholds] = useState<Array<{ id: string; name: string }>>([]);
  const reload = useCallback(async () => {
    const { data } = await supabase.from('households').select('id, name').order('name');
    setHouseholds((data ?? []) as Array<{ id: string; name: string }>);
  }, []);
  useEffect(() => { reload(); }, [reload]);
  const [pick, setPick] = useState<string>(() => localStorage.getItem('tablee.scope') ?? 'user');
  const scopes: Scope[] = useMemo(() => [
    { kind: 'user', id: uid, name: 'Moi' } as Scope,
    ...households.map(h => ({ kind: 'household', id: h.id, name: h.name }) as Scope),
  ], [uid, households]);
  const scope = scopes.find(s => (s.kind === 'user' ? 'user' : s.id) === pick) ?? scopes[0];
  const choose = (s: Scope) => { const v = s.kind === 'user' ? 'user' : s.id; setPick(v); localStorage.setItem('tablee.scope', v); };
  return { scopes, scope, choose, reload };
}

function Shell({ session, online, tab, setTab, more, setMore }: {
  session: Session; online: boolean; tab: Tab; setTab: (t: Tab) => void; more: More; setMore: (m: More) => void;
}) {
  const { scopes, scope, choose, reload } = useScopes(session);
  const needsScope = tab === 'meals' || tab === 'fridge' || tab === 'shopping';
  return (
    <div className="shell">
      <header className="top">
        <Logo size={32} /><strong>Tablée</strong>
        {!online && <span className="badge warn">Hors ligne</span>}
        <button className="link right" onClick={() => supabase.auth.signOut()}>Déconnexion</button>
      </header>
      {needsScope && scopes.length > 1 && (
        <div className="scope" role="radiogroup" aria-label="Espace">
          {scopes.map(s => (
            <button key={scopeKey(s)} role="radio" aria-checked={scopeKey(s) === scopeKey(scope)}
              className={scopeKey(s) === scopeKey(scope) ? 'chip on' : 'chip'} onClick={() => choose(s)}>
              {s.kind === 'user' ? 'Moi' : `🏠 ${s.name}`}
            </button>
          ))}
        </div>
      )}
      <main className="content">
        {tab === 'meals' && <RepasPage key={scopeKey(scope)} scope={scope} />}
        {tab === 'fridge' && <FridgePage key={scopeKey(scope)} scope={scope} />}
        {tab === 'shopping' && <ShoppingPage key={scopeKey(scope)} scope={scope} />}
        {tab === 'foods' && <FoodsPage />}
        {tab === 'more' && (
          <div className="stack">
            <div className="chips">
              <button className={more === 'profile' ? 'chip on' : 'chip'} onClick={() => setMore('profile')}>Profil</button>
              <button className={more === 'household' ? 'chip on' : 'chip'} onClick={() => setMore('household')}>Foyer</button>
              <button className={more === 'method' ? 'chip on' : 'chip'} onClick={() => setMore('method')}>Méthode</button>
            </div>
            {more === 'profile' && <ProfilePage session={session} />}
            {more === 'household' && <HouseholdPage session={session} onChanged={reload} />}
            {more === 'method' && <Method />}
          </div>
        )}
      </main>
      <nav className="tabs" aria-label="Navigation principale">
        {([['meals', 'Repas'], ['fridge', 'Frigo'], ['shopping', 'Courses'], ['foods', 'Aliments'], ['more', 'Plus']] as const).map(([k, l]) => (
          <button key={k} aria-current={tab === k} onClick={() => setTab(k)}>{l}</button>
        ))}
      </nav>
    </div>
  );
}

function Method() {
  return (
    <section className="stack">
      <h2>Méthode de calcul</h2>
      <p className="muted">Ces valeurs sont des estimations, pas des prescriptions médicales.</p>
      <ul className="card list">{METHOD_NOTES.map(n => <li key={n}>{n}</li>)}</ul>
      <p className="muted small">Version de l'application : {__BUILD_ID__}</p>
    </section>
  );
}
