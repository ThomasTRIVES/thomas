// Déploiement direct (sans Workers Builds ni envoi d'« assets ») : embarque dist/ dans le Worker.
// Usage : npm run build && node scripts/build-direct-worker.mjs && npx wrangler deploy -c ../wrangler.direct.toml
import { readFileSync, readdirSync, statSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, relative, extname } from 'node:path';
const root = new URL('..', import.meta.url).pathname, dist = join(root, 'dist'), out = join(root, 'worker/.direct');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.wasm': 'application/wasm', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8' };
const files = {};
const walk = (d) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else { const r = '/' + relative(dist, p).split('\\').join('/'); if (r === '/_headers') continue; files[r] = { t: MIME[extname(p)] ?? 'application/octet-stream', b: readFileSync(p).toString('base64') }; } } };
walk(dist);
mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'files.js'), 'export default ' + JSON.stringify(files) + ';\n');
writeFileSync(join(out, 'entry.ts'), `import { handleApi, type Env } from '../api';
import FILES from './files.js';
const F = FILES as Record<string, { t: string; b: string }>;
const cache = new Map<string, Uint8Array>();
const bytes = (k: string) => { let u = cache.get(k); if (!u) { const s = atob(F[k].b); u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); cache.set(k, u); } return u; };
const cc = (k: string) => (k === '/sw.js' || k === '/manifest.webmanifest' || k === '/index.html' ? 'no-cache' : k.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'public, max-age=3600');
export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const api = await handleApi(req, env); if (api) return api;
    const url = new URL(req.url); let k = decodeURIComponent(url.pathname); if (k.endsWith('/')) k += 'index.html';
    if (!F[k]) { if (/\\.[a-z0-9]+$/i.test(k)) return new Response('Not found', { status: 404 }); k = '/index.html'; }
    return new Response(req.method === 'HEAD' ? null : bytes(k), { headers: { 'content-type': F[k].t, 'cache-control': cc(k) } });
  },
};
`);
console.log(Object.keys(files).length + ' fichiers embarqués');
