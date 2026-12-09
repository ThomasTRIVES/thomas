import { useEffect, useState } from 'react';
import { normalizePin, type PinHit } from '../../model/inspiration';
import { useInspo } from '../../store/inspirations';
import { Icon } from '../common';
import { addImage } from './shared';

interface Status { configured: boolean; connected: boolean; redirectUri?: string }
/**
 * Connexion OFFICIELLE à l'API Pinterest v5 (OAuth). Elle ne fonctionne que si une application Pinterest
 * a été déclarée et approuvée, et ses identifiants enregistrés sur le serveur. Sinon : on le dit, sans simuler.
 */
export function PinterestPanel({ onImported }: { onImported: (id: string) => void }) {
  const [st, setSt] = useState<Status | null>(null); const [err, setErr] = useState<string | null>(null);
  const [boards, setBoards] = useState<{ id: string; name: string; pin_count?: number }[] | null>(null);
  const [pins, setPins] = useState<PinHit[] | null>(null); const [title, setTitle] = useState(''); const [q, setQ] = useState(''); const [busy, setBusy] = useState<string | null>(null);
  const targets = useInspo((s) => s.boards);
  useEffect(() => { void fetch('api/pinterest/status').then((r) => r.json()).then(setSt).catch(() => setSt({ configured: false, connected: false })); }, []);
  const call = async (path: string) => {
    setErr(null); const r = await fetch(path).catch(() => null); const d = r ? await r.json().catch(() => null) : null;
    if (!d?.ok) { setErr(d?.error ?? 'Pinterest injoignable.'); if (d && d.connected === false) setSt((s) => (s ? { ...s, connected: false } : s)); return null; } return d as { items: any[] };
  };
  useEffect(() => { if (st?.connected) void call('api/pinterest/boards').then((d) => d && setBoards(d.items.map((b) => ({ id: b.id, name: b.name, pin_count: b.pin_count })))); }, [st?.connected]);
  const showPins = async (path: string, t: string) => { setTitle(t); setPins(null); const d = await call(path); if (d) setPins(d.items.map(normalizePin).filter(Boolean) as PinHit[]); };
  const importPin = async (p: PinHit) => {
    setBusy(p.id); const r = await fetch('api/image?url=' + encodeURIComponent(p.image)).catch(() => null);
    if (!r?.ok) { setErr('Image de l’épingle inaccessible.'); setBusy(null); return; }
    const board = targets.find((b) => b.name.toLowerCase() === title.toLowerCase());
    const i = await addImage(await r.blob(), { source: 'pinterest-api', sourceUrl: p.url, name: p.title || p.description.slice(0, 60) || 'Épingle Pinterest', note: p.description, boards: board ? [board.id] : [] });
    setBusy(null); if (i) onImported(i.id);
  };
  if (!st) return <p className="muted">Vérification…</p>;
  if (!st.configured) return <div className="card" style={{ padding: 18 }} data-testid="pin-off">
    <h3 style={{ marginTop: 0 }}>Connexion Pinterest : non configurée</h3>
    <p>La connexion à ton compte passe par l’<b>API officielle Pinterest</b> (OAuth : tu te connectes chez Pinterest, l’app ne voit jamais ton mot de passe). Elle n’est pas encore active ici, et l’app ne fait pas semblant.</p>
    <ul className="small">
      <li><b>Ce qu’elle permettra :</b> voir tes tableaux, tes épingles, et chercher parmi <b>tes</b> épingles, puis les importer avec leur lien d’origine.</li>
      <li><b>Limite :</b> la recherche dans <b>tout</b> Pinterest par API (« partner search ») est en bêta et réservée à certaines applications : elle n’est pas garantie.</li>
      <li><b>Coût :</b> l’API est gratuite, mais il faut déclarer une application sur developers.pinterest.com et obtenir l’accès (Trial, puis Standard après revue par Pinterest).</li>
      <li><b>Pour l’activer :</b> créer l’application, déclarer l’adresse de retour <code data-testid="pin-redirect">{st.redirectUri}</code>, puis enregistrer <code>PINTEREST_APP_ID</code> et <code>PINTEREST_APP_SECRET</code> dans les secrets du Worker Cloudflare.</li>
    </ul>
    <p className="small"><b>En attendant, tout fonctionne sans compte :</b> « Chercher sur Pinterest » (nouvel onglet), coller un lien d’épingle (image et lien récupérés via l’intégration officielle « oEmbed »), importer tes captures.</p>
    <p className="small muted" style={{ marginBottom: 0 }}><a href="confidentialite/" target="_blank" rel="noopener">Politique de confidentialité</a> · <a href="a-propos/" target="_blank" rel="noopener">À propos</a></p>
  </div>;
  if (!st.connected) return <div className="card" style={{ padding: 18 }} data-testid="pin-login">
    <h3 style={{ marginTop: 0 }}>Connecter mon compte Pinterest</h3>
    <p className="small">Tu seras redirigé vers Pinterest pour autoriser la lecture de tes tableaux et épingles (lecture seule). Ton mot de passe n’est jamais demandé ici.</p>
    {err && <div className="note err small">{err}</div>}
    <a className="btn primary" href="api/pinterest/login" data-testid="pin-connect"><Icon n="pin" />Se connecter avec Pinterest</a>
    <p className="small muted" style={{ marginBottom: 0 }}><a href="confidentialite/" target="_blank" rel="noopener">Confidentialité</a> · <a href="a-propos/" target="_blank" rel="noopener">À propos</a></p>
  </div>;
  return <div data-testid="pin-on">
    <div className="row" style={{ gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
      <div className="search" style={{ flex: 1, minWidth: 220 }}><Icon n="search" /><input value={q} placeholder="Chercher dans MES épingles" onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && q.trim() && void showPins('api/pinterest/search?q=' + encodeURIComponent(q.trim()), `Mes épingles : « ${q.trim()} »`)} /></div>
      <button className="btn sm ghost" onClick={() => void fetch('api/pinterest/logout', { method: 'POST' }).then(() => { setSt({ ...st, connected: false }); setBoards(null); setPins(null); })}>Se déconnecter</button>
    </div>
    {err && <div className="note err small">{err}</div>}
    <div className="row" style={{ gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>{boards?.map((b) => <button key={b.id} className={'chip' + (title === b.name ? ' on' : '')} onClick={() => void showPins(`api/pinterest/boards/${b.id}/pins`, b.name)}>{b.name}{b.pin_count != null && <span className="muted"> {b.pin_count}</span>}</button>)}</div>
    {pins && <><h4>{title} — {pins.length} épingle{pins.length > 1 ? 's' : ''}</h4>
      <div className="pgrid">{pins.map((p) => <div key={p.id} className="ptile"><a className="ptile-img" href={p.url} target="_blank" rel="noreferrer noopener" style={{ aspectRatio: p.w && p.h ? `${p.w} / ${p.h}` : '4 / 5' }}><img src={p.image} alt={p.title} loading="lazy" referrerPolicy="no-referrer" /></a>
        <div className="ptile-cap"><span className="t">{p.title || p.description}</span><button className="btn sm" disabled={busy === p.id} onClick={() => void importPin(p)}>{busy === p.id ? '…' : 'Importer'}</button></div></div>)}</div></>}
  </div>;
}
