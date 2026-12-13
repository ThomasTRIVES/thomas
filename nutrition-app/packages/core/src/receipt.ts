/**
 * Lecture d'un ticket de caisse (texte issu de l'OCR ou collé). Le texte OCR est imparfait :
 * on extrait ce qu'on peut, on signale ce qui est douteux, et l'utilisateur VALIDE avant tout enregistrement.
 * Format détaillé : tickets Lidl (colonnes « Article  P.U.  Qté  EUR »). Repli générique pour les autres enseignes.
 */
import { normalizeText } from './foods';
import type { Unit } from './prices';

export interface ReceiptLine {
  label: string;
  /** prix du conditionnement (P.U. affiché) */
  price: number;
  /** taille du format si lisible dans le libellé (g / ml / pièces), sinon null */
  packQty: number | null;
  unit: Unit | null;
  qtyBought: number;
  lineTotal: number | null;
  /** remise lue sur la ligne suivante (positive) */
  discount: number | null;
  discountNote: string | null;
  /** article probablement non alimentaire : décoché par défaut */
  nonFood: boolean;
  /** ligne à vérifier (prix incohérent, libellé court…) */
  doubt: string | null;
}
export interface ParsedReceipt {
  chain: 'lidl' | 'carrefour' | 'grand_frais' | 'other';
  /** lignes d'en-tête (adresse) pour retrouver le magasin */
  header: string;
  date: string | null;      // YYYY-MM-DD
  time: string | null;      // HH:MM
  total: number | null;
  ref: string;
  lines: ReceiptLine[];
  warnings: string[];
}

const NON_FOOD = ['papier toilette', 'mouchoir', 'dentifrice', 'signal', 'bain de bouche', 'creme solaire', 'gel mains', 'shampo', 'savon', 'lessive',
  'liquide vaisselle', 'sac poubelle', 'essuie', 'coton', 'rasoir', 'deodorant', 'brosse', 'pile', 'ampoule', 'boites verse', 'litiere', 'couche'];
const num = (s: string) => Number(s.replace(',', '.'));
const PRICE = String.raw`\d{1,4}[.,]\d{2}`;

export function detectChain(text: string): ParsedReceipt['chain'] {
  const t = normalizeText(text);
  if (/\blidl\b/.test(t)) return 'lidl';
  if (/carrefour/.test(t)) return 'carrefour';
  if (/grand frais|grandfrais/.test(t)) return 'grand_frais';
  return 'other';
}

/** Format lu dans le libellé : « 1 kg », « 250 g », « 1,5kg », « x12 », « 4 fruits », « 6x25 ». */
export function parsePack(label: string): { qty: number; unit: Unit } | null {
  const w = label.match(/(\d+(?:[.,]\d+)?)\s*(kg|g|l|cl|ml)\b/i);
  if (w) {
    const v = num(w[1]); const u = w[2].toLowerCase();
    if (u === 'kg') return { qty: v * 1000, unit: 'g' };
    if (u === 'g') return { qty: v, unit: 'g' };
    if (u === 'l') return { qty: v * 1000, unit: 'ml' };
    if (u === 'cl') return { qty: v * 10, unit: 'ml' };
    return { qty: v, unit: 'ml' };
  }
  const x = label.match(/\bx\s?(\d{1,3})\b/i) ?? label.match(/\b(\d{1,3})\s*x\s*\d/i) ?? label.match(/\b(\d{1,3})\s*fruits\b/i);
  if (x) return { qty: Number(x[1]), unit: 'piece' };
  return null;
}

