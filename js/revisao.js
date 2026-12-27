/* revisao.js — PROFIT v33: revisão da semana
   A pessoa escolhe um dia da semana. Nesse dia (e nos 2 seguintes, se não abrir o app antes)
   o Início mostra um cartão curto com o que ela registrou nos 7 dias anteriores.
   Pesar é opcional. Não compara peso nem calorias com a meta, de propósito: é só um olhar na semana.
   Guarda, sempre junto da conta:
     profit_revisao_dia   "0" (domingo) a "6" (sábado), ou "nao"
     profit_revisao_feita data da última revisão concluída ou dispensada
     profit_revisoes      v34: um registro por revisão CONCLUÍDA, separado do diário.
                          Todos os planos guardam; só o Pro vê e compara. Desligada: não guarda nem mostra. */
(function () {
  'use strict';
  var KDIA = 'profit_revisao_dia', KFEITA = 'profit_revisao_feita', KREG = 'profit_revisoes', TOLERA = 2;
  var DIAS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
  var CURTO = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  function $(id) { return document.getElementById(id); }
  function ler(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }
  function gravar(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }
  function esc(t) { return String(t).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function iso(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function somar(d, n) { return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12); }   // meio-dia: sem susto na virada
  function br(d) { return String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0'); }
  function hoje() { return somar(new Date(), 0); }
  function plural(n, um, varios) { return n + ' ' + (n === 1 ? um : varios); }

  function dia() { var v = ler(KDIA); return /^[0-6]$/.test(v) ? Number(v) : null; }
  function ultimoDia(d) { var h = hoje(); return somar(h, -((h.getDay() - d + 7) % 7)); }   // o dia escolhido mais recente, hoje incluído

  function pendenteEm(alvo) { var f = ler(KFEITA); return !(f >= iso(alvo) && f <= iso(hoje())); }   // data no futuro (relógio esteve errado) não conta

  /* data da revisão que está esperando, ou null */
  function pendente() {
    var d = dia();
    if (d === null) return null;
    var alvo = ultimoDia(d);
    if (iso(alvo) < iso(somar(hoje(), -TOLERA)) || !pendenteEm(alvo)) return null;
    return alvo;
  }

  function escolher(v) {
    if (v !== 'nao') {
      var alvo = ultimoDia(Number(v));
      // escolher um dia que já passou nesta semana não cobra nada para trás
      if (iso(alvo) < iso(hoje()) && pendenteEm(alvo)) gravar(KFEITA, iso(alvo));
    }
    gravar(KDIA, v);
    render(); config();
  }

  function resumo(alvo) {
    var ini = somar(alvo, -7), fim = somar(alvo, -1), r = { ini: ini, fim: fim, dias: 0, itens: 0, refeicoes: 0, agua: 0, top: '' }, cont = {};
    var h = typeof historico === 'object' && historico || {}, a = typeof agua === 'object' && agua || {};
    for (var i = 0; i < 7; i++) {
      var k = iso(somar(ini, i)), lista = Array.isArray(h[k]) ? h[k].filter(Boolean) : [], ref = {};
      if (lista.length) r.dias++;
      lista.forEach(function (x) {
        r.itens++; ref['r' + x.refeicao] = 1;
        if (x.alimento) { var n = 'n' + x.alimento; cont[n] = (cont[n] || 0) + 1; }
      });
      r.refeicoes += Object.keys(ref).length;
      if (Number(a[k]) > 0) r.agua++;
    }
    var topo = Object.keys(cont).sort(function (x, y) { return cont[y] - cont[x]; })[0];
    if (topo && cont[topo] > 1) r.top = topo.slice(1);
    return r;
  }

  /* ---------- v34: registros das revisões ---------- */
  function num(v, max) { v = Number(v); return v > 0 && v <= max ? v : 0; }
  function registros() {
    var o = null, r = [];
    try { o = JSON.parse(ler(KREG) || '{}'); } catch (e) {}
    if (!o || typeof o !== 'object' || Array.isArray(o)) return r;
    Object.keys(o).sort().reverse().forEach(function (k) {
      var x = o[k], m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(k);
      if (!m || !x || typeof x !== 'object') return;
      var alvo = new Date(+m[1], +m[2] - 1, +m[3], 12);
      if (iso(alvo) !== k) return;
      r.push({ k: k, ini: somar(alvo, -7), fim: somar(alvo, -1), dias: num(x.dias, 7), refeicoes: num(x.refeicoes, 999),
        itens: num(x.itens, 9999), agua: num(x.agua, 7), top: typeof x.top === 'string' ? x.top.slice(0, 80) : '', peso: num(x.peso, 400) });
    });
    return r;
  }
  function registrar(alvo) {
    var o = null, r = resumo(alvo), p = typeof pesos === 'object' && pesos ? num(pesos[iso(hoje())], 400) : 0;
    try { o = JSON.parse(ler(KREG) || '{}'); } catch (e) {}
    if (!o || typeof o !== 'object' || Array.isArray(o)) o = {};
    var x = { dias: r.dias, refeicoes: r.refeicoes, itens: r.itens, agua: r.agua };
    if (r.top) x.top = r.top.slice(0, 80);
    if (p) x.peso = p;
    o[iso(alvo)] = x;
    return gravar(KREG, JSON.stringify(o));
  }
  function pro() { return typeof planoAtual === 'function' && planoAtual().plano !== 'free'; }
  function semana(r) { return br(r.ini) + ' a ' + br(r.fim) + '/' + String(r.fim.getFullYear()).slice(2); }
  var LINHAS = [
    ['📅 Dias com registro', function (r) { return r.dias + ' de 7'; }], ['🍽️ Refeições', function (r) { return r.refeicoes; }],
    ['🥗 Alimentos', function (r) { return r.itens; }], ['💧 Dias com água', function (r) { return r.agua || '–'; }],
    ['⭐ Mais presente', function (r) { return r.top ? esc(r.top) : '–'; }],
    ['⚖️ Peso', function (r) { return r.peso ? String(r.peso).replace('.', ',') + ' kg' : '–'; }]
  ];
  var semA = '', semB = '';   // semanas escolhidas na comparação

  function historicoRevisoes() {
    var c = $('revisoesCard');
    if (!c) return;
    var l = dia() === null ? [] : registros();
    if (!l.length) { c.innerHTML = ''; c.style.display = 'none'; return; }
    c.style.display = '';
    var titulo = '<div class="card-title">🗓️ Suas revisões da semana</div>';
    if (!pro()) {
      c.innerHTML = titulo + '<div class="rev-txt">🔒 <b>' + plural(l.length, 'revisão guardada', 'revisões guardadas') + '</b>. Ver e comparar uma semana com a outra é do PROFIT Pro.</div>' +
        '<button type="button" class="btn btn-light rev-full" data-rev="pro">⭐ Conhecer o Pro</button>';
      return;
    }
    function achar(k) { return l.filter(function (r) { return r.k === k; })[0]; }
    var b = achar(semB) || l[0], a = achar(semA) || l[Math.min(l.indexOf(b) + 1, l.length - 1)];
    function lista(id, nome, r) {
      return '<select class="select-small" id="' + id + '" aria-label="' + nome + '">' + l.map(function (x) {
        return '<option value="' + x.k + '"' + (x === r ? ' selected' : '') + '>' + semana(x) + '</option>'; }).join('') + '</select>';
    }
    function coluna(r) { return '<th scope="col">' + br(r.ini) + ' a ' + br(r.fim) + '</th>'; }
    var dois = l.length > 1;
    c.innerHTML = titulo + '<div class="rev-txt">' + (dois ? 'Escolha duas semanas para ver lado a lado.' : 'Primeira semana guardada. Na próxima revisão você já compara as duas.') + '</div>' +
      (dois ? '<div class="rev-acoes">' + lista('revSemA', 'Primeira semana', a) + lista('revSemB', 'Segunda semana', b) + '</div>' : '') +
      '<table class="rev-tab"><thead><tr><td></td>' + (dois ? coluna(a) : '') + coluna(b) + '</tr></thead><tbody>' +
      LINHAS.map(function (x) { return '<tr><th scope="row">' + x[0] + '</th>' + (dois ? '<td>' + x[1](a) + '</td>' : '') + '<td>' + x[1](b) + '</td></tr>'; }).join('') + '</tbody></table>' +
      '<div class="small-note rev-nota">' + plural(l.length, 'revisão guardada', 'revisões guardadas') + '. São só os seus registros, sem nota nem meta.</div>';
  }
  document.addEventListener('change', function (e) {
    var id = e.target && e.target.id;
    if (id !== 'revSemA' && id !== 'revSemB') return;
    semA = $('revSemA').value; semB = $('revSemB').value;
    historicoRevisoes();
    if ($(id)) $(id).focus();
  });
  document.addEventListener('profit:plano', function () { render(); });

  function temHistorico() {
    var h = typeof historico === 'object' && historico || {};
    return Object.keys(h).filter(function (k) { return Array.isArray(h[k]) && h[k].length; }).length >= 3;
  }

  function render() {
    var c = $('revisaoCard');
    historicoRevisoes();
    if (!c) return;
    var alvo = pendente(), convite = !ler(KDIA) && temHistorico();
    if (!alvo && !convite) { c.innerHTML = ''; c.style.display = 'none'; c.dataset.vez = ''; return; }
    var vez = alvo ? iso(alvo) : 'convite';
    var digitado = c.dataset.vez === vez && $('revisaoPeso') ? $('revisaoPeso').value : null;   // redesenhar não apaga o que foi digitado
    c.dataset.vez = vez;
    c.style.display = '';
    if (!alvo) {
      c.innerHTML = '<div class="card-title">🗓️ Um dia para olhar a semana?</div>' +
        '<div class="rev-txt">Escolha um dia e o PROFIT mostra um resumo curto do que você registrou. Leva 1 minuto.</div>' +
        '<div class="rev-dias" role="group" aria-label="Dia da revisão">' + CURTO.map(function (n, i) {
          return '<button type="button" class="nf-chip" data-rev-dia="' + i + '" aria-label="' + DIAS[i] + '">' + n + '</button>'; }).join('') + '</div>' +
        '<button type="button" class="btn btn-light rev-full" data-rev-dia="nao">Não, obrigado</button>' +
        '<div class="small-note rev-nota">Dá para mudar depois em Perfil › Configuração.</div>';
      return;
    }
    var r = resumo(alvo), linhas = [];
    linhas.push('📅 <b>' + plural(r.dias, 'dia', 'dias') + '</b> com registro, de 7');
    linhas.push('🍽️ <b>' + plural(r.refeicoes, 'refeição', 'refeições') + '</b> e ' + plural(r.itens, 'alimento', 'alimentos'));
    if (r.agua) linhas.push('💧 Água anotada em <b>' + plural(r.agua, 'dia', 'dias') + '</b>');
    if (r.top) linhas.push('⭐ Mais presente: <b>' + esc(r.top) + '</b>');
    var hojeK = iso(hoje()), p = typeof pesos === 'object' && pesos ? Number(pesos[hojeK]) : 0;
    c.innerHTML = '<div class="card-title">🗓️ Sua semana, ' + br(r.ini) + ' a ' + br(r.fim) + '</div>' +
      (r.dias ? '<ul class="rev-lista"><li>' + linhas.join('</li><li>') + '</li></ul>'
              : '<div class="rev-txt">Não há registros nesses 7 dias, e tudo bem. Você retoma quando quiser. 🌱</div>') +
      '<label class="rev-peso" for="revisaoPeso">⚖️ Peso de hoje, se quiser anotar' +
        '<input class="input" id="revisaoPeso" type="text" inputmode="decimal" autocomplete="off" maxlength="6" placeholder="kg (opcional)" value="' + (p > 0 ? String(p).replace('.', ',') : '') + '"></label>' +
      '<div class="rev-acoes"><button type="button" class="btn btn-light" data-rev="depois">Pular esta</button>' +
        '<button type="button" class="btn btn-green" data-rev="ok">Concluir</button></div>' +
      '<button type="button" class="rev-link" data-rev="evolucao">Ver minha evolução →</button>' +
      '<div class="small-note rev-nota">' + (pro() ? '🗓️ Ao concluir, esta semana entra na comparação, em Evolução.' : '🔒 Ao concluir, esta semana fica guardada. Ver e comparar depois é do Pro.') + '</div>';
    if (digitado !== null) $('revisaoPeso').value = digitado;
  }

  function concluir() {
    var alvo = pendente(), campo = $('revisaoPeso'), t = campo ? campo.value.trim().replace(',', '.') : '';
    if (!alvo) { render(); return; }
    if (t) {
      var v = /^\d{1,3}(\.\d{1,2})?$/.test(t) ? Number(t) : 0;
      if (v < 20 || v > 400) { toast('Confira o peso, por exemplo 72,5. Ou deixe em branco.'); campo.focus(); return; }
      var k = iso(hoje());
      if (Number(pesos[k]) !== v) {
        pesos[k] = v; salvarPesos();
        if (typeof pesoDaData === 'function') pesoDaData();
        if (typeof atualizarTudo === 'function') atualizarTudo();
      }
    }
    var guardou = registrar(alvo);   // antes de marcar como feita, para nunca ficar feita sem registro
    gravar(KFEITA, iso(alvo));
    render();
    toast(guardou ? 'Revisão guardada. Boa semana! 💚' : 'Revisão feita, mas o aparelho está sem espaço para guardar.');
  }

  document.addEventListener('click', function (e) {
    var b = e.target && e.target.closest ? e.target.closest('[data-rev-dia],[data-rev]') : null;
    if (!b) return;
    var d = b.getAttribute('data-rev-dia'), acao = b.getAttribute('data-rev');
    if (d !== null) {
      escolher(d);
      toast(d === 'nao' ? 'Tudo bem. Se mudar de ideia, está na Configuração.' : 'Combinado: revisão ' + (d === '0' || d === '6' ? 'todo ' : 'toda ') + DIAS[d] + '. 🗓️');
    } else if (acao === 'ok') concluir();
    else if (acao === 'depois') { var a = pendente(); if (a) gravar(KFEITA, iso(a)); render(); toast('Sem problema. Até a próxima semana.'); }
    else if (acao === 'pro') mostrarLimitePlano('revisoes');
    else if (acao === 'evolucao' && window.profitIrParaTela) window.profitIrParaTela('evolucao');
  });

  function config() {
    var c = $('configuracaoCard');
    if (!c) return;
    if (!$('revisaoDia')) {
      var l = document.createElement('div');
      l.className = 'switch-row';
      l.innerHTML = '<div class="switch-copy"><div class="switch-title">🗓️ Revisão da semana</div>' +
        '<div class="switch-sub">No dia escolhido, o resumo aparece no Início quando você abre o app. Não avisa com o app fechado.</div></div>' +
        '<select id="revisaoDia" class="select-small" aria-label="Dia da revisão da semana"><option value="nao">Desligada</option>' +
        DIAS.map(function (n, i) { return '<option value="' + i + '">' + n.charAt(0).toUpperCase() + n.slice(1) + '</option>'; }).join('') + '</select>';
      c.appendChild(l);
      $('revisaoDia').addEventListener('change', function (e) {
        escolher(e.target.value);
        toast(e.target.value === 'nao' ? 'Revisão da semana desligada.' : 'Dia da revisão atualizado. 🗓️');
      });
    }
    $('revisaoDia').value = dia() === null ? 'nao' : String(dia());
  }

  /* o app pode ficar aberto de um dia para o outro */
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') render(); });
  window.PROFIT_REVISAO = { pendente: function () { return !!pendente(); }, render: render };
  /* depois de registrar algo, o convite ou o resumo se atualiza */
  if (typeof atualizarTudo === 'function') { var antes = atualizarTudo; atualizarTudo = function () { antes(); render(); }; }
  config(); render();
})();
