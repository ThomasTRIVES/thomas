// E2E module « Outils de mesure » : onglet, convertisseur, calculateur, relevé rapide, portes et fenêtres, carnet (filtres, édition, CSV),
// envoi vers un projet (pièce du modèle existant ouverte dans le plan 2D), plan de mesure 2D (pièce en L, mur calculé) vers un projet existant,
// niveau / inclinomètre / rapporteur avec capteurs SIMULÉS par événements devicemotion, capteurs absents (aucune valeur inventée),
// photo calibrée (rectangle A4 → distance), réalité augmentée indisponible expliquée, mobile, persistance.
import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const URL = process.env.URL || 'http://127.0.0.1:4173/';
const OUT = process.env.OUT || 'docs/screens'; fs.mkdirSync(OUT, { recursive: true });
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
// capteur simulé : la page lit window.__g (m/s², convention Android) toutes les 50 ms
const SENSOR = () => { if (typeof DeviceMotionEvent === 'undefined') return; window.__g = { x: 0, y: 0, z: 9.81 }; setInterval(() => { if (window.__g) window.dispatchEvent(new DeviceMotionEvent('devicemotion', { accelerationIncludingGravity: window.__g, interval: 50 })); if (window.__alpha != null) window.dispatchEvent(new DeviceOrientationEvent('deviceorientation', { alpha: window.__alpha, beta: 0, gamma: 0 })); }, 50); };
const ctx = await browser.newContext({ viewport: { width: 1440, height: 920 }, acceptDownloads: true });
await ctx.addInitScript(SENSOR);
const page = await ctx.newPage(); const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|ERR_|net::/.test(m.text())) errors.push(m.text()); });
page.on('dialog', (d) => d.accept());
const tid = (i) => page.getByTestId(i);
const M = () => page.evaluate(() => { const s = window.__rds.measures.getState(); return { ms: s.measures, plans: s.plans }; });
const tool = async (id) => { if (await tid('tool-back').count()) await tid('tool-back').click(); await tid('mt-' + id).click(); await page.waitForSelector(`[data-testid=tool-${id}]`); };
const num = (s) => parseFloat(String(s).replace(/\s| /g, '').replace(',', '.'));
const g = (x, y, z) => page.evaluate((v) => { window.__g = v; }, { x, y, z });
const G = 9.81, rad = (d) => (d * Math.PI) / 180;

await page.goto(URL);
// projet existant : on vérifiera que l'ajout d'une pièce ne le modifie pas
await tid('new-project').first().click(); await tid('np-name').fill('Appart existant'); await tid('np-w').fill('380'); await tid('np-l').fill('300'); await tid('np-create').click();
await page.waitForSelector('[data-testid=back]'); await page.waitForTimeout(700); await tid('back').click(); await page.waitForSelector('[data-testid=new-project]');

// 1) onglet et cartes
await tid('nav-measure').click(); await page.waitForSelector('[data-testid=mtools]');
const cards = await page.$$eval('[data-testid=mtools] .mtool b', (b) => b.map((x) => x.textContent));
ok(cards.length === 9 && ['Mètre virtuel', 'Niveau à bulle', 'Inclinomètre', 'Rapporteur d’angle', 'Surfaces et volumes', 'Portes et fenêtres', 'Plan de mesure 2D', 'Carnet de mesures', 'Convertisseur'].every((n) => cards.includes(n)), 'Onglet « Outils de mesure » : 9 cartes (' + cards.length + ')');
await page.screenshot({ path: `${OUT}/mesure-1-outils.png` });

// 2) convertisseur
await tool('convert'); await tid('conv-v').fill('1');
ok(num(await tid('conv-cm').textContent()) === 100 && /3,28/.test(await tid('conv-ft').textContent()) && /39,37/.test(await tid('conv-in').textContent()), 'Convertisseur : 1 m = 100 cm = 3,28 ft = 39,37 in');
await tid('conv-angle').click(); await tid('conv-v').fill('45'); ok(num(await tid('conv-pct').textContent()) === 100, 'Convertisseur : 45° = 100 % de pente');
await tid('conv-area').click(); await tid('conv-v').fill('14,7'); ok(num(await tid('conv-cm2').textContent()) === 147000, 'Convertisseur : 14,7 m² = 147 000 cm²');

