// E2E module Inspirations : import d'images, lien Pinterest (oEmbed officiel), partage vers l'app, tableaux,
// recherche / filtres, favoris, réorganisation, éléments repérés ↔ bibliothèque, ajout à un projet,
// « Reproduire cette ambiance » (copie 3D aux vraies cotes), moodboard + export PNG / PDF, honnêteté (IA / API non configurées).
import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const URL = process.env.URL || 'http://127.0.0.1:4173/';
const OUT = process.env.OUT || 'docs/screens'; fs.mkdirSync(OUT, { recursive: true });
const TMP = process.env.TMPDIR || '/tmp';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const NET = process.env.NO_NET ? false : true; // lien Pinterest réel (réseau)
const args = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 920 }, acceptDownloads: true });
const page = await ctx.newPage(); const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|ERR_|net::/.test(m.text())) errors.push(m.text()); });
let promptAnswer = 'Idées couleurs';
page.on('dialog', (d) => d.accept(d.type() === 'prompt' ? promptAnswer : undefined));
const tid = (i) => page.getByTestId(i);
const S = () => page.evaluate(() => { const s = window.__rds.inspo.getState(); return { inspos: s.inspos, boards: s.boards, moods: s.moods }; });

await page.goto(URL);
// 0) projet existant (pièce 400 × 350 × 250 cm) + ancienne inspiration v0.1 à migrer
await tid('new-project').first().click(); await tid('np-name').fill('Chambre test'); await tid('np-w').fill('400'); await tid('np-l').fill('350'); await tid('np-h').fill('250'); await tid('np-create').click();
await page.waitForSelector('[data-testid=back]'); await page.waitForTimeout(800); await tid('back').click(); await page.waitForSelector('[data-testid=new-project]');
await page.evaluate(async () => {
  const c = document.createElement('canvas'); c.width = 60; c.height = 80; const x = c.getContext('2d'); x.fillStyle = '#2f5fa3'; x.fillRect(0, 0, 60, 80);
  const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
  await new Promise((res, rej) => { const o = indexedDB.open('keyval-store'); o.onupgradeneeded = () => o.result.createObjectStore('keyval'); o.onsuccess = () => { const t = o.result.transaction('keyval', 'readwrite'); const s = t.objectStore('keyval'); s.put({ id: 'old1', name: 'capture.png', category: 'Maillots / galerie', note: '', addedAt: 1 }, 'inspo:meta:old1'); s.put(blob, 'inspo:img:old1'); t.oncomplete = res; t.onerror = rej; }; });
});
await tid('nav-inspo').click(); await page.waitForFunction(() => window.__rds.inspo.getState().loaded);
let st = await S();
ok(st.boards.length >= 12 && ['Ma future chambre', 'Mon futur salon', 'Cuisine idéale', 'Idées de rangement', 'Matériaux et couleurs'].every((n) => st.boards.some((b) => b.name === n)), `Tableaux de départ créés (${st.boards.length})`);
const old = st.inspos.find((i) => i.id === 'old1'); const oldBoard = st.boards.find((b) => b.name === 'Maillots / galerie');
ok(old && oldBoard && old.boards.includes(oldBoard.id), 'Ancienne inspiration conservée et rangée dans son ancien classement');

// 1) import d'images (palette mesurée localement)
const mk = (hex, w, h, accent) => page.evaluate(({ hex, w, h, accent }) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.fillStyle = hex; x.fillRect(0, 0, w, h); x.fillStyle = accent; x.fillRect(w * 0.6, h * 0.55, w * 0.3, h * 0.3); return c.toDataURL('image/png').split(',')[1]; }, { hex, w, h, accent });
const files = [['salon-beige.png', '#e8dcc6', 600, 800, '#6f8f5f'], ['bureau-bois.png', '#a7764a', 800, 500, '#1d1d1d'], ['sdb-bleue.png', '#2f5fa3', 500, 700, '#f2f2f2']];
const paths = []; for (const [n, hex, w, h, a] of files) { const p = `${TMP}/${n}`; fs.writeFileSync(p, Buffer.from(await mk(hex, w, h, a), 'base64')); paths.push(p); }
await tid('insp-file').setInputFiles(paths); await page.waitForFunction(() => window.__rds.inspo.getState().inspos.length >= 4);
st = await S(); const beige = st.inspos.find((i) => i.name === 'salon-beige');
ok(st.inspos.length === 4 && (await tid('insp-tile').count()) === 4, 'Plusieurs images importées d’un coup (mosaïque)');
ok(beige && beige.imgW === 600 && beige.imgH === 800, 'Proportions conservées (images de différentes hauteurs)');
ok(beige?.palette?.[0] && Math.abs(parseInt(beige.palette[0].hex.slice(1, 3), 16) - 0xe8) < 12 && beige.palette.length >= 2, `Palette mesurée sur les pixels (${beige?.palette?.map((c) => c.hex).join(' ')})`);

