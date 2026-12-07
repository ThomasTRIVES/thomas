// E2E de l'éditeur de plan 2D. Usage : npm run build && (vite preview) && node tests/plan-e2e.mjs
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
const tid = (i) => page.getByTestId(i);
const R = () => page.evaluate(() => { const p = window.__rds.store.getState().project; return p.rooms.find((r) => r.id === p.activeRoomId); });
const px = (x, z) => page.evaluate(([x, z]) => { const s = document.querySelector('[data-testid=plan-svg]'), vb = s.viewBox.baseVal, r = s.getBoundingClientRect(), k = vb.width / r.width; return [r.left + (x - vb.x) / k, r.top + (z - vb.y) / k]; }, [x, z]);
const near = (a, b, e = 0.6) => Math.abs(a - b) <= e;

await page.goto(URL); await tid('new-project').click();
await tid('np-name').fill('Plan E2E'); await tid('np-w').fill('300'); await tid('np-l').fill('300'); await tid('np-h').fill('250'); await tid('np-create').click();
await page.waitForSelector('[data-testid=viewport-canvas]'); await tid('center-plan').click(); await page.waitForSelector('[data-testid=plan-svg]'); await page.waitForTimeout(300);
ok(await tid('plan-dim-N').isVisible(), 'Cotes automatiques affichées pour chaque mur');

// ── dessin d'une pièce en L avec des longueurs tapées au clavier
await tid('plan-tool-draw').click();
const pts = [[0, 0]]; { const [x, y] = await px(0, 0); await page.mouse.click(x, y); }
const go = async (dx, dz, len) => { const [lx, lz] = pts[pts.length - 1], [sx, sy] = await px(lx, lz); await page.mouse.move(sx + dx * 120, sy + dz * 120); await page.keyboard.type(String(len)); await page.keyboard.press('Enter'); pts.push([lx + dx * len, lz + dz * len]); };
await go(1, 0, 446); await go(0, 1, 200); await go(-1, 0, 197); await go(0, 1, 150); await go(-1, 0, 249);
await page.screenshot({ path: `${OUT}/plan-01-dessin.png` });
await tid('plan-close').click(); await page.waitForTimeout(300);
let r = await R();
ok(r.outline.length === 6, 'Contour en L fermé : 6 murs');
ok(JSON.stringify(r.outline.map((v) => [v.x, v.z])) === JSON.stringify([[0, 0], [446, 0], [446, 200], [249, 200], [249, 350], [0, 350]]), 'Longueurs tapées respectées au cm près : ' + JSON.stringify(r.outline.map((v) => [v.x, v.z])));
ok((await tid('plan-stats').innerText()).match(/12\.6[56]/), 'Surface calculée 12,66 m² (446×350 − 197×150 = 126 550 cm²)');

// ── modifier une cote exacte : mur A → 460
{ const [x, y] = await px(223, -5); await page.mouse.click(x, y); }
await page.waitForSelector('[data-testid=plan-props]'); await tid('plan-wall-len').fill('460'); await page.waitForTimeout(250);
r = await R(); ok(near(r.outline[1].x, 460) && near(r.outline[2].x, 460) && r.outline[3].x === 249, 'Longueur du mur A saisie (460) : la pièce s’étire, le reste ne bouge pas');
await tid('plan-wall-measured').click(); r = await R(); ok(r.measuredWalls[r.outline[0].id] === true, 'Cote du mur A marquée « mesurée »');

// ── glisser un mur (décalage parallèle) puis annuler
await page.evaluate(() => document.activeElement?.blur()); await page.keyboard.press('Escape'); // désélection (ferme le panneau)
ok(!(await tid('plan-props').isVisible().catch(() => false)), 'Échap ferme le panneau de sélection');
const before = JSON.stringify((await R()).outline);
{ const [x, y] = await px(460 + 5, 100); await page.mouse.move(x, y); await page.mouse.down(); const [x2, y2] = await px(480 + 5, 100); await page.mouse.move(x2, y2, { steps: 6 }); await page.mouse.up(); }
r = await R(); ok(near(r.outline[1].x, 480) && near(r.outline[2].x, 480), 'Mur B glissé de +20 cm (aimantation 1 cm)');
await tid('undo').click(); await page.waitForTimeout(100); ok(JSON.stringify((await R()).outline) === before, 'Annuler restaure exactement le contour');

// ── glisser un angle
{ const [x, y] = await px(249, 350); await page.mouse.move(x, y); await page.mouse.down(); const [x2, y2] = await px(269, 350); await page.mouse.move(x2, y2, { steps: 6 }); await page.mouse.up(); }
r = await R(); ok(r.outline.some((v) => near(v.x, 269) && near(v.z, 350)), 'Angle déplacé à la souris (249 → 269)');
await tid('undo').click();

// ── porte et fenêtre posées sur les murs
await tid('plan-tool-door').click(); { const [x, y] = await px(120, 350); await page.mouse.click(x, y); }
await tid('plan-op-w').fill('90'); await page.waitForTimeout(250);
await tid('plan-tool-window').click(); { const [x, y] = await px(220, 0); await page.mouse.click(x, y); }
r = await R(); const door = r.openings.find((o) => o.kind === 'door'), win = r.openings.find((o) => o.kind === 'window');
ok(door && door.w === 90 && door.wall === r.outline[4].id && !door.measured, 'Porte posée sur le mur E, largeur saisie 90, marquée « estimée »');
ok(win && win.wall === r.outline[0].id && near(win.u + win.w / 2, 220, 1), 'Fenêtre centrée sous le clic sur le mur A');
await page.screenshot({ path: `${OUT}/plan-02-L-ouvertures.png` });

