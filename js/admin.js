/* PROFIT — Painel Admin (v27)
   Só aparece para a conta admin. Quem decide quem é admin é o servidor (Codigo.gs):
   todo pedido é conferido lá, então esconder/mostrar o botão aqui é só aparência. */
(function () {
  'use strict';

  var S = window.PROFIT_SYNC;
  if (!S || typeof S.api !== 'function') return;

  var PLANOS = { free: 'Free', pro: 'Pro', fundador: 'Fundador', nutri: 'Nutri' };
  var ORIGENS = { '': '—', manual: 'Manual', google_play: 'Google Play', pix: 'Pix', cortesia: 'Cortesia', indicacao: 'Indicação', cupom: 'Cupom' };
  var DIA = 86400000;

  var dados = null;          // último resumo do servidor
  var aba = 'painel';
  var filtroU = 'todos', buscaU = '';
  var filtroA = 'todos', buscaA = '', diasA = 7, pessoaA = '';
  var detalhe = '';          // chave do usuário aberto
  var ocupado = false;

  function q(id) { return document.getElementById(id); }
  function esc(t) {
    return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function inicioHoje() { var d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime(); }
  function dataHora(t) {
    if (!t) return '—';
    return new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });
  }
  function hora(t) { return new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); }
  function quando(t) {
    if (!t) return 'nunca';
    var d = Date.now() - t;
    if (d < 60000) return 'agora';
    if (d < 3600000) return 'há ' + Math.floor(d / 60000) + ' min';
    if (t >= inicioHoje()) return 'hoje ' + hora(t);
    if (t >= inicioHoje() - DIA) return 'ontem ' + hora(t);
    var dias = Math.floor((inicioHoje() - t) / DIA) + 1;
    if (dias < 31) return 'há ' + dias + ' dias';
    return new Date(t).toLocaleDateString('pt-BR');
  }
  function inicial(u) { return ((u.nome || u.email || '?').trim().charAt(0) || '?').toUpperCase(); }
  function pago(u) { return u.plano && u.plano !== 'free'; }
  function diasValidade(u) {
    if (!u.validade || !/^\d{4}-\d{2}-\d{2}$/.test(u.validade)) return null;
    var p = u.validade.split('-');
    var fim = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2])).getTime();
    return Math.round((fim - inicioHoje()) / DIA);
  }
  function novo(u) { return u.criadoEm && u.criadoEm >= Date.now() - 7 * DIA; }
  function ativoHoje(u) { return u.ultimoUso >= inicioHoje(); }
  function parado(u) { return !u.ultimoUso || u.ultimoUso < Date.now() - 7 * DIA; }

  /* ---------- Paradas há 12 meses (v31) ----------
     Prazo citado na Política de Privacidade (item 6). Aqui só mostra: nada é apagado sozinho. */
  function limite12() {
    var d = new Date(), dia = d.getDate();
    d.setFullYear(d.getFullYear() - 1);
    if (d.getDate() !== dia) d.setDate(0);          // 29/02 vira 28/02
    return d.getTime();
  }
  /* último sinal de uso: acesso à nuvem, senão o login, senão o cadastro (0 = nenhuma data) */
  function ultimoSinal(u) {
    var t = Number(u.ultimoUso) || Number(u.ultimoLogin) || Number(u.criadoEm) || 0;
    return t > 0 && t <= Date.now() + DIA ? t : 0;  // data no futuro = data errada
  }
  function situacao12(u) {
    if (u.admin) return '';
    var t = ultimoSinal(u), lim = limite12();
    if (!t) return 'semdata';
    if (t <= lim) return 'parada';
    return t <= lim + 30 * DIA ? 'quase' : '';
  }
  function tempoParado(t) {
    var a = new Date(t), b = new Date();
    var m = (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth();
    var volta = new Date(a.getTime()); volta.setDate(1); volta.setMonth(a.getMonth() + m);
    volta.setDate(Math.min(a.getDate(), new Date(volta.getFullYear(), volta.getMonth() + 1, 0).getDate()));
    if (volta > b) m--;
    var an = Math.floor(m / 12), me = m % 12;
    return [an ? an + (an === 1 ? ' ano' : ' anos') : '', me ? me + (me === 1 ? ' mês' : ' meses') : ''].filter(Boolean).join(' e ');
  }
  function faltam12(t) {
    var n = Math.max(1, Math.ceil((t - limite12()) / DIA));
    return n === 1 ? 'falta 1 dia' : 'faltam ' + n + ' dias';
  }
  function contas(n) { return n + (n === 1 ? ' conta' : ' contas'); }

  /* ---------- Montagem ---------- */
  function montar() {
    if (q('admModal')) return;
    var m = document.createElement('div');
    m.id = 'admModal';
    m.className = 'adm-modal';
    m.setAttribute('role', 'dialog');
    m.setAttribute('aria-modal', 'true');
    m.setAttribute('aria-label', 'Painel admin do PROFIT');
    m.innerHTML =
      '<div class="adm-panel">' +
        '<div class="adm-head">' +
          '<div><div class="adm-title">🛡️ Admin PROFIT</div><div class="adm-sub" id="admSub">Carregando…</div></div>' +
          '<div class="adm-head-btns"><button type="button" class="adm-icon" id="admAtualizar" aria-label="Atualizar">🔄</button>' +
          '<button type="button" class="adm-icon" id="admFechar" aria-label="Fechar">×</button></div>' +
        '</div>' +
        '<div class="adm-tabs" role="tablist">' +
          '<button type="button" data-aba="painel">📊 Painel</button>' +
          '<button type="button" data-aba="usuarios">👥 Usuários</button>' +
          '<button type="button" data-aba="acessos">🔐 Acessos</button>' +
        '</div>' +
        '<div class="adm-msg" id="admMsg" role="status"></div>' +
        '<div class="adm-body" id="admBody"></div>' +
      '</div>';
    document.body.appendChild(m);
    q('admFechar').onclick = fechar;
    q('admAtualizar').onclick = function () { carregar(); };
    m.addEventListener('click', function (e) {
      if (e.target === m) { fechar(); return; }
      var el = e.target.closest('[data-aba],[data-fu],[data-fa],[data-dias],[data-user],[data-acao],[data-voltar],[data-backup]');
      if (!el) return;
      if (el.dataset.aba) { aba = el.dataset.aba; detalhe = ''; pessoaA = ''; render(); }
      else if (el.dataset.fu) { filtroU = el.dataset.fu; render(); }
      else if (el.dataset.fa) { filtroA = el.dataset.fa; render(); }
      else if (el.dataset.dias) { diasA = Number(el.dataset.dias); render(); }
      else if (el.dataset.user) { detalhe = el.dataset.user; aba = 'usuarios'; render(); }
      else if (el.dataset.backup) fazerBackup(el);
      else if (el.dataset.voltar) { detalhe = ''; render(); }
      else if (el.dataset.acao) acao(el.dataset.acao, el.dataset.alvo);
    });
    m.addEventListener('input', function (e) {
      if (e.target.id === 'admBuscaU') { buscaU = e.target.value; renderLista(); }
      if (e.target.id === 'admBuscaA') { buscaA = e.target.value; pessoaA = ''; renderAcessos(true); }
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && m.classList.contains('open')) fechar(); });
  }

  function abrir() {
    montar();
    q('admModal').classList.add('open');
    document.documentElement.classList.add('adm-aberto');
    render();
    carregar();
  }
  function fechar() {
    var m = q('admModal');
    if (m) m.classList.remove('open');
    document.documentElement.classList.remove('adm-aberto');
  }
  function msg(t, tipo) {
    var el = q('admMsg');
    if (!el) return;
    el.textContent = t || '';
    el.className = 'adm-msg' + (t ? ' show ' + (tipo || '') : '');
    if (t && tipo === 'ok') setTimeout(function () { if (el.textContent === t) msg(''); }, 3500);
  }
  function erroTexto(e) {
    return ({
      proibido: 'Esta conta não é a admin do PROFIT.',
      muitas_tentativas: 'Muitos pedidos seguidos. Espere 1 minuto.',
      nao_em_voce: 'Isso não pode ser feito na sua própria conta admin.',
      backup_recente: 'Você acabou de pedir uma cópia. Espere 5 minutos.',
      backup_falhou: 'A cópia falhou. No Apps Script, rode configurarPlanilha e autorize o Drive.',
      nao_encontrado: 'Essa conta não existe mais. Atualize a lista.',
      plano_invalido: 'Plano inválido.', validade_invalida: 'Data de validade inválida.', origem_invalida: 'Origem inválida.',
      acao_invalida: 'O servidor ainda não tem o modo admin. Publique o Codigo.gs v27 (nova versão da implantação).'
    })[e] || 'Não deu certo (' + e + '). Tente de novo.';
  }

  /* ---------- Servidor ---------- */
  function pedir(dadosPedido) {
    return S.api('admin', Object.assign({ session: S.sessao() }, dadosPedido)).then(function (r) {
      if (r && r.error === 'unauthorized') { fechar(); S.sessaoExpirada(); throw new Error('sessao'); }
      return r;
    });
  }
  function carregar() {
    if (ocupado) return;
    ocupado = true;
    q('admSub').textContent = 'Carregando…';
    pedir({ op: 'resumo', dias: 30 }).then(function (r) {
      ocupado = false;
      if (!r.ok) { msg(erroTexto(r.error), 'erro'); q('admSub').textContent = 'Sem dados'; return; }
      dados = r;
      if (/ erro/.test(q('admMsg').className)) msg('');                       // v31: a internet voltou, some o aviso vermelho
      q('admSub').textContent = 'Atualizado às ' + hora(Date.now()) + ' • ' + r.usuarios.length + ' contas';
      if (detalhe && !achar(detalhe)) detalhe = '';
      render();
    }, function (e) {
      ocupado = false;
      if (e && e.message === 'sessao') return;
      msg('Sem conexão com o servidor. Tente de novo.', 'erro');
      q('admSub').textContent = 'Sem conexão';
    });
  }
  function achar(chave) { return dados && dados.usuarios.filter(function (u) { return u.chave === chave; })[0]; }

  function fazerBackup(b) {
    b.disabled = true;
    msg('Copiando a planilha… pode levar até 1 minuto.');
    pedir({ op: 'backup' }).then(function (r) {
      b.disabled = false;
      if (!r.ok) { msg(erroTexto(r.error), 'erro'); return; }
      dados.backup = r.backup; render(); msg('Cópia feita na pasta "Backups PROFIT".', 'ok');
    }, function (e) { b.disabled = false; if (!e || e.message !== 'sessao') msg('Sem resposta do servidor. Atualize para ver se a cópia foi feita.', 'erro'); });
  }

  function acao(tipo, alvo) {
    var u = achar(alvo);
    if (!u) return;
    var nome = u.nome || u.email;
    var pedido = { op: tipo, alvo: alvo };
    if (tipo === 'acessos') { pessoaA = alvo; buscaA = ''; aba = 'acessos'; detalhe = ''; render(); return; }
    if (tipo === 'bloquear' && !confirm('Bloquear ' + nome + '?\n\nA pessoa sai de todos os aparelhos e não consegue entrar até você liberar. Os dados dela ficam guardados.')) return;
    if (tipo === 'liberar' && !confirm('Liberar ' + nome + '? Ela volta a poder entrar.')) return;
    if (tipo === 'sair' && !confirm('Forçar ' + nome + ' a sair de todos os aparelhos?\n\nEla pode entrar de novo com o Google.')) return;
    if (tipo === 'excluir') {
      if (!confirm('Excluir a conta de ' + nome + ' (' + u.email + ')?\n\nApaga os dados da nuvem dessa pessoa. Não dá para desfazer.')) return;
      if (!confirm('Confirmação final: apagar de vez a conta de ' + nome + '?')) return;
      pedido.confirmar = true;
    }
    if (tipo === 'plano') {
      pedido.plano = q('admPlano').value;
      pedido.validade = q('admValidade').value || '';
      pedido.origem = q('admOrigem').value;
      pedido.nutri = q('admNutri').value.trim();
    }
    msg('Salvando…');
    pedir(pedido).then(function (r) {
      if (!r.ok) { msg(erroTexto(r.error), 'erro'); return; }
      msg(({ bloquear: 'Conta bloqueada.', liberar: 'Conta liberada.', sair: 'Saída forçada em todos os aparelhos.',
             excluir: 'Conta excluída.', plano: 'Plano salvo.' })[tipo], 'ok');
      if (tipo === 'excluir') detalhe = '';
      carregar();
    }, function (e) { if (!e || e.message !== 'sessao') msg('Sem conexão. Nada foi alterado.', 'erro'); });
  }

  /* ---------- Telas ---------- */
  function render() {
    var m = q('admModal');
    if (!m) return;
    Array.prototype.forEach.call(m.querySelectorAll('.adm-tabs button'), function (b) {
      b.classList.toggle('on', b.dataset.aba === aba);
    });
    var body = q('admBody');
    if (!dados) { body.innerHTML = '<div class="adm-vazio">⏳ Buscando contas e acessos…</div>'; return; }
    if (aba === 'painel') body.innerHTML = telaPainel();
    else if (aba === 'usuarios') {
      if (detalhe && achar(detalhe)) body.innerHTML = telaDetalhe(achar(detalhe));
      else {
        body.innerHTML = telaUsuarios(); renderLista();
        var fila = body.querySelector('.adm-filtros'), on = fila && fila.querySelector('.on');
        if (on) fila.scrollLeft = on.offsetLeft - fila.offsetLeft - 40;       // v31: filtro escolhido sempre à vista
      }
    } else { body.innerHTML = telaAcessosTopo(); renderAcessos(); }
  }

  function tile(n, rot, cor, filtro) {
    return '<button type="button" class="adm-tile ' + cor + '"' + (filtro ? ' data-aba="usuarios" data-fu-pos="' + filtro + '"' : '') + '>' +
      '<b>' + n + '</b><span>' + rot + '</span></button>';
  }

  function telaPainel() {
    var us = dados.usuarios;
    var hoje = us.filter(ativoHoje).length, novos = us.filter(novo).length, parados = us.filter(parado).length;
    var bloq = us.filter(function (u) { return u.status === 'bloqueado'; }).length;
    var pagos = us.filter(pago).length;
    var h = '<div class="adm-tiles">' +
      tile(us.length, 'Contas', 'c-azul', 'todos') + tile(hoje, 'Ativas hoje', 'c-verde', 'hoje') +
      tile(novos, 'Novas (7 dias)', 'c-roxo', 'novos') + tile(parados, 'Paradas 7+ dias', 'c-amarelo', 'parados') +
      tile(pagos, 'Planos pagos', 'c-ouro', 'pagos') + tile(bloq, 'Bloqueadas', 'c-vermelho', 'bloqueados') +
      '</div>';

    // v31: prazo de 12 meses da política de privacidade
    var n12 = us.filter(function (u) { return situacao12(u) === 'parada'; }).length;
    var quase = us.filter(function (u) { return situacao12(u) === 'quase'; }).length;
    var semData = us.filter(function (u) { return situacao12(u) === 'semdata'; }).length;
    h += '<div class="adm-box' + (n12 ? ' alerta' : '') + '"><div class="adm-box-t">🗓️ Paradas há 12 meses</div>' +
      '<div class="adm-12"><b>' + n12 + '</b><span>' +
        (n12 ? (n12 === 1 ? 'conta passou' : 'contas passaram') + ' do prazo da política' : 'Nenhuma conta passou do prazo da política') +
        (quase ? '<br>⏳ ' + contas(quase) + (quase === 1 ? ' chega' : ' chegam') + ' lá em até 30 dias' : '') +
        (semData ? '<br>❔ ' + contas(semData) + ' sem data de uso' : '') + '</span></div>' +
      '<button type="button" class="adm-link" data-aba="usuarios" data-fu-pos="ano">Ver a lista →</button></div>';

    // entradas por dia (7 dias)
    var dias = [], max = 1;
    for (var i = 6; i >= 0; i--) {
      var ini = inicioHoje() - i * DIA, fim = ini + DIA;
      var n = dados.acessos.filter(function (a) { return usou(a) && a.t >= ini && a.t < fim; }).length;
      var pessoas = {};
      dados.acessos.forEach(function (a) { if (a.t >= ini && a.t < fim && usou(a)) pessoas[a.chave] = 1; });
      dias.push({ ini: ini, n: n, p: Object.keys(pessoas).length });
      if (n > max) max = n;
    }
    h += '<div class="adm-box"><div class="adm-box-t">Acessos nos últimos 7 dias (login ou abriu o app)</div><div class="adm-barras">' +
      dias.map(function (d) {
        var dt = new Date(d.ini);
        return '<div class="adm-barra" title="' + d.n + ' acessos, ' + d.p + ' pessoas"><span class="adm-barra-n">' + d.n + '</span>' +
          '<i style="height:' + Math.max(4, Math.round(d.n / max * 70)) + 'px"></i>' +
          '<span class="adm-barra-d">' + dt.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '') + '</span></div>';
      }).join('') + '</div></div>';

    // planos
    var cont = {};
    var vencidos = 0;
    us.forEach(function (u) { cont[u.plano] = (cont[u.plano] || 0) + 1; if (u.vencido === true) vencidos++; });
    h += '<div class="adm-box"><div class="adm-box-t">Planos</div><div class="adm-chips">' +
      Object.keys(PLANOS).map(function (p) { return '<span class="adm-plano p-' + p + '">' + PLANOS[p] + ' <b>' + (cont[p] || 0) + '</b></span>'; }).join('') +
      (vencidos ? '<span class="adm-plano p-free">Vencidos <b>' + vencidos + '</b></span>' : '') +
      '</div><div class="adm-nota">Free: até 10 alimentos próprios e 2 favoritos (conferido no servidor). Pago vencido volta a Free sozinho e não perde nada. Validade em branco = não vence.</div></div>';

    // vencendo
    var venc = us.filter(function (u) { var d = diasValidade(u); return pago(u) && d !== null && d <= 7; });
    if (venc.length) {
      h += '<div class="adm-box alerta"><div class="adm-box-t">⏰ Planos vencendo ou vencidos</div>' +
        venc.map(function (u) { return linhaUsuario(u); }).join('') + '</div>';
    }

    // v32: backup semanal da planilha
    var bk = dados.backup;
    if (bk) {
      var velho = !bk.ultimo || bk.ultimo < Date.now() - 9 * DIA, falhou = bk.falha > bk.ultimo;
      h += '<div class="adm-box' + (!bk.ativo || velho || falhou ? ' alerta' : '') + '"><div class="adm-box-t">💾 Backup semanal da planilha</div>' +
        '<div class="adm-bk">' + (bk.ativo ? '✅ Ligado: toda segunda, de madrugada' : '⚠️ Desligado: rode <b>configurarPlanilha</b> no Apps Script') +
        '<br>Última cópia: <b>' + (bk.ultimo ? esc(dataHora(bk.ultimo)) : 'nenhuma ainda') + '</b>' +
        (falhou ? '<br>❌ A última tentativa falhou (' + esc(dataHora(bk.falha)) + ')' : '') +
        '</div><button type="button" class="btn btn-light adm-full" data-backup="1" style="margin-top:10px">Fazer cópia agora</button>' +
        '<div class="adm-nota">Ficam as 8 últimas cópias na pasta "Backups PROFIT" do seu Google Drive. Não compartilhe essa pasta: ela tem dados dos usuários.</div></div>';
    }

    // últimos acessos
    h += '<div class="adm-box"><div class="adm-box-t">Últimos acessos</div>' +
      (dados.acessos.slice(0, 6).map(linhaAcesso).join('') || '<div class="adm-vazio">Nenhum acesso ainda.</div>') +
      '<button type="button" class="adm-link" data-aba="acessos">Ver todos os acessos →</button></div>';
    return h;
  }

  function telaUsuarios() {
    var f = [['todos', 'Todas'], ['hoje', 'Ativas hoje'], ['novos', 'Novas'], ['parados', 'Paradas 7+ dias'], ['ano', 'Paradas 12 meses'], ['pagos', 'Pagos'], ['bloqueados', 'Bloqueadas']];
    return '<input type="search" class="adm-busca" id="admBuscaU" placeholder="🔎 Buscar por nome ou email" value="' + esc(buscaU) + '">' +
      '<div class="adm-filtros">' + f.map(function (x) {
        return '<button type="button" data-fu="' + x[0] + '" class="' + (filtroU === x[0] ? 'on' : '') + '">' + x[1] + '</button>';
      }).join('') + '</div><div id="admListaU"></div>';
  }

  function renderLista() {
    var el = q('admListaU');
    if (!el || !dados) return;
    var b = buscaU.trim().toLowerCase();
    var lista = dados.usuarios.filter(function (u) {
      if (b && (u.nome + ' ' + u.email).toLowerCase().indexOf(b) < 0) return false;
      if (filtroU === 'ano') return !!situacao12(u);
      if (filtroU === 'hoje') return ativoHoje(u);
      if (filtroU === 'novos') return novo(u);
      if (filtroU === 'parados') return parado(u);
      if (filtroU === 'pagos') return pago(u);
      if (filtroU === 'bloqueados') return u.status === 'bloqueado';
      return true;
    }).sort(function (a, c) { return (c.ultimoUso || 0) - (a.ultimoUso || 0); });
    if (filtroU === 'ano') { el.innerHTML = lista12(lista); return; }
    el.innerHTML = '<div class="adm-conta">' + lista.length + ' conta' + (lista.length === 1 ? '' : 's') + '</div>' +
      (lista.map(function (u) { return linhaUsuario(u); }).join('') || '<div class="adm-vazio">Ninguém aqui.</div>');
  }

  /* v31: quem passou dos 12 meses, quem está chegando e quem não tem data (mais antigas primeiro) */
  function lista12(lista) {
    lista.sort(function (a, c) { return ultimoSinal(a) - ultimoSinal(c); });
    var so = function (s) { return lista.filter(function (u) { return situacao12(u) === s; }); };
    var parte = function (tit, us, direita) {
      return '<div class="adm-12-t">' + tit + ' <b>' + us.length + '</b></div>' +
        us.map(function (u) { return linhaUsuario(u, direita(u)); }).join('');
    };
    var data = function (u) { return new Date(ultimoSinal(u)).toLocaleDateString('pt-BR'); };
    var par = so('parada'), qua = so('quase'), sem = so('semdata');
    var h = parte('🗓️ Sem uso há 12 meses ou mais', par, function (u) { return 'há ' + tempoParado(ultimoSinal(u)) + '\ndesde ' + data(u); });
    if (!par.length) h += '<div class="adm-vazio">' + (buscaU.trim() ? 'Ninguém com esse nome passou do prazo.' : '✅ Nenhuma conta passou dos 12 meses.') + '</div>';
    if (qua.length) h += parte('⏳ Chegam lá em até 30 dias', qua, function (u) { return faltam12(ultimoSinal(u)) + '\núltimo uso ' + data(u); });
    if (sem.length) h += parte('❔ Sem data de uso', sem, function () { return 'confira antes de decidir'; });
    return h + '<div class="adm-nota">Conta o último acesso à nuvem: login ou app aberto com a conta conectada. Quem usa o PROFIT só no aparelho, ' +
      'sem entrar na conta, também pode aparecer aqui. A política diz que essas contas <b>podem</b> ser excluídas. Nada é apagado sozinho.</div>';
  }

  function selos(u) {
    var s = '';
    if (u.admin) s += '<span class="adm-selo s-admin">admin</span>';
    if (u.status === 'bloqueado') s += '<span class="adm-selo s-bloq">bloqueada</span>';
    if (novo(u)) s += '<span class="adm-selo s-novo">nova</span>';
    if (pago(u)) {
      var d = diasValidade(u);
      s += '<span class="adm-selo p-' + esc(u.plano) + '">' + esc(PLANOS[u.plano] || u.plano) + '</span>';
      if (u.vencido === true || (d !== null && d < 0)) s += '<span class="adm-selo s-bloq">vencido · usa Free</span>';   // v29
      else if (d !== null && d <= 7) s += '<span class="adm-selo s-aviso">vence em ' + d + 'd</span>';
    }
    return s;
  }

  function linhaUsuario(u, direita) {
    var on = ativoHoje(u) ? ' on' : parado(u) ? ' off' : '';
    return '<button type="button" class="adm-user" data-user="' + esc(u.chave) + '">' +
      '<span class="adm-av' + on + '">' + esc(inicial(u)) + '</span>' +
      '<span class="adm-user-txt"><b>' + esc(u.nome || 'Sem nome') + '</b><small>' + esc(u.email) + '</small>' +
      '<span class="adm-selos">' + selos(u) + '</span></span>' +
      '<span class="adm-user-q">' + esc(typeof direita === 'string' ? direita : quando(u.ultimoUso)) + '</span></button>';
  }

  function telaDetalhe(u) {
    var proprio = !!u.admin;
    var opts = function (obj, sel) {
      return Object.keys(obj).map(function (k) { return '<option value="' + esc(k) + '"' + (k === sel ? ' selected' : '') + '>' + esc(obj[k]) + '</option>'; }).join('');
    };
    var info = [
      ['Cadastro', dataHora(u.criadoEm)], ['Último login', dataHora(u.ultimoLogin)],
      ['Último uso', quando(u.ultimoUso) + (situacao12(u) === 'parada' ? ' · parada há ' + tempoParado(ultimoSinal(u)) : '')], ['Aparelho', u.aparelho || '—'],
      ['Sessões abertas', String(u.sessoes || 0)], ['Status', u.status === 'bloqueado' ? '🔒 Bloqueada' : '✅ Ativa'],
      // v29.3: aceite dos termos (versão, data/hora do servidor e como aceitou)
      ['Aceite dos termos', u.aceite ? ('v' + u.aceite.versao + ' · ' + dataHora(u.aceite.em) + (u.aceite.saude ? ' · com saúde' : '') + ' · ' + (u.aceite.como === 'caixinha_login' ? 'caixinha no login' : 'caixinha de atualização')) : '⚠️ ainda não aceitou']
    ];
    var h = '<button type="button" class="adm-link" data-voltar="1">← Voltar para a lista</button>' +
      '<div class="adm-det-head"><span class="adm-av grande">' + esc(inicial(u)) + '</span><div><b>' + esc(u.nome || 'Sem nome') + '</b>' +
      '<small>' + esc(u.email) + '</small><span class="adm-selos">' + selos(u) + '</span></div></div>' +
      '<div class="adm-info">' + info.map(function (i) { return '<div><span>' + i[0] + '</span><b>' + esc(i[1]) + '</b></div>'; }).join('') + '</div>' +
      '<div class="adm-box"><div class="adm-box-t">💳 Plano</div><div class="adm-form">' +
        '<label>Plano<select id="admPlano">' + opts(PLANOS, u.plano) + '</select></label>' +
        '<label>Validade<input type="date" id="admValidade" value="' + esc(u.validade) + '"></label>' +
        '<label>Origem<select id="admOrigem">' + opts(ORIGENS, u.origem) + '</select></label>' +
        '<label>Nutri vinculada<input type="text" id="admNutri" maxlength="120" placeholder="email ou nome" value="' + esc(u.nutri) + '"></label>' +
      '</div><button type="button" class="btn btn-green adm-full" data-acao="plano" data-alvo="' + esc(u.chave) + '">Salvar plano</button></div>' +
      '<div class="adm-box"><div class="adm-box-t">⚙️ Conta</div><div class="adm-acoes">' +
        '<button type="button" class="btn btn-light" data-acao="acessos" data-alvo="' + esc(u.chave) + '">🔐 Ver acessos</button>';
    if (!proprio) {
      h += '<button type="button" class="btn btn-light" data-acao="sair" data-alvo="' + esc(u.chave) + '">🚪 Forçar sair</button>' +
        (u.status === 'bloqueado'
          ? '<button type="button" class="btn btn-green" data-acao="liberar" data-alvo="' + esc(u.chave) + '">🔓 Liberar</button>'
          : '<button type="button" class="btn btn-light adm-warn" data-acao="bloquear" data-alvo="' + esc(u.chave) + '">🔒 Bloquear</button>') +
        '</div><button type="button" class="btn btn-danger adm-full" data-acao="excluir" data-alvo="' + esc(u.chave) + '">🗑️ Excluir conta e dados</button>';
    } else {
      h += '</div><div class="adm-nota">Esta é a sua conta admin: ela não pode ser bloqueada nem excluída por aqui.</div>';
    }
    return h + '</div>';
  }

  function telaAcessosTopo() {
    var f = [['todos', 'Todos'], ['entrou', '✅ Entrou'], ['abriu', '📱 Abriu o app'], ['barrado', '⛔ Barrado'], ['admin', '🛡️ Ações admin']];
    var p = pessoaA && achar(pessoaA);
    return (p ? '<div class="adm-pessoa">Acessos de <b>' + esc(p.nome || p.email) + '</b> <button type="button" class="adm-link" data-aba="acessos">✕ ver todos</button></div>'
              : '<input type="search" class="adm-busca" id="admBuscaA" placeholder="🔎 Filtrar por pessoa" value="' + esc(buscaA) + '">') +
      '<div class="adm-filtros">' + f.map(function (x) {
        return '<button type="button" data-fa="' + x[0] + '" class="' + (filtroA === x[0] ? 'on' : '') + '">' + x[1] + '</button>';
      }).join('') + '<span class="adm-sep"></span>' +
      [7, 30].map(function (d) { return '<button type="button" data-dias="' + d + '" class="' + (diasA === d ? 'on' : '') + '">' + d + ' dias</button>'; }).join('') +
      '</div><div id="admListaA"></div>';
  }

  function tipoAcesso(r) { return r === 'entrou' ? 'entrou' : r === 'barrado' ? 'barrado' : r === 'abriu o app' ? 'abriu' : 'admin'; }
  function usou(a) { return a.resultado === 'entrou' || a.resultado === 'abriu o app'; }   // v29.2

  function renderAcessos() {
    var el = q('admListaA');
    if (!el || !dados) return;
    var corte = Date.now() - diasA * DIA, b = buscaA.trim().toLowerCase();
    var lista = dados.acessos.filter(function (a) {
      if (a.t < corte) return false;
      if (pessoaA && a.chave !== pessoaA) return false;
      if (b && (a.nome + ' ' + a.email).toLowerCase().indexOf(b) < 0) return false;
      return filtroA === 'todos' || tipoAcesso(a.resultado) === filtroA;
    });
    var h = '<div class="adm-conta">' + lista.length + ' registro' + (lista.length === 1 ? '' : 's') + '</div>', dia = '';
    lista.slice(0, 400).forEach(function (a) {
      var d = new Date(a.t).toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit' });
      if (d !== dia) { dia = d; h += '<div class="adm-dia">' + esc(d) + '</div>'; }
      h += linhaAcesso(a);
    });
    if (lista.length > 400) h += '<div class="adm-nota">Mostrando os 400 mais recentes.</div>';
    el.innerHTML = lista.length ? h : '<div class="adm-vazio">Nenhum acesso nesse filtro.</div>';
  }

  function linhaAcesso(a) {
    var tipo = tipoAcesso(a.resultado);
    var ic = tipo === 'entrou' ? '✅' : tipo === 'barrado' ? '⛔' : tipo === 'abriu' ? '📱' : '🛡️';
    var existe = !!achar(a.chave);
    return '<' + (existe ? 'button type="button" data-user="' + esc(a.chave) + '"' : 'div') + ' class="adm-acesso t-' + tipo + '">' +
      '<span class="adm-ac-ic">' + ic + '</span>' +
      '<span class="adm-ac-txt"><b>' + esc(a.nome || a.email || 'Conta') + '</b><small>' + esc(a.resultado) + (a.aparelho ? ' · ' + esc(a.aparelho) : '') + '</small></span>' +
      '<span class="adm-ac-h">' + esc(quando(a.t)) + '</span></' + (existe ? 'button' : 'div') + '>';
  }

  /* Atalhos dos números do painel para a lista filtrada */
  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('[data-fu-pos]');
    if (t) { filtroU = t.getAttribute('data-fu-pos'); buscaU = ''; }   // v31: busca antiga não esconde contas
  }, true);

  var btn = q('adminAbrirBtn');
  if (btn) btn.addEventListener('click', abrir);
  window.PROFIT_ADMIN = { abrir: abrir };
})();