// 2) lien Pinterest (oEmbed officiel) : image + lien d'origine conservé
if (NET) {
  await tid('insp-link').fill('https://www.pinterest.fr/pin/99360735500167749/'); await tid('insp-link-go').click();
  await page.waitForSelector('[data-testid=insp-viewer]', { timeout: 30000 });
  st = await S(); const pin = st.inspos.find((i) => i.source === 'pinterest');
  ok(pin && pin.sourceUrl === 'https://www.pinterest.com/pin/99360735500167749/' && pin.author, `Épingle importée avec son lien d’origine (${pin?.name} — ${pin?.author})`);
  ok(await tid('iv-source').getAttribute('href') === pin?.sourceUrl, 'Lien « voir l’original » dans la fiche');
  await tid('iv-close').click();
  await tid('insp-link').fill('https://www.pinterest.fr/tomsmith/'); await tid('insp-link-go').click(); await page.waitForSelector('[data-testid=insp-msg]');
  ok(/ne mène pas à une épingle/.test(await tid('insp-msg').innerText()), 'Lien de profil refusé clairement (pas d’import inventé)');
}
ok((await tid('insp-pinsearch').getAttribute('href')).startsWith('https://www.pinterest.fr/search/pins/?q='), 'Recherche Pinterest externe (nouvel onglet)');

