// E2E « Créer mon espace » : les 4 points de départ.
import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const URL = process.env.URL || 'http://127.0.0.1:4173/';
const OUT = process.env.OUT || 'docs/screens'; fs.mkdirSync(OUT, { recursive: true });
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage(); const errors = [];
page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const tid = (i) => page.getByTestId(i);
const R = () => page.evaluate(() => { const p = window.__rds.store.getState().project; return p.rooms[0]; });
await page.goto(URL);
ok(await tid('logo').isVisible(), 'Logo affiché dans la barre latérale');
await tid('new-project').click(); await page.waitForSelector('[data-testid=start-modes]');
await page.screenshot({ path: `${OUT}/creer-01-modes.png` });
// A — dessiner
await tid('mode-draw').click(); await tid('np-name').fill('Dessin'); await tid('np-create').click();
await page.waitForSelector('[data-testid=plan-draw-hint]');
ok(await tid('plan-tool-draw').evaluate((e) => e.classList.contains('on')), 'Mode A : le plan 2D s’ouvre avec l’outil Dessiner actif');
await tid('back').click(); await page.waitForSelector('[data-testid=new-project]');
// B — import d'un croquis
const png = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 600; c.height = 400; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 600, 400); g.lineWidth = 5; g.strokeRect(60, 60, 480, 280); return c.toDataURL('image/png').split(',')[1]; });
await tid('new-project').click(); await tid('mode-import').click(); await tid('np-name').fill('Croquis');
await tid('np-create').click(); ok(await tid('np-err').isVisible(), 'Mode B sans fichier : message clair, rien n’est créé');
await tid('np-file').setInputFiles({ name: 'croquis.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
await tid('np-create').click(); await page.waitForSelector('[data-testid=plan-underlay]');
let r = await R(); ok(r.underlay && !r.underlay.calibrated && r.underlay.widthPx === 600, 'Mode B : croquis en fond de plan, non étalonné');
ok(await tid('plan-tool-calibrate').evaluate((e) => e.classList.contains('on')), 'Mode B : outil Étalonner activé d’emblée');
ok(!r.measured.width && !r.measured.length, 'Mode B : aucune cote présentée comme mesurée');
await tid('back').click(); await page.waitForSelector('[data-testid=new-project]');
// C — photos
await tid('new-project').click(); await tid('mode-photos').click(); await tid('np-name').fill('Photos'); await tid('np-create').click();
await page.waitForSelector('[data-testid=tab-photos]'); ok(await tid('tab-photos').evaluate((e) => e.classList.contains('on')), 'Mode C : l’onglet Photos s’ouvre');
ok(!errors.length, 'Aucune erreur console/page' + (errors.length ? ' : ' + errors.join(' | ') : ''));
await browser.close();
console.log(fails ? `\n${fails} ÉCHEC(S)` : '\nTOUS LES TESTS PASSENT'); process.exit(fails ? 1 : 0);
