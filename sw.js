/* Service worker minimal : rend le jeu installable et affiche un message clair hors connexion.
   Rien n'est mis en cache, donc chaque mise à jour du jeu arrive tout de suite chez tout le monde. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.mode !== 'navigate') return;
  e.respondWith(fetch(e.request).catch(() => new Response(
    '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Pas de connexion</title>' +
    '<body style="margin:0;min-height:100vh;display:grid;place-content:center;text-align:center;padding:24px;font:17px/1.5 system-ui,sans-serif;background:#3a0d18;color:#f7ece7">' +
    '<h1 style="font-weight:400">Pas de connexion</h1><p>Le jeu a besoin d\'internet pour retrouver tes amis.<br>Vérifie ta connexion, puis réessaie.</p>' +
    '<p><button onclick="location.reload()" style="font:inherit;padding:12px 22px;border:0;border-radius:12px;background:#e3b04f;color:#2a1406;font-weight:700">Réessayer</button></p>',
    { headers: { 'Content-Type': 'text/html; charset=utf-8' } })));
});
