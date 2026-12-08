// E2E bibliothèque universelle : toutes les catégories avec visuel, modèles génériques, fiches techniques,
// matériaux, portes / fenêtres → ouvertures réelles, revêtements → surfaces, niveaux 3D, filtres, liste d'achats.
import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const URL = process.env.URL || 'http://127.0.0.1:4173/';
const OUT = process.env.OUT || 'docs/screens'; fs.mkdirSync(OUT, { recursive: true });
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const args = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args });
const ctx = await browser.newContext({ viewport: { width: 1500, height: 950 } });
const page = await ctx.newPage(); const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|ERR_|net::/.test(m.text())) errors.push(m.text()); });
let promptAnswer = 'Canapés 3 places';
page.on('dialog', (d) => d.accept(d.type() === 'prompt' ? promptAnswer : undefined));
const tid = (i) => page.getByTestId(i);
const L = () => page.evaluate(() => { const s = window.__rds.lib.getState(); return { objects: s.objects, meta: s.meta }; });
const P = () => page.evaluate(() => window.__rds.store.getState().project);
const room = async () => { const p = await P(); return p.rooms.find((r) => r.id === p.activeRoomId); };
const byName = async (n) => (await L()).objects.find((o) => o.name === n);
const thumbsLoaded = () => page.locator('img[data-testid=thumb3d]').count();

await page.goto(URL);
await tid('nav-lib').click(); await page.waitForFunction(() => window.__rds.lib.getState().loaded);
// 1) toutes les catégories, avec galerie visuelle des sous-catégories
const TOPS = ['mobilier', 'deco', 'collections', 'plantes', 'textiles', 'luminaires', 'equipements', 'architecture', 'exterieur', 'garage', 'quotidien'];
let totalTiles = 0;
for (const t of TOPS) {
  await tid('lc-' + t).click(); await page.waitForSelector('[data-testid=sub-gallery]');
  const n = await page.locator('[data-testid^=sg-]').count(); totalTiles += n;
  ok(n >= 7, `Catégorie « ${t} » : ${n} sous-catégories avec visuel`);
}
ok(totalTiles > 250, `${totalTiles} sous-catégories au total`);
{ const nMob = await page.locator('[data-testid=lc-mobilier] .n').innerText(); await tid('lc-mobilier').click(); await page.waitForSelector('[data-testid=sub-gallery]');
  const tiles = await page.locator('[data-testid^=sg-]').count(), own = Number((await tid('lib-count').innerText()).match(/\d+/)[0]);
  ok(Number(nMob) === tiles + own, `Compteur « Mobilier » = modèles + mes objets (${nMob} = ${tiles} + ${own})`);
  await tid('lc-all').click(); await page.waitForSelector('[data-testid=top-gallery]');
  ok(await page.locator('[data-testid^=tg-]').count() === TOPS.length, `Accueil bibliothèque : ${TOPS.length} catégories à parcourir avec visuel`);
  await tid('tg-plantes').click(); ok(await page.locator('[data-testid=sub-gallery]').count() === 1, 'Tuile catégorie → galerie des sous-catégories'); }