function isoDate(d: string, m: string, y: string): string | null {
  const yy = y.length === 2 ? 2000 + Number(y) : Number(y);
  const mm = Number(m), dd = Number(d);
  if (mm < 1 || mm > 12 || dd < 1 || dd > 31 || yy < 2000 || yy > 2100) return null;
  return `${yy}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
}

/** Corrige les confusions classiques de l'OCR sur une ligne : « O,79 » → « 0,79 », « 1,19AT » / « 1,690 AT » → « 1,19 » / « 1,69 ». */
export function cleanOcr(line: string): string {
  return line
    .replace(/\b[OQ](?=[.,]\d{2})/g, '0')
    .replace(/(\d[.,]\d{2})[0OQ]?\s*(?:[A-Z]\s?){1,2}$/, '$1');
}

export function parseReceipt(raw: string, today = new Date()): ParsedReceipt {
  const warnings: string[] = [];
  const rows = raw.split(/\r?\n/).map(l => l.replace(/\s+$/g, '')).filter(l => l.trim().length);
  const chain = detectChain(raw);

  // date / heure : « 07.12.26 13:30:22 » ou « le 07/12/26 à 13:30:13 »
  let date: string | null = null, time: string | null = null;
  for (const l of rows) {
    const m = l.match(/\b(\d{2})[./](\d{2})[./](\d{2,4})\b[^\d]{0,6}(\d{2}):(\d{2})/);
    if (m) { date = isoDate(m[1], m[2], m[3]); time = `${m[4]}:${m[5]}`; if (date) break; }
  }
  if (!date) { warnings.push('Date non reconnue : vérifie-la.'); date = today.toISOString().slice(0, 10); }

  // total : « A payer 23,81 »
  let total: number | null = null;
  for (const l of rows) {
    const m = l.match(new RegExp(String.raw`(?:a|à)\s*payer\D{0,40}(${PRICE})`, 'i')) ?? l.match(new RegExp(String.raw`\btotal\b\D{0,40}(${PRICE})\s*$`, 'i'));
    if (m) { total = num(m[1]); break; }
  }

  // en-tête : lignes avant « Ticket de vente » / « Article »
  const stop = rows.findIndex(l => /ticket de vente|^\s*article\b/i.test(l) && !/^\s*$/.test(l));
  const hdrEnd = stop === -1 ? Math.min(6, rows.length) : stop;
  const header = rows.slice(0, hdrEnd).join(' ').trim();

  // lignes d'articles
  const start = rows.findIndex(l => /^\s*article\b/i.test(l));
  const end = rows.findIndex((l, i) => i > Math.max(start, 0) && /nombre de lignes|a payer|à payer/i.test(l));
  const body = rows.slice(start === -1 ? hdrEnd : start + 1, end === -1 ? rows.length : end);
  const lines: ReceiptLine[] = [];
  const lidlRe = new RegExp(String.raw`^(.*?\S)\s+(${PRICE})\s+(\d{1,3})\s+(${PRICE})(?:\s+[A-Z]){0,2}\s*$`);
  const genRe = new RegExp(String.raw`^(.*?[A-Za-zÀ-ÿ].*?)\s+(?:(\d{1,3})\s*[xX*]\s*(${PRICE})\s+)?(${PRICE})(?:\s*[A-Z€]){0,2}\s*$`);
  const discRe = new RegExp(String.raw`^\s*(.*?(?:r[ée]duction|prix en baisse|rem\b|remise|coupon|offert).*?)\s+-\s?(${PRICE})\s*$`, 'i');
  const weighRe = new RegExp(String.raw`^\s*(\d+[.,]\d{1,3})\s*kg\s*[xX]\s*(${PRICE})\s*(?:EUR|€)?\s*/\s*kg`, 'i');

  for (const l0 of body) {
    const l = cleanOcr(l0);
    const d = l.match(discRe);
    if (d && lines.length) {
      const last = lines[lines.length - 1];
      last.discount = Math.round(((last.discount ?? 0) + num(d[2])) * 100) / 100;
      last.discountNote = [last.discountNote, d[1].trim()].filter(Boolean).join(' + ');
      continue;
    }
    const w = l.match(weighRe);
    if (w && lines.length) { const last = lines[lines.length - 1]; last.price = num(w[2]); last.packQty = 1000; last.unit = 'g'; last.qtyBought = 1; continue; }
    if (/^[-\s=]+$/.test(l)) continue;
    let label: string | null = null, price = 0, q = 1, tot: number | null = null;
    const m = l.match(lidlRe);
    if (m) { label = m[1]; price = num(m[2]); q = Number(m[3]); tot = num(m[4]); }
    else if (chain !== 'lidl') {
      const g = l.match(genRe);
      if (g) { label = g[1]; tot = num(g[4]); q = g[2] ? Number(g[2]) : 1; price = g[3] ? num(g[3]) : tot / q; }
    } else {
      // ligne « vrac » : libellé + total seul, le détail kg est sur la ligne suivante
      const v = l.match(new RegExp(String.raw`^(.*?[A-Za-zÀ-ÿ].*?\S)\s+(${PRICE})(?:\s+[A-Z]){0,2}\s*$`));
      if (v) { label = v[1]; tot = num(v[2]); price = tot; }
    }
    if (!label) continue;
    label = label.replace(/\s{2,}/g, ' ').replace(/^[^\wÀ-ÿ]+/, '').trim();
    if (label.length < 2 || /^(carte|total|montant|tva|va\b|eligible)/i.test(label)) continue;
    const pack = parsePack(label);
    let doubt: string | null = null;
    if (tot != null && Math.abs(price * q - tot) > 0.011) doubt = `${price.toFixed(2)} × ${q} ≠ ${tot.toFixed(2)}`;
    else if (price > 40) doubt = 'prix inhabituellement élevé';
    else if (label.length < 4) doubt = 'libellé très court';
    const nf = normalizeText(label);
    lines.push({
      label, price, packQty: pack?.qty ?? null, unit: pack?.unit ?? null, qtyBought: q, lineTotal: tot, discount: null, discountNote: null,
      nonFood: NON_FOOD.some(k => nf.includes(k)), doubt,
    });
  }
  if (!lines.length) warnings.push("Aucune ligne d'article reconnue : essaie une photo plus nette, ou saisis les prix à la main.");

  // contrôle de cohérence : somme des lignes − remises ≈ total
  if (total != null && lines.length) {
    const sum = lines.reduce((s, l) => s + (l.lineTotal ?? l.price * l.qtyBought) - (l.discount ?? 0), 0);
    const diff = Math.round((sum - total) * 100) / 100;
    if (Math.abs(diff) > 0.05) warnings.push(`La somme des lignes (${sum.toFixed(2)} €) ne correspond pas au total du ticket (${total.toFixed(2)} €) : une ligne est peut-être mal lue ou manquante.`);
  } else if (total == null) warnings.push('Total non reconnu : saisis-le.');

  const barcode = raw.match(/code-?barres\s*\.*\s*(\d{15,})/i)?.[1];
  const store = raw.match(/\bLIDL\s+(\d{3,5})\b/i)?.[1] ?? '';
  const ref = barcode ? `${chain}:${barcode}` : `${chain}:${store}:${date}:${time ?? ''}:${total?.toFixed(2) ?? ''}`;
  return { chain, header, date, time, total, ref, lines, warnings };
}

/** Choisit le magasin existant le plus proche de l'adresse du ticket (mots du nom présents dans l'en-tête). */
export function matchStore<T extends { id: string; name: string; chain: string }>(header: string, chain: string, stores: T[]): T | null {
  const h = normalizeText(header);
  let best: { s: T; score: number } | null = null;
  for (const s of stores) {
    if (s.chain !== chain && chain !== 'other') continue;
    const words = normalizeText(s.name).split(' ').filter(w => w.length > 2 && !['lidl', 'carrefour', 'grand', 'frais', 'montpellier'].includes(w));
    const score = words.filter(w => h.includes(w)).length;
    if (score > 0 && (!best || score > best.score)) best = { s, score };
  }
  return best?.s ?? null;
}

/** Nom proposé pour un nouveau magasin : enseigne + ville de l'en-tête. */
export function suggestStoreName(header: string, chain: string): string {
  const label = { lidl: 'Lidl', carrefour: 'Carrefour', grand_frais: 'Grand Frais', other: 'Magasin' }[chain] ?? 'Magasin';
  const city = header.match(/\b\d{5}\s*([A-Za-zÀ-ÿ' -]{2,30})/)?.[1]?.trim()
    ?? header.match(/FR-?\d{5}\s*([A-Za-zÀ-ÿ' -]{2,30})/i)?.[1]?.trim();
  const street = header.match(/\d+\s*(?:bis\s*)?(?:place|avenue|av\.?|rue|route|boulevard|bd|chemin|allée)\s+([A-Za-zÀ-ÿ' -]{2,30}?)(?:\s*[/\d]|$)/i)?.[1]?.trim();
  return [label, city, street].filter(Boolean).join(' ').replace(/\s+/g, ' ').slice(0, 60);
}