// ── la 3D suit : nombre de murs construits
await tid('center-split').click(); await page.waitForTimeout(900);
const nWalls = await page.evaluate(() => Object.keys(window.__rds.viewApi.engine.built.walls).length);
ok(nWalls === 6, '3D synchronisée : 6 murs générés depuis le plan');
await page.screenshot({ path: `${OUT}/plan-03-plan-3d.png` });

// ── fond de plan (image) + étalonnage 2 points
const png = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 800; c.height = 600; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 800, 600); g.strokeStyle = '#000'; g.lineWidth = 6; g.strokeRect(100, 100, 500, 400); g.font = '30px sans-serif'; g.fillStyle = '#000'; g.fillText('500 px = 400 cm', 200, 90); return c.toDataURL('image/png').split(',')[1]; });
await tid('center-plan').click(); await page.waitForTimeout(300);
await tid('plan-underlay-input').setInputFiles({ name: 'croquis.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
await page.waitForSelector('[data-testid=plan-underlay]'); r = await R();
ok(r.underlay && r.underlay.widthPx === 800 && r.underlay.calibrated === false, 'Croquis importé en fond de plan, marqué « non étalonné »');
const ul = r.underlay, P = (ix, iy) => [ul.x + ix * ul.cmPerPx, ul.z + iy * ul.cmPerPx];
{ const [a, b] = P(100, 100), [c, d] = P(600, 100); const [x1, y1] = await px(a, b), [x2, y2] = await px(c, d); await page.mouse.click(x1, y1); await page.mouse.click(x2, y2); }
await tid('plan-cal-len').fill('400'); await tid('plan-cal-apply').click();
r = await R(); ok(r.underlay.calibrated && Math.abs(r.underlay.cmPerPx * 500 - 400) < 2, `Étalonnage : 500 px = ${(r.underlay.cmPerPx * 500).toFixed(1)} cm (attendu 400)`);
await page.screenshot({ path: `${OUT}/plan-04-fond-etalonne.png` });

// ── fond de plan PDF (rendu de la 1re page)
const pdf = `%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 400 300]/Contents 4 0 R>>endobj\n4 0 obj<</Length 44>>stream\n4 w 50 50 300 200 re S\nendstream endobj\ntrailer<</Root 1 0 R>>\n%%EOF`;
await tid('plan-underlay-input').setInputFiles({ name: 'plan.pdf', mimeType: 'application/pdf', buffer: Buffer.from(pdf) });
await page.waitForFunction(() => { const p = window.__rds.store.getState().project; return p.rooms[0].underlay?.name === 'plan.pdf'; }, null, { timeout: 15000 }).catch(() => {});
r = await R(); ok(r.underlay?.name === 'plan.pdf' && r.underlay.widthPx > 1000, 'PDF importé et rendu en image (' + r.underlay?.widthPx + ' px)');

// ── rechargement : tout est conservé
await page.waitForTimeout(1200); await page.reload(); await page.waitForSelector('[data-testid=new-project]');
await page.getByText('Plan E2E').first().click(); await page.waitForSelector('[data-testid=plan-svg]', { timeout: 8000 }).catch(() => {});
r = await R(); ok(r && r.outline.length === 6 && r.openings.length === 2 && !!r.underlay, 'Après rechargement : contour, ouvertures et fond de plan conservés');
// ── visite immersive dans la pièce en L
await tid('center-3d').click(); await page.waitForTimeout(400);
await tid('view-walk').click(); await page.waitForTimeout(600);
const W = () => page.evaluate(() => window.__rds.viewApi.engine.walkState());
const inside = (q) => page.evaluate(([x, z]) => window.__rds.viewApi.engine.canStand(x, z), [q.x, q.z]);
let w0 = await W(); ok(w0 && await inside(w0), `Visite : départ à hauteur des yeux devant la porte (${w0.x.toFixed(0)}, ${w0.z.toFixed(0)})`);
await page.keyboard.down('z'); await page.waitForTimeout(900); await page.keyboard.up('z');
let w1 = await W(); ok(Math.hypot(w1.x - w0.x, w1.z - w0.z) > 50, 'Touche Z : on avance (' + Math.hypot(w1.x - w0.x, w1.z - w0.z).toFixed(0) + ' cm)');
await page.keyboard.down('z'); await page.waitForTimeout(6000); await page.keyboard.up('z');
let w2 = await W(); const dw = await page.evaluate(([x, z]) => { const p = window.__rds.store.getState().project, r = p.rooms.find((q) => q.id === p.activeRoomId); return Math.min(...r.outline.map((a, i) => { const b = r.outline[(i + 1) % r.outline.length], dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / l2)); return Math.hypot(x - a.x - t * dx, z - a.z - t * dz); })); }, [w2.x, w2.z]);
ok(dw >= 21.9, `Collision : on s'arrête à ${dw.toFixed(0)} cm du mur (marge 22 cm)`);
await tid('walk-tour').click(); await page.waitForTimeout(2500); let w3 = await W();
ok(w3.touring && await inside(w3), 'Visite automatique en cours, toujours à l’intérieur de la pièce');
await tid('light-nuit').click(); await page.waitForTimeout(300); await page.screenshot({ path: `${OUT}/plan-05-visite-nuit.png` });
ok(await page.evaluate(() => window.__rds.viewApi.engine.lighting) === 'nuit', 'Ambiance nuit appliquée');
await tid('walk-exit').click(); await page.waitForTimeout(300); ok((await W()) === null, 'Quitter la visite revient à la vue 3D');
ok(!errors.length, 'Aucune erreur console/page' + (errors.length ? ' : ' + errors.join(' | ') : ''));
await browser.close();
console.log(fails ? `\n${fails} ÉCHEC(S)` : '\nTOUS LES TESTS PASSENT'); process.exit(fails ? 1 : 0);