// 3) fiche : notes, étiquettes, pièce, style, budget, surface, tableaux
await page.locator('[data-testid=insp-tile] .ptile-img').nth(await page.locator('[data-testid=insp-tile]').evaluateAll((els) => els.findIndex((e) => e.querySelector('img')?.alt === 'salon-beige'))).click();
await page.waitForSelector('[data-testid=insp-viewer]');
await tid('iv-note').fill('J’aime la tête de lit et les tons sable'); await tid('iv-tag').fill('lin'); await tid('iv-tag').press('Enter'); await tid('iv-tag').fill('cosy'); await tid('iv-tag').press('Enter');
await tid('iv-room').selectOption('salon'); await tid('iv-style').selectOption('Scandinave'); await tid('iv-budget').selectOption('moyen'); await tid('iv-surface').fill('18');
await tid('iv-board-Mon futur salon').click(); await tid('iv-board-Matériaux et couleurs').click(); await page.waitForTimeout(300);
st = await S(); let b1 = st.inspos.find((i) => i.name === 'salon-beige'); const salon = st.boards.find((b) => b.name === 'Mon futur salon');
ok(b1.note.includes('tons sable') && b1.tags.includes('lin') && b1.room === 'salon' && b1.style === 'Scandinave' && b1.budget === 'moyen' && b1.surface === 18, 'Notes, étiquettes, pièce, style, budget, surface enregistrés');
ok(b1.boards.includes(salon.id) && b1.boards.length === 2, 'Une image dans plusieurs tableaux');
ok(await tid('iv-ai-off').isVisible(), 'IA non configurée : annoncé clairement, rien de deviné');
ok(await page.locator('[data-testid=iv-palette] > div').count() >= 2, 'Couleurs dominantes affichées (mesurées)');
// éléments repérés à la main → correspondances bibliothèque
await tid('iv-el-sub').selectOption('canapes'); await tid('iv-el-add').click();
await tid('iv-el-sub').selectOption('tapis'); await tid('iv-el-add').click();
await tid('iv-el-sub').selectOption('lampes'); await tid('iv-el-add').click(); await page.waitForTimeout(300);
ok(await tid('iv-match').count() === 3, 'Éléments repérés listés');
ok(/Canapé 3 places \(démo\)/.test(await page.locator('[data-testid=iv-match]').first().innerText()), 'Objet similaire trouvé dans MA bibliothèque (canapé)');
ok(/Tapis 200 × 300 \(démo\)/.test(await page.locator('[data-testid=iv-match]').nth(1).innerText()), 'Tapis : trouvé dans ma bibliothèque');
ok(/Pas encore dans ma bibliothèque/.test(await page.locator('[data-testid=iv-match]').nth(2).innerText()), 'Objet à ajouter signalé (lampe à poser)');
// déplacer d'un tableau à l'autre
await tid('iv-move').selectOption({ label: 'Ma future chambre' }); await page.waitForTimeout(200);
st = await S(); b1 = st.inspos.find((i) => i.name === 'salon-beige'); const ch = st.boards.find((b) => b.name === 'Ma future chambre');
ok(b1.boards.includes(ch.id) && !b1.boards.includes(salon.id), 'Déplacer une image vers un autre tableau');
await tid('iv-board-Mon futur salon').click(); await page.waitForTimeout(150);
// ajouter à ma bibliothèque (image source + lien conservés)
await tid('iv-tolib').click(); await page.waitForSelector('[data-testid=sheet-name]');
ok(await tid('sheet-status').inputValue() === 'inspiration', 'Ajout à la bibliothèque : fiche pré-remplie (statut inspiration, photo)');
await tid('sheet-name').fill('Canapé repéré'); await tid('sheet-save').click(); await page.waitForTimeout(400);
const libo = await page.evaluate(() => window.__rds.lib.getState().objects.find((o) => o.name === 'Canapé repéré'));
ok(libo && libo.photos.length === 1 && libo.sub === 'canapes', 'Objet ajouté à la bibliothèque avec l’image source');
// ajouter à un projet (photo de référence)
await tid('iv-toproject').click(); await page.locator('[data-testid=iv-projects] button').first().click(); await page.waitForTimeout(400);
const prj = await page.evaluate(async () => { const ks = await new Promise((r) => { const o = indexedDB.open('keyval-store'); o.onsuccess = () => { const q = o.result.transaction('keyval').objectStore('keyval').getAll(); q.onsuccess = () => r(q.result); }; }); return ks.filter((v) => v && v.schema === 'room-design-studio.project'); });
ok(prj.length === 1 && prj[0].photos.some((p) => p.angle === 'Inspiration'), 'Ajout à un projet : photo de référence');
await page.screenshot({ path: `${OUT}/inspi-2-fiche.png` });

// 4) Reproduire cette ambiance → copie 3D aux vraies cotes
await tid('iv-ambiance').click(); await page.waitForSelector('[data-testid=ambiance]');
ok(/400 × 350 cm/.test(await tid('amb-room').innerText()), 'Pièce existante proposée avec ses cotes');
const sum = await tid('amb-summary').innerText();
ok(/[1-9] objets? posés?/.test(sum), `Plan d’ambiance : ${sum}`);
await page.screenshot({ path: `${OUT}/inspi-3-ambiance.png` });
await tid('amb-create').click(); await page.waitForSelector('[data-testid=back]', { timeout: 20000 }); await page.waitForTimeout(1200);
const cp = await page.evaluate(() => window.__rds.store.getState().project);
const r0 = cp.rooms[0];
ok(cp.name.includes('ambiance') && cp.id !== prj[0].id, 'Copie du projet créée et ouverte en 3D');
ok(r0.width === 400 && r0.length === 350 && r0.height === 250, 'Vraies cotes de la pièce conservées');
const sofa = r0.items.find((i) => i.libId === libo.id || i.name.startsWith('Canapé'));
ok(sofa && sofa.w === 220 && sofa.x - sofa.w / 2 >= 0 && sofa.x + sofa.w / 2 <= 400, `Canapé de ma bibliothèque posé à ses cotes (${sofa?.name} ${sofa?.w} cm) et dans la pièce`);
ok(Object.values(r0.wallColors)[0]?.toLowerCase() !== '#f1ede4', `Murs : teinte claire de l’image (${Object.values(r0.wallColors)[0]})`);
ok(cp.photos.some((p) => p.angle === 'Inspiration'), 'Inspiration jointe à la copie');
await page.screenshot({ path: `${OUT}/inspi-4-ambiance-3d.png` });
await tid('back').click(); await page.waitForSelector('[data-testid=new-project]');
const orig = await page.evaluate(async (id) => new Promise((r) => { const o = indexedDB.open('keyval-store'); o.onsuccess = () => { const q = o.result.transaction('keyval').objectStore('keyval').get('project:' + id); q.onsuccess = () => r(q.result); }; }), prj[0].id);
ok(orig.rooms[0].items.length === 0, 'Pièce d’origine non modifiée');
await tid('nav-inspo').click(); await page.waitForSelector('[data-testid=inspirations]');

