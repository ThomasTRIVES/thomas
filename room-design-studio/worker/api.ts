// API du serveur (Cloudflare Worker, et serveur Vite en développement / aperçu).
//  GET  /api/status            → services disponibles (analyse IA configurée ?)
//  GET  /api/product?url=…     → informations d'une page produit (JSON-LD, Open Graph, texte)
//  GET  /api/image?url=…       → récupère une image produit (pour l'enregistrer dans la bibliothèque)
//  GET  /api/model?url=…       → récupère un modèle 3D publié par la page produit (GLB / GLTF)
//  GET  /api/ikea/search?q=…   → recherche dans le catalogue public ikea.com/fr (assistant IKEA)
//  POST /api/analyze           → analyse IA de photos (uniquement si la clé ANTHROPIC_API_KEY est configurée)
import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { z } from 'zod';
import { extractProduct } from '../src/model/productExtract';
import { normalizeIkeaSearch } from '../src/model/ikeaAssistant';

export interface Env { ANTHROPIC_API_KEY?: string }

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

export async function handleApi(req: Request, env: Env): Promise<Response | null> {
  const p = new URL(req.url).pathname;
  if (!p.startsWith('/api/')) return null;
  if (p === '/api/status') return json({ ok: true, ai: !!env.ANTHROPIC_API_KEY, product: true });
  if (p === '/api/product' && req.method === 'GET') return product(req);
  if (p === '/api/image' && req.method === 'GET') return binary(req, 'image');
  if (p === '/api/model' && req.method === 'GET') return binary(req, 'model');
  if (p === '/api/ikea/search' && req.method === 'GET') return ikeaSearch(req);
  if (p === '/api/analyze' && req.method === 'POST') return analyze(req, env);
  return json({ ok: false, error: 'Route inconnue.' }, 404);
}
