// API du serveur (Cloudflare Worker, et serveur Vite en développement / aperçu).
//  GET  /api/status            → services disponibles (analyse IA configurée ?)
//  GET  /api/product?url=…     → informations d'une page produit (JSON-LD, Open Graph, texte)
//  GET  /api/image?url=…       → récupère une image produit (pour l'enregistrer dans la bibliothèque)
//  GET  /api/model?url=…       → récupère un modèle 3D publié par la page produit (GLB / GLTF)
//  GET  /api/ikea/search?q=…   → recherche dans le catalogue public ikea.com/fr (assistant IKEA)
//  POST /api/analyze           → analyse IA de photos (uniquement si la clé ANTHROPIC_API_KEY est configurée)
//  GET  /api/pin?url=…         → épingle Pinterest via l'oEmbed officiel (titre, auteur, image, lien d'origine)
//  POST /api/analyze-inspiration → analyse IA d'une image d'inspiration (reconnu / supposé), si la clé est configurée
//  /api/pinterest/*            → connexion OFFICIELLE à l'API Pinterest v5 (OAuth), seulement si PINTEREST_APP_ID / PINTEREST_APP_SECRET sont configurés
import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { z } from 'zod';
import { extractProduct } from '../src/model/productExtract';
import { normalizeIkeaSearch } from '../src/model/ikeaAssistant';

export interface Env { ANTHROPIC_API_KEY?: string; PINTEREST_APP_ID?: string; PINTEREST_APP_SECRET?: string }

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });

/** N'accepte que des adresses publiques en http(s). */
function safeUrl(raw: string | null): URL | null {
  if (!raw) return null;
  let u: URL; try { u = new URL(raw); } catch { return null; }
  if (!/^https?:$/.test(u.protocol) || u.username || u.password) return null;
  const h = u.hostname.toLowerCase();
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal') || !h.includes('.')) return null;
  if (/^\d+\.\d+\.\d+\.\d+$/.test(h) || h.startsWith('[')) return null; // pas d'adresse IP brute
  return u;
}

async function readCapped(r: Response, max: number): Promise<Uint8Array<ArrayBuffer> | null> {
  const len = Number(r.headers.get('content-length') || 0); if (len > max) return null;
  const reader = r.body?.getReader(); if (!reader) return new Uint8Array(new ArrayBuffer(0));
  const chunks: Uint8Array[] = []; let n = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; n += value.length; if (n > max) { await reader.cancel(); return null; } chunks.push(value); }
  const out = new Uint8Array(new ArrayBuffer(n)); let o = 0; for (const c of chunks) { out.set(c, o); o += c.length; } return out;
}

async function upstream(u: URL, accept: string) {
  return fetch(u.href, { headers: { 'user-agent': UA, accept, 'accept-language': 'fr-FR,fr;q=0.9,en;q=0.6' }, redirect: 'follow', signal: AbortSignal.timeout(15000) });
}

async function product(req: Request) {
  const u = safeUrl(new URL(req.url).searchParams.get('url'));
  if (!u) return json({ ok: false, error: 'Lien invalide : colle l’adresse complète d’une page produit (https://…).' }, 400);
  let r: Response;
  try { r = await upstream(u, 'text/html,application/xhtml+xml'); } catch (e) { return json({ ok: false, blocked: true, error: `Le site n’a pas répondu (${e instanceof Error ? e.name : 'erreur réseau'}).` }, 502); }
  if (!r.ok) return json({ ok: false, blocked: true, status: r.status, error: `Le site a refusé la récupération automatique (code ${r.status}).` }, 502);
  if (!/html|xml/i.test(r.headers.get('content-type') || '')) return json({ ok: false, error: 'Ce lien ne mène pas à une page web.' }, 415);
  const buf = await readCapped(r, 4_000_000); if (!buf) return json({ ok: false, error: 'Page trop lourde.' }, 413);
  const info = extractProduct(new TextDecoder().decode(buf), r.url || u.href);
  info.url = u.href; // le lien d'origine est toujours conservé
  const found = !!(info.name && (info.images.length || info.price != null || info.w || info.h || info.sources.name === 'jsonld'));
  return json({ ok: true, found, product: info });
}