// 3) calculateur : chambre de l'exemple
await tool('calc'); await tid('rc-l').fill('420'); await tid('rc-w').fill('350'); await tid('rc-h').fill('250');
await tid('rc-addop').click(); await tid('rc-op-w0').fill('120'); await tid('rc-op-h0').fill('135'); await tid('rc-addop').click(); await tid('rc-op-w1').fill('83'); await tid('rc-op-h1').fill('204');
ok((await tid('rc-floor').textContent()) === '14,7 m²' && (await tid('rc-vol').textContent()) === '36,75 m³', 'Calcul : sol 14,7 m², volume 36,75 m³');
ok((await tid('rc-walls').textContent()) === '35,19 m²', 'Calcul : murs nets 38,5 − 3,31 = 35,19 m² (' + (await tid('rc-walls').textContent()) + ')');
ok((await tid('rc-paint').textContent()) === '7 L' && /rouleaux/.test(await tid('rc-rolls').textContent()) && (await tid('rc-flooring').textContent()) === '16,17 m²', 'Quantités : 7 L de peinture (2 couches, 10 m²/L), rouleaux, sol + 10 % = 16,17 m²');
await tid('rc-save-floor').click(); await tid('site-building').fill('Appartement Lyon'); await tid('site-floor').fill('2e'); await tid('site-room').fill('Chambre'); await tid('save-ok').click();
let st = await M(); ok(st.ms.length === 1 && st.ms[0].kind === 'surface' && st.ms[0].precision === 'calcule' && st.ms[0].site.room === 'Chambre', 'Surface enregistrée dans le carnet (méthode calcul, pièce Chambre)');
await tid('shape').waitFor().catch(() => {}); await tid('calc-tab-formes').click(); await tid('shape-tri').click(); await page.getByRole('button', { name: '3 côtés' }).click();
await tid('sh-a').fill('300'); await tid('sh-b').fill('400'); await tid('sh-c').fill('500'); ok((await tid('sh-area').textContent()) === '6 m²', 'Formes : triangle 3-4-5 m = 6 m²');
await tid('shape-cercle').click(); await tid('sh-a').fill('2'); ok(await tid('sh-a-x100').isVisible(), 'Garde-fou d’unité : « 2 cm ? C’était des mètres » proposé');
await tid('sh-a-x100').click(); ok((await tid('sh-area').textContent()) === '3,14 m²', 'Conversion m → cm puis cercle Ø 2 m = 3,14 m²');

// 4) relevé rapide + portes et fenêtres
await tool('notebook'); await tid('nb-quick').click();
ok((await tid('site-room').inputValue()) === 'Chambre' && (await tid('site-building').inputValue()) === 'Appartement Lyon', 'Relevé rapide : dernier emplacement repris (sauvegarde rapide)');
await tid('qr-longueur').fill('420'); await tid('qr-largeur').fill('350'); await tid('qr-hauteur').fill('250'); await tid('qr-save').click(); await page.waitForSelector('[data-testid=qr-done]');
st = await M(); ok(['longueur', 'largeur', 'hauteur'].every((k) => st.ms.some((m) => m.kind === k && m.precision === 'mesure' && m.method === 'metre')), 'Relevé rapide : longueur, largeur, hauteur enregistrées « mesurées » (mètre)');
await tid('qr-openings').click(); await page.waitForSelector('[data-testid=tool-openings]');
ok(await tid('op-sketch').isVisible(), 'Portes et fenêtres : croquis de la pièce d’après longueur × largeur');
await tid('op-type').selectOption('fenetre'); await tid('op-w').fill('120'); await tid('op-h').fill('135'); await tid('op-sill').fill('95'); await tid('op-offset').fill('115'); await tid('op-wall').selectOption('0'); await tid('op-save').click();
await page.waitForSelector('[data-testid=op-msg]');
await tid('op-type').selectOption('porte'); await tid('op-w').fill('83'); await tid('op-h').fill('204'); await tid('op-offset').fill('20'); await tid('op-wall').selectOption('2'); await tid('op-depth').fill('20'); await tid('op-save').click();
await page.waitForFunction(() => window.__rds.measures.getState().measures.filter((m) => m.kind === 'ouverture').length === 2);
st = await M(); const win = st.ms.find((m) => m.opening?.type === 'fenetre'), door = st.ms.find((m) => m.opening?.type === 'porte');
ok(win?.opening.sill === 95 && win.opening.offset === 115 && win.opening.wall === 0 && door?.opening.wall === 2 && door.opening.depth === 20 && door.opening.sill === 0, 'Fiches : fenêtre 120×135 appui 95 mur A ; porte 83×204 mur C, tableau 20 cm');
ok((await page.locator('[data-testid=op-list] .mrow').count()) === 2, 'Liste des ouvertures de la pièce : 2');
await page.screenshot({ path: `${OUT}/mesure-2-ouvertures.png` });