await tid('lc-mobilier').click(); await page.waitForFunction(() => document.querySelectorAll('img[data-testid=thumb3d]').length >= 10, null, { timeout: 60000 });
ok(await thumbsLoaded() >= 10, `Vignettes 3D générées localement (${await thumbsLoaded()} visibles)`);
await page.screenshot({ path: `${OUT}/universal-1-galerie.png` });
// groupes par pièce dans le mobilier
for (const g of ['Salon et séjour', 'Salle à manger', 'Chambre', 'Bureau', 'Entrée et couloir', 'Salle de bain', 'Cuisine']) ok(await page.locator('.subgal .libh', { hasText: g }).count() === 1, `Groupe « ${g} »`);
// 2) sous-catégorie : modèle générique clairement identifié + création de fiche à partir de lui
await tid('sg-baignoires').click(); await page.waitForSelector('[data-testid=gen-baignoires]');
ok(await tid('gen-baignoires').locator('text=Modèle générique').count() === 1 && await tid('gen-baignoires').locator('text=Indicatif').count() === 1, 'Modèle générique signalé « Modèle générique » + cotes « Indicatif »');
ok(await tid('lib-crumb').innerText().then((t) => /Salle de bain/.test(t)), 'Fil d’Ariane avec la pièce (Salle de bain)');
await tid('gen-make-baignoires').click(); await page.waitForSelector('[data-testid=object-sheet]');
ok(await tid('sheet-dimsource').inputValue() === 'estime' && await tid('sheet-w').inputValue() === '170', 'Fiche pré-remplie : cotes standard marquées « estimées »');
await tid('sheet-name').fill('Baignoire îlot'); await tid('sheet-w').fill('175'); await tid('sheet-d').fill('80'); await tid('sheet-h').fill('60'); await tid('sheet-dimsource').selectOption('manuel');
await tid('sheet-matlib').selectOption('ceramique-blanche');
ok(await tid('sheet-material').inputValue() === 'Céramique blanche', 'Matériau de la bibliothèque appliqué à la fiche');
await tid('sheet-price').fill('899'); await tid('sheet-status').selectOption('a-acheter');
await tid('sheet-save').click(); await page.waitForTimeout(300);
let bath = await byName('Baignoire îlot');
ok(bath && bath.sub === 'baignoires' && bath.cat === 'mobilier' && bath.w === 175 && bath.materialId === 'ceramique-blanche' && bath.finish === 'ceramique', 'Fiche baignoire enregistrée (sous-catégorie, cotes, matériau)');
// 3) fiche technique éclairage (puissance, K, type, orientation)
await tid('lc-luminaires').click(); await tid('sg-suspensions').click(); await tid('gen-make-suspensions').click(); await page.waitForSelector('[data-testid=sheet-specs]');
await tid('sheet-name').fill('Suspension laiton'); await tid('sheet-diam').fill('38'); await tid('sheet-h').fill('25'); await tid('sheet-w').fill(''); await tid('sheet-d').fill(''); await tid('sheet-dimsource').selectOption('fabricant');
await tid('spec-puissance').fill('8'); await tid('spec-kelvin').fill('2700'); await tid('spec-source').selectOption('Ampoule E27'); await tid('spec-orientation').selectOption('Vers le bas');
await tid('sheet-save').click(); await page.waitForTimeout(300);
const lamp = await byName('Suspension laiton');
ok(lamp && lamp.specs.kelvin === '2700' && lamp.specs.source === 'Ampoule E27' && lamp.diameter === 38, 'Fiche technique luminaire enregistrée (8 W, 2700 K, E27, vers le bas)');
// plante : diamètre du pot
await tid('lc-plantes').click(); await tid('sg-tropicales').click(); await tid('gen-make-tropicales').click(); await page.waitForSelector('[data-testid=spec-pot]');
await tid('sheet-name').fill('Monstera'); await tid('sheet-h').fill('120'); await tid('sheet-diam').fill('70'); await tid('sheet-w').fill(''); await tid('sheet-d').fill(''); await tid('spec-pot').fill('27'); await tid('sheet-dimsource').selectOption('manuel');
await tid('sheet-save').click(); await page.waitForTimeout(300);
ok((await byName('Monstera'))?.specs?.pot === '27', 'Plante : hauteur, largeur et diamètre du pot');
// 4) porte, fenêtre (architecture) et revêtements
const mk = async (top, sub, name, fill) => {
  await tid('lc-' + top).click(); await tid('sg-' + sub).click(); await tid('gen-make-' + sub).click(); await page.waitForSelector('[data-testid=object-sheet]');
  await tid('sheet-name').fill(name); for (const [k, v] of Object.entries(fill)) await tid(k).fill(v); await tid('sheet-dimsource').selectOption('manuel');
  await tid('sheet-save').click(); await page.waitForTimeout(250); return byName(name);
};
const door = await mk('architecture', 'portes-interieures', 'Porte chambre 73', { 'sheet-w': '73', 'sheet-h': '204', 'sheet-d': '4' });
ok(await page.locator('[data-testid=obj-' + door.id + '] .otag', { hasText: 'Ouverture' }).count() === 1, 'Porte marquée « Ouverture »');
const win = await mk('architecture', 'fenetres-doubles', 'Fenêtre 120', { 'sheet-w': '120', 'sheet-h': '115', 'sheet-d': '7' });
const bay = await mk('architecture', 'baies-vitrees', 'Baie 9 m', { 'sheet-w': '900', 'sheet-h': '215', 'sheet-d': '7' });
const parquet = await mk('textiles', 'parquets', 'Parquet chêne massif', { 'sheet-w': '120', 'sheet-d': '14', 'sheet-h': '1.4' });
const brick = await mk('textiles', 'fausses-briques', 'Plaquette brique', { 'sheet-w': '22', 'sheet-d': '6', 'sheet-h': '1.5' });
await page.waitForTimeout(800);
await page.screenshot({ path: `${OUT}/universal-2-revetements.png` });
// 5) filtres : par pièce, cotes min, diamètre, liste d'achats
await tid('lc-all').click(); await tid('lib-room').selectOption('sdb'); await page.waitForTimeout(200);
ok((await tid('lib-count').innerText()).startsWith('1 objet') && await page.locator('[data-testid=obj-' + bath.id + ']').count() === 1, 'Recherche par pièce : Salle de bain → la baignoire');
await tid('lib-room').selectOption('');
await tid('lib-filters').click(); await tid('lf-maxdiam').fill('40'); await page.waitForTimeout(200);
ok(await page.locator('[data-testid^=obj-]').count() >= 1 && await page.locator('[data-testid=obj-' + lamp.id + ']').count() === 1 && await page.locator('[data-testid=obj-' + bath.id + ']').count() === 0, 'Filtre diamètre max 40 cm');
await tid('lf-reset').click(); await tid('lf-minw').fill('170'); await page.waitForTimeout(200);
ok(await page.locator('[data-testid=obj-' + bath.id + ']').count() === 1 && await page.locator('[data-testid=obj-' + door.id + ']').count() === 0, 'Filtre largeur min 170 cm');
await tid('lf-reset').click(); await tid('lib-filters').click();
await tid('lib-q').fill('2700'); await page.waitForTimeout(200);
ok(await page.locator('[data-testid=obj-' + lamp.id + ']').count() === 1, 'Recherche dans la fiche technique (2700 K)');
await tid('lib-q').fill('');
await tid('lst-a-acheter').click(); await page.waitForSelector('[data-testid=buy-summary]');
ok((await tid('buy-total').innerText()).replace(/\s/g, '').startsWith('899'), `Liste d'achats avec total (${await tid('buy-total').innerText()})`);
await tid('lst-a-acheter').click();
// 6) renommer une catégorie, matériaux personnalisés
await tid('lc-mobilier').click(); await tid('ls-canapes').click(); await tid('cat-rename').click(); await page.waitForTimeout(200);
ok(await tid('ls-canapes').innerText().then((t) => t.startsWith('Canapés 3 places')), 'Sous-catégorie renommée');
await tid('lc-materials').click(); await page.waitForSelector('[data-testid=materials]');
ok(await page.locator('[data-testid^=mat-]').count() >= 40, 'Bibliothèque de matériaux affichée');
await tid('nm-label').fill('Chêne fumé cuisine'); await tid('nm-add').click(); await page.waitForTimeout(200);
ok((await L()).meta.customMaterials?.some((m) => m.label === 'Chêne fumé cuisine'), 'Matériau personnel ajouté');
await page.keyboard.press('Escape');
// 7) projet : pose des éléments
await tid('nav-home').click(); await tid('new-project').click(); await tid('np-name').fill('Test universel'); await tid('np-w').fill('400'); await tid('np-l').fill('320'); await tid('np-h').fill('250'); await tid('np-create').click();
await page.waitForSelector('[data-testid=viewport-canvas]'); await tid('tab-lib').click();
const place = async (id) => { await tid('plib-' + id).click(); await page.waitForTimeout(350); };
await page.waitForSelector('[data-testid=plib-' + door.id + ']');
let before = (await room()).openings.length;
await place(door.id); let r = await room();
let op = r.openings.find((o) => o.libId === door.id);
ok(op && op.kind === 'door' && op.w === 73 && op.h === 204 && op.v === 0 && r.openings.length === before + 1, 'Porte de la bibliothèque → vraie ouverture dans un mur (73 × 204)');
await place(win.id); r = await room(); op = r.openings.find((o) => o.libId === win.id);
ok(op && op.kind === 'window' && op.w === 120 && op.v === 90, 'Fenêtre → ouverture murale, allège 90 cm');
const nOps = r.openings.length; await place(bay.id); r = await room();
ok(r.openings.length === nOps && await page.locator('.toast', { hasText: 'ne tient' }).count() >= 1, 'Baie de 9 m refusée : ne tient sur aucun mur (message clair)');
await place(parquet.id); r = await room();
ok(r.floor.material === 'parquet' && r.floor.libId === parquet.id, 'Parquet appliqué au sol de la pièce');
await place(brick.id); r = await room();
ok(r.wallFinish?.['*'] === 'brique', 'Plaquettes brique appliquées aux murs');
await place(bath.id); r = await room(); let it = r.items.find((i) => i.libId === bath.id);
ok(it && it.type === 'bathtub' && it.w === 175 && it.finish === 'ceramique', 'Baignoire posée aux cotes (forme détaillée)');
await place(lamp.id); r = await room(); it = r.items.find((i) => i.libId === lamp.id);
ok(it && it.light && it.light.color !== '#ffd9a8' && it.y === 250 - 25, `Suspension au plafond, teinte 2700 K (${it?.light?.color})`);
// modèle générique depuis « Tout voir »
await tid('plib-mode-mine').click().catch(() => {}); await tid('lib-open-full').click(); await page.waitForSelector('[data-testid=library-view]');
await page.locator('.modal [data-testid=lc-mobilier]').click(); await page.locator('.modal [data-testid=sg-vasques]').click(); await page.locator('.modal [data-testid=gen-place-vasques]').click(); await page.waitForTimeout(400);
r = await room(); it = r.items.find((i) => i.type === 'basin');
ok(it && !it.libId && it.y === 85 && it.w === 60, 'Modèle générique de vasque posé à 85 cm (hauteur de pose de la catégorie)');
// niveau 1 (volume simple)
await page.evaluate(async (id) => { const s = window.__rds.lib.getState(); const o = s.objects.find((x) => x.id === id); await s.save({ ...o, repr: 'simple' }); }, bath.id);
await tid('lib-search').fill('Baignoire'); await place(bath.id); r = await room();
ok(r.items.filter((i) => i.libId === bath.id).some((i) => i.repr === 'simple'), 'Niveau 1 : volume simple');
ok((await byName('Baignoire îlot')).lastUsedAt > 0, 'Historique : objet récemment utilisé');
await page.waitForTimeout(800); await tid('center-3d').click().catch(() => {}); await page.waitForTimeout(1200);
await page.screenshot({ path: `${OUT}/universal-3-piece.png` });
ok(errors.length === 0, 'Aucune erreur console' + (errors.length ? ' : ' + errors.slice(0, 3).join(' | ') : ''));
await browser.close();
console.log(fails ? `\n${fails} échec(s)` : '\nTout est OK'); process.exit(fails ? 1 : 0);
