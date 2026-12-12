/* Service worker : l'app fonctionne hors-ligne après la première visite.
   Stratégie : navigation → réseau puis cache ; fichiers statiques → cache puis réseau (mis à jour en arrière-plan) ;
   API (/api/ : catalogue, prix, fiches produit) → toujours le réseau, jamais de cache (pas de prix périmé). */
const V = 'rds-v10';
self.addEventListener('install', (e) => { e.waitUntil(caches.open(V).then((c) => c.addAll(['./', 'manifest.webmanifest', 'icons/icon-192.png']).catch(() => {})).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== V).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const r = e.request; const u = new URL(r.url); if (r.method !== 'GET' || u.origin !== location.origin || u.pathname.includes('/api/')) return;
  if (r.mode === 'navigate') {
    // Pages statiques (confidentialité, à propos) : réseau direct, jamais à la place de l'application en cache.
    if (/^\/(confidentialite|a-propos)\//.test(u.pathname)) return;
    e.respondWith(fetch(r).then((res) => { const cp = res.clone(); caches.open(V).then((c) => c.put('./', cp)); return res; }).catch(() => caches.match("./", { ignoreVary: true }))); return;
  }
  e.respondWith(caches.match(r, { ignoreVary: true }).then((hit) => { const net = fetch(r).then((res) => { if (res.ok) { const cp = res.clone(); caches.open(V).then((c) => c.put(r, cp)); } return res; }).catch(() => hit); return hit || net; }));
});

// La page envoie la liste de ses ressources déjà chargées : on les met en cache dès la 1re visite (hors-ligne garanti).
self.addEventListener('message', (e) => {
  if (e.data && e.data.type === 'precache') e.waitUntil(caches.open(V).then((c) => Promise.all(e.data.urls.filter((u) => new URL(u).origin === location.origin).map((u) => c.add(u).catch(() => {})))));
});