// 5) carnet : groupes, filtres, édition, CSV
await tool('notebook');
ok((await tid('nb-group').count()) === 1 && (await tid('nb-row').count()) === 6, 'Carnet : 1 pièce, 6 mesures');
await tid('nb-f-kind').selectOption('ouverture'); ok((await tid('nb-row').count()) === 2, 'Filtre par type : 2 ouvertures'); await tid('nb-f-kind').selectOption('');
const longRow = page.locator('[data-testid=nb-row]', { hasText: 'Longueur' }); await longRow.getByTestId('nb-edit').click();
await tid('save-note').fill('mesuré au ras du plinthe'); await tid('save-ok').click();
st = await M(); ok(st.ms.find((m) => m.kind === 'longueur').note === 'mesuré au ras du plinthe', 'Édition d’une mesure (commentaire)');
const [dl] = await Promise.all([page.waitForEvent('download'), tid('nb-csv').click()]); const csv = fs.readFileSync(await dl.path(), 'utf8');
ok(csv.charCodeAt(0) === 0xfeff && /;420;cm;/.test(csv) && /Mètre ruban;Mesuré/.test(csv), 'Export CSV (BOM, « ; », valeurs, méthode, précision)');
await page.screenshot({ path: `${OUT}/mesure-3-carnet.png` });

// 6) envoyer vers mon projet → nouveau projet, ouvert dans le plan 2D
await tid('nb-send').click(); await page.waitForSelector('[data-testid=send]');
ok(await tid('send-sketch').isVisible() && !(await tid('send-err').count()), 'Envoi : aperçu de la pièce, aucune erreur');
ok(/rectangulaire/.test(await page.locator('[data-testid=send-warn]').allTextContents().then((a) => a.join(' '))), 'Envoi : hypothèse « rectangulaire » signalée honnêtement');
await page.screenshot({ path: `${OUT}/mesure-4-envoi.png` });
await tid('send-go').click(); await page.waitForSelector('[data-testid=back]'); await page.waitForTimeout(500);
const pr = await page.evaluate(() => { const p = window.__rds.store.getState().project; const r = p.rooms.find((x) => x.id === p.activeRoomId); return { name: p.name, w: r.width, l: r.length, h: r.height, measured: r.measured, ops: r.openings.map((o) => ({ k: o.kind, wall: o.wall, u: o.u, v: o.v, w: o.w, h: o.h, m: o.measured })) }; });
ok(pr.w === 350 && pr.l === 420 && pr.h === 250 && pr.measured.width && pr.measured.height, `Projet créé : pièce 350 × 420 × 250 cm, cotes « mesurées » (${JSON.stringify(pr.measured)})`);
ok(pr.ops.length === 2 && pr.ops.some((o) => o.k === 'window' && o.wall === 'N' && o.u === 115 && o.v === 95 && o.m) && pr.ops.some((o) => o.k === 'door' && o.wall === 'S' && o.u === 20), 'Porte et fenêtre posées aux bons murs et positions');
ok(await tid('center-plan').evaluate((b) => b.classList.contains('on')), 'Le projet s’ouvre directement dans le plan 2D');
await page.waitForTimeout(400); await page.screenshot({ path: `${OUT}/mesure-5-projet.png` });
await tid('back').click(); await page.waitForSelector('[data-testid=new-project]');
await tid('nav-measure').click(); await tool('notebook');
st = await M(); const pid = st.ms[0].site.projectId; ok(pid && st.ms.every((m) => m.site.projectId === pid), 'Mesures rattachées au projet créé');

