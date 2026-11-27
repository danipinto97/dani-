// Service worker: recebe notificações push mesmo com a app fechada
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data.json(); } catch { data = { title: 'Academia Su.Ri.So', body: event.data?.text() || '' }; }
  event.waitUntil((async () => {
    await self.registration.showNotification(data.title || 'Academia Su.Ri.So', {
      body: data.body, icon: '/icon.svg', badge: '/icon.svg', tag: data.kind + '-' + Date.now(), data: { url: data.url || '/' },
    });
    const wins = await self.clients.matchAll({ type: 'window' });
    wins.forEach((w) => w.postMessage({ type: 'refresh' }));
  })());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (wins.length) return wins[0].focus();
    return self.clients.openWindow(event.notification.data?.url || '/');
  })());
});
