// Service worker das tarefas: só mostra o aviso e abre a tela certa ao tocar.
// Não guarda nada em cache: a lista sempre vem do servidor.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { title: "Feitoria", body: e.data ? e.data.text() : "" }; }
  e.waitUntil(self.registration.showNotification(d.title || "Tarefa", {
    body: d.body || "", tag: d.tag, renotify: true, icon: "img/tarefas-192.png", badge: "img/tarefas-192.png",
    data: { url: d.url || "tarefas.html" },
  }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL(e.notification.data?.url || "tarefas.html", self.registration.scope).href;
  e.waitUntil((async () => {
    const abertas = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const igual = abertas.find((c) => c.url.split("?")[0] === url.split("?")[0]);
    if (igual) { await igual.navigate(url).catch(() => {}); return igual.focus(); }
    return self.clients.openWindow(url);
  })());
});
