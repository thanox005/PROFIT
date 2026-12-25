/* PROFIT — Service Worker (offline).
   Ao publicar uma nova versão do app, aumente CACHE_VERSION (ex.: profit-v4). */
const CACHE_VERSION = "profit-v30";
const ARQUIVOS = [
  "./",
  "./index.html",
  "./manifest.json",
  "./privacidade.html",
  "./excluir-conta.html",
  "./termos.html",
  "./css/app.css",
  "./js/foods.js",
  "./js/nutrition.js",
  "./js/app.js",
  "./js/navigation.js",
  "./js/engine.js",
  "./js/goals.js",
  "./js/estimativa.js",
  "./js/recomendacao.js",
  "./js/rewards.js",
  "./js/atualizacao.js",
  "./js/story.js",
  "./js/reminders.js",
  "./js/nutrition-ui.js",
  "./js/config.js",
  "./js/termos.js",
  "./js/sync.js",
  "./js/admin.js",
  "./js/instalar.js",
  "./js/altura.js",
  "./js/ajustes.js",
  "./icon.svg",
  "./icon-192.png",
  "./icon-512.png",
  "./icon-maskable-512.png"
];

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_VERSION)
      .then(cache => cache.addAll(ARQUIVOS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(chaves => Promise.all(
        chaves.filter(c => c !== CACHE_VERSION).map(c => caches.delete(c))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const req = event.request;
  if(req.method !== "GET") return;
  const url = new URL(req.url);
  if(url.origin !== self.location.origin) return;

  /* Páginas: tenta a rede (versão nova); sem internet, usa o cache. */
  if(req.mode === "navigate"){
    /* v25: só a página do app é guardada como index.html.
       Privacidade e Excluir conta ficam com o próprio nome (antes sobrescreviam o app no cache). */
    const ehApp = /\/(index\.html)?$/.test(url.pathname);
    event.respondWith(
      fetch(req)
        .then(resp => {
          if(resp && resp.status === 200){
            const copia = resp.clone();
            caches.open(CACHE_VERSION).then(c => c.put(ehApp ? "./index.html" : url.pathname, copia));
          }
          return resp;
        })
        .catch(() => (ehApp ? caches.match("./index.html")
          : caches.match(req, {ignoreSearch: true}).then(r => r || caches.match("./index.html"))))
    );
    return;
  }

  /* Demais arquivos: usa o cache só se for a MESMA versão (mesmo ?v=).
     Versão diferente vai buscar na rede; sem internet, usa o que tiver guardado.
     (Antes o cache ignorava o ?v= e misturava arquivos velhos com a página nova.) */
  event.respondWith(
    caches.match(req).then(exato => {
      if(exato) return exato;
      return fetch(req).then(resp => {
        if(resp && resp.status === 200){
          const copia = resp.clone();
          caches.open(CACHE_VERSION).then(c => c.put(req, copia));
        }
        return resp;
      }).catch(() => caches.match(req, {ignoreSearch: true}));
    })
  );
});

/* v25: tocar na notificação abre (ou traz para frente) o PROFIT. */
self.addEventListener("notificationclick", event => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(lista => {
      for(const c of lista){ if("focus" in c) return c.focus(); }
      return self.clients.openWindow("./index.html");
    })
  );
});