// 5) recherche et filtres (dans mes inspirations)
await tid('insp-q').fill('tons sable'); ok((await tid('insp-tile').count()) === 1, 'Recherche par note');
await tid('insp-q').fill('salon cosy'); ok((await tid('insp-tile').count()) === 1, 'Recherche par pièce + étiquette');
await tid('insp-q').fill('canape'); ok((await tid('insp-tile').count()) === 1, 'Recherche par élément repéré');
await tid('insp-q').fill('piscine'); ok((await tid('insp-tile').count()) === 0 && await tid('insp-empty').isVisible(), 'Aucun faux résultat : propose de chercher sur Pinterest');
await tid('insp-q').fill(''); await tid('insp-filters').click();
await tid('if-style').selectOption('Scandinave'); ok((await tid('insp-tile').count()) === 1, 'Filtre style');
await tid('if-style').selectOption(''); await tid('if-color-bleu').click(); const nb = await tid('insp-tile').count(); ok(nb >= 2, `Filtre couleur dominante mesurée (${nb} bleues)`);
await tid('if-color-bleu').click(); await tid('if-budget').selectOption('moyen'); ok((await tid('insp-tile').count()) === 1, 'Filtre budget');
await tid('if-budget').selectOption('all'); await tid('if-smin').fill('15'); ok((await tid('insp-tile').count()) === 1, 'Filtre surface');
await tid('if-smin').fill(''); await tid('if-furniture').selectOption('canapes'); ok((await tid('insp-tile').count()) === 1, 'Filtre type de mobilier');
await tid('if-furniture').selectOption(''); await tid('insp-filters').click();
// favoris
await page.locator('[data-testid=insp-fav]').first().click(); await tid('it-fav').click(); ok((await tid('insp-tile').count()) === 1, 'Favoris'); await tid('it-fav').click();

// 6) tableaux : création, ouverture, réorganisation
await tid('it-boards').click(); await tid('board-new').click(); await page.waitForTimeout(200);
st = await S(); const nbd = st.boards.find((b) => b.name === 'Idées couleurs'); ok(!!nbd && await tid('insp-crumb').isVisible(), 'Nouveau tableau créé et ouvert');
await tid('it-all').click();
for (const n of ['bureau-bois', 'sdb-bleue']) { await page.locator(`[data-testid=insp-tile] img[alt="${n}"]`).click(); await page.waitForSelector('[data-testid=insp-viewer]'); await tid('iv-board-Idées couleurs').click(); await tid('iv-close').click(); }
const names = () => page.locator('[data-testid=insp-tile] img').evaluateAll((e) => e.map((x) => x.alt));
await tid('it-boards').click(); await tid('board-' + nbd.id).click();
ok((await names()).length === 2, 'Tableau : 2 images');
const before = await names(); await tid('insp-reorder').click(); await page.locator('[data-testid=insp-right]').first().click(); await page.waitForTimeout(300);
const after = await names(); ok(after[0] === before[1] && after[1] === before[0], 'Réorganiser librement (ordre enregistré)');
await tid('insp-reorder').click();
await page.screenshot({ path: `${OUT}/inspi-1-mosaique.png` });
await tid('it-all').click();

