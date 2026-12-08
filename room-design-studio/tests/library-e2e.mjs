// E2E bibliothèque d'objets : catégories, fiches, import photo / lien (réseau réel), 3D, pose dans les pièces,
// glisser-déposer plan / 3D, recherche, filtres, favoris, comparaison, export / import.
import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const URL = process.env.URL || 'http://127.0.0.1:4173/';
const OUT = process.env.OUT || 'docs/screens'; fs.mkdirSync(OUT, { recursive: true });
const TMP = process.env.TMPDIR_E2E || '/tmp'; const NET = process.env.NO_NET ? false : true;
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const args = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args });
const ctx = await browser.newContext({ viewport: { width: 1500, height: 950 }, acceptDownloads: true });
const page = await ctx.newPage(); const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|ERR_|net::/.test(m.text())) errors.push(m.text()); });
page.on('dialog', (d) => d.accept(d.type() === 'prompt' ? 'Bureau' : undefined));
const tid = (i) => page.getByTestId(i);
const L = () => page.evaluate(() => { const s = window.__rds.lib.getState(); return { objects: s.objects, meta: s.meta }; });
const P = () => page.evaluate(() => window.__rds.store.getState().project);
const room = async () => { const p = await P(); return p.rooms.find((r) => r.id === p.activeRoomId); };
const byName = async (n) => (await L()).objects.find((o) => o.name === n);

await page.goto(URL);
await tid('nav-lib').click(); await page.waitForSelector('[data-testid=library-view]');
await page.waitForFunction(() => window.__rds.lib.getState().loaded);
let lib = await L();
ok(lib.objects.length === 8 && lib.objects.every((o) => o.demo), `8 objets de démonstration identifiés (${lib.objects.length})`);
ok(await page.locator('.otag', { hasText: 'Démo' }).count() === 8, 'Badge « Démo » sur chaque objet de démonstration');
// 1) catégories
await tid('lc-plantes').click(); ok((await tid('lib-count').textContent()).startsWith('1 '), 'Catégorie Plantes : 1 objet');
await tid('ls-grandes').click(); ok((await tid('lib-count').textContent()).startsWith('1 '), 'Sous-catégorie Grandes plantes');
await tid('lc-all').click();
await tid('lib-q').fill('bureau'); ok((await tid('lib-count').textContent()).startsWith('1 '), 'Recherche « bureau » → 1');
await tid('lib-q').fill('');
// 2) fiche manuelle
await tid('lib-add').click(); await tid('add-manual').click(); await page.waitForSelector('[data-testid=object-sheet]');
await tid('sheet-name').fill('Table basse chêne');
await tid('sheet-cat').selectOption('mobilier'); await tid('sheet-sub').selectOption('tables-basses');
await tid('sheet-brand').fill('MaMarque'); await tid('sheet-price').fill('129'); await tid('sheet-w').fill('100'); await tid('sheet-d').fill('55'); await tid('sheet-h').fill('40');
await tid('sheet-material').fill('Chêne'); await tid('sheet-style').fill('Scandinave'); await tid('sheet-list-Salon').click();
await page.waitForSelector('[data-testid=preview3d-canvas]'); ok(true, 'Aperçu 3D de la fiche affiché');
await tid('sheet-save').click(); await page.waitForSelector('[data-testid=object-sheet]', { state: 'detached' });
let tb = await byName('Table basse chêne');
ok(tb && tb.w === 100 && tb.d === 55 && tb.h === 40 && tb.dimSource === 'manuel' && tb.shape === 'coffeetable' && tb.price === 129 && tb.lists.includes('Salon'), 'Fiche manuelle : cotes, fiabilité « manuelle », forme 3D, prix, liste');
// fiche sans cotes
await tid('lib-add').click(); await tid('add-manual').click(); await tid('sheet-name').fill('Vase inconnu'); await tid('sheet-cat').selectOption('deco'); await tid('sheet-sub').selectOption('vases');
await tid('sheet-save').click(); await page.waitForSelector('[data-testid=object-sheet]', { state: 'detached' });
const vase = await byName('Vase inconnu');
ok(vase && vase.dimSource === 'inconnu' && vase.w === null && vase.h === null, 'Fiche sans cotes : « Dimensions inconnues », rien d’inventé');
ok(await tid('obj-' + vase.id).getByText('Dimensions à renseigner').count() === 1, 'Carte : « Dimensions à renseigner »');
// modification ultérieure
await tid('obj-' + tb.id).locator('.ometa').click(); await tid('sheet-price').fill('119'); await tid('sheet-save').click(); await page.waitForSelector('[data-testid=object-sheet]', { state: 'detached' });
ok((await byName('Table basse chêne')).price === 119, 'Fiche modifiable à tout moment (prix 129 → 119)');

