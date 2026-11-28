self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(Promise.all([self.clients.claim(), forgetOldDocument()])));

// A document shared from another app (a bank receipt, a photo of a note) arrives as a POST. It is kept here, on
// the device, and the person goes on to /compartilhar, which picks it up. The names are the same as in
// src/lib/pending-document.ts, and a document that waits more than ten minutes is thrown away.
const SHARED_CACHE = "gorole-compartilhado";
const SHARED_KEY = "/compartilhar/arquivo";
const SHARED_MAX_AGE_MS = 10 * 60 * 1000;

async function forgetOldDocument() {
  const cache = await caches.open(SHARED_CACHE);
  const saved = await cache.match(SHARED_KEY);
  if (saved && Date.now() - Number(saved.headers.get("X-Saved-At")) > SHARED_MAX_AGE_MS) {
    await cache.delete(SHARED_KEY);
  }
}

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "POST" || url.pathname !== "/compartilhar/receber") {
    return;
  }
  event.respondWith(
    (async () => {
      try {
        const form = await event.request.formData();
        const file = form.get("documento");
        if (file && typeof file !== "string") {
          const cache = await caches.open(SHARED_CACHE);
          await cache.put(
            SHARED_KEY,
            new Response(file, { headers: { "Content-Type": file.type, "X-Name": encodeURIComponent(file.name), "X-Saved-At": String(Date.now()) } }),
          );
          return Response.redirect("/compartilhar?recebido=1", 303);
        }
      } catch {
        // Falls through to the message below.
      }
      return Response.redirect("/compartilhar?aviso=nao-recebido", 303);
    })(),
  );
});

self.addEventListener("push", (event) => {
  const data = event.data ? event.data.json() : {};
  event.waitUntil(
    self.registration.showNotification(data.title || "GoRolê", {
      body: data.body || "",
      tag: data.tag,
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      data: { url: data.url || "/" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || "/", self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      const open = windows.find((client) => "focus" in client);
      if (open) {
        return open.navigate(url).then((client) => client && client.focus());
      }
      return self.clients.openWindow(url);
    }),
  );
});
