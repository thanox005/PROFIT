/* atualizacao.js — PROFIT 4.0 (v23)
   Quando sai uma versão nova, o service worker novo assume a página.
   Nessa hora a página recarrega uma vez, para não misturar arquivos velhos
   (guardados no celular) com arquivos novos. Na primeira visita não recarrega.
   v32: se a pessoa já está usando o app, não recarrega no meio; a versão nova vem na próxima abertura. */
(function(){
  'use strict';
  if(!('serviceWorker' in navigator)) return;
  const tinhaControle = !!navigator.serviceWorker.controller;
  let recarregou = false, usando = false;
  ['pointerdown', 'keydown'].forEach(function(ev){
    document.addEventListener(ev, function(){ usando = true; }, {capture: true, once: true, passive: true});
  });
  navigator.serviceWorker.addEventListener('controllerchange', function(){
    if(!tinhaControle || recarregou || usando) return;
    try{
      const ultimo = Number(sessionStorage.getItem('profit_sw_recarga') || 0);
      if(Date.now() - ultimo < 15000) return; /* evita recarregar em sequência */
      sessionStorage.setItem('profit_sw_recarga', String(Date.now()));
    }catch(e){}
    recarregou = true;
    location.reload();
  });
})();