// 3) depuis une photo (image générée : objet rouge sur fond blanc)
const png = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 400; c.height = 400; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 400, 400); x.fillStyle = '#b3261e'; x.fillRect(110, 120, 180, 200); x.fillRect(110, 60, 30, 80); return c.toDataURL('image/png').split(',')[1]; });
const pngPath = TMP + '/rds-photo.png', png2 = TMP + '/rds-photo-2.png'; fs.writeFileSync(pngPath, Buffer.from(png, 'base64')); fs.writeFileSync(png2, Buffer.from(png, 'base64'));
await tid('lib-add').click(); await tid('add-photo-btn').click(); await page.waitForSelector('[data-testid=add-photo]');
await tid('ap-input').setInputFiles([pngPath, png2]);
ok(await page.locator('[data-testid=add-photo] .sthumb').count() === 2, 'Plusieurs photos du même objet');
ok(/non configurée/.test(await tid('ap-ai-state').textContent()), 'IA non configurée : annoncé clairement (pas simulé)');
await tid('ap-analyse').click(); await page.waitForSelector('[data-testid=ap-result]');
ok(/Rouge/.test(await tid('ap-result').textContent()), 'Couleur dominante calculée localement (Rouge)');
await tid('ap-sub').selectOption('fauteuils'); await tid('ap-next').click(); await page.waitForSelector('[data-testid=object-sheet]');
ok(await tid('sheet-w').inputValue() === '' && await tid('sheet-dimsource').inputValue() === 'inconnu', 'Photo : dimensions non devinées (à renseigner)');
await tid('sheet-name').fill('Fauteuil rouge (photo)'); await tid('sheet-save').click(); await page.waitForSelector('[data-testid=object-sheet]', { state: 'detached' });
const fp = await byName('Fauteuil rouge (photo)'); ok(fp && fp.photos.length === 2 && fp.origin === 'photo' && fp.shape === 'armchair', 'Objet photo créé (2 photos, forme fauteuil)');