// 7) plan de mesure 2D : pièce en L, un mur calculé, vers le projet existant
await tool('plan'); await tid('plan-new').click(); await tid('plan-name').fill('Séjour en L'); await tid('site-room').fill('Séjour'); await tid('site-project').selectOption({ label: 'Appart existant' });
await page.getByRole('button', { name: 'En L' }).click();
for (const [i, v] of [[0, '600'], [1, '300'], [2, '250'], [3, '200'], [4, '350']]) await tid('wall-len-' + i).fill(v);
await tid('plan-h').fill('255');
ok(/Mur F calculé : 500 cm|Mur F calculé : 5,00 m/.test(await tid('plan-computed').textContent()), 'Plan 2D : longueur manquante calculée par fermeture (' + (await tid('plan-computed').textContent()) + ')');
await tid('wall-len-5').fill('503'); ok(/réparti/.test(await tid('plan-adjusted').textContent()), 'Plan 2D : écart de 3 cm détecté et réparti (signalé)');
await tid('wall-len-5').fill('560'); ok(/ne se referme pas/.test(await tid('plan-err').textContent()), 'Plan 2D : écart de 60 cm refusé, rien n’est inventé');
await tid('wall-len-5').fill('500'); ok(await tid('plan-closed').isVisible(), 'Plan 2D : le plan se referme');
await page.screenshot({ path: `${OUT}/mesure-6-plan.png` });
await tid('plan-send').click(); await page.waitForSelector('[data-testid=send]');
ok((await tid('send-target-existing').getAttribute('class'))?.includes('on'), 'Envoi : projet existant présélectionné');
await tid('send-go').click(); await page.waitForSelector('[data-testid=back]'); await page.waitForTimeout(400);
const ex = await page.evaluate(() => { const p = window.__rds.store.getState().project; return { name: p.name, rooms: p.rooms.map((r) => ({ n: r.name, v: r.outline.length, w: r.width, l: r.length, h: r.height, pos: r.pos })), active: p.rooms.find((r) => r.id === p.activeRoomId).name }; });
ok(ex.name === 'Appart existant' && ex.rooms.length === 2 && ex.rooms[0].w === 380 && ex.rooms[0].l === 300, 'Projet existant : pièce d’origine intacte (380 × 300)');
const sej = ex.rooms[1]; ok(sej.n === 'Séjour' && sej.v === 6 && sej.w === 600 && sej.l === 500 && sej.h === 255 && sej.pos.x > 380 && ex.active === 'Séjour', `Séjour en L ajouté à côté (6 murs, 600 × 500, h 255) et ouvert (${JSON.stringify(sej)})`);
await tid('back').click(); await page.waitForSelector('[data-testid=new-project]'); await tid('nav-measure').click();

// 8) niveau à bulle (capteurs simulés)
await tool('level'); await tid('sensor-start').click(); await page.waitForSelector('[data-testid=level]');
await g(0, 0, G); await page.waitForTimeout(600); ok((await tid('level-value').textContent()) === 'De niveau', 'Niveau : à plat → « De niveau »');
await g(G * Math.sin(rad(2)), 0, G * Math.cos(rad(2))); await page.waitForTimeout(1200);
ok(Math.abs(num(await tid('level-value').textContent()) - 2) < 0.15, 'Niveau : inclinaison de 2° lue (' + (await tid('level-value').textContent()) + ')');
const tr = await tid('bubble').evaluate((b) => getComputedStyle(b).transform); ok(tr !== 'none', 'Niveau : la bulle se déplace');
await tid('level-zero').click(); await page.waitForTimeout(900); ok((await tid('level-value').textContent()) === 'De niveau', 'Niveau : « Zéro ici » (calibration)');
await tid('level-hold').click(); await tid('level-save').click(); await tid('save-ok').click(); await page.waitForTimeout(200);
st = await M(); ok(st.ms.some((m) => m.kind === 'niveau' && m.precision === 'capteur' && m.tolerance === 0.2), 'Niveau enregistré (« Capteur », ±0,2° calibré)');
await page.evaluate(() => localStorage.removeItem('rds.calib.level'));

