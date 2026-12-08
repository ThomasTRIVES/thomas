// Création d'une fiche de bibliothèque à partir d'un produit lu sur un site (import par lien, assistant IKEA).
import { type LibMeta, type LibObject, allSubs, libId, newObject, subOf } from '../../model/library';
import type { ProductInfo } from '../../model/productExtract';
import { storeImage } from '../../store/library';
import { getBlob, putBlob } from '../../store/storage';
import { parseModel } from '../../three/models';
import { dominantColor } from './util';

export const SRC_LABEL: Record<string, string> = { fiche: 'tableau des dimensions du fabricant', jsonld: 'données structurées de la page', og: 'métadonnées de partage', meta: 'en-tête de la page', texte: 'texte de la page' };

/** Devine la sous-catégorie à partir du nom / de la catégorie du site (simple correspondance de mots). */
export function guessSub(p: Pick<ProductInfo, 'category' | 'name'>, subs: { id: string }[]): string {
  const t = `${p.category ?? ''} ${p.name ?? ''}`.toLowerCase();
  const rules: [RegExp, string][] = [[/bureau|desk/, 'bureaux'], [/table basse|coffee/, 'tables-basses'], [/chevet/, 'chevets'], [/table/, 'tables-manger'], [/fauteuil|armchair/, 'fauteuils'], [/chaise|tabouret|chair/, 'chaises'],
    [/canap|sofa/, 'canapes'], [/\blit\b|lits|bed\b|sommier/, 'lits'], [/commode/, 'commodes'], [/armoire|penderie|wardrobe/, 'armoires'], [/biblioth/, 'bibliotheques'], [/étagère|etagere|shelf/, 'etageres'],
    [/meuble tv|banc tv|tv bench/, 'meubles-tv'], [/rangement|caisson|storage/, 'rangements'], [/miroir|mirror/, 'miroirs'], [/cadre|frame/, 'cadres'], [/tableau|toile|poster|affiche/, 'tableaux'],
    [/suspension|pendant/, 'suspensions'], [/lampadaire|floor lamp/, 'luminaires'], [/lampe|lamp/, 'lampes'], [/bougie|candle/, 'bougies'], [/vase/, 'vases'], [/sculpture|statue/, 'sculptures'],
    [/cactus|succulente/, 'cactus'], [/plante|plant/, 'interieur'], [/jardinière/, 'jardinieres'], [/cache-pot|pot de fleur|\bpot\b/, 'pots'], [/tapis|rug/, 'tapis'], [/rideau|voilage|curtain/, 'rideaux'],
    [/coussin|cushion/, 'coussins'], [/plaid|throw/, 'plaids'], [/housse de couette|drap|parure|linge de lit/, 'linge-lit'], [/télévi|televi|\btv\b/, 'televisions'], [/écran|monitor/, 'ecrans'],
    [/ordinateur|computer|pc\b/, 'ordinateurs'], [/enceinte|speaker|audio/, 'audio'], [/réfrigérateur|lave|four|frigo|micro-ondes/, 'electromenager'], [/parasol/, 'parasols']];
  for (const [re, id] of rules) if (re.test(t) && subs.some((s) => s.id === id)) return id;
  return 'objets-deco';
}

async function dominantFromId(id: string) { const b = await getBlob(id); return b ? dominantColor(b) : null; }

/** Télécharge les photos et le modèle 3D choisis, puis construit la fiche (cotes fabricant si lues dans des données structurées). */
export async function objectFromProduct(p: ProductInfo, meta: LibMeta, opts: { images?: string[]; take3d?: boolean; sub?: string; onBusy?: (s: string) => void; patch?: Partial<LibObject> } = {}): Promise<LibObject> {
  const busy = opts.onBusy ?? (() => {});
  const photos: string[] = []; const fails: string[] = []; const imgs = opts.images ?? p.images.slice(0, 4);
  let i = 0;
  for (const im of imgs) {
    busy(`Téléchargement des photos (${++i}/${imgs.length})…`);
    try { const r = await fetch('api/image?url=' + encodeURIComponent(im)); if (!r.ok) throw 0; photos.push(await storeImage(await r.blob())); } catch { fails.push(im); }
  }
  let model3d: LibObject['model3d'];
  if ((opts.take3d ?? true) && p.models3d.length) {
    busy('Téléchargement du modèle 3D…');
    try {
      const r = await fetch('api/model?url=' + encodeURIComponent(p.models3d[0])); if (!r.ok) throw 0;
      const b = await r.blob(); await parseModel(await b.arrayBuffer(), 'glb');
      const id = libId('lmd'); await putBlob(id, b); model3d = { blobId: id, name: `Modèle 3D publié par ${p.site}`, format: 'glb' };
    } catch { fails.push('modèle 3D'); }
  }
  const sub = opts.sub && subOf(meta, opts.sub) ? opts.sub : guessSub(p, allSubs(meta)); const s = subOf(meta, sub)!;
  const hasD = !!(p.w || p.d || p.h || p.diameter);
  const structured = p.sources.dims === 'fiche' || p.sources.dims === 'jsonld';
  return newObject(meta, sub, {
    origin: 'lien', url: p.url, name: p.name ?? '', brand: p.brand ?? '', model: p.model ?? '', description: p.description ?? '',
    price: p.price ?? null, currency: p.currency || 'EUR', material: p.material ?? '', colorName: p.color ?? '', photos, model3d,
    w: p.w ?? null, d: p.d ?? null, h: p.h ?? null, diameter: p.diameter ?? null, weight: p.weight ?? null,
    dimSource: !hasD ? 'inconnu' : structured ? 'fabricant' : p.dimsNote ? 'estime' : 'fabricant',
    dimNote: hasD ? `Récupérées depuis ${p.site} (${SRC_LABEL[p.sources.dims ?? 'texte']}).${p.dimsNote ? ' ' + p.dimsNote : ''} Vérifie avant achat.` : undefined,
    color: photos[0] ? (await dominantFromId(photos[0])) ?? s.color : s.color,
    notes: fails.length ? `Éléments non récupérés : ${fails.length}.` : '',
    ...opts.patch,
  });
}