// 4) depuis un lien
let ikea = null;
if (NET) {
  await tid('lib-add').click(); await tid('add-link-btn').click();
  await tid('al-url').fill('https://www.ikea.com/fr/fr/p/micke-bureau-blanc-80213074/'); await tid('al-go').click();
  await page.waitForSelector('[data-testid=al-result], [data-testid=al-err]', { timeout: 40000 });
  if (await tid('al-result').count()) {
    ok(/89,99/.test(await tid('al-price').textContent()), 'Lien IKEA : prix récupéré');
    ok(/105 × 50 × 75/.test(await tid('al-dims').textContent()), 'Lien IKEA : dimensions produit (et non celles du colis)');
    await tid('al-create').click(); await page.waitForSelector('[data-testid=object-sheet]', { timeout: 90000 });
    ok(/ikea\.com/.test(await tid('sheet-url').inputValue()), 'Lien original conservé');
    ok(await tid('sheet-dimsource').inputValue() === 'fabricant', 'Cotes marquées « fabricant »');
    await tid('sheet-save').click(); await page.waitForSelector('[data-testid=object-sheet]', { state: 'detached' });
    ikea = (await L()).objects.find((o) => o.origin === 'lien');
    ok(ikea && ikea.brand === 'IKEA' && ikea.photos.length >= 1 && ikea.sub === 'bureaux', `Objet IKEA enregistré (photos ${ikea?.photos.length}, sous-catégorie ${ikea?.sub})`);
    ok(!!ikea?.model3d, 'Modèle 3D publié par IKEA importé (GLB)');
  } else ok(false, 'Lien IKEA : ' + await tid('al-err').textContent());
  await page.keyboard.press('Escape').catch(() => {});
  // site qui bloque
  await tid('lib-add').click(); await tid('add-link-btn').click(); await tid('al-url').fill('https://www.leroymerlin.fr/produits/test-123.html'); await tid('al-go').click();
  await page.waitForSelector('[data-testid=al-err], [data-testid=al-result]', { timeout: 40000 });
  if (await tid('al-err').count()) {
    ok(true, 'Site bloquant : échec annoncé (pas de faux import) — ' + (await tid('al-err').textContent()).slice(0, 80));
    await tid('al-manual').click(); await page.waitForSelector('[data-testid=object-sheet]');
    ok(/leroymerlin/.test(await tid('sheet-url').inputValue()), 'Saisie manuelle proposée, lien conservé');
    await page.keyboard.press('Escape');
  } else { ok(true, 'Leroy Merlin a répondu (pas de blocage ce jour)'); await page.keyboard.press('Escape'); }
}
await page.waitForTimeout(300);
// 5) favoris, statut, comparaison, catégorie personnelle
lib = await L(); const desk = lib.objects.find((o) => o.name.startsWith('Bureau 140'));
await tid('fav-' + desk.id).click(); await page.waitForTimeout(200); await tid('lc-fav').click();
ok((await tid('lib-count').textContent()).startsWith('1 '), 'Filtre Favoris');
await tid('lc-fav').click();
await tid('lib-filters').click(); await tid('lf-maxw').fill('120'); ok(!(await page.locator('.ocard').allTextContents()).some((t) => /Bureau 140|Table 180|Canapé|Tapis/.test(t)), 'Filtre largeur max 120 cm');
await tid('lf-reset').click(); await tid('lf-color').selectOption('Noir'); const nNoir = await page.locator('.ocard').count(); ok(nNoir >= 2, `Filtre couleur Noir (${nNoir})`); await tid('lf-reset').click();
await tid('lf-maxprice').fill('120'); { const exp = (await L()).objects.filter((o) => o.price != null && o.price <= 120).length, got = parseInt(await tid('lib-count').textContent()); ok(exp >= 2 && got === exp, `Filtre prix max 120 € (${got} objets ≤ 120 €, dont la table basse à 119 €)`); } await tid('lf-reset').click(); await tid('lib-filters').click();
const tbl = lib.objects.find((o) => o.name.startsWith('Table 180'));
await tid('cmp-' + desk.id).check(); await tid('cmp-' + tbl.id).check(); await tid('cmp-go').click(); await page.waitForSelector('[data-testid=compare]');
{ const t = await tid('compare').textContent(); ok(/0\.84 m²/.test(t) && /1\.62 m²/.test(t), 'Comparaison : emprises au sol calculées (0.84 / 1.62 m²)'); }
await page.keyboard.press('Escape');
await tid('lc-newcat').click(); await tid('nc-label').fill('Collection maillots'); await tid('nc-parent').selectOption('deco'); await tid('nc-go').click(); await page.waitForTimeout(300);
ok((await L()).meta.customSubs.some((s) => s.label === 'Collection maillots' && s.cat === 'deco'), `Catégorie personnelle créée ${JSON.stringify((await L()).meta.customSubs.map((x) => [x.label, x.cat]))}`);
await tid('ll-new').click(); await page.waitForTimeout(200); ok((await L()).meta.lists.includes('Bureau'), 'Liste personnalisée créée');
await page.screenshot({ path: OUT + '/v3-bibliotheque.png' });

// 6) export
const [dl] = await Promise.all([page.waitForEvent('download'), tid('lib-export').click()]);
const expPath = TMP + '/rds-lib.rdslib.json'; await dl.saveAs(expPath);
const exp = JSON.parse(fs.readFileSync(expPath, 'utf8'));
const nObj = (await L()).objects.length;
ok(exp.schema === 'room-design-studio.library' && exp.objects.length === nObj && Object.keys(exp.blobs).length >= 2, `Export JSON : ${exp.objects.length} objets, ${Object.keys(exp.blobs).length} fichiers (photos / 3D)`);