// 9) inclinomètre : grande tranche à 30°
await tool('incline'); await tid('sensor-start').click(); await page.waitForSelector('[data-testid=incline]');
await g(G * Math.cos(rad(30)), G * Math.sin(rad(30)), 0); await page.waitForTimeout(1200);
ok(Math.abs(num(await tid('incline-value').textContent()) - 30) < 0.2, 'Inclinomètre : pente de plafond 30° (' + (await tid('incline-value').textContent()) + ')');
await g(-G * Math.cos(rad(30)) / G, -G * Math.sin(rad(30)) / G, 0); await page.waitForTimeout(1200);
ok(Math.abs(num(await tid('incline-value').textContent()) - 30) < 0.2, 'Inclinomètre : même valeur avec la convention iOS (signes inversés, unité g)');
await g(G * Math.cos(rad(30)) * 0.7, G * Math.sin(rad(30)) * 0.7, G * 0.7); await page.waitForTimeout(400); ok(await tid('incline-tilt').isVisible(), 'Inclinomètre : avertit si l’écran n’est pas vertical');
await tid('incl-use-mur').click(); await g(G * Math.cos(rad(88.5)), G * Math.sin(rad(88.5)), 0); await page.waitForTimeout(1400);
ok(Math.abs(num(await tid('incline-value').textContent()) - 1.5) < 0.2, 'Aplomb d’un mur : 1,5° d’écart à la verticale');
await tid('incline-save').click(); await tid('save-ok').click();

// 10) rapporteur : deux surfaces
await tool('protractor'); await tid('sensor-start').click(); await page.waitForSelector('[data-testid=prot]');
await g(G, 0, 0); await page.waitForTimeout(300); await tid('prot-read').click();
await g(G * Math.cos(rad(35)), G * Math.sin(rad(35)), 0); await page.waitForTimeout(300); await tid('prot-read').click();
ok(Math.abs(num(await tid('prot-value').textContent()) - 145) < 0.3, 'Rapporteur : angle entre deux surfaces 145° (supplément 35°)');
await tid('prot-mode-murs').click(); await tid('sensor-start').click(); await page.evaluate(() => { window.__alpha = 10; }); await page.waitForTimeout(400); await tid('prot-read').click();
await page.evaluate(() => { window.__alpha = 100; }); await page.waitForTimeout(300); await tid('prot-read').click();
ok(Math.abs(num(await tid('prot-value').textContent()) - 90) < 0.3 && (await page.locator('[data-testid=prot] .badge.est').count()) === 1, 'Rapporteur : angle entre deux murs 90°, marqué « Estimé »');

// 11) mètre virtuel : RA indisponible expliquée, photo calibrée A4
await tool('camera'); await page.waitForFunction(() => !document.querySelector('[data-testid=cam-ar]')?.textContent.includes('Vérification'));
ok(await tid('cam-ar').isDisabled() && /WebXR|réalité augmentée/.test(await tid('unsupported').textContent()), 'RA : désactivée sur ce navigateur, avec l’explication (pas de simulation)');
await tid('cam-photo').click();
const png = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 1200; c.height = 900; const x = c.getContext('2d'); x.fillStyle = '#ddd'; x.fillRect(0, 0, 1200, 900);
  x.fillStyle = '#fff'; x.fillRect(100, 100, 210, 297); x.strokeStyle = '#000'; x.strokeRect(100, 100, 210, 297); x.fillStyle = '#333'; x.fillRect(400, 95, 700, 10); return c.toDataURL('image/png').split(',')[1]; });
