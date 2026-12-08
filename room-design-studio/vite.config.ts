import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import type { IncomingMessage, ServerResponse } from 'http';
import { handleApi } from './worker/api';

/** Sert la même API que le Worker Cloudflare pendant le développement et l'aperçu local. */
function localApi(): Plugin {
  const mw = async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    if (!req.url?.startsWith('/api/')) return next();
    const chunks: Buffer[] = []; for await (const c of req) chunks.push(c as Buffer);
    const r = new Request(`http://${req.headers.host}${req.url}`, { method: req.method, headers: req.headers as Record<string, string>, body: chunks.length ? Buffer.concat(chunks) : undefined });
    const out = await handleApi(r, { ANTHROPIC_API_KEY: process.env.RDS_ANTHROPIC_API_KEY });
    if (!out) return next();
    res.statusCode = out.status; out.headers.forEach((v, k) => res.setHeader(k, v)); res.end(Buffer.from(await out.arrayBuffer()));
  };
  return { name: 'rds-local-api', configureServer: (s) => { s.middlewares.use(mw); }, configurePreviewServer: (s) => { s.middlewares.use(mw); } };
}
export default defineConfig({ base: './', plugins: [react(), localApi()], test: { include: ['tests/**/*.test.ts'] } } as any);
