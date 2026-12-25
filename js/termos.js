/* termos.js — PROFIT v29.3
   Aceite dos Termos de uso e da Política de Privacidade (caixinhas, nada vem marcado)
   e autorização separada para guardar dados de saúde na nuvem (LGPD art. 11).
   O registro oficial (com a hora do servidor) fica no servidor; aqui fica uma cópia local. */
(function () {
  'use strict';
  var VERSAO = '2026-12-22';            // mude junto com termos.html, privacidade.html e o Code.gs
  var KEY = 'pfaceite';                 // fora de nutri_/profit_: não vai para backup nem sync
  var IDADE_MIN = 18;
  function $(id) { return document.getElementById(id); }
  function aviso(t) { try { if (typeof window.toast === 'function') window.toast(t); } catch (e) {} }

  function local() { try { return JSON.parse(localStorage.getItem(KEY) || 'null') || {}; } catch (e) { return {}; } }
  function emDia(precisaSaude) {
    var a = local();
    return a.versao === VERSAO && a.termos === true && a.maior18 === true && (!precisaSaude || a.saude === true);
  }
  function gravar(o) { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) {} }
  function pacote(como) { return { versao: VERSAO, termos: true, saude: true, maior18: true, como: como }; }

  var pendente = null;
  function montar() {
    var m = $('termosModal');
    if (m) return m;
    m = document.createElement('div');
    m.id = 'termosModal';
    m.className = 'modal-backdrop termos-modal';
    m.setAttribute('aria-hidden', 'true');
    m.innerHTML =
      '<div class="food-modal" role="dialog" aria-modal="true" aria-labelledby="termosTitulo">' +
        '<div class="modal-head"><div class="card-title" id="termosTitulo" style="margin:0;">📜 Antes de continuar</div></div>' +
        '<div class="modal-sub" id="termosIntro"></div>' +
        '<label class="termos-check"><input type="checkbox" id="termosAceito"> <span>Tenho 18 anos ou mais e li e aceito os ' +
          '<a href="termos.html" target="_blank" rel="noopener">Termos de uso</a> e a ' +
          '<a href="privacidade.html" target="_blank" rel="noopener">Política de Privacidade</a>.</span></label>' +
        '<label class="termos-check" id="termosSaudeBox"><input type="checkbox" id="termosSaude"> <span>Autorizo o PROFIT a guardar na nuvem ' +
          'meus dados de saúde (peso, medidas e alimentação) para salvar e sincronizar entre aparelhos. ' +
          'Posso retirar esta autorização quando quiser, saindo da conta ou excluindo a conta.</span></label>' +
        '<div class="termos-nota">Não usamos cookies de rastreamento nem anúncios. O login do Google usa cookies do próprio Google.</div>' +
        '<div class="termos-erro" id="termosErro" role="alert"></div>' +
        '<div class="modal-actions">' +
          '<button class="btn btn-light" id="termosRecusar" type="button">Não aceito</button>' +
          '<button class="btn btn-green" id="termosAceitar" type="button" disabled>Aceitar e continuar</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(m);
    var atualizar = function () {
      var precisa = !$('termosSaudeBox').hidden;
      $('termosAceitar').disabled = !($('termosAceito').checked && (!precisa || $('termosSaude').checked));
      $('termosErro').textContent = '';
    };
    $('termosAceito').addEventListener('change', atualizar);
    $('termosSaude').addEventListener('change', atualizar);
    $('termosAceitar').onclick = function () {
      if (!pendente) return;
      var precisa = !$('termosSaudeBox').hidden;
      if (!$('termosAceito').checked || (precisa && !$('termosSaude').checked)) return;
      var a = local();
      var novo = { versao: VERSAO, termos: true, privacidade: true, maior18: true,
        saude: precisa ? true : (a.versao === VERSAO && a.saude === true), em: Date.now(), como: pendente.como };
      gravar(novo);
      try { sessionStorage.removeItem('pfaceite_recusou'); } catch (e) {}
      fechar(true);
    };
    $('termosRecusar').onclick = function () {
      if (!pendente) return;
      if (pendente.saude && emDia(false)) {   // recusou só a nuvem: segue offline e não pergunta de novo sozinho nesta abertura
        try { sessionStorage.setItem('pfaceite_recusou', '1'); } catch (e) {}
        fechar(false); return;
      }
      $('termosErro').textContent = 'Sem aceitar os Termos de uso não dá para usar o PROFIT. Seus dados continuam neste aparelho.';
    };
    return m;
  }
  function fechar(resultado) {
    var m = $('termosModal');
    m.classList.remove('show'); m.setAttribute('aria-hidden', 'true');
    var p = pendente; pendente = null;
    if (p) p.resolve(resultado);
  }
  /* opcoes: { saude: true se vai para a nuvem, como: 'caixinha_entrada' | 'caixinha_login' | 'caixinha_atualizacao' } */
  function pedir(opcoes) {
    opcoes = opcoes || {};
    if (emDia(!!opcoes.saude)) return Promise.resolve(true);
    if (pendente) return pendente.promessa;
    // v29.3: quem disse "Agora não" não é perguntado de novo sozinho na mesma abertura do app
    var recusou = false; try { recusou = sessionStorage.getItem('pfaceite_recusou') === '1'; } catch (e) {}
    if (opcoes.auto && recusou && emDia(false)) return Promise.resolve(false);
    var m = montar();
    var precisaSaude = !!opcoes.saude && !emDia(true);
    var precisaTermos = !emDia(false);
    $('termosSaudeBox').hidden = !precisaSaude;
    $('termosAceito').checked = !precisaTermos;          // já aceitos nesta versão: fica marcado
    $('termosAceito').closest('label').hidden = !precisaTermos;
    $('termosSaude').checked = false;
    $('termosIntro').textContent = precisaTermos
      ? (local().versao ? 'Atualizamos os Termos de uso e a Política de Privacidade. Leia e marque para continuar.' : 'Para usar o PROFIT, leia e marque abaixo.')
      : 'Para guardar seus dados na nuvem com a conta Google, precisamos da sua autorização.';
    $('termosRecusar').textContent = precisaTermos ? 'Não aceito' : 'Agora não (seguir offline)';
    $('termosErro').textContent = '';
    $('termosAceitar').disabled = true;
    var resolve; var promessa = new Promise(function (r) { resolve = r; });
    pendente = { resolve: resolve, promessa: promessa, saude: precisaSaude, como: opcoes.como || 'caixinha_entrada' };
    m.classList.add('show'); m.setAttribute('aria-hidden', 'false');
    setTimeout(function () { try { (precisaTermos ? $('termosAceito') : $('termosSaude')).focus(); } catch (e) {} }, 60);
    return promessa;
  }

  /* Idade mínima: os campos de idade não aceitam menos de 18 */
  document.addEventListener('click', function (e) {
    var b = e.target && e.target.closest && e.target.closest('#salvarPerfilDadosBtn,#calcularMetasBtn,#verificarPrazoBtn,#salvarPerfilBtn');
    if (!b) return;
    var campos = ['perfilIdade', 'nutIdade'].map($).filter(Boolean);
    var menor = campos.some(function (c) { var v = Number(String(c.value || '').replace(',', '.')); return v > 0 && v < IDADE_MIN; });
    if (menor) {
      e.preventDefault(); e.stopImmediatePropagation();
      aviso('O PROFIT é para maiores de 18 anos.');
    }
  }, true);

  /* Teclado: Esc fecha a Configuração e o lembrete de medidas (o aceite não fecha no Esc) */
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    var cfg = $('profitConfigModal'), med = $('medidasReminderModal');
    if (cfg && cfg.classList.contains('open') && $('fecharConfiguracaoBtn')) $('fecharConfiguracaoBtn').click();
    else if (med && med.classList.contains('open')) { var x = med.querySelector('[data-close-medidas]'); if (x) x.click(); }
  });

  window.PROFIT_TERMOS = { VERSAO: VERSAO, emDia: emDia, pedir: pedir, pacote: pacote, local: local };

  /* Ao abrir: quem ainda não aceitou esta versão vê as caixinhas antes de usar */
  function conferir() {
    var logado = false;
    try { logado = !!localStorage.getItem('pfsync_session') && Number(localStorage.getItem('pfsync_exp') || 0) > Date.now(); } catch (e) {}
    if (!emDia(logado)) pedir({ saude: logado, como: logado ? 'caixinha_atualizacao' : 'caixinha_entrada' });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', conferir); else setTimeout(conferir, 0);
})();
