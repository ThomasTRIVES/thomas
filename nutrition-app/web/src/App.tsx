import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase, configured } from './supabase';
import { Auth, NewPassword } from './Auth';
import { ProfilePage } from './ProfilePage';
import { HouseholdPage } from './HouseholdPage';
import { FoodsPage } from './FoodsPage';
import { Logo } from './Logo';

type Tab = 'profile' | 'foods' | 'household' | 'about';

export function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [recovery, setRecovery] = useState(false);
  const [tab, setTab] = useState<Tab>('profile');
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

  return (
    <div className="shell">
      <header className="top">
        <Logo size={32} /><strong>Tablée</strong>
        {!online && <span className="badge warn">Hors ligne</span>}
        <button className="link right" onClick={() => supabase.auth.signOut()}>Déconnexion</button>
      </header>
      <main className="content">
        {tab === 'profile' && <ProfilePage session={session} />}
        {tab === 'foods' && <FoodsPage />}
        {tab === 'household' && <HouseholdPage session={session} />}
        {tab === 'about' && <About />}
      </main>
      <nav className="tabs" aria-label="Navigation principale">
        <button aria-current={tab === 'profile'} onClick={() => setTab('profile')}>Profil</button>
        <button aria-current={tab === 'foods'} onClick={() => setTab('foods')}>Aliments</button>
        <button aria-current={tab === 'household'} onClick={() => setTab('household')}>Foyer</button>
        <button aria-current={tab === 'about'} onClick={() => setTab('about')}>Méthode</button>
      </nav>
    </div>
  );
}

import { METHOD_NOTES } from '@tablee/core';
function About() {
  return (
    <section className="stack">
      <h2>Méthode de calcul</h2>
      <p className="muted">Ces valeurs sont des estimations, pas des prescriptions médicales.</p>
      <ul className="card list">{METHOD_NOTES.map(n => <li key={n}>{n}</li>)}</ul>
      <p className="muted small">Version de l'application : {__BUILD_ID__}</p>
    </section>
  );
}
