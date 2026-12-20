/* atualizacao.js — PROFIT 4.0 (v23)
   Quando sai uma versão nova, o service worker novo assume a página.
   Nessa hora a página recarrega uma vez, para não misturar arquivos velhos
   (guardados no celular) com arquivos novos. Na primeira visita não recarrega. */
(function(){
  'use strict';
  if(!('serviceWorker' in navigator)) return;
  const tinhaControle = !!navigator.serviceWorker.controller;
  let recarregou = false;
  navigator.serviceWorker.addEventListener('controllerchange', function(){
    if(!tinhaControle || recarregou) return;
    try{
      const ultimo = Number(sessionStorage.getItem('profit_sw_recarga') || 0);
      if(Date.now() - ultimo < 15000) return; /* evita recarregar em sequência */
      sessionStorage.setItem('profit_sw_recarga', String(Date.now()));
    }catch(e){}
    recarregou = true;
    location.reload();
  });
})();
