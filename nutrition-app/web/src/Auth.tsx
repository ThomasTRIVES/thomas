import { useState } from 'react';
import { supabase } from './supabase';
import { Logo } from './Logo';

type Mode = 'signin' | 'signup' | 'reset';

export function Auth() {
  const [mode, setMode] = useState<Mode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setMsg(null);
    try {
      if (mode === 'signin') {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      } else if (mode === 'signup') {
        if (password.length < 8) throw new Error('Mot de passe : 8 caractères minimum.');
        const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: location.origin } });
        if (error) throw error;
        if (!data.session) setMsg({ kind: 'ok', text: 'Compte créé. Vérifie ta boîte mail pour confirmer, puis connecte-toi.' });
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: location.origin });
        if (error) throw error;
        setMsg({ kind: 'ok', text: 'Si ce compte existe, un email de réinitialisation vient d\'être envoyé.' });
      }
    } catch (err) {
      setMsg({ kind: 'err', text: err instanceof Error ? err.message : String(err) });
    } finally { setBusy(false); }
  }

  return (
    <main className="auth">
      <Logo size={72} />
      <h1>Tablée</h1>
      <p className="muted">Manger mieux, dépenser juste, à deux.</p>
      <form onSubmit={submit} className="card stack">
        <label>Email
          <input type="email" required autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} />
        </label>
        {mode !== 'reset' && (
          <label>Mot de passe
            <input type="password" required minLength={mode === 'signup' ? 8 : 1}
              autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
              value={password} onChange={e => setPassword(e.target.value)} />
          </label>
        )}
        <button className="primary" disabled={busy}>
          {busy ? '…' : mode === 'signin' ? 'Se connecter' : mode === 'signup' ? 'Créer mon compte' : 'Envoyer le lien'}
        </button>
        {msg && <p className={msg.kind === 'err' ? 'error' : 'ok'} role="status">{msg.text}</p>}
      </form>
      <div className="links">
        {mode !== 'signin' && <button className="link" onClick={() => setMode('signin')}>J'ai déjà un compte</button>}
        {mode !== 'signup' && <button className="link" onClick={() => setMode('signup')}>Créer un compte</button>}
        {mode !== 'reset' && <button className="link" onClick={() => setMode('reset')}>Mot de passe oublié</button>}
      </div>
    </main>
  );
}

export function NewPassword({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (password.length < 8) { setMsg('8 caractères minimum.'); return; }
    const { error } = await supabase.auth.updateUser({ password });
    if (error) setMsg(error.message); else onDone();
  }
  return (
    <main className="auth">
      <Logo size={72} />
      <h1>Nouveau mot de passe</h1>
      <form onSubmit={submit} className="card stack">
        <label>Nouveau mot de passe
          <input type="password" required minLength={8} autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} />
        </label>
        <button className="primary">Enregistrer</button>
        {msg && <p className="error">{msg}</p>}
      </form>
    </main>
  );
}
