// E2E maison : plusieurs pièces, niveaux, placement aimanté, rattachement d'une pièce existante, persistance.
import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const URL = process.env.URL || 'http://127.0.0.1:4173/';
const OUT = process.env.OUT || 'docs/screens'; fs.mkdirSync(OUT, { recursive: true });
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: { width: 1600, height: 950 } })).newPage(); const errors = [];
page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('dialog', (d) => d.accept());
const tid = (i) => page.getByTestId(i);
const P = () => page.evaluate(() => window.__rds.store.getState().project);
const px = (x, z) => page.evaluate(([x, z]) => { const s = document.querySelector('[data-testid=plan-svg]'), vb = s.viewBox.baseVal, r = s.getBoundingClientRect(), k = vb.width / r.width; return [r.left + (x - vb.x) / k, r.top + (z - vb.y) / k]; }, [x, z]);

await page.goto(URL);
// 1) une chambre seule (appartement)
await tid('new-project').click(); await tid('np-name').fill('Chambre seule'); await tid('np-w').fill('446'); await tid('np-l').fill('350'); await tid('np-h').fill('250'); await tid('np-create').click();
await page.waitForSelector('[data-testid=viewport-canvas]');
await page.evaluate(() => window.__rds.store.getState().updateRoom('lit', (r) => { r.items.push({ id: 'bed', type: 'bed', name: 'Lit', w: 200, d: 200, h: 45, x: 120, y: 0, z: 150, rotY: 0, color: '#ddd' }); }));
await page.waitForTimeout(900); await tid('back').click(); await page.waitForSelector('[data-testid=new-project]');
// 2) une maison avec un séjour
await tid('new-project').click(); await tid('np-name').fill('Maison'); await page.getByRole('button', { name: 'Future maison', exact: true }).click();
await tid('np-w').fill('600'); await tid('np-l').fill('450'); await tid('np-create').click(); await page.waitForSelector('[data-testid=viewport-canvas]');
await page.evaluate(() => window.__rds.store.getState().updateRoom('nom', (r) => { r.name = 'Séjour'; }));
// ajouter une cuisine au RDC et une chambre à l'étage
await tid('room-switch').selectOption('+'); await tid('ar-name').fill('Cuisine'); await tid('ar-w').fill('300'); await tid('ar-l').fill('300'); await tid('ar-create').click();
let p = await P(); ok(p.rooms.length === 2 && p.rooms[1].name === 'Cuisine' && p.activeRoomId === p.rooms[1].id, 'Pièce « Cuisine » ajoutée et ouverte');
ok(p.rooms[1].pos.x >= 600, `Placée à côté du séjour (x = ${p.rooms[1].pos.x})`);
await tid('room-switch').selectOption('+'); await tid('ar-name').fill('Chambre parents'); await tid('ar-level').selectOption('1'); await tid('ar-create').click();
p = await P(); ok(p.rooms[2].level === 1, 'Pièce ajoutée à l’étage 1');
// placement aimanté de la cuisine contre le séjour
await tid('room-switch').selectOption((await P()).rooms[1].id);
await tid('center-plan').click(); await page.waitForTimeout(400);
ok(await page.locator('[data-testid^=plan-ghost-]').count() === 1, 'Plan : le séjour apparaît en grisé (même niveau), pas la chambre de l’étage');
await tid('plan-tool-place').click();
const drag = async (dx, dy) => { const [x, y] = await px(150, 150); await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx, y + dy, { steps: 6 }); await page.mouse.up(); };
await drag(260, 180); p = await P(); const far = p.rooms[1].pos; ok(far.x > 650 && far.z > 60, `Cuisine éloignée à la souris (${far.x}, ${far.z})`);
const k = await page.evaluate(() => { const s = document.querySelector('[data-testid=plan-svg]'); return s.viewBox.baseVal.width / s.getBoundingClientRect().width; });
await drag((610 - far.x + 4) / k, (0 - far.z + 5) / k); // relâchée à ~5 cm de la position accolée
p = await P(); const cu = p.rooms[1];
ok(cu.pos.x === 610 && cu.pos.z === 0, `Cuisine aimantée contre le séjour : mur commun de 10 cm, bords alignés (pos ${cu.pos.x}, ${cu.pos.z})`);
await page.screenshot({ path: `${OUT}/maison-01-placement.png` });
await tid('undo').click(); p = await P(); ok(p.rooms[1].pos.x === far.x && p.rooms[1].pos.z === far.z, 'Annuler le placement');
await tid('redo').click(); await tid('plan-tool-select').click();
// clic sur la pièce grisée = l'éditer
{ const [x, y] = await px(-60, 200); await page.mouse.click(x, y); }
p = await P(); ok(p.activeRoomId === p.rooms[0].id, 'Clic sur le séjour grisé : il devient la pièce éditée');
await page.waitForTimeout(900); await tid('back').click(); await page.waitForSelector('[data-testid=new-project]');
// 3) rattacher la chambre seule à la maison
await page.locator('[data-testid=project-card]', { hasText: 'Chambre seule' }).first().hover();
await page.locator('[data-testid=project-card]', { hasText: 'Chambre seule' }).first().getByTestId('attach').click();
 await tid('attach-go').click(); await page.waitForTimeout(500);
await page.reload(); await page.waitForSelector('[data-testid=new-project]');
await page.locator('[data-testid=project-card]', { hasText: 'Maison' }).first().click(); await page.waitForSelector('[data-testid=room-switch]');
p = await P(); const ch = p.rooms.find((r) => r.name === 'Chambre seule');
ok(p.rooms.length === 4 && ch && ch.items.some((i) => i.id === 'bed') && ch.width === 446, 'Chambre rattachée à la maison avec ses cotes et son lit (après rechargement)');
await tid('back').click(); await page.waitForSelector('[data-testid=new-project]');
ok(await page.locator('[data-testid=project-card]', { hasText: 'Chambre seule' }).count() >= 1, 'Le projet d’origine est conservé');
ok(!errors.length, 'Aucune erreur console/page' + (errors.length ? ' : ' + errors.join(' | ') : ''));
await browser.close();
console.log(fails ? `\n${fails} ÉCHEC(S)` : '\nTOUS LES TESTS PASSENT'); process.exit(fails ? 1 : 0);
