// Extraction des informations d'une page produit (sans navigateur : utilisable dans le Worker et en Node).
// Ordre de confiance : données structurées schema.org (JSON-LD) > métadonnées Open Graph / produit > texte de la page.
// Rien n'est inventé : un champ introuvable reste vide.

export type FieldSource = 'fiche' | 'jsonld' | 'og' | 'meta' | 'texte';
export interface ProductInfo {
  url: string; site: string;
  name?: string; brand?: string; model?: string; description?: string;
  price?: number; currency?: string;
  images: string[]; models3d: string[];
  material?: string; color?: string; category?: string;
  w?: number; d?: number; h?: number; diameter?: number; weight?: number; // cm / kg
  sources: Partial<Record<'name' | 'brand' | 'price' | 'images' | 'dims' | 'weight' | 'material' | 'color' | 'description' | 'model', FieldSource>>;
  dimsNote?: string;
}

const decode = (s: string) => s
  .replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ')
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&amp;/g, '&');
const clean = (s: unknown) => (typeof s === 'string' ? decode(s).replace(/\s+/g, ' ').trim() : undefined) || undefined;
const abs = (u: string, base: string) => { try { return new URL(decode(u), base).href; } catch { return ''; } };
const num = (s: unknown): number | undefined => {
  if (typeof s === 'number' && isFinite(s)) return s;
  if (typeof s !== 'string') return undefined;
  const m = s.replace(/\s/g, '').replace(',', '.').match(/-?\d+(\.\d+)?/); return m ? parseFloat(m[0]) : undefined;
};

