// Point d'entrée Cloudflare Worker : /api/* est traité ici, tout le reste est servi depuis les fichiers statiques.
import { handleApi, type Env } from './api';

interface AssetsEnv extends Env { ASSETS: { fetch: (r: Request) => Promise<Response> } }
export default {
  async fetch(req: Request, env: AssetsEnv): Promise<Response> {
    return (await handleApi(req, env)) ?? env.ASSETS.fetch(req);
  },
};
