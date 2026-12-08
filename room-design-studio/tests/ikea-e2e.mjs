// E2E assistant IKEA (réseau réel : catalogue public ikea.com/fr et fiches produit) : questionnaire, vrais produits,
// cotes fabricant, tout tient dans la pièce, budget, alternatives, liste CSV, placement 3D + bibliothèque, cas limites.
import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const URL = process.env.URL || 'http://127.0.0.1:4173/';
const OUT = process.env.OUT || 'docs/screens'; fs.mkdirSync(OUT, { recursive: true });
const TMP = process.env.TMPDIR_E2E || '/tmp';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const args = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args });
const ctx = await browser.newContext({ viewport: { width: 1500, height: 950 }, acceptDownloads: true });
const page = await ctx.newPage(); const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|ERR_|net::/.test(m.text())) errors.push(m.text()); });
const tid = (i) => page.getByTestId(i);
const P = () => page.evaluate(() => window.__rds.store.getState().project);
const room = async () => { const p = await P(); return p.rooms.find((r) => r.id === p.activeRoomId); };
const euros = (t) => parseFloat(t.replace(/\s/g, '').replace(/[^\d,.-]/g, '').replace(',', '.'));
const newProject = async (name, w, l, h) => {
  if (await tid('back').count()) { await tid('back').click(); await page.waitForSelector('[data-testid=new-project]'); }
  await tid('nav-home').click(); await tid('new-project').click(); await tid('np-name').fill(name); await tid('np-w').fill(String(w)); await tid('np-l').fill(String(l)); await tid('np-h').fill(String(h)); await tid('np-create').click();
  await page.waitForSelector('[data-testid=viewport-canvas]');
};