/** Convertit une longueur (« 50 cm », 500 + « MMT », {value, unitCode}) en cm. */
export function toCm(v: unknown, unit?: string): number | undefined {
  if (v && typeof v === 'object' && !Array.isArray(v)) { const o = v as Record<string, unknown>; return toCm(o.value ?? o.text ?? o.name, String(o.unitCode ?? o.unitText ?? unit ?? '')); }
  const n = num(v); if (n == null || n <= 0) return undefined;
  const u = `${typeof v === 'string' ? v : ''} ${unit ?? ''}`.toLowerCase();
  if (/\bmm\b|mmt|millim/.test(u)) return n / 10;
  if (/\bcm\b|cmt|centim/.test(u)) return n;
  if (/\bm\b|mtr|\bmètre|\bmetre/.test(u)) return n * 100;
  if (/\bin\b|inch|\bpouce|inh|"/.test(u)) return n * 2.54;
  return unit === undefined && typeof v === 'string' && !/[a-z]/i.test(v) ? undefined : n; // sans unité : inconnu
}
export function toKg(v: unknown, unit?: string): number | undefined {
  if (v && typeof v === 'object' && !Array.isArray(v)) { const o = v as Record<string, unknown>; return toKg(o.value ?? o.text, String(o.unitCode ?? o.unitText ?? unit ?? '')); }
  const n = num(v); if (n == null || n <= 0) return undefined;
  const u = `${typeof v === 'string' ? v : ''} ${unit ?? ''}`.toLowerCase();
  if (/\bg\b|grm|gramm/.test(u) && !/kg|kgm/.test(u)) return n / 1000;
  if (/kg|kgm|kilo/.test(u)) return n;
  if (/lb|lbr|pound/.test(u)) return n * 0.4536;
  return undefined;
}

function jsonLdBlocks(html: string): unknown[] {
  const out: unknown[] = [];
  const re = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  for (let m; (m = re.exec(html));) {
    try { out.push(JSON.parse(m[1].trim())); } catch { try { out.push(JSON.parse(decode(m[1]).trim())); } catch { /* bloc invalide */ } }
  }
  const flat: unknown[] = [];
  const walk = (x: unknown) => { if (Array.isArray(x)) x.forEach(walk); else if (x && typeof x === 'object') { flat.push(x); const g = (x as Record<string, unknown>)['@graph']; if (g) walk(g); } };
  out.forEach(walk); return flat;
}
const isType = (o: unknown, t: string) => { const v = (o as Record<string, unknown>)?.['@type']; return Array.isArray(v) ? v.includes(t) : v === t; };

function metaTags(html: string): Map<string, string[]> {
  const m = new Map<string, string[]>();
  const re = /<meta\b[^>]*>/gi;
  for (let x; (x = re.exec(html));) {
    const tag = x[0];
    const key = (tag.match(/\b(?:property|name|itemprop)\s*=\s*["']([^"']+)["']/i) || [])[1]?.toLowerCase();
    const val = (tag.match(/\bcontent\s*=\s*"([^"]*)"/i) || tag.match(/\bcontent\s*=\s*'([^']*)'/i) || [])[1];
    if (key && val != null) m.set(key, [...(m.get(key) ?? []), decode(val)]);
  }
  return m;
}

/** Texte visible approximatif (sans scripts ni styles). */
function pageText(html: string) {
  return decode(html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ');
}

/** Cotes lues dans le texte (« Largeur : 140 cm »), en ignorant celles de l'emballage / colis. */
export function dimsFromText(text: string): { w?: number; d?: number; h?: number; diameter?: number; note?: string } {
  const r: { w?: number; d?: number; h?: number; diameter?: number; note?: string } = {};
  const labels: [keyof typeof r, RegExp][] = [
    ['w', /(?:largeur|width|breite|l\.)\s*(?:totale|hors tout)?\s*[:=]?\s*(\d+(?:[.,]\d+)?)\s*(mm|cm|m)\b/i],
    ['d', /(?:profondeur|depth|tiefe|p\.)\s*(?:totale)?\s*[:=]?\s*(\d+(?:[.,]\d+)?)\s*(mm|cm|m)\b/i],
    ['h', /(?:hauteur|height|höhe|h\.)\s*(?:totale|hors tout)?\s*[:=]?\s*(\d+(?:[.,]\d+)?)\s*(mm|cm|m)\b/i],
    ['diameter', /(?:diam[èe]tre|diameter|Ø)\s*[:=]?\s*(\d+(?:[.,]\d+)?)\s*(mm|cm|m)\b/i],
  ];
  for (const [k, re] of labels) {
    const g = new RegExp(re.source, 'gi');
    for (let m; (m = g.exec(text));) {
      const before = text.slice(Math.max(0, m.index - 80), m.index); const ctx = before.slice(Math.max(before.lastIndexOf('.'), before.lastIndexOf(';'), before.lastIndexOf('|')) + 1).toLowerCase();
      if (/colis|emballage|package|packaging|carton|paquet/.test(ctx)) continue; // cotes du carton, pas du produit
      const v = toCm(m[1] + ' ' + m[2]); if (v) { r[k] = v as never; break; }
    }
  }
  if (r.w == null && r.d == null && r.h == null) {
    const m = text.match(/(\d+(?:[.,]\d+)?)\s*[x×]\s*(\d+(?:[.,]\d+)?)\s*[x×]\s*(\d+(?:[.,]\d+)?)\s*(mm|cm)\b/i);
    if (m) { const u = m[4]; r.w = toCm(`${m[1]} ${u}`); r.d = toCm(`${m[2]} ${u}`); r.h = toCm(`${m[3]} ${u}`); r.note = 'Lues sous la forme « A × B × C » : ordre largeur × profondeur × hauteur supposé, à vérifier.'; }
  }
  return r;
}

/** Tableau « Dimensions » publié par IKEA sur la fiche (codes de mesure stables, indépendants de la langue).
 *  Seul le tableau du produit de la page est lu (repéré par le nom du produit dans l'URL) ; l'emballage est ignoré. */
export function ikeaDims(html: string, pageUrl: string): { w?: number; d?: number; h?: number; diameter?: number; note?: string } | null {
  let u: URL; try { u = new URL(pageUrl); } catch { return null; }
  if (!/(^|\.)ikea\.com$/i.test(u.hostname)) return null;
  const seg = u.pathname.split('/').filter(Boolean).pop() ?? '';
  const slug = seg.replace(/-s?\d{8}$/i, '').toLowerCase(); if (!slug) return null;
  const re = /"measurements":(\[\{"measure"[^\]]*\])/g; let m: RegExpExecArray | null; let arr: { measure: string; name: string; type: string }[] | null = null;
  while ((m = re.exec(html))) {
    if (!html.slice(Math.max(0, m.index - 2500), m.index).toLowerCase().includes(slug + '__')) continue;
    try { arr = JSON.parse(m[1]); break; } catch { /* */ }
  }
  if (!arr) return null;
  const by = (code: string) => { const x = arr!.find((a) => a.type === code); return x && /\b(mm|cm|m)$/i.test(x.measure.trim()) ? toCm(x.measure) : undefined; };
  const byName = (re: RegExp) => { const x = arr!.find((a) => re.test(a.name)); return x && /\b(mm|cm|m)$/i.test(x.measure.trim()) ? toCm(x.measure) : undefined; };
  const width = by('00047'), depth = by('00044'), height = by('00041'), length = by('00001'), thick = by('00035');
  const foot = by('00028'), shade = by('00201'), hmax = by('00082'), head = by('00110'), diam = byName(/^diam[eè]tre$/i);
  const isBed = /cadre de lit|\blit\b|lit-/i.test(slug.replace(/-/g, ' ')) || /cadre-de-lit|-lit-/.test(slug);
  const r: { w?: number; d?: number; h?: number; diameter?: number; note?: string } = {};
  if (width != null && depth != null) { r.w = width; r.d = depth; }
  else if (width != null && length != null) { if (isBed) { r.w = width; r.d = length; } else { r.w = Math.max(width, length); r.d = Math.min(width, length); } }
  else if (length != null && depth != null) { r.w = length; r.d = depth; }
  else if (width != null) r.w = width;
  r.h = height ?? head ?? hmax ?? (r.w != null && r.d != null ? thick : undefined);
  if (hmax != null && height == null && head == null) r.note = 'Hauteur maximale (produit réglable).';
  if (r.w == null && r.d == null) { const dm = diam ?? (foot != null || shade != null ? Math.max(foot ?? 0, shade ?? 0) : undefined); if (dm) { r.diameter = dm; if (foot != null || shade != null) r.note = [r.note, 'Emprise au sol : diamètre du pied ou de l\'abat-jour (le plus grand).'].filter(Boolean).join(' '); } }
  return r.w != null || r.d != null || r.diameter != null ? r : null;
}

export function extractProduct(html: string, pageUrl: string): ProductInfo {
  let site = ''; try { site = new URL(pageUrl).hostname.replace(/^www\./, ''); } catch { /* */ }
  const info: ProductInfo = { url: pageUrl, site, images: [], models3d: [], sources: {} };
  const set = <K extends keyof ProductInfo>(k: K, v: ProductInfo[K] | undefined, src: FieldSource, sk?: keyof ProductInfo['sources']) => {
    if (v == null || v === '' || info[k] != null && !(Array.isArray(info[k]) && !(info[k] as unknown[]).length)) return;
    info[k] = v as ProductInfo[K]; info.sources[(sk ?? k) as keyof ProductInfo['sources']] ??= src;
  };

  // 1) JSON-LD schema.org
  const blocks = jsonLdBlocks(html);
  let prod = blocks.find((b) => isType(b, 'Product')) as Record<string, unknown> | undefined;
  const group = blocks.find((b) => isType(b, 'ProductGroup')) as Record<string, unknown> | undefined;
  if (!prod && group) prod = ((group.hasVariant as unknown[] | undefined)?.[0] as Record<string, unknown>) ?? group;
  if (prod) {
    set('name', clean(prod.name), 'jsonld');
    const b = prod.brand; set('brand', clean(typeof b === 'object' && b ? (b as Record<string, unknown>).name : b), 'jsonld');
    set('model', clean(prod.model ?? prod.mpn ?? prod.sku), 'jsonld');
    set('description', clean(prod.description), 'jsonld');
    set('material', clean(Array.isArray(prod.material) ? prod.material.join(', ') : prod.material), 'jsonld');
    set('color', clean(prod.color), 'jsonld');
    set('category', clean(prod.category), 'jsonld');
    const imgs = ([] as unknown[]).concat(prod.image ?? []).map((i) => (typeof i === 'string' ? i : clean((i as Record<string, unknown>)?.contentUrl ?? (i as Record<string, unknown>)?.url))).filter(Boolean) as string[];
    if (imgs.length) { info.images = imgs.map((u) => abs(u, pageUrl)).filter(Boolean); info.sources.images = 'jsonld'; }
    const offers = ([] as unknown[]).concat(prod.offers ?? (group?.offers ?? [])) as Record<string, unknown>[];
    for (const o of offers) {
      const p = num(o?.price ?? o?.lowPrice ?? (o?.priceSpecification as Record<string, unknown> | undefined)?.price);
      if (p != null) { set('price', p, 'jsonld'); set('currency', clean(o.priceCurrency ?? (o.priceSpecification as Record<string, unknown> | undefined)?.priceCurrency), 'jsonld', 'price'); break; }
    }
    const w = toCm(prod.width), d = toCm(prod.depth), h = toCm(prod.height);
    if (w || d || h) { info.w = w; info.d = d; info.h = h; info.sources.dims = 'jsonld'; }
    const wt = toKg(prod.weight); if (wt) { info.weight = wt; info.sources.weight = 'jsonld'; }
  }
  // 1b) Tableau des dimensions du fabricant (IKEA) : prioritaire sur le JSON-LD, souvent incomplet ou inversé
  const ik = ikeaDims(html, pageUrl);
  if (ik) { info.w = ik.w; info.d = ik.d; info.h = ik.h; info.diameter = ik.diameter; info.sources.dims = 'fiche'; info.dimsNote = ik.note; }
  for (const b of blocks) if (isType(b, '3DModel')) {
    for (const e of ([] as unknown[]).concat((b as Record<string, unknown>).encoding ?? [])) {
      const r = e as Record<string, unknown>; const u = clean(r.contentUrl); const f = String(r.encodingFormat ?? '');
      if (u && /gltf-binary|gltf|\.glb|\.gltf/i.test(f + u)) info.models3d.push(abs(u, pageUrl));
    }
  }

  // 2) Open Graph / métadonnées produit
  const meta = metaTags(html);
  const first = (k: string) => meta.get(k)?.[0];
  set('name', clean(first('og:title') ?? first('twitter:title')), 'og');
  if (!info.images.length) {
    const ims = [...(meta.get('og:image') ?? []), ...(meta.get('og:image:secure_url') ?? []), ...(meta.get('twitter:image') ?? [])].map((u) => abs(u, pageUrl)).filter(Boolean);
    if (ims.length) { info.images = ims; info.sources.images = 'og'; }
  }
  const pa = num(first('product:price:amount') ?? first('og:price:amount'));
  if (pa != null) { set('price', pa, 'og'); set('currency', clean(first('product:price:currency') ?? first('og:price:currency')), 'og', 'price'); }
  set('brand', clean(first('product:brand') ?? first('og:brand')), 'og');
  set('color', clean(first('product:color')), 'og');
  set('material', clean(first('product:material')), 'og');
  set('description', clean(first('og:description') ?? first('description')), first('og:description') ? 'og' : 'meta');
  if (!info.name) { const t = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i); set('name', clean(t?.[1]), 'meta'); }
  if (!info.brand) set('brand', clean(first('og:site_name')), 'meta');

  // 3) Texte de la page (seulement si aucune cote structurée)
  if (info.w == null && info.d == null && info.h == null) {
    const t = dimsFromText(pageText(html));
    if (t.w || t.d || t.h || t.diameter) { info.w = t.w; info.d = t.d; info.h = t.h; info.diameter = t.diameter; info.sources.dims = 'texte'; info.dimsNote = t.note; }
  }
  info.images = [...new Set(info.images)].slice(0, 12);
  info.models3d = [...new Set(info.models3d)];
  return info;
}