// 7) intégration dans un projet
await tid('nav-home').click(); await tid('new-project').click(); await tid('np-name').fill('Test bibli'); await tid('np-w').fill('446'); await tid('np-l').fill('350'); await tid('np-h').fill('250'); await tid('np-create').click();
await page.waitForSelector('[data-testid=viewport-canvas]');
await tid('tab-lib').click(); await page.waitForSelector('[data-testid=plib-' + desk.id + ']');
await tid('plib-' + desk.id).click(); await page.waitForTimeout(300);
let r = await room(); let it = r.items.find((i) => i.libId === desk.id);
ok(it && it.w === 140 && it.d === 60 && it.h === 75 && it.type === 'desk', 'Bureau posé aux cotes réelles 140 × 60 × 75');
ok(!!(await page.evaluate((id) => window.__rds.viewApi.engine?.built?.itemGroups.has(id), it.id)), 'Objet présent dans la scène 3D');
// glisser-déposer dans le plan 2D
await tid('center-split').click(); await page.waitForTimeout(800);
const dropOn = async (selector, x, y, lid) => page.evaluate(([sel, x, y, lid]) => {
  const el = document.querySelector(sel); const dt = new DataTransfer(); dt.setData('application/x-rds-lib', lid);
  for (const t of ['dragover', 'drop']) el.dispatchEvent(new DragEvent(t, { bubbles: true, cancelable: true, clientX: x, clientY: y, dataTransfer: dt }));
}, [selector, x, y, lid]);
const pxp = (x, z) => page.evaluate(([x, z]) => { const s = document.querySelector('[data-testid=plan-svg]'), vb = s.viewBox.baseVal, rr = s.getBoundingClientRect(), k = vb.width / rr.width; return [rr.left + (x - vb.x) / k, rr.top + (z - vb.y) / k]; }, [x, z]);
const plant = lib.objects.find((o) => o.sub === 'grandes');
let [sx, sy] = await pxp(380, 290); await dropOn('[data-testid=plan-svg]', sx, sy, plant.id); await page.waitForTimeout(300);
r = await room(); it = r.items.find((i) => i.libId === plant.id);
ok(it && Math.abs(it.x - 380) <= 2 && Math.abs(it.z - 290) <= 2 && it.h === 150 && it.w === 50, `Plante glissée dans le plan au point visé (${it?.x}, ${it?.z}), Ø50 × 150`);
const frame = lib.objects.find((o) => o.sub === 'cadres');
[sx, sy] = await pxp(300, 5); await dropOn('[data-testid=plan-svg]', sx, sy, frame.id); await page.waitForTimeout(300);
r = await room(); it = r.items.find((i) => i.libId === frame.id);
ok(it && it.mount && Math.abs(it.mount.u - 300) < 3, `Cadre déposé près d'un mur → accroché à ce mur (u = ${it?.mount?.u?.toFixed(0)})`);
// glisser-déposer dans la 3D
const cv = await page.locator('[data-testid=viewport-canvas]').boundingBox();
await dropOn('.cv', cv.x + cv.width / 2, cv.y + cv.height * 0.62, tb.id); await page.waitForTimeout(300);
r = await room(); it = r.items.find((i) => i.libId === tb.id);
ok(it && it.x > 0 && it.x < 446 && it.z > 0 && it.z < 350 && it.w === 100, `Table basse glissée dans la 3D, posée au sol (${it?.x}, ${it?.z})`);
// objet sans cotes
await tid('plib-' + vase.id).click(); await page.waitForTimeout(300);
r = await room(); it = r.items.find((i) => i.libId === vase.id);
ok(it && it.dimsUnknown === true, 'Objet sans cotes : volume indicatif signalé');
ok(await tid('dims-unknown').count() === 1, 'Inspecteur : avertissement « Dimensions à renseigner »');
await tid('dim-h').fill('32'); await tid('dim-h').blur(); await page.waitForTimeout(200);
r = await room(); ok(!r.items.find((i) => i.libId === vase.id).dimsUnknown, 'Cote saisie → avertissement levé');
// rotation 360°, duplication, suppression
const deskItem = r.items.find((i) => i.libId === desk.id);
await page.evaluate((id) => window.__rds.store.getState().select(id), deskItem.id); await tid('rot').fill('225'); await tid('rot').blur(); await page.waitForTimeout(200);
ok((await room()).items.find((i) => i.id === deskItem.id).rotY === 225, 'Rotation libre (225°)');
await page.keyboard.press('Escape');
// modèle 3D IKEA
if (ikea?.model3d) {
  await tid('plib-' + ikea.id).click();
  const iid = (await room()).items.find((i) => i.libId === ikea.id)?.id;
  const loaded = await page.waitForFunction((id) => window.__rds.viewApi.engine?.built?.itemGroups.get(id)?.userData.modelLoaded, iid, { timeout: 30000 }).then(() => true).catch(() => false);
  const dbg = await page.evaluate((id) => { const g = window.__rds.viewApi.engine?.built?.itemGroups.get(id); const T = window.__rds.THREE; const s = g && T ? new T.Box3().setFromObject(g).getSize(new T.Vector3()) : null; return { size: s ? [s.x, s.y, s.z].map((v) => Math.round(v * 100)) : null }; }, iid);
  ok(loaded && dbg.size && dbg.size.join() === [ikea.w, ikea.h, ikea.d].join(), `Modèle 3D IKEA chargé dans la pièce, aux cotes de la fiche (${dbg.size?.join(' × ')} cm)`);
}
// changer de pièce
await tid('room-switch').selectOption('+'); await tid('ar-name').fill('Salon'); await tid('ar-w').fill('500'); await tid('ar-l').fill('400'); await tid('ar-create').click(); await page.waitForTimeout(300);
let p = await P(); const ch = p.rooms[0];
await page.evaluate((id) => window.__rds.store.getState().update('switch', (d) => { d.activeRoomId = id; }), ch.id); await page.waitForTimeout(200);
const tbItem = (await room()).items.find((i) => i.libId === tb.id);
await page.evaluate((id) => window.__rds.store.getState().select(id), tbItem.id); await page.waitForSelector('[data-testid=move-room]');
await tid('move-room').selectOption({ label: 'Salon' }); await page.waitForTimeout(300);
p = await P(); ok(!p.rooms[0].items.some((i) => i.libId === tb.id) && p.rooms[1].items.some((i) => i.libId === tb.id), 'Objet déplacé vers une autre pièce');
// même objet dans plusieurs projets / pièces sans recréer la fiche
await page.evaluate((id) => window.__rds.store.getState().update('switch', (d) => { d.activeRoomId = id; }), p.rooms[1].id); await page.waitForTimeout(200);
await tid('plib-' + desk.id).click(); await page.waitForTimeout(900);
p = await P(); ok(p.rooms.every((rr) => rr.items.some((i) => i.libId === desk.id)), 'Même fiche utilisée dans deux pièces');
await page.screenshot({ path: OUT + '/v3-bibliotheque-piece.png' });
await tid('back').click(); await page.waitForSelector('[data-testid=new-project]');
await tid('nav-lib').click(); await page.waitForSelector('[data-testid=library-view]'); await page.waitForTimeout(500);
await tid('lc-used').click(); const nUsed = parseInt(await tid('lib-count').textContent());
ok(nUsed >= 5, `Filtre « utilisés dans un projet » (${nUsed})`);
// 8) import dans un autre navigateur (autre appareil)
const ctx2 = await browser.newContext({ viewport: { width: 1200, height: 900 } }); const p2 = await ctx2.newPage();
p2.on('dialog', (d) => d.accept());
await p2.goto(URL); await p2.getByTestId('nav-lib').click(); await p2.waitForFunction(() => window.__rds.lib.getState().loaded);
await p2.getByTestId('lib-import-input').setInputFiles(expPath); await p2.waitForSelector('[data-testid=lib-msg]');
const l2 = await p2.evaluate(() => window.__rds.lib.getState());
ok(l2.objects.length === nObj && l2.objects.some((o) => o.name === 'Table basse chêne') && l2.meta.customSubs.some((s) => s.label === 'Collection maillots'), `Import sur un autre appareil : ${l2.objects.length} objets + catégories`);
const ph = await p2.evaluate((id) => new Promise((res) => { const rq = indexedDB.open('keyval-store'); rq.onsuccess = () => { const g = rq.result.transaction('keyval').objectStore('keyval').get('blob:' + id); g.onsuccess = () => res(g.result instanceof Blob && g.result.size > 0); g.onerror = () => res(false); }; rq.onerror = () => res(false); }), fp.photos[0]);
ok(ph, 'Photos restaurées avec la bibliothèque');
await ctx2.close();
// 9) mobile
const m = await browser.newContext({ ...devices['iPhone 13'] }); const mp = await m.newPage();
await mp.goto(URL); await mp.getByTestId('nav-lib').click(); await mp.waitForSelector('[data-testid=library-view]'); await mp.waitForTimeout(500);
const overflow = await mp.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
ok(overflow <= 2, `Mobile : pas de débordement horizontal (${overflow}px)`);
await mp.screenshot({ path: OUT + '/v3-bibliotheque-mobile.png' }); await m.close();
ok(errors.length === 0, 'Aucune erreur console' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
await browser.close();
console.log(fails ? `${fails} échec(s)` : 'LIBRARY OK'); process.exit(fails ? 1 : 0);
