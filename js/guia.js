/* guia.js — PROFIT v35: boas-vindas no 1º acesso
   3 passos (objetivo, sobre você, rotina) e a meta sai pronta, com a MESMA conta do Perfil:
   o guia só preenche os campos do Perfil e usa os botões que já existem. Sem fórmula própria.
   Só abre sozinho para quem não tem nenhum dado. Com conta, espera a nuvem responder antes.
   Guarda profit_guia = "feito" ou "pulou" (junto da conta). As respostas ficam só no Perfil, como sempre. */
(function () {
  'use strict';
  var KEY = 'profit_guia', PERFIL = 'profit_nutrition_profile_v31';
  var RASTROS = ['nutri_historico', 'nutri_pesos', 'nutri_agua', 'nutri_alimentos_personalizados', 'nutri_alimentos_favoritos',
    'nutri_meta', 'nutri_meta_agua', 'nutri_nome', PERFIL, 'profit_medidas_v31', 'profit_goal_mode_v33', 'profit_revisao_dia', 'profit_revisoes'];
  var OBJETIVOS = [['perder', '⬇️', 'Emagrecer'], ['manter', '⚖️', 'Manter o peso'], ['ganhar', '⬆️', 'Ganhar massa ou peso']];
  var inicio = Date.now(), timer = null, passo = 0, r = {}, porToque = false;   // porToque: abriu pelo botão do Perfil

  function $(id) { return document.getElementById(id); }
  function ler(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }
  function gravar(v) { try { localStorage.setItem(KEY, v); } catch (e) {} }
  function fmt(v, d) { return Number(v || 0).toLocaleString('pt-BR', { maximumFractionDigits: d || 0 }); }
  function perfil() { try { return JSON.parse(ler(PERFIL) || '{}') || {}; } catch (e) { return {}; } }
  function S() { return window.PROFIT_SYNC || null; }
  function logado() { return !!(S() && S().logado()); }

  /* pessoa nova = nunca viu o guia e não tem nada guardado */
  function novo() {
    return !ler(KEY) && RASTROS.every(function (k) { return ['', '{}', '[]', '""', 'null'].indexOf(ler(k)) >= 0; });
  }
  function aberto() { var m = $('guiaModal'); return !!m && m.classList.contains('show'); }
  function podeAbrir() {
    if (document.body.classList.contains('tela-entrada') || (S() && S().precisaLogin())) return false;
    if (window.PROFIT_TERMOS && !window.PROFIT_TERMOS.emDia(false)) return false;
    // conta antiga em aparelho novo: só decide depois que a nuvem respondeu nesta abertura
    if (logado() && (ler('pfsync_base') === '' || Number(ler('pfsync_last') || 0) < inicio)) return false;
    return !document.querySelector('.modal-backdrop.show,.profit-config-modal.open,.profit-measure-modal.open,.adm-modal.show');
  }
  function tentar() {
    clearTimeout(timer);
    if (aberto() || !novo()) return;
    if (podeAbrir()) abrir(); else timer = setTimeout(tentar, 700);
  }

  function montar() {
    var m = document.createElement('div');
    m.id = 'guiaModal'; m.className = 'modal-backdrop'; m.setAttribute('aria-hidden', 'true');
    m.innerHTML = '<div class="food-modal guia" role="dialog" aria-modal="true" aria-labelledby="guiaTitulo">' +
      '<div class="guia-topo"><div class="guia-pontos" id="guiaPontos"></div><button type="button" class="guia-pular" data-guia="pular">Pular</button></div>' +
      '<div class="guia-titulo" id="guiaTitulo" tabindex="-1"></div><div id="guiaCorpo"></div>' +
      '<div class="guia-erro" id="guiaErro" role="alert"></div><div class="modal-actions" id="guiaAcoes"></div></div>';
    document.body.appendChild(m);
    m.addEventListener('click', clicar);
    m.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); avancar(); return; }
      if (e.key !== 'Tab') return;                      // o foco não sai da janela
      var f = [].filter.call(m.querySelectorAll('button,input'), function (x) { return x.offsetParent; });
      if (e.shiftKey && (document.activeElement === f[0] || document.activeElement === $('guiaTitulo'))) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    });
    return m;
  }
  function abrir(toque) {
    var m = $('guiaModal') || montar();
    porToque = !!toque;
    m.querySelector('.guia-pular').textContent = porToque ? 'Fechar' : 'Pular';
    // quem abre pelo Perfil já pode ter preenchido algum campo lá
    r = { objetivo: '', atividade: '', sexo: ($('perfilSexo') || {}).value || '', idade: ($('perfilIdade') || {}).value || '',
      altura: ($('perfilAltura') || {}).value || '', peso: ($('perfilPesoAtual') || {}).value || '' };
    passo = 1;
    m.classList.add('show'); m.setAttribute('aria-hidden', 'false');
    desenhar();
  }
  function fechar() {
    var m = $('guiaModal');
    r = {}; passo = 0;                                  // nada digitado fica guardado na janela
    if (m) { m.classList.remove('show'); m.setAttribute('aria-hidden', 'true'); $('guiaCorpo').innerHTML = ''; }
    botaoPerfil();
  }

  function opcoes(grupo, lista) {
    return '<div class="guia-lista" role="group" aria-labelledby="guiaTitulo">' + lista.map(function (o) {
      var sim = r[grupo] === o[0];
      return '<button type="button" class="guia-op' + (sim ? ' active' : '') + '" aria-pressed="' + sim + '" data-grupo="' + grupo + '" data-valor="' + o[0] + '">' +
        (o[1] ? '<span aria-hidden="true">' + o[1] + '</span>' : '') + o[2] + '</button>'; }).join('') + '</div>';
  }
  function campo(id, nome, dica, modo) {
    return '<label>' + nome + '<input class="input" id="guia_' + id + '" type="text" inputmode="' + modo + '" autocomplete="off" maxlength="6" placeholder="' + dica + '"></label>';
  }
  function atividades() {                               // as mesmas opções do Perfil
    return [].map.call($('perfilAtividade').options, function (o) { return [o.value, '', o.textContent]; });
  }
  function desenhar() {
    var t, c, a = '<button type="button" class="btn btn-light" data-guia="voltar">Voltar</button>';
    if (passo === 1) {
      t = 'Boas-vindas! 🌱 Qual é o seu objetivo?';
      c = '<div class="guia-txt">São 3 passos rápidos e a sua meta diária sai pronta.</div>' + opcoes('objetivo', OBJETIVOS) +
        (logado() || porToque ? '' : '<div class="small-note guia-nota">Já usa o PROFIT? Toque em Pular e entre com sua conta Google: seus dados voltam.</div>');
      a = '';
    } else if (passo === 2) {
      t = 'Um pouco sobre você';
      c = '<div class="guia-txt">Usamos só para calcular a sua meta. Valores aproximados servem.</div>' +
        '<div class="guia-dois">' + opcoes('sexo', [['f', '', 'Feminino'], ['m', '', 'Masculino']]) + '</div>' +
        '<div class="guia-campos">' + campo('idade', 'Idade', 'anos', 'numeric') + campo('altura', 'Altura', 'cm', 'decimal') + campo('peso', 'Peso', 'kg', 'decimal') + '</div>' +
        '<div class="small-note guia-nota">A fórmula de calorias muda conforme o sexo.</div>';
    } else if (passo === 3) {
      t = 'Como é a sua rotina?';
      c = '<div class="guia-txt">Escolha a que mais parece com uma semana comum.</div>' + opcoes('atividade', atividades());
    } else { resultado(); return; }
    $('guiaTitulo').textContent = t; $('guiaCorpo').innerHTML = c; $('guiaErro').textContent = '';
    $('guiaAcoes').innerHTML = a + '<button type="button" class="btn btn-green" data-guia="avancar">' + (passo === 3 ? 'Ver minha meta' : 'Continuar') + '</button>';
    if (passo === 2) ['idade', 'altura', 'peso'].forEach(function (k) { $('guia_' + k).value = r[k]; });
    topo();
  }
  function topo() {
    $('guiaPontos').innerHTML = passo > 3 ? '' : '<span class="guia-n">Passo ' + passo + ' de 3</span>' + [1, 2, 3].map(function (n) { return '<i class="' + (n <= passo ? 'on' : '') + '"></i>'; }).join('');
    $('guiaModal').querySelector('.guia-topo').style.display = passo > 3 ? 'none' : '';
    $('guiaModal').querySelector('.guia').scrollTop = 0;
    $('guiaTitulo').focus({ preventScroll: true });
  }

  function numero(t) { t = String(t).trim().replace(',', '.'); return /^\d{1,3}(\.\d{1,2})?$/.test(t) ? Number(t) : 0; }
  function erro(t, id) { $('guiaErro').textContent = t; if (id) $('guia_' + id).focus(); $('guiaErro').scrollIntoView({ block: 'nearest' }); return false; }
  function guardarCampos() { if (passo === 2) ['idade', 'altura', 'peso'].forEach(function (k) { r[k] = $('guia_' + k).value; }); }
  /* mesmos limites dos campos do Perfil */
  function valido() {
    if (passo === 1) return r.objetivo ? true : erro('Escolha uma opção para continuar.');
    if (passo === 3) return r.atividade ? true : erro('Escolha uma opção para continuar.');
    guardarCampos();
    var i = numero(r.idade), a = numero(r.altura), p = numero(r.peso);
    if (!r.sexo) return erro('Escolha feminino ou masculino.');
    if (i > 0 && i < 18) return erro('O PROFIT é para maiores de 18 anos.', 'idade');
    if (i < 18 || i > 100 || i % 1) return erro('Confira a idade, em anos. Exemplo: 30.', 'idade');
    if (a > 0 && a < 3) a = Math.round(a * 100);        // 1,74 vira 174
    if (a < 100 || a > 230) return erro('Confira a altura. Exemplo: 170 ou 1,70.', 'altura');
    if (p < 30 || p > 300) return erro('Confira o peso, em kg. Exemplo: 72,5.', 'peso');
    r.idade = String(i); r.altura = String(a); r.peso = String(p);
    return true;
  }
  function avancar() {
    if (!valido()) return;
    if (passo === 3 && !calcular()) { erro('Não deu para calcular agora. Você pode preencher em Perfil.'); return; }
    passo++; desenhar();
  }

  /* preenche o Perfil e usa os botões de lá: salva os dados e calcula a recomendação */
  var meta = null;
  function calcular() {
    var g = document.querySelector('[data-goal-mode="' + r.objetivo + '"]');
    if (g) g.click();
    $('perfilObjetivo').value = r.objetivo === 'perder' ? 'emagrecer' : r.objetivo;
    $('perfilSexo').value = r.sexo; $('perfilIdade').value = r.idade; $('perfilAltura').value = r.altura; $('perfilPesoAtual').value = r.peso;
    $('perfilAtividade').value = r.atividade;
    $('salvarPerfilDadosBtn').click();
    meta = window.PROFIT_RECOMENDACAO.atualizar();
    if ($('toast')) $('toast').classList.remove('show');
    if (!meta) return false;
    gravar('feito');
    return true;
  }

  function resultado() {
    var free = typeof planoAtual === 'function' && planoAtual().plano === 'free';
    var min = (meta.avisos || []).some(function (x) { return /abaixo do mínimo/.test(x); });
    $('guiaTitulo').textContent = 'Sua meta está pronta 🎯';
    $('guiaErro').textContent = '';
    $('guiaCorpo').innerHTML = '<div class="guia-meta"><b>' + fmt(meta.kcal) + '</b> kcal por dia</div>' +
      '<div class="guia-macros"><span>🥩 <b>' + fmt(meta.proteina) + ' g</b>proteína</span><span>🍚 <b>' + fmt(meta.carbo) + ' g</b>carbo</span>' +
        '<span>🥑 <b>' + fmt(meta.gordura) + ' g</b>gordura</span><span>💧 <b>' + fmt(meta.agua, 1) + ' L</b>água</span></div>' +
      (min ? '<div class="guia-txt">Sua conta deu menos que o mínimo do PROFIT, então a meta ficou no mínimo.</div>' : '') +
      (Number(ler('nutri_meta')) !== meta.kcal ? '<div class="guia-erro">O aparelho está sem espaço para guardar. A meta vale só até você fechar o app.</div>' : '') +
      '<div class="small-note guia-nota">É uma estimativa para começar, e você muda quando quiser em Perfil. Não substitui acompanhamento de saúde. ' +
        'Se você está grávida, amamentando ou tem alguma condição de saúde, converse com um profissional antes de seguir a meta.</div>' +
      (free ? '<div class="guia-free"><b>Você está no plano Free</b><ul>' +
        '<li>✅ Diário, peso e meta sem limite</li>' +
        '<li>🥗 Até ' + LIMITE_FREE_ALIMENTOS + ' alimentos próprios</li>' +
        '<li>⭐ Até ' + LIMITE_FREE_FAVORITOS + ' alimentos favoritos</li>' +
        '<li>📊 Até ' + LIMITE_FREE_RELATORIOS + ' resumos por mês, com a conta Google</li></ul></div>' : '');
    $('guiaAcoes').innerHTML = '<button type="button" class="btn btn-light" data-guia="inicio">Ir para o Início</button>' +
      '<button type="button" class="btn btn-green" data-guia="refeicao">Anotar refeição</button>';
    topo();
  }

  function pular() {
    if (passo > 3 || porToque) { fechar(); return; }
    gravar('pulou'); fechar();
    if (typeof toast === 'function') toast('Tudo bem. Quando quiser, está em Perfil. 🌱');
  }
  function clicar(e) {
    if (e.target.id === 'guiaModal' && porToque) { fechar(); return; }   // no 1º acesso, tocar fora não fecha
    var b = e.target.closest ? e.target.closest('button') : null;
    if (!b) return;
    var g = b.getAttribute('data-grupo'), a = b.getAttribute('data-guia');
    if (g) {
      r[g] = b.getAttribute('data-valor'); $('guiaErro').textContent = '';
      [].forEach.call(b.parentNode.children, function (x) { x.classList.toggle('active', x === b); x.setAttribute('aria-pressed', x === b); });
    } else if (a === 'avancar') avancar();
    else if (a === 'voltar') { guardarCampos(); passo--; desenhar(); }
    else if (a === 'pular') pular();
    else if (a === 'inicio' || a === 'refeicao') { fechar(); window.profitIrParaTela(a === 'inicio' ? 'home' : 'alimentacao'); }
  }
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && aberto()) pular(); });

  /* fazer depois: botão no Perfil, só enquanto não houver recomendação calculada */
  function botaoPerfil() {
    var c = $('calcularMetasBtn'), b = $('guiaAbrirBtn'), p = perfil();
    if (!c) return;
    if (!b) {
      b = document.createElement('button');
      b.id = 'guiaAbrirBtn'; b.type = 'button'; b.className = 'btn btn-light'; b.textContent = '✨ Montar em 3 passos';
      b.onclick = abrir;
      c.parentNode.insertBefore(b, c);
    }
    b.style.display = p.kcal || p.pesoMeta ? 'none' : '';
  }
  document.addEventListener('click', function () { setTimeout(botaoPerfil, 50); });

  document.addEventListener('profit:entrada-liberada', function () { inicio = Date.now(); tentar(); });
  document.addEventListener('profit:plano', function () { if (aberto() && S() && S().precisaLogin()) fechar(); });   // saiu da conta no meio: some e não guarda
  window.PROFIT_GUIA = { novo: function () { return aberto() || novo(); }, abrir: function () { abrir(true); } };
  setTimeout(function () { botaoPerfil(); tentar(); }, 600);   // depois que o Perfil terminou de carregar
})();