await page.goto(URL);
await newProject('Chambre IKEA', 300, 350, 250);
// une porte (mur A) et une fenêtre (mur C), comme dans une vraie chambre
await page.evaluate(() => window.__rds.store.getState().updateRoom('ouvertures', (r) => { r.openings.push({ id: 'pd', kind: 'door', wall: 'N', u: 20, v: 0, w: 83, h: 204, measured: true }, { id: 'pw', kind: 'window', wall: 'S', u: 100, v: 90, w: 100, h: 120, measured: true }); }));
await tid('tab-assistant').click(); await page.waitForSelector('[data-testid=ikea-assistant]');
ok(/3,00 × 3,50 m, hauteur 2,50 m/.test(await tid('ia-room').textContent()), 'Cotes réelles de la pièce rappelées');
await tid('ia-room-kind').selectOption('chambre'); await tid('ia-budget').fill('800'); await tid('ia-style').selectOption('scandinave'); await tid('ia-color-blanc').click();
ok(await tid('ia-need-lit').isChecked() && await tid('ia-need-chevet').isChecked() && !(await tid('ia-need-canape').isChecked()), 'Besoins par défaut d’une chambre');
const t0 = Date.now();
await tid('ia-go').click();
await page.waitForSelector('[data-testid=ia-progress]');
await page.waitForSelector('[data-testid=ia-result]', { timeout: 240000 });
console.log(`   (recherche + lecture des fiches : ${((Date.now() - t0) / 1000).toFixed(0)} s)`);
const lines = await page.locator('[data-testid^=ia-line-]').evaluateAll((els) => els.map((e) => ({ id: e.dataset.testid.replace('ia-line-', ''), text: e.textContent, href: e.querySelector('a')?.href })));
console.log('   ' + lines.map((l) => l.id + ': ' + l.text.slice(0, 90)).join('\n   '));
ok(lines.some((l) => l.id === 'lit'), 'Un lit est proposé');
ok(lines.length >= 4, `Proposition complète (${lines.length} besoins couverts)`);
ok(lines.every((l) => /^https:\/\/www\.ikea\.com\/fr\/fr\/p\/.+/.test(l.href ?? '')), 'Chaque produit a son vrai lien ikea.com');
ok(lines.every((l) => /cotes fabricant/.test(l.text) && /× H \d/.test(l.text)), 'Chaque produit affiche des cotes du fabricant');
const total = euros((await tid('ia-total').locator('b').first().textContent()));
ok(total > 0 && total <= 800, `Total dans le budget (${total} € ≤ 800 €)`);
// vérification indépendante : le prix et le lien d'un produit proposé correspondent bien à la fiche IKEA
const bedHref = lines.find((l) => l.id === 'lit').href;
const bedInfo = await page.evaluate(async (u) => (await (await fetch('api/product?url=' + encodeURIComponent(u))).json()).product, bedHref);
ok(/ikea/i.test(bedInfo.brand ?? bedInfo.site) && !!bedInfo.name, `Fiche du lit réellement lue sur ikea.com (${bedInfo.name})`);
const bedLine = lines.find((l) => l.id === 'lit').text;
ok(bedInfo.w && new RegExp(`${bedInfo.w} × ${bedInfo.d}`).test(bedLine), `Cotes du lit = fiche fabricant (${bedInfo.w} × ${bedInfo.d} × ${bedInfo.h})`);
// alternatives
if (await tid('ia-alt-lit').count()) {
  const before = await tid('ia-line-lit').locator('b').first().textContent();
  const opt = await tid('ia-alt-lit').locator('option').nth(1).getAttribute('value');
  await tid('ia-alt-lit').selectOption(opt); await page.waitForTimeout(300);
  const after = await tid('ia-line-lit').locator('a').getAttribute('href');
  ok(after === opt && before !== null, 'Alternative choisie : le lit est remplacé et la proposition recalculée');
  ok(euros(await tid('ia-total').locator('b').first().textContent()) <= 800, 'Toujours dans le budget après le changement');
} else ok(true, 'Pas d’autre lit vérifié qui tienne (aucune alternative affichée)');
// retirer un besoin
if (await tid('ia-line-miroir').count()) { await tid('ia-drop-miroir').click(); await page.waitForTimeout(200); ok(await tid('ia-line-miroir').count() === 0, 'Besoin retiré de la proposition'); }
await page.screenshot({ path: OUT + '/v3-assistant-ikea.png' });
// liste CSV
const [dl] = await Promise.all([page.waitForEvent('download'), tid('ia-csv').click()]);
const csvPath = TMP + '/rds-ikea.csv'; await dl.saveAs(csvPath); const csv = fs.readFileSync(csvPath, 'utf8');
const nLines = await page.locator('[data-testid^=ia-line-]').count();
ok(csv.split('\r\n').length === nLines + 2 && (csv.match(/https:\/\/www\.ikea\.com\/fr\/fr\/p\//g) ?? []).length === nLines && /Prix relevés sur ikea\.com/.test(csv), `Liste de courses CSV (${nLines} lignes, liens, date des prix)`);
// placement
const qty = await page.locator('[data-testid^=ia-line-]').evaluateAll((els) => els.reduce((s, e) => { const m = e.textContent.match(/(\d+) × [\d\s,]+€ =/); return s + (m ? +m[1] : 1); }, 0));
const nBefore = (await room()).items.length;
await tid('ia-apply').click();
await page.waitForSelector('[data-testid=ia-done]', { timeout: 240000 });
const doneTxt = await tid('ia-done').textContent(); console.log('   ' + doneTxt);
const r = await room(); const added = r.items.slice(nBefore);
ok(added.length === qty, `${added.length} objet(s) placé(s) dans la pièce (attendu ${qty})`);
ok(/Aucun conflit détecté/.test(doneTxt), 'Aucun conflit (chevauchement, sortie de pièce, plafond)');
ok(await tid('warnings').count() === 0 || !(await tid('warnings').textContent()).match(/chevauche|sort de la pièce|dépasse/), 'Pas d’alerte de cohérence dans l’éditeur');
ok(added.every((i) => i.x >= 0 && i.x <= 300 && i.z >= 0 && i.z <= 350), 'Tout est à l’intérieur des 3,00 × 3,50 m');
ok((await P()).versions.some((v) => /Avant assistant IKEA/.test(v.name)), 'Version « Avant assistant IKEA » enregistrée');
ok(await tid('ia-unmet-lit').count() === 0 && await tid('ia-line-lit').count() === 1 && await tid('ia-apply').isDisabled(), 'Proposition figée après placement (pas de double pose)');
const lib = await page.evaluate(() => window.__rds.lib.getState().objects.filter((o) => o.lists.includes('Assistant IKEA')));
ok(lib.length === nLines && lib.every((o) => o.status === 'a-acheter' && o.dimSource === 'fabricant' && /ikea\.com\/fr\/fr\/p\//.test(o.url) && o.brand === 'IKEA'), `Fiches ajoutées à la bibliothèque : à acheter, cotes fabricant, lien conservé (${lib.length})`);
ok(added.every((i) => lib.some((o) => o.id === i.libId)), 'Chaque objet placé est relié à sa fiche');
const bed = added.find((i) => i.type === 'bed'); const bedObj = lib.find((o) => o.id === bed?.libId);
ok(bed && bedObj && bed.w === bedObj.w && bed.d === bedObj.d && bed.h === bedObj.h, `Lit posé aux cotes de la fiche (${bed?.w} × ${bed?.d} × ${bed?.h})`);
const withModel = added.filter((i) => i.custom);
if (withModel.length) {
  const loaded = await page.waitForFunction((id) => window.__rds.viewApi.engine?.built?.itemGroups.get(id)?.userData.modelLoaded, withModel[0].id, { timeout: 60000 }).then(() => true).catch(() => false);
  ok(loaded, `Modèles 3D publiés par IKEA chargés dans la pièce (${withModel.length}/${added.length})`);
} else ok(true, 'Aucun modèle 3D publié pour ces produits (formes génériques aux cotes)');
await page.keyboard.press('Escape'); await page.waitForTimeout(1500);
await page.screenshot({ path: OUT + '/v3-assistant-ikea-3d.png' });
await page.getByRole('button', { name: 'Dessus' }).click(); await page.waitForTimeout(1500); await page.screenshot({ path: OUT + '/v3-assistant-ikea-dessus.png' });

// pièce trop petite : le lit n'est pas proposé
await newProject('Cagibi', 150, 180, 250);
await tid('tab-assistant').click(); await tid('ia-room-kind').selectOption('chambre');
for (const n of ['commode', 'tapis', 'lampe', 'miroir']) if (await tid('ia-need-' + n).isChecked()) await tid('ia-need-' + n).click();
await tid('ia-budget').fill('1500'); await tid('ia-go').click();
await page.waitForSelector('[data-testid=ia-result]', { timeout: 240000 });
ok(await tid('ia-line-lit').count() === 0 && /ne tient/.test(await tid('ia-unmet-lit').textContent()), 'Pièce de 1,50 × 1,80 m : aucun lit 140 proposé (« ne tient pas »)');
ok(/Dépend de/.test(await tid('ia-unmet-chevet').textContent()), 'Chevets non proposés sans lit');

// catalogue injoignable : annoncé, rien d'inventé
await tid('ia-back').click();
await ctx.setOffline(true);
await tid('ia-go').click(); await page.waitForSelector('[data-testid=ia-err]');
ok(/injoignable/.test(await tid('ia-err').textContent()) && await tid('ia-result').count() === 0, 'Hors connexion : erreur annoncée, aucune proposition inventée');
await ctx.setOffline(false);

ok(errors.length === 0, 'Aucune erreur console' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
await browser.close();
console.log(fails ? `${fails} échec(s)` : 'IKEA OK'); process.exit(fails ? 1 : 0);