await tid('cam-file').setInputFiles({ name: 'mur.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
await page.waitForSelector('[data-testid=pcanvas]'); await page.waitForTimeout(300);
const tap = async (x, y) => { const q = await tid('pcanvas').evaluate((svg, [x, y]) => { const p = new DOMPoint(x, y).matrixTransform(svg.getScreenCTM()); return [p.x, p.y]; }, [x, y]); await page.mouse.click(q[0], q[1]); await page.waitForTimeout(80); };
await tap(100, 100); await tap(310, 397); await tap(310, 100); await tap(100, 397); // coins dans le désordre
await tid('cal-ok').click(); await page.waitForSelector('[data-testid=photo-segs]');
await tap(400, 100); await tap(1100, 100);
const segTxt = await page.locator('[data-testid=photo-segs] .mrow b').first().textContent();
ok(Math.abs(num(segTxt) - 70) < 1.5, 'Photo calibrée A4 : 700 px à 10 px/cm → ' + segTxt + ' (attendu 70 cm)');
const tolTxt = await page.locator('[data-testid=photo-segs] [data-testid=prec]').first().textContent(); ok(/^Photo calibrée ±/.test(tolTxt), 'Photo calibrée : tolérance affichée (' + tolTxt + ')');
await page.screenshot({ path: `${OUT}/mesure-7-photo.png` });
await tid('photo-save-0').click(); await tid('save-ok').click(); await page.waitForTimeout(300);
st = await M(); const ph = st.ms.find((m) => m.method === 'photo-rect'); ok(ph && ph.photoId && ph.precision === 'calibre', 'Mesure photo enregistrée avec sa photo (« Photo calibrée »)');

// 12) persistance
await page.reload(); await tid('nav-measure').click(); await page.waitForFunction(() => window.__rds.measures.getState().loaded);
st = await M(); ok(st.ms.length === 9 && st.plans.length === 1, `Carnet et plans conservés après rechargement (${st.ms.length} mesures, ${st.plans.length} plan)`);
ok(!errors.length, 'Aucune erreur console' + (errors.length ? ' : ' + errors.slice(0, 3).join(' | ') : ''));

// 13) appareil sans capteur : aucune valeur inventée
const c2 = await browser.newContext({ viewport: { width: 1200, height: 800 } }); const p2 = await c2.newPage(); await p2.goto(URL);
await p2.getByTestId('nav-measure').click(); await p2.getByTestId('mt-level').click(); await p2.getByTestId('sensor-start').click();
await p2.waitForSelector('[data-testid=unsupported]', { timeout: 4000 }).catch(() => {});
ok((await p2.getByTestId('unsupported').count()) === 1 && !(await p2.getByTestId('level-value').count()), 'Sans capteur : explication, aucune valeur affichée');
await c2.close();

// 14) iPhone : cartes lisibles, pas de débordement, niveau
const c3 = await browser.newContext({ ...devices['iPhone 13'] }); await c3.addInitScript(SENSOR); const p3 = await c3.newPage(); await p3.goto(URL);
await p3.getByTestId('nav-measure').click(); await p3.waitForSelector('[data-testid=mtools]');
const ov = await p3.evaluate(() => document.documentElement.scrollWidth - window.innerWidth); ok(ov <= 1, 'Mobile : pas de débordement horizontal');
await p3.screenshot({ path: `${OUT}/mesure-8-mobile.png` });
await p3.getByTestId('mt-level').click(); await p3.getByTestId('sensor-start').click(); await p3.waitForSelector('[data-testid=level]');
await p3.evaluate(() => { window.__g = { x: 0.03, y: -0.02, z: -1 }; }); await p3.waitForTimeout(1200); // convention iOS
const lv = await p3.getByTestId('level-value').textContent(); ok(Math.abs(num(lv) - 2.07) < 0.2, 'Mobile (convention iOS) : niveau ' + lv);
const bh = await p3.getByTestId('level-save').boundingBox(); ok(bh && bh.height >= 44, 'Mobile : gros boutons (≥ 44 px)');
await p3.screenshot({ path: `${OUT}/mesure-9-niveau-mobile.png` });
await c3.close();

await browser.close();
console.log(fails ? `\n${fails} ÉCHEC(S)` : '\nMESURE OK'); process.exit(fails ? 1 : 0);
