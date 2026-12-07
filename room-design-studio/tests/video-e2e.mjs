// E2E vidéo « Du croquis à la réalité » : aperçu sur le vrai modèle, rendu MP4 9:16 de 15 s, non bloquant.
import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const URL = process.env.URL || 'http://127.0.0.1:4173/';
const OUT = process.env.OUT || 'docs/screens'; fs.mkdirSync(OUT, { recursive: true });
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: { width: 1440, height: 950 }, acceptDownloads: true })).newPage(); const errors = [];
page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const tid = (i) => page.getByTestId(i);
await page.goto(URL); await tid('new-project').click();
await tid('np-name').fill('Chambre vidéo'); await tid('np-w').fill('446'); await tid('np-l').fill('350'); await tid('np-h').fill('250'); await tid('np-create').click();
await page.waitForSelector('[data-testid=viewport-canvas]');
await page.evaluate(() => window.__rds.store.getState().updateRoom('t', (r) => {
  r.openings.push({ id: 'd', kind: 'door', wall: 'S', u: 300, v: 0, w: 83, h: 204, measured: false }, { id: 'w', kind: 'window', wall: 'N', u: 160, v: 90, w: 120, h: 130, measured: false });
  r.items.push({ id: 'bed', type: 'bed', name: 'Lit', w: 200, d: 200, h: 45, x: 120, y: 0, z: 150, rotY: 0, color: '#ddd' });
  for (let i = 0; i < 4; i++) r.items.push({ id: 'j' + i, type: 'jersey-frame', name: 'Maillot', w: 50, d: 3, h: 70, x: 0, y: 0, z: 0, rotY: 0, color: '#1c1c1e', moulding: 1.5, mount: { wall: 'E', u: 60 + i * 78, v: 150 }, jersey: { kind: 'joueur', index: i + 1 } });
}));
await tid('video-open').click(); await page.waitForSelector('[data-testid=video-preview]');
await tid('vp-play').click(); // pause
const px = async (t) => { await tid('vp-scrub').fill(String(t)); await page.waitForTimeout(400); return page.evaluate(() => { const c = document.querySelector('[data-testid=video-preview]'), g = document.createElement('canvas'); g.width = 64; g.height = 36; const x = g.getContext('2d'); x.drawImage(c, 0, 0, 64, 36); const d = x.getImageData(0, 0, 64, 36).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2]; return s; }); };
const a = await px(2), b = await px(2), c = await px(20);
ok(a === b, 'Aperçu déterministe : même instant = même image');
ok(a !== c, 'Aperçu animé : le croquis (2 s) et la visite (20 s) diffèrent');
await page.getByText('9:16 (story)', { exact: true }).click(); await page.getByText('15 s', { exact: true }).click(); await page.waitForTimeout(500);
await tid('video-generate').click();
await page.waitForSelector('[data-testid=video-progress]'); ok(true, 'Rendu lancé avec barre de progression');
// non bloquant : on ferme le panneau et on modifie la pièce pendant le rendu
await page.keyboard.press('Escape'); await page.waitForSelector('[data-testid=video-chip]');
await page.evaluate(() => window.__rds.store.getState().updateRoom('pendant le rendu', (r) => { r.name = 'Renommée pendant le rendu'; }));
const nm = await page.evaluate(() => window.__rds.store.getState().project.rooms[0].name);
ok(nm === 'Renommée pendant le rendu', 'L’éditeur reste utilisable pendant le rendu (pastille de progression affichée)');
await page.waitForFunction(() => document.querySelector('[data-testid=video-chip]')?.textContent?.includes('prête'), null, { timeout: 600000 });
await tid('video-chip').click(); await page.waitForSelector('[data-testid=video-player]');
const meta = await page.evaluate(async () => { const v = document.querySelector('[data-testid=video-player]'); if (v.readyState < 1) await new Promise((r) => v.addEventListener('loadedmetadata', r, { once: true })); return { w: v.videoWidth, h: v.videoHeight, d: v.duration }; });
ok(meta.w === 720 && meta.h === 1280 && Math.abs(meta.d - 15) < 0.2, `MP4 9:16 lisible : ${meta.w}×${meta.h}, ${meta.d.toFixed(2)} s`);
const [dl] = await Promise.all([page.waitForEvent('download'), tid('video-download').click()]); const f = `${OUT}/video-test.mp4`; await dl.saveAs(f);
const head = fs.readFileSync(f).subarray(4, 8).toString(); ok(head === 'ftyp' && fs.statSync(f).size > 200000, `Téléchargement MP4 (${(fs.statSync(f).size / 1e6).toFixed(1)} Mo, en-tête ${head})`);
await page.screenshot({ path: `${OUT}/video-01-resultat.png` });
ok(!errors.length, 'Aucune erreur console/page' + (errors.length ? ' : ' + errors.join(' | ') : ''));
await browser.close();
console.log(fails ? `\n${fails} ÉCHEC(S)` : '\nTOUS LES TESTS PASSENT'); process.exit(fails ? 1 : 0);
