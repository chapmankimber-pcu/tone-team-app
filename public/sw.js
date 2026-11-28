// Tone Team service worker: shows push notifications and opens the right page on tap.
// v2: iPhone home-screen apps don't support client.navigate(), so we message the open app instead.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { title: "Tone", body: e.data ? e.data.text() : "" }; }
  e.waitUntil(self.registration.showNotification(d.title || "Tone", { body: d.body || "", icon: "/icon-192.png", badge: "/icon-192.png", data: { url: d.url || "/" } }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const target = new URL((e.notification.data && e.notification.data.url) || "/", self.location.origin).href;
  e.waitUntil((async () => {
    // Remember the target too, in case the app is waking up and misses the message.
    try { const c = await caches.open("tone-nav"); await c.put("/__nav", new Response(JSON.stringify({ url: target, t: Date.now() }))); } catch {}
    const list = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const c = list[0];
    if (c) {
      try { await c.focus(); } catch {}
      c.postMessage({ navigate: target });
      return;
    }
    await self.clients.openWindow(target);
  })());
});
