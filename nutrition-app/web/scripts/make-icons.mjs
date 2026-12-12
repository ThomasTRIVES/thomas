// Génère les icônes PNG de la PWA depuis le logo provisoire. Usage : node scripts/make-icons.mjs
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
// Playwright est installé globalement dans l'environnement de dev (NODE_PATH ignoré en ESM).
const { chromium } = require(require.resolve('playwright', { paths: [process.env.GLOBAL_NODE_MODULES ?? '.'] }));

const mark = (bg, rx) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="100%" height="100%">
<rect width="64" height="64" rx="${rx}" fill="${bg}"/>
<g transform="translate(32 32) scale(SCALE) translate(-32 -32)">
<circle cx="32" cy="34" r="17" fill="none" stroke="#F6F2EA" stroke-width="4"/>
<path d="M32 17A17 17 0 0 1 49 34" fill="none" stroke="#D9825B" stroke-width="6" stroke-linecap="round"/>
<path d="M44 12c-7 0-11 4-11 9 6 0 11-3 11-9z" fill="#F6F2EA"/></g></svg>`;

const targets = [
  ['icon-192.png', 192, 14, 1], ['icon-512.png', 512, 14, 1],
  ['apple-touch-icon.png', 180, 0, 1],       // iOS arrondit lui-même
  ['icon-maskable-512.png', 512, 0, 0.8],    // zone de sécurité Android
];
const browser = await chromium.launch();
for (const [file, size, rx, scale] of targets) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<body style="margin:0;background:transparent">${mark('#5E8C6A', rx).replace('SCALE', String(scale))}</body>`);
  writeFileSync(`public/${file}`, await page.screenshot({ omitBackground: true }));
  await page.close();
}
await browser.close();