// 7) moodboard : inspirations, meuble, matériau, couleur, note + export PNG / PDF
await page.locator('[data-testid=insp-tile] img[alt="salon-beige"]').click(); await tid('iv-tomood').click(); await page.waitForSelector('[data-testid=moods]');
await page.locator('[data-testid=mood-card] .ghostbtn').first().click(); await page.waitForSelector('[data-testid=mood-editor]');
const n0 = await tid('mood-item').count(); ok(n0 >= 3, `Moodboard créé depuis l’inspiration (image + ${n0 - 1} couleurs)`);
await tid('mood-add-note').click(); await tid('mood-note-text').fill('Ambiance douce, lin et bois clair');
await tid('mood-add-mat').click(); await tid('mood-mat-chene').click();
await tid('mood-add-lib').click(); await page.locator('[data-testid=mood-lib-item]').first().click(); await page.waitForTimeout(1500);
await tid('mood-add-inspo').click(); await page.locator('[data-testid=mood-pick-inspo]').nth(1).click();
const items = await tid('mood-item').count(); ok(items === n0 + 4, `Note, matériau, meuble, 2e inspiration ajoutés (${items} éléments)`);
const last = page.locator('[data-testid=mood-item]').last(); const bb = await last.boundingBox();
await page.mouse.move(bb.x + 20, bb.y + 20); await page.mouse.down(); await page.mouse.move(bb.x + 140, bb.y + 90, { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(300);
const bb2 = await last.boundingBox(); ok(bb2.x - bb.x > 80, 'Déplacement libre à la souris / au doigt');
const [png] = await Promise.all([page.waitForEvent('download'), tid('mood-png').click()]); const pp = await png.path(); const pb = fs.readFileSync(pp);
ok(pb.slice(1, 4).toString() === 'PNG' && pb.length > 20000, `Export image PNG (${Math.round(pb.length / 1024)} ko)`);
const [pdf] = await Promise.all([page.waitForEvent('download'), tid('mood-pdf').click()]); const pdfb = fs.readFileSync(await pdf.path());
ok(pdfb.slice(0, 5).toString() === '%PDF-' && /\/Subtype \/Image/.test(pdfb.toString('latin1')) && pdfb.length > 20000, `Export PDF (${Math.round(pdfb.length / 1024)} ko)`);
await page.screenshot({ path: `${OUT}/inspi-5-moodboard.png` });
st = await S(); ok(st.moods[0].items.length === items, 'Moodboard enregistré');
await page.keyboard.press('Escape'); await page.waitForTimeout(200);

// 8) compte Pinterest : honnête si l'API officielle n'est pas configurée
await tid('it-pinterest').click(); await page.waitForSelector('[data-testid=pin-off], [data-testid=pin-login]');
ok(await tid('pin-off').isVisible() && /\/api\/pinterest\/callback$/.test(await tid('pin-redirect').innerText()), 'Connexion Pinterest non configurée : annoncé, rien de simulé (adresse de retour indiquée)');
await tid('it-all').click();

// 9) partage vers l'app (cible de partage PWA) + mobile
if (NET) {
  await page.goto(URL + '?share_text=' + encodeURIComponent('Regarde cette épingle https://www.pinterest.fr/pin/99360735500167749/'));
  await page.waitForSelector('[data-testid=insp-viewer]', { timeout: 30000 });
  ok(new globalThis.URL(page.url()).search === '', 'Lien partagé vers l’app importé (et adresse nettoyée)');
  await tid('iv-close').click();
}
const man = await (await page.request.get(URL + 'manifest.webmanifest')).json(); ok(man.share_target?.params?.url === 'share_url', 'Manifeste : cible de partage déclarée');
await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(400);
const ov = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth); ok(ov <= 1, `Mobile : pas de débordement horizontal (${ov}px)`);
const cols = await page.evaluate(() => getComputedStyle(document.querySelector('[data-testid=insp-grid]')).columnCount); ok(cols === '2', 'Mobile : mosaïque sur 2 colonnes');
await page.screenshot({ path: `${OUT}/inspi-6-mobile.png` });
await page.locator('[data-testid=insp-tile] .ptile-img').first().click(); await page.waitForTimeout(400); await page.screenshot({ path: `${OUT}/inspi-7-mobile-fiche.png` });
await tid('iv-close').click();

ok(errors.length === 0, 'Aucune erreur console' + (errors.length ? ' : ' + errors.slice(0, 3).join(' | ') : ''));
await browser.close();
console.log(fails ? `\n${fails} échec(s)` : '\nINSPIRATIONS OK'); process.exit(fails ? 1 : 0);
