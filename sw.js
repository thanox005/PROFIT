/* PROFIT — Service Worker (offline).
   Ao publicar uma nova versão do app, aumente CACHE_VERSION (ex.: profit-v4). */
const CACHE_VERSION = "profit-v37";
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
  "./js/revisao.js",
  "./js/nutrition-ui.js",
  "./js/config.js",
  "./js/termos.js",
  "./js/sync.js",
  "./js/admin.js",
  "./js/instalar.js",
  "./js/altura.js",
  "./js/ajustes.js",
  "./js/guia.js",
  "./icon.svg",
  "./icon-192.png",
  "./icon-512.png",
  "./icon-maskable-512.png"
];

/* v32: abre sempre pelo que está guardado no celular, sem esperar a internet.
   (Antes a página esperava a rede sem limite: com sinal fraco, ficava presa.)
   A lista acima é guardada inteira de uma vez, então página e arquivos são sempre da mesma versão. */
function guardarTudo(){
  return caches.open(CACHE_VERSION)
    .then(c => c.addAll(ARQUIVOS.map(u => new Request(u, {cache: "reload"}))));
}

self.addEventListener("install", event => {
  event.waitUntil(guardarTudo().then(() => self.skipWaiting()));
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(chaves => Promise.all(
        chaves.filter(c => c.startsWith("profit-") && c !== CACHE_VERSION)   /* v36: só as versões antigas do PROFIT; os outros apps do mesmo endereço ficam */
          .map(c => caches.delete(c))
      ))
      .then(() => self.clients.claim())
  );
});

/* Por trás, depois de abrir: se o index.html do site mudou, guarda tudo de novo para a próxima abertura.
   Cobre também uma troca de arquivo em que o CACHE_VERSION não foi aumentado. */
async function conferirNovidade(){
  try{
    await new Promise(r => setTimeout(r, 4000));
    if(self.registration.installing || self.registration.waiting) return;
    const resp = await fetch("./index.html", {cache: "no-cache"});
    if(resp.status !== 200) return;
    const guardado = await (await caches.open(CACHE_VERSION)).match("./index.html");
    if(!guardado || (await guardado.text()) !== (await resp.text())) await guardarTudo();
  }catch(e){ /* sem internet: fica para a próxima */ }
}

async function responder(req, ehApp){
  const cache = await caches.open(CACHE_VERSION);
  const guardado = await cache.match(ehApp ? "./index.html" : req, {ignoreSearch: true});
  if(guardado) return guardado;
  try{
    return await fetch(req);
  }catch(e){
    const inicio = req.mode === "navigate" && await cache.match("./index.html");
    if(inicio) return inicio;
    throw e;
  }
}

self.addEventListener("fetch", event => {
  const req = event.request;
  if(req.method !== "GET") return;
  const url = new URL(req.url);
  if(url.origin !== self.location.origin) return;
  /* Só a página do app abre como index.html; Privacidade, Termos e Excluir conta têm a própria. */
  const ehApp = req.mode === "navigate" && url.pathname.replace(/index\.html$/, "") === new URL("./", self.location).pathname;
  event.respondWith(responder(req, ehApp));
  if(ehApp) event.waitUntil(conferirNovidade());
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
