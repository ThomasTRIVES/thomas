// Copie les fichiers OCR (tesseract.js, moteur WASM, langue française) dans public/ocr : tout est servi par l'appli elle-même (pas de CDN).
import { cpSync, mkdirSync, readdirSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
const require = createRequire(import.meta.url);
const out = new URL('../public/ocr/', import.meta.url).pathname;
mkdirSync(out, { recursive: true });
const pkgDir = name => dirname(require.resolve(`${name}/package.json`));
const tj = pkgDir('tesseract.js'), core = pkgDir('tesseract.js-core'), fra = pkgDir('@tesseract.js-data/fra');
cpSync(join(tj, 'dist/worker.min.js'), join(out, 'worker.min.js'));
for (const f of readdirSync(core)) if (/lstm/.test(f) && /\.(js|wasm)$/.test(f)) cpSync(join(core, f), join(out, f));
const lang = join(fra, '4.0.0_best_int/fra.traineddata.gz');
if (!existsSync(lang)) throw new Error('langue fra introuvable');
cpSync(lang, join(out, 'fra.traineddata.gz'));
console.log('OCR copié dans public/ocr');
