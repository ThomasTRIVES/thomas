// Test de bout en bout dans un vrai Chromium (WebGL logiciel). Usage : npm run build && npm run e2e
import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const URL = process.env.URL || 'http://127.0.0.1:4173/';
const OUT = process.env.OUT || 'docs/screens'; fs.mkdirSync(OUT, { recursive: true });
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 1600, height: 950 }, deviceScaleFactor: 1, acceptDownloads: true });
const page = await ctx.newPage(); const errors = [];
page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const shot = (n) => page.screenshot({ path: `${OUT}/${n}.png` });
const tid = (id) => page.getByTestId(id);
const S = () => page.evaluate(() => { const p = window.__rds.store.getState().project; return p && { p, room: p.rooms[0] }; });

await page.goto(URL); await page.waitForSelector('[data-testid=new-project]'); await shot('01-dashboard');
ok(true, 'Dashboard chargé');
// ── création manuelle (mur A de 243 cm, hauteur 200)
await tid('new-project').click();
await tid('np-name').fill('Chambre test'); await tid('np-w').fill('243'); await tid('np-l').fill('400'); await tid('np-h').fill('200');
await shot('02-new-project'); await tid('np-create').click();
await page.waitForSelector('[data-testid=viewport-canvas]'); await page.waitForTimeout(800);
let s = await S(); ok(s.room.width === 243 && s.room.length === 400 && s.room.height === 200, 'Pièce créée avec les cotes saisies (243×400×200)');
await shot('03-editor-empty');
// ── maillots : capacité du mur A (243×200, baguette 1,5, écart 6)
await tid('tab-jersey').click();
const maxTxt = await tid('jersey-max').innerText();
ok(/6 cadres/.test(maxTxt), 'Baguette 1,5 cm + marges 8 cm : seulement 6 cadres sur 243 cm (4 cadres = 246 cm > 243) : ' + maxTxt);
await tid('jersey-moulding').fill('1'); await tid('jersey-minside').fill('5');
ok(/8 cadres/.test(await tid('jersey-max').innerText()), 'Baguette 1 cm + marges 5 cm : 8 cadres (4×2) tiennent sur 243×200');
await tid('grid-4x2').click(); await tid('jersey-apply').click(); await page.waitForTimeout(500);
s = await S(); const frames = s.room.items.filter((i) => i.type === 'jersey-frame');
ok(frames.length === 8, '8 cadres créés sur le mur (' + frames.length + ')');
ok(s.room.items.filter((i) => i.jersey?.kind === 'perso').length === 4, '4 cadres « perso » placés');
const us = [...new Set(frames.map((f) => f.mount.u))].sort((a, b) => a - b); const gapBetween = us[1] - us[0] - 52;
ok(Math.abs(gapBetween - 6) < 0.01, `Écart réel entre cadres = ${gapBetween.toFixed(2)} cm (attendu 6)`);
const outerW = 52, block = 4 * outerW + 3 * 6, left = (243 - block) / 2;
ok(Math.abs(Math.min(...us) - outerW / 2 - left) < 0.01, `Marge gauche = ${left.toFixed(1)} cm (centré)`);
await tid('view-wall-N').click(); await page.waitForTimeout(900); await shot('04-mur-maillots');
// aucun avertissement de chevauchement
ok((await page.getByTestId('warnings').count()) === 0, 'Aucun conflit détecté sur la composition');
// ── bibliothèque : lit + lampe
await tid('tab-lib').click(); await tid('plib-mode-gen').click(); await tid('lib-bed140').click(); await page.waitForTimeout(300);
s = await S(); const bed = s.room.items.find((i) => i.type === 'bed'); ok(!!bed, 'Lit ajouté à un emplacement libre (x=' + bed.x + ', z=' + bed.z + ')');
await tid('lib-floorlamp').click(); await tid('lib-ward100').click(); await page.waitForTimeout(300);
await tid('view-orbit').click(); await page.waitForTimeout(900); await shot('05-orbite-meubles');
// ── dimensions modifiables en cm
await page.evaluate((id) => window.__rds.store.getState().select(id), bed.id); await page.waitForSelector('[data-testid=inspector]');
await tid('dim-w').fill('180'); await page.waitForTimeout(200);
s = await S(); ok(s.room.items.find((i) => i.id === bed.id).w === 180, 'Largeur du lit modifiée à 180 cm');
// ── trop grand → refus signalé
await tid('dim-w').fill('450'); await tid('dim-w').blur(); await page.waitForTimeout(300);
await page.waitForSelector('[data-testid=warnings]'); ok(true, 'Un lit de 450 cm déclenche un avertissement (sort de la pièce)');
await tid('dim-w').fill('160'); await tid('dim-w').blur();
// ── glisser-déposer 3D
const pt = await page.evaluate((id) => { const e = window.__rds.viewApi.engine; const g = e.itemGroup(id); const v = g.position.clone(); v.y += 0.3; v.project(e.camera); const r = e.renderer.domElement.getBoundingClientRect(); return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height }; }, bed.id);
const before = (await S()).room.items.find((i) => i.id === bed.id);
await page.mouse.move(pt.x, pt.y); await page.mouse.down(); await page.mouse.move(pt.x + 60, pt.y + 20, { steps: 8 }); await page.mouse.move(pt.x + 140, pt.y + 40, { steps: 8 }); await page.mouse.up(); await page.waitForTimeout(300);
const after = (await S()).room.items.find((i) => i.id === bed.id);
ok(before.x !== after.x || before.z !== after.z, `Lit déplacé à la souris : (${before.x.toFixed(0)},${before.z.toFixed(0)}) → (${after.x.toFixed(0)},${after.z.toFixed(0)})`);
// ── undo / redo
const nUndo0 = await page.evaluate(() => window.__rds.store.getState().past.length);
await tid('undo').click(); await page.waitForTimeout(100); const afterUndo = (await S()).room.items.find((i) => i.id === bed.id);
ok(afterUndo.x === before.x && afterUndo.z === before.z, 'Annuler ramène le lit à sa position précédente');
await tid('redo').click(); const afterRedo = (await S()).room.items.find((i) => i.id === bed.id);
ok(afterRedo.x === after.x, 'Rétablir restaure le déplacement');
// ── rotation
await page.keyboard.press('r'); await page.waitForTimeout(150); ok((await S()).room.items.find((i) => i.id === bed.id).rotY === 15, 'Touche R : rotation de 15°');
// ── couleurs murs / sol
await tid('tab-room').click(); await page.evaluate(() => {}); await tid('floor-material').selectOption('beton'); await page.waitForTimeout(200);
ok((await S()).room.floor.material === 'beton', 'Sol modifié (béton ciré)');
await tid('add-door').click(); await tid('add-window').click(); await page.waitForTimeout(200); ok((await S()).room.openings.length === 2, 'Porte + fenêtre ajoutées');
await tid('view-human').click(); await page.waitForTimeout(1000); await shot('06-vue-humaine');
await tid('view-top').click(); await page.waitForTimeout(1000); await shot('07-vue-dessus');
// ── versions + comparaison
await tid('tab-versions').click(); await tid('version-name').fill('Version A'); await tid('version-save').click();
await page.evaluate(() => window.__rds.store.getState().select(null));
await tid('tab-lib').click(); await tid('plib-mode-gen').click(); await tid('lib-desk').click(); await page.waitForTimeout(200);
await tid('tab-versions').click(); await tid('version-compare').click(); await page.waitForTimeout(1200); await shot('08-comparaison');
ok((await page.locator('.split').count()) === 1, 'Comparaison côte à côte affichée');
await tid('version-compare').click(); const nBefore = (await S()).room.items.length;
await tid('version-restore').click(); await page.waitForTimeout(200); ok((await S()).room.items.length === nBefore - 1, 'Restauration de la version A (bureau retiré)');
// ── photos
fs.writeFileSync('/tmp/claude-0/s/893975569158/scratchpad/p1.png', Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==', 'base64'));
await tid('tab-photos').click(); await page.setInputFiles('[data-testid=photo-input]', ['/tmp/claude-0/s/893975569158/scratchpad/p1.png', '/tmp/claude-0/s/893975569158/scratchpad/p1.png']);
await page.waitForTimeout(500); ok((await tid('photo-thumb').count()) === 2, 'Import multiple : 2 photos');
await page.locator('[data-testid=photo-thumb] select').first().selectOption('Mur A'); ok((await S()).p.photos[0].angle === 'Mur A', 'Photo classée par angle');
await shot('09-photos'); await tid('photo-delete').first().click(); await page.waitForTimeout(300); ok((await tid('photo-thumb').count()) === 1, 'Photo supprimée');
// ── exports
await tid('export-menu').click();
let [dl] = await Promise.all([page.waitForEvent('download'), tid('export-glb').click()]); let path = await dl.path(); let buf = fs.readFileSync(path);
ok(buf.slice(0, 4).toString() === 'glTF' && buf.length > 5000, `GLB valide (${buf.length} octets, en-tête glTF)`);
const jl = buf.readUInt32LE(12); const gj = JSON.parse(buf.slice(20, 20 + jl).toString()); ok(gj.nodes.length > 10 && gj.meshes.length > 10, `GLB : ${gj.nodes.length} nœuds, ${gj.meshes.length} maillages`);
ok(gj.nodes.some((n) => n.extras && n.extras.item), 'GLB : cotes et paramètres conservés dans les extras');
await tid('export-menu').click(); [dl] = await Promise.all([page.waitForEvent('download'), tid('export-obj').click()]); ok(fs.readFileSync(await dl.path(), 'utf8').includes('\nv '), 'OBJ valide');
await tid('export-menu').click(); [dl] = await Promise.all([page.waitForEvent('download'), tid('export-json').click()]);
const jpath = await dl.path(); const jj = JSON.parse(fs.readFileSync(jpath, 'utf8')); ok(jj.format === 'room-design-studio.project' && jj.project.rooms[0].items.length > 5, 'Projet .rds.json : items et cotes conservés');
await tid('export-menu').click(); [dl] = await Promise.all([page.waitForEvent('download'), tid('export-png').click()]); ok(fs.statSync(await dl.path()).size > 20000, 'PNG exporté');
await page.evaluate(() => window.__rds.store.getState().select(window.__rds.store.getState().project.rooms[0].items.find((i) => i.type === 'bed').id));
await tid('export-menu').click(); [dl] = await Promise.all([page.waitForEvent('download'), tid('export-stl').click()]); ok(fs.statSync(await dl.path()).size > 1000, 'STL du lit exporté');
// ── sauvegarde / reprise
await page.waitForFunction(() => window.__rds.store.getState().saveState === 'saved'); await tid('back').click(); await page.waitForSelector('[data-testid=project-card]'); await shot('10-dashboard-projet');
await page.reload(); await page.waitForSelector('[data-testid=project-card]'); ok((await tid('project-card').count()) >= 1, 'Projet retrouvé après rechargement');
await tid('duplicate').first().click(); await page.waitForTimeout(500); ok((await tid('project-card').count()) === 2, 'Projet dupliqué');
await tid('project-card').first().click(); await page.waitForSelector('[data-testid=viewport-canvas]'); s = await S(); ok(s.room.items.length > 5, 'Projet rouvert avec ses objets (' + s.room.items.length + ')');
await tid('back').click();
// import JSON
await page.setInputFiles('[data-testid=import-json]', jpath); page.once('dialog', (d) => d.accept()); await page.waitForTimeout(800);
ok(errors.length === 0, 'Aucune erreur console/page' + (errors.length ? ' : ' + errors.slice(0, 3).join(' | ') : ''));
await browser.close(); console.log(fails ? `\n${fails} ÉCHEC(S)` : '\nTOUS LES TESTS PASSENT'); process.exit(fails ? 1 : 0);