async function binary(req: Request, kind: 'image' | 'model') {
  const u = safeUrl(new URL(req.url).searchParams.get('url'));
  if (!u) return json({ ok: false, error: 'Lien invalide.' }, 400);
  let r: Response;
  try { r = await upstream(u, kind === 'image' ? 'image/*' : 'model/gltf-binary,model/gltf+json,application/octet-stream,*/*'); } catch { return json({ ok: false, error: 'Fichier inaccessible.' }, 502); }
  if (!r.ok) return json({ ok: false, error: `Fichier refusé par le site (code ${r.status}).` }, 502);
  const type = r.headers.get('content-type') || '';
  if (kind === 'image' && !/^image\//i.test(type)) return json({ ok: false, error: 'Ce lien ne mène pas à une image.' }, 415);
  if (kind === 'model' && !(/gltf|octet-stream|model\//i.test(type) || /\.(glb|gltf|obj)(\?|$)/i.test(u.pathname))) return json({ ok: false, error: 'Ce lien ne mène pas à un modèle 3D.' }, 415);
  const buf = await readCapped(r, kind === 'image' ? 10_000_000 : 40_000_000); if (!buf) return json({ ok: false, error: 'Fichier trop lourd.' }, 413);
  return new Response(buf, { headers: { 'content-type': kind === 'image' ? type : 'model/gltf-binary', 'cache-control': 'no-store' } });
}

// ── Analyse IA (optionnelle) ───────────────────────────────────────────────
const Sheet = z.object({
  is_object: z.boolean().describe("false si la photo ne montre pas clairement un meuble / objet de décoration"),
  name: z.string().describe("Nom court et descriptif en français (ex. « Fauteuil en rotin »), ou le nom commercial s'il est lisible"),
  object_type: z.string(),
  category: z.enum(['mobilier', 'deco', 'plantes', 'textiles', 'equipements', 'exterieur']),
  subcategory: z.string().describe("Identifiant de sous-catégorie parmi la liste fournie"),
  shape: z.string().describe('Description courte de la forme'),
  color_name: z.string(), color_hex: z.string().describe('#rrggbb de la couleur dominante de l’objet'),
  material: z.string(), style: z.string(),
  brand: z.string().describe("Marque UNIQUEMENT si un logo ou un texte la rend lisible sur l'image, sinon chaîne vide"),
  model: z.string().describe('Référence ou nom de modèle UNIQUEMENT si lisible, sinon vide'),
  price_eur: z.number().nullable().describe("Prix UNIQUEMENT s'il est écrit sur l'image (capture d'écran), sinon null"),
  dims_visible: z.boolean().describe('true seulement si des dimensions chiffrées sont ÉCRITES sur l’image'),
  width_cm: z.number().nullable(), depth_cm: z.number().nullable(), height_cm: z.number().nullable(), diameter_cm: z.number().nullable(),
  dims_text: z.string().describe("Texte exact des dimensions lu sur l'image, sinon vide"),
  confidence: z.enum(['faible', 'moyenne', 'haute']),
  remarks: z.string(),
});

async function analyze(req: Request, env: Env) {
  if (!env.ANTHROPIC_API_KEY) return json({ ok: false, configured: false, error: 'Analyse IA non configurée sur le serveur.' }, 501);
  let body: { images?: { media_type: string; data: string }[]; subcats?: string; hint?: string };
  try { body = await req.json(); } catch { return json({ ok: false, error: 'Requête invalide.' }, 400); }
  const imgs = (body.images ?? []).filter((i) => /^image\/(jpeg|png|webp|gif)$/.test(i.media_type) && typeof i.data === 'string').slice(0, 4);
  if (!imgs.length) return json({ ok: false, error: 'Aucune image.' }, 400);
  if (imgs.reduce((n, i) => n + i.data.length, 0) > 14_000_000) return json({ ok: false, error: 'Images trop lourdes.' }, 413);
  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
  const text = `Ces photos montrent un même objet que l'utilisateur veut ajouter à sa bibliothèque de mobilier et décoration.
Remplis la fiche. Règles strictes :
- Ne devine JAMAIS de dimensions à partir de l'apparence. Renseigne largeur/profondeur/hauteur/diamètre seulement si des chiffres sont écrits sur l'image (capture d'écran d'une fiche produit) ; sinon null et dims_visible = false.
- Marque, référence et prix : seulement s'ils sont lisibles sur l'image, sinon vide / null.
- Sous-catégories possibles (identifiant: libellé) : ${String(body.subcats ?? '').slice(0, 3000)}
${body.hint ? `Indication de l'utilisateur : ${String(body.hint).slice(0, 300)}` : ''}`;
  try {
    const res = await client.messages.parse({
      model: 'claude-opus-5-5', max_tokens: 4000, output_config: { effort: 'low', format: zodOutputFormat(Sheet) },
      messages: [{ role: 'user', content: [...imgs.map((i) => ({ type: 'image' as const, source: { type: 'base64' as const, media_type: i.media_type as 'image/jpeg', data: i.data } })), { type: 'text' as const, text }] }],
    });
    if (res.stop_reason === 'refusal' || !res.parsed_output) return json({ ok: false, error: "L'analyse n'a pas pu aboutir." }, 502);
    return json({ ok: true, sheet: res.parsed_output });
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) return json({ ok: false, error: 'Clé API refusée.' }, 502);
    if (e instanceof Anthropic.RateLimitError) return json({ ok: false, error: 'Trop de demandes, réessaie dans un instant.' }, 429);
    if (e instanceof Anthropic.APIError) return json({ ok: false, error: `Service IA indisponible (${e.status ?? 'erreur'}).` }, 502);
    return json({ ok: false, error: 'Service IA injoignable.' }, 502);
  }
}

/** Recherche dans le catalogue public d'IKEA France (hôte fixe : seul le texte recherché vient de l'utilisateur). */
async function ikeaSearch(req: Request) {
  const sp = new URL(req.url).searchParams; const q = (sp.get('q') ?? '').trim().slice(0, 80);
  if (!q) return json({ ok: false, error: 'Recherche vide.' }, 400);
  const n = Math.min(48, Math.max(1, Number(sp.get('n')) || 24));
  const u = new URL('https://sik.search.blue.cdtapps.com/fr/fr/search-result-page');
  u.searchParams.set('q', q); u.searchParams.set('size', String(n)); u.searchParams.set('types', 'PRODUCT');
  let r: Response;
  try { r = await upstream(u, 'application/json'); } catch { return json({ ok: false, error: 'Le catalogue IKEA n’a pas répondu.' }, 502); }
  if (!r.ok) return json({ ok: false, error: `Le catalogue IKEA a refusé la recherche (code ${r.status}).` }, 502);
  const buf = await readCapped(r, 6_000_000); if (!buf) return json({ ok: false, error: 'Réponse trop lourde.' }, 413);
  let data: unknown; try { data = JSON.parse(new TextDecoder().decode(buf)); } catch { return json({ ok: false, error: 'Réponse du catalogue illisible.' }, 502); }
  return json({ ok: true, q, hits: normalizeIkeaSearch(data), at: new Date().toISOString() });
}

// ── Pinterest : import d'un lien (oEmbed officiel, une requête à la demande de l'utilisateur) ──
const isPinHost = (h: string) => h === 'pin.it' || /(^|\.)pinterest\.[a-z.]{2,6}$/.test(h);
async function pin(req: Request) {
  const u = safeUrl(new URL(req.url).searchParams.get('url'));
  if (!u || !isPinHost(u.hostname.toLowerCase())) return json({ ok: false, error: 'Ce n’est pas un lien Pinterest (pinterest.fr/pin/… ou pin.it/…).' }, 400);
  let href = u.href;
  if (u.hostname.toLowerCase() === 'pin.it') { // lien court de partage : on suit la redirection pour connaître l'épingle
    try { const r = await fetch(u.href, { redirect: 'manual', headers: { 'user-agent': UA }, signal: AbortSignal.timeout(10000) }); const loc = r.headers.get('location'); if (loc) href = new URL(loc, u.href).href; } catch { return json({ ok: false, error: 'Le lien court Pinterest n’a pas répondu.' }, 502); }
  }
  const id = /\/pin\/(?:[^/]*--)?(\d{6,})/.exec(href)?.[1];
  if (!id) return json({ ok: false, error: 'Ce lien Pinterest ne mène pas à une épingle (un tableau ou un profil ne peut pas être importé tel quel).' }, 422);
  const pinUrl = `https://www.pinterest.com/pin/${id}/`;
  let r: Response;
  try { r = await upstream(new URL('https://www.pinterest.com/oembed.json?url=' + encodeURIComponent(pinUrl)), 'application/json'); } catch { return json({ ok: false, error: 'Pinterest n’a pas répondu.' }, 502); }
  if (!r.ok) return json({ ok: false, error: r.status === 404 || r.status === 400 ? 'Épingle introuvable ou privée.' : `Pinterest a refusé la demande (code ${r.status}).` }, 502);
  const o = await r.json().catch(() => null) as { title?: string; author_name?: string; thumbnail_url?: string } | null;
  if (!o?.thumbnail_url) return json({ ok: false, error: 'Pinterest ne fournit pas d’image pour cette épingle.' }, 502);
  const big = o.thumbnail_url.replace(/\/\d+x\//, '/736x/');
  return json({ ok: true, id, url: pinUrl, title: o.title ?? '', author: o.author_name ?? '', image: big, thumb: o.thumbnail_url });
}

// ── Analyse IA d'une inspiration (facultative) ─────────────────────────────
const Sure = z.enum(['reconnu', 'suppose']).describe("'reconnu' si clairement visible sur l'image, 'suppose' si c'est une déduction incertaine");
const InspoSheet = z.object({
  room_type: z.object({ label: z.string(), sure: Sure }),
  style: z.object({ label: z.string().describe('Style décoratif en français (Scandinave, Japandi, Industriel, Bohème, Contemporain…)'), sure: Sure }),
  materials: z.array(z.object({ label: z.string(), sure: Sure })).describe('Matériaux visibles (bois clair, lin, laiton, marbre…)'),
  items: z.array(z.object({
    label: z.string().describe('Objet en français, court (ex. « canapé 3 places en lin »)'),
    kind: z.enum(['meuble', 'luminaire', 'plante', 'textile', 'deco', 'revetement']),
    subcategory: z.string().describe('Identifiant de sous-catégorie parmi la liste fournie, ou vide'),
    color_hex: z.string().describe('#rrggbb approximatif de l’objet'), material: z.string(), sure: Sure,
  })).describe('Principaux éléments (au plus 14), du plus visible au moins visible'),
  floor: z.object({ label: z.string(), sure: Sure }), walls: z.object({ label: z.string(), sure: Sure }),
  lighting: z.string().describe("Éclairage observé (naturel, suspensions, indirect LED…)"),
  layout: z.string().describe("Organisation de l'espace en une ou deux phrases"),
  remarks: z.string().describe('Limites de l’analyse (angle, recadrage, retouche, rendu 3D…)'),
});
async function analyzeInspiration(req: Request, env: Env) {
  if (!env.ANTHROPIC_API_KEY) return json({ ok: false, configured: false, error: 'Analyse IA non configurée sur le serveur.' }, 501);
  let body: { image?: { media_type: string; data: string }; subcats?: string };
  try { body = await req.json(); } catch { return json({ ok: false, error: 'Requête invalide.' }, 400); }
  const img = body.image; if (!img || !/^image\/(jpeg|png|webp|gif)$/.test(img.media_type) || typeof img.data !== 'string') return json({ ok: false, error: 'Aucune image.' }, 400);
  if (img.data.length > 8_000_000) return json({ ok: false, error: 'Image trop lourde.' }, 413);
  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
  const text = `Image d'inspiration de décoration intérieure ou d'architecture. Décris ce que l'on voit pour aider à reproduire l'ambiance.
Règles : distingue strictement ce qui est clairement visible ('reconnu') de ce que tu déduis ('suppose'). N'invente aucune marque, aucun prix, aucune dimension.
Sous-catégories possibles (identifiant: libellé) : ${String(body.subcats ?? '').slice(0, 6000)}`;
  try {
    const res = await client.messages.parse({
      model: 'claude-opus-5-5', max_tokens: 6000, output_config: { effort: 'low', format: zodOutputFormat(InspoSheet) },
      messages: [{ role: 'user', content: [{ type: 'image', source: { type: 'base64', media_type: img.media_type as 'image/jpeg', data: img.data } }, { type: 'text', text }] }],
    });
    if (res.stop_reason === 'refusal' || !res.parsed_output) return json({ ok: false, error: "L'analyse n'a pas pu aboutir." }, 502);
    return json({ ok: true, sheet: res.parsed_output });
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) return json({ ok: false, error: 'Clé API refusée.' }, 502);
    if (e instanceof Anthropic.RateLimitError) return json({ ok: false, error: 'Trop de demandes, réessaie dans un instant.' }, 429);
    if (e instanceof Anthropic.APIError) return json({ ok: false, error: `Service IA indisponible (${e.status ?? 'erreur'}).` }, 502);
    return json({ ok: false, error: 'Service IA injoignable.' }, 502);
  }
}

// ── Pinterest API v5 officielle (OAuth) : uniquement si l'application Pinterest est déclarée ──
// Le jeton reste dans un cookie HttpOnly limité à /api/pinterest (jamais lisible par la page, jamais de mot de passe).
const PIN_API = 'https://api.pinterest.com/v5';
const cookie = (req: Request, k: string) => new RegExp('(?:^|;\\s*)' + k + '=([^;]+)').exec(req.headers.get('cookie') ?? '')?.[1];
const setCookie = (k: string, v: string, maxAge: number) => `${k}=${v}; Path=/api/pinterest; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
function redirect(to: string, cookies: string[] = []) { const h = new Headers({ location: to, 'cache-control': 'no-store' }); for (const c of cookies) h.append('set-cookie', c); return new Response(null, { status: 302, headers: h }); }
async function pinterest(req: Request, env: Env, p: string): Promise<Response> {
  const url = new URL(req.url); const configured = !!(env.PINTEREST_APP_ID && env.PINTEREST_APP_SECRET);
  const redirectUri = url.origin + '/api/pinterest/callback'; const tok = cookie(req, 'rds_pin');
  if (p === '/api/pinterest/status') return json({ ok: true, configured, connected: configured && !!tok, redirectUri });
  if (!configured) return json({ ok: false, configured: false, error: 'Connexion Pinterest non configurée sur le serveur (application Pinterest à déclarer).' }, 501);
  if (p === '/api/pinterest/login') {
    const state = crypto.randomUUID();
    const a = new URL('https://www.pinterest.com/oauth/');
    a.searchParams.set('client_id', env.PINTEREST_APP_ID!); a.searchParams.set('redirect_uri', redirectUri); a.searchParams.set('response_type', 'code');
    a.searchParams.set('scope', 'boards:read,pins:read,user_accounts:read'); a.searchParams.set('state', state);
    return redirect(a.href, [setCookie('rds_pin_state', state, 600)]);
  }
  if (p === '/api/pinterest/callback') {
    const code = url.searchParams.get('code'), state = url.searchParams.get('state');
    if (!code || !state || state !== cookie(req, 'rds_pin_state')) return redirect('/?pinterest=refuse');
    const r = await fetch(PIN_API + '/oauth/token', { method: 'POST', headers: { authorization: 'Basic ' + btoa(`${env.PINTEREST_APP_ID}:${env.PINTEREST_APP_SECRET}`), 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: redirectUri }) }).catch(() => null);
    const t = r?.ok ? await r.json().catch(() => null) as { access_token?: string; expires_in?: number } | null : null;
    if (!t?.access_token) return redirect('/?pinterest=erreur', [setCookie('rds_pin_state', '', 0)]);
    return redirect('/?pinterest=connecte', [setCookie('rds_pin', encodeURIComponent(t.access_token), Math.min(t.expires_in ?? 2592000, 2592000)), setCookie('rds_pin_state', '', 0)]);
  }
  if (p === '/api/pinterest/logout') return new Response(JSON.stringify({ ok: true }), { headers: { 'content-type': 'application/json', 'set-cookie': setCookie('rds_pin', '', 0) } });
  if (!tok) return json({ ok: false, connected: false, error: 'Compte Pinterest non connecté.' }, 401);
  const call = async (path: string) => {
    const r = await fetch(PIN_API + path, { headers: { authorization: 'Bearer ' + decodeURIComponent(tok) }, signal: AbortSignal.timeout(15000) }).catch(() => null);
    if (!r) return json({ ok: false, error: 'Pinterest n’a pas répondu.' }, 502);
    if (r.status === 401) return new Response(JSON.stringify({ ok: false, connected: false, error: 'Connexion Pinterest expirée : reconnecte-toi.' }), { status: 401, headers: { 'content-type': 'application/json', 'set-cookie': setCookie('rds_pin', '', 0) } });
    if (r.status === 403) return json({ ok: false, error: 'Pinterest refuse cet accès pour l’application (autorisation API insuffisante).' }, 403);
    if (!r.ok) return json({ ok: false, error: `Pinterest a refusé la demande (code ${r.status}).` }, 502);
    const d = await r.json() as { items?: unknown[]; bookmark?: string | null };
    return json({ ok: true, items: d.items ?? [], bookmark: d.bookmark ?? null });
  };
  const bm = url.searchParams.get('bookmark'); const page = (q: URLSearchParams) => { q.set('page_size', '50'); if (bm) q.set('bookmark', bm); return q.toString(); };
  if (p === '/api/pinterest/boards') return call('/boards?' + page(new URLSearchParams()));
  const bp = /^\/api\/pinterest\/boards\/([A-Za-z0-9_-]{1,40})\/pins$/.exec(p); if (bp) return call(`/boards/${bp[1]}/pins?` + page(new URLSearchParams()));
  if (p === '/api/pinterest/search') { const q = (url.searchParams.get('q') ?? '').trim().slice(0, 100); if (!q) return json({ ok: false, error: 'Recherche vide.' }, 400); return call('/search/pins?' + page(new URLSearchParams({ query: q }))); }
  return json({ ok: false, error: 'Route inconnue.' }, 404);
}

export async function handleApi(req: Request, env: Env): Promise<Response | null> {
  const p = new URL(req.url).pathname;
  if (!p.startsWith('/api/')) return null;
  if (p === '/api/status') return json({ ok: true, ai: !!env.ANTHROPIC_API_KEY, product: true });
  if (p === '/api/product' && req.method === 'GET') return product(req);
  if (p === '/api/image' && req.method === 'GET') return binary(req, 'image');
  if (p === '/api/model' && req.method === 'GET') return binary(req, 'model');
  if (p === '/api/ikea/search' && req.method === 'GET') return ikeaSearch(req);
  if (p === '/api/analyze' && req.method === 'POST') return analyze(req, env);
  if (p === '/api/pin' && req.method === 'GET') return pin(req);
  if (p === '/api/analyze-inspiration' && req.method === 'POST') return analyzeInspiration(req, env);
  if (p.startsWith('/api/pinterest/')) return pinterest(req, env, p);
  return json({ ok: false, error: 'Route inconnue.' }, 404);
}
