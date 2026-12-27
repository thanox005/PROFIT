/* PROFIT — Login Google + sincronização com o Apps Script.
   O app continua salvando no localStorage (funciona offline); a nuvem é cópia/sincronização. */
(function () {
  'use strict';

  var CFG = window.PROFIT_CLOUD || {};
  var LS = window.localStorage;
  var setOrig = Storage.prototype.setItem;
  var removeOrig = Storage.prototype.removeItem;

  function q(id) { return document.getElementById(id); }
  function aviso(t) { try { if (typeof window.toast === 'function') window.toast(t); } catch (e) {} }
  function get(k) { try { return LS.getItem(k); } catch (e) { return null; } }
  function put(k, v) { try { setOrig.call(LS, k, String(v)); } catch (e) {} }
  function del(k) { try { removeOrig.call(LS, k); } catch (e) {} }

  var ESTADO = ['pfsync_session', 'pfsync_exp', 'pfsync_user', 'pfsync_base', 'pfsync_hash', 'pfsync_last', 'pfsync_baseidx'];
  var EXCLUI = [/^profit_backup_prompted_/, /^nutri_tela_atual$/];

  function deveSincronizar(k) {
    return typeof k === 'string' && (k.indexOf('nutri_') === 0 || k.indexOf('profit_') === 0) &&
      !EXCLUI.some(function (r) { return r.test(k); });
  }
  function configOk() {
    return !!CFG.apiUrl && /^https:\/\/script\.google\.com\//.test(CFG.apiUrl) &&
      !!CFG.clientId && CFG.clientId.indexOf('COLE') !== 0;
  }
  function logado() { return !!get('pfsync_session') && Number(get('pfsync_exp') || 0) > Date.now(); }

  function snapshot() {
    var o = {};
    for (var i = 0; i < LS.length; i++) {
      var k = LS.key(i);
      if (deveSincronizar(k)) o[k] = LS.getItem(k);
    }
    return o;
  }
  function hash(o) {
    var s = Object.keys(o).sort().map(function (k) { return k + '=' + o[k]; }).join('\u0001');
    var h = 5381;
    for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    return h + ':' + s.length;
  }
  function sanear(o) {
    var out = {};
    if (!o || typeof o !== 'object') return out;
    Object.keys(o).forEach(function (k) {
      if (deveSincronizar(k) && typeof o[k] === 'string') out[k] = o[k];
    });
    return out;
  }

  /* ---------- Mesclagem (nunca apaga: junta os dois lados) ---------- */
  function parse(v) { try { return JSON.parse(v); } catch (e) { return undefined; } }
  function isObj(x) { return !!x && typeof x === 'object' && !Array.isArray(x); }
  function cmp(a, b) {
    if (typeof a === 'number' && typeof b === 'number') return a - b;
    a = String(a); b = String(b);
    return a < b ? -1 : a > b ? 1 : 0;
  }
  function primitivos(arr) { return arr.every(function (e) { return e === null || typeof e !== 'object'; }); }


  /* ---------- v26: mesclagem em 3 vias (nuvem x aparelho x última sincronização) ----------
     Guarda um "índice" da última sincronização (hash de cada chave e de cada alimento por id).
     Assim dá para saber quem mudou o quê: o que só a nuvem mudou vem da nuvem, o que só o
     aparelho mudou vem do aparelho, alimento apagado não volta e alimento novo não some. */
  function hs(t) {
    t = String(t); var h = 5381;
    for (var i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0;
    return (h >>> 0).toString(36) + '.' + t.length;
  }
  function temId(e) { return isObj(e) && (typeof e.id === 'number' || typeof e.id === 'string'); }
  function colecao(p) {
    if (Array.isArray(p)) {
      if (!p.every(temId)) return null;
      return { tipo: 'arr', subs: [], itens: p.map(function (e) { return ['i' + e.id, '', e]; }) };
    }
    if (isObj(p)) {
      var subs = Object.keys(p), itens = [];
      for (var i = 0; i < subs.length; i++) {
        var v = p[subs[i]];
        if (!Array.isArray(v) || !v.every(temId)) return null;
        v.forEach(function (e) { itens.push([subs[i] + '\u0001' + e.id, subs[i], e]); });
      }
      return { tipo: 'obj', subs: subs, itens: itens };
    }
    return null;
  }
  function idxDe(obj) {
    var out = {};
    Object.keys(obj).forEach(function (k) {
      var c = colecao(parse(obj[k])), i = null;
      if (c) { i = {}; c.itens.forEach(function (x) { i[x[0]] = hs(JSON.stringify(x[2])); }); }
      out[k] = { h: hs(obj[k]), i: i };
    });
    return out;
  }
  /* bi = índice dos itens na última sincronização ({} quando não existe); prefLocal decide empate */
  function mergeColecao(cloud, local, bi, prefLocal) {
    var pc = colecao(parse(cloud)), pl = colecao(parse(local));
    if (!pc || !pl || pc.tipo !== pl.tipo) return null;
    var mc = {}, ml = {}, ordem = [], visto = {};
    pc.itens.forEach(function (x) { mc[x[0]] = x; if (!visto[x[0]]) { visto[x[0]] = 1; ordem.push(x[0]); } });
    pl.itens.forEach(function (x) { ml[x[0]] = x; if (!visto[x[0]]) { visto[x[0]] = 1; ordem.push(x[0]); } });
    var fica = [];
    ordem.forEach(function (key) {
      var xc = mc[key], xl = ml[key], b = bi[key];
      if (xc && xl) {
        var hc = hs(JSON.stringify(xc[2])), hl = hs(JSON.stringify(xl[2]));
        if (hc === hl || b === hl) fica.push(xc);          // aparelho não mexeu: vale a nuvem
        else if (b === hc) fica.push(xl);                   // nuvem não mexeu: vale o aparelho
        else fica.push(prefLocal ? xl : xc);                // os dois editaram o mesmo item
      } else if (xc) {
        if (b === undefined || b !== hs(JSON.stringify(xc[2]))) fica.push(xc); // novo na nuvem (ou editado lá)
      } else {
        if (b === undefined || b !== hs(JSON.stringify(xl[2]))) fica.push(xl); // novo no aparelho (ou editado aqui)
      }
    });
    if (pc.tipo === 'arr') return JSON.stringify(fica.map(function (x) { return x[2]; }));
    var res = {};
    pc.subs.concat(pl.subs).forEach(function (s) { res[s] = []; });
    fica.forEach(function (x) { res[x[1]].push(x[2]); });
    Object.keys(res).forEach(function (s) {           // dia que ficou vazio porque alguém apagou tudo: some
      if (!res[s].length && !(pc.subs.indexOf(s) >= 0 && pl.subs.indexOf(s) >= 0)) delete res[s];
    });
    return JSON.stringify(res);
  }
  function mesclar3(cloud, local, base) {
    var out = {}, feitas = {};
    Object.keys(cloud).concat(Object.keys(local), Object.keys(base)).forEach(function (k) {
      if (feitas[k]) return; feitas[k] = 1;
      var inC = k in cloud, inL = k in local, b = base[k];
      if (inC && inL && cloud[k] === local[k]) { out[k] = local[k]; return; }
      if (!b) {                                          // chave nova dos dois lados
        if (inC && inL) out[k] = mergeValor(cloud[k], local[k], true);
        else if (inL || inC) out[k] = inL ? local[k] : cloud[k];
        return;
      }
      var cMud = !inC || hs(cloud[k]) !== b.h, lMud = !inL || hs(local[k]) !== b.h;
      if (!lMud) { if (inC) out[k] = cloud[k]; return; }  // só a nuvem mudou (ou apagou)
      if (!cMud) { if (inL) out[k] = local[k]; return; }  // só o aparelho mudou (ou apagou)
      if (!inC || !inL) { out[k] = inL ? local[k] : cloud[k]; return; }
      out[k] = (b.i && mergeColecao(cloud[k], local[k], b.i, true)) || mergeValor(cloud[k], local[k], true);
    });
    return out;
  }
  function mergeValor(cloud, local, prefLocal) {
    var juntos = mergeColecao(cloud, local, {}, prefLocal);   // v26: alimentos por id, nada some
    if (juntos !== null) return juntos;
    var pa = parse(cloud), pb = parse(local);
    if (isObj(pa) && isObj(pb)) {
      var out = Object.assign({}, pa);
      Object.keys(pb).forEach(function (k) {
        var x = pa[k], y = pb[k];
        if (Array.isArray(x) && Array.isArray(y) && primitivos(x.concat(y))) {
          out[k] = Array.from(new Set(x.concat(y))).sort(cmp);
        } else if (k in pa) {
          out[k] = prefLocal ? y : x;
        } else {
          out[k] = y;
        }
      });
      return JSON.stringify(out);
    }
    if (Array.isArray(pa) && Array.isArray(pb)) {
      var vistos = {}, res = [];
      (prefLocal ? pb.concat(pa) : pa.concat(pb)).forEach(function (e) {
        var id = (e && typeof e === 'object' && e.id !== undefined) ? 'id:' + e.id : 'js:' + JSON.stringify(e);
        if (!vistos[id]) { vistos[id] = 1; res.push(e); }
      });
      return JSON.stringify(res);
    }
    return prefLocal ? local : cloud;
  }
  function mesclar(cloud, local, prefLocal) {
    var out = {};
    var chaves = Object.keys(cloud).concat(Object.keys(local));
    chaves.forEach(function (k) {
      if (k in out) return;
      if (!(k in local)) out[k] = cloud[k];
      else if (!(k in cloud)) out[k] = local[k];
      else out[k] = cloud[k] === local[k] ? local[k] : mergeValor(cloud[k], local[k], prefLocal);
    });
    return out;
  }
  function aplicarLocal(obj) {
    Object.keys(snapshot()).forEach(function (k) { if (!(k in obj)) removeOrig.call(LS, k); });  // v26: apagado em outro aparelho
    Object.keys(obj).forEach(function (k) {
      if (deveSincronizar(k) && typeof obj[k] === 'string') setOrig.call(LS, k, obj[k]);
    });
  }

  /* ---------- Rede ---------- */
  function api(action, payload) {
    var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    var t = ctrl ? setTimeout(function () { ctrl.abort(); }, 30000) : null;
    return fetch(CFG.apiUrl, {
      method: 'POST',                       // sem cabeçalhos: evita o preflight do CORS
      body: JSON.stringify(Object.assign({ action: action }, payload || {})),
      signal: ctrl ? ctrl.signal : undefined
    }).then(function (r) { return r.json(); })
      .then(function (j) { if (t) clearTimeout(t); return j; },
            function (e) { if (t) clearTimeout(t); throw e; });
  }

  /* ---------- Sincronização ---------- */
  var timer = null, andando = false, repetir = false, avisoPlano = false;

  function agendar(ms, motivo) {
    if (!configOk() || !logado()) return;
    clearTimeout(timer);
    timer = setTimeout(function () { sincronizar(motivo || 'auto'); }, ms || 4000);
  }
  function marcar(base, h, obj) {
    put('pfsync_base', base); put('pfsync_hash', h);
    if (obj) { try { put('pfsync_baseidx', JSON.stringify(idxDe(obj))); } catch (e) { del('pfsync_baseidx'); } }
  }

  /* v29: devolve true quando o servidor ajustou algo pelo plano (o app recarrega com a versão do servidor) */
  /* v29.3: o servidor só guarda na nuvem com o aceite dos termos + dados de saúde */
  var tentouAceite = false;
  var motivoAtual = '';
  async function garantirAceite() {
    var T = window.PROFIT_TERMOS;
    if (!T || tentouAceite) return false;
    tentouAceite = true;
    var ok = await T.pedir({ saude: true, como: 'caixinha_atualizacao', auto: motivoAtual !== 'manual' });
    if (!ok) return false;
    try {
      var r = await api('aceite', { session: get('pfsync_session'), aceite: T.pacote('caixinha_atualizacao'), aparelho: aparelho() });
      return !!(r && r.ok);
    } catch (e) { tentouAceite = false; return false; }
  }

  function enviar(obj, base) {
    return api('push', { session: get('pfsync_session'), data: obj, base: base }).then(async function (r) {
      if (r.error === 'unauthorized') { sessaoExpirada(); throw new Error('unauthorized'); }
      if (r.error === 'conflict') { repetir = true; return false; }
      if (r.error === 'aceite_necessario') {
        if (await garantirAceite()) { repetir = true; return false; }
        throw new Error('aceite');
      }
      if (!r.ok) throw new Error(r.error || 'falha_envio');
      if (r.ajustado && isObj(r.fixo)) {
        Object.keys(r.fixo).forEach(function (k) {
          if (!deveSincronizar(k)) return;
          if (typeof r.fixo[k] === 'string') setOrig.call(LS, k, r.fixo[k]); else removeOrig.call(LS, k);
        });
        if (r.plano) guardarPlano(r);
        var atual = snapshot();
        marcar(r.updatedAt, hash(atual), atual);
        avisoPlano = Object.keys(r.fixo).indexOf('nutri_alimentos_personalizados') >= 0 ? 'alimentos' : 'favoritos';   // v32
        return true;
      }
      marcar(r.updatedAt, hash(obj), obj);
      return false;
    });
  }

  async function sincronizar(motivo) {
    if (!configOk() || !logado()) return;
    if (motivo === 'manual') tentouAceite = false;   // v29.3: "Sincronizar agora" pergunta a autorização de novo
    motivoAtual = motivo || '';
    if (andando) { repetir = true; return; }
    if (motivo === 'auto' && get('pfsync_base') !== null && hash(snapshot()) === get('pfsync_hash')) return;

    andando = true;
    setStatus('Sincronizando…');
    var recarregar = false;
    try {
      var pull = await api('pull', { session: get('pfsync_session'), aparelho: aparelho() });   // v29.2: registra "abriu o app" 
      if (pull.error === 'unauthorized') { sessaoExpirada(); return; }
      if (!pull.ok) throw new Error(pull.error || 'falha');

      var local = snapshot();
      var hLocal = hash(local);
      var base = get('pfsync_base');
      var temLocal = Object.keys(local).length > 0;

      if (!pull.exists) {
        if (temLocal) { if (await enviar(local, 0)) recarregar = true; } else marcar(0, hLocal, local);
      } else {
        var cloud = sanear(JSON.parse(pull.data));
        if (base !== null && Number(base) === Number(pull.updatedAt)) {
          if (hLocal !== get('pfsync_hash')) { if (await enviar(local, pull.updatedAt)) recarregar = true; }
          else marcar(pull.updatedAt, hLocal, local);
        } else {
          var merged;
          if (!temLocal) merged = cloud;
          else {
            var primeiro = (base === null);
            if (primeiro && !confirm('Encontramos dados desta conta na nuvem e também dados neste aparelho.\n\nOK = juntar os dois (nada será apagado)\nCancelar = não entrar agora')) {
              await sairLocal(false);
              return;
            }
            if (primeiro) merged = mesclar(cloud, local, false);
            else if (hLocal === get('pfsync_hash')) merged = cloud;   // v26: aparelho não mudou nada: vale a nuvem
            else {
              var bidx = parse(get('pfsync_baseidx'));
              merged = isObj(bidx) ? mesclar3(cloud, local, bidx) : mesclar(cloud, local, true);
            }
          }
          if (hash(merged) !== hLocal) { aplicarLocal(merged); recarregar = true; }
          local = snapshot();
          if (hash(local) !== hash(cloud)) { if (await enviar(local, pull.updatedAt)) recarregar = true; }
          else marcar(pull.updatedAt, hash(local), local);
        }
      }
      put('pfsync_last', Date.now());
      setStatus();
      if (recarregar) {
        var porPlano = avisoPlano; avisoPlano = false;
        aviso(porPlano === 'favoritos' ? 'Plano Free: cabem 2 favoritos. Ficaram os que já estavam na nuvem.'
          : porPlano ? 'Plano Free: até ' + LIMITE_FREE + ' alimentos próprios. Os extras não foram salvos na nuvem.' : 'Dados atualizados da nuvem. ☁️');
        setTimeout(function () { location.reload(); }, porPlano ? 2500 : 700);
      }
    } catch (e) {
      if (e && e.message === 'aceite') {
        setStatus('☁️ Nuvem pausada: falta autorizar os dados de saúde. Seus dados continuam neste aparelho.');
      } else if (!e || e.message !== 'unauthorized') {
        console.warn('PROFIT sync:', e);
        setStatus('Sem conexão ou falha ao sincronizar. Seus dados continuam salvos neste aparelho.');
      }
    } finally {
      andando = false;
      if (repetir) { repetir = false; agendar(1500, 'retry'); }
    }
  }

  /* ---------- Sessão / login ---------- */
  function limparSessaoLocal() { ESTADO.forEach(del); try { sessionStorage.removeItem('pfsync_offline'); } catch (e) {} }
  function removerDadosLocais() {
    Object.keys(snapshot()).forEach(function (k) { removeOrig.call(LS, k); });
    del('pfsync_owner');
  }
  function sessaoExpirada() {
    limparSessaoLocal();
    aviso('Sua sessão expirou. Entre novamente.');
    renderUI();
    iniciarGoogle(0);
  }
  async function sairLocal(removerDados) {
    try { if (get('pfsync_session')) await api('logout', { session: get('pfsync_session') }); } catch (e) {}
    limparSessaoLocal();
    if (removerDados) removerDadosLocais();
    renderUI();
    iniciarGoogle(0);
    if (removerDados) setTimeout(function () { location.reload(); }, 500);
  }

  async function aoReceberCredencial(resp) {
    if (!resp || !resp.credential) return;
    // v29.3: caixinhas antes de criar a conta na nuvem (termos + dados de saúde)
    var T = window.PROFIT_TERMOS;
    if (T && !T.emDia(true)) {
      var aceitou = await T.pedir({ saude: true, como: 'caixinha_login' });
      if (!aceitou) { setAviso('Sem a autorização dos dados de saúde, o PROFIT continua só neste aparelho.'); return; }
    }
    setAviso('Entrando…');
    try {
      var r = await api('login', { idToken: resp.credential, aparelho: aparelho(), aceite: T ? T.pacote('caixinha_login') : undefined });
      if (r.error === 'bloqueado') { setAviso('Esta conta está bloqueada. Fale com o responsável pelo PROFIT.'); aviso('Conta bloqueada.'); return; }
      if (r.error === 'servidor_ocupado' || r.error === 'muitas_tentativas') { setAviso('Muitos acessos agora. Tente de novo em 1 minuto.'); return; }
      if (r.error === 'cadastros_pausados') { setAviso('Novos cadastros pausados por alguns minutos. Tente de novo mais tarde.'); return; }
      if (!r.ok) { setAviso('Não foi possível entrar. Tente novamente.'); return; }

      var email = (r.user && r.user.email) || '';
      var dono = get('pfsync_owner'), trocou = false;
      if (dono && dono !== email && Object.keys(snapshot()).length) {
        if (!confirm('Este aparelho tem dados de outra conta (' + dono + ').\n\nOK = remover esses dados deste aparelho e entrar com a nova conta\nCancelar = não entrar')) {
          try { await api('logout', { session: r.session }); } catch (e) {}
          setAviso(''); return;
        }
        removerDadosLocais();
        trocou = true;
      }
      put('pfsync_session', r.session);
      put('pfsync_exp', r.exp);
      var usr = r.user || {};
      if (typeof usr.relatoriosUsados === 'number') usr.relatoriosMes = hojeLocal().slice(0, 7);
      put('pfsync_user', JSON.stringify(usr));
      put('pfsync_owner', email);
      tentouAceite = false;
      avisarPlano();
      del('pfsync_base'); del('pfsync_hash'); del('pfsync_baseidx');
      renderUI();
      await sincronizar('login');
      if (trocou) location.reload();   // v35: tira da memória da tela os dados da conta anterior
    } catch (e) {
      setAviso('Sem conexão. Tente novamente.');
    }
  }

  /* v27: nome curto do aparelho para o registro de acessos (ex.: "Android · Chrome · app") */
  function aparelho() {
    var ua = navigator.userAgent || '';
    var so = /Android/i.test(ua) ? 'Android' : /iPhone/i.test(ua) ? 'iPhone' : /iPad/i.test(ua) ? 'iPad'
      : /Windows/i.test(ua) ? 'Windows' : /Macintosh|Mac OS/i.test(ua) ? 'Mac' : /CrOS/i.test(ua) ? 'Chromebook' : /Linux/i.test(ua) ? 'Linux' : 'Outro';
    var nav = /SamsungBrowser/i.test(ua) ? 'Samsung' : /Edg\//i.test(ua) ? 'Edge' : /OPR\//i.test(ua) ? 'Opera'
      : /Firefox|FxiOS/i.test(ua) ? 'Firefox' : /Chrome|CriOS/i.test(ua) ? 'Chrome' : /Safari/i.test(ua) ? 'Safari' : 'Navegador';
    var app = false;
    try { app = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; } catch (e) {}
    return so + ' · ' + nav + (app ? ' · app' : '');
  }

  /* v29: plano que vale neste aparelho. Só serve para a tela: quem confere de verdade é o servidor. */
  var LIMITE_FREE = 10;
  var PLANOS_OK = ['free', 'pro', 'fundador', 'nutri'];
  function hojeLocal() {
    var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }
  function plano() {
    var u = {}; try { u = JSON.parse(get('pfsync_user') || '{}'); } catch (e) {}
    var p = logado() && PLANOS_OK.indexOf(u.plano) >= 0 ? u.plano : 'free';
    var val = typeof u.validade === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(u.validade) ? u.validade : '';
    var vencido = p !== 'free' && !!val && val < hojeLocal();
    if (vencido) p = 'free';
    var usados = Number(u.relatoriosUsados);
    if (u.relatoriosMes && u.relatoriosMes !== hojeLocal().slice(0, 7)) usados = 0;   // virou o mês (o servidor confere)
    return { plano: p, validade: val, vencido: vencido || u.vencido === true, limiteAlimentos: p === 'free' ? LIMITE_FREE : 0,
      limiteRelatorios: p === 'free' ? 10 : 0, relatoriosUsados: Number.isFinite(usados) && usados >= 0 ? usados : 0 };
  }
  function guardarPlano(r) {
    var u = {}; try { u = JSON.parse(get('pfsync_user') || '{}'); } catch (e) {}
    if (typeof r.admin === 'boolean') u.admin = r.admin;
    u.plano = PLANOS_OK.indexOf(r.plano) >= 0 ? r.plano : 'free';
    if ('validade' in r) u.validade = r.validade || '';
    if ('vencido' in r) u.vencido = r.vencido === true;
    if ('planoContratado' in r) u.planoContratado = r.planoContratado;
    if (typeof r.relatoriosUsados === 'number') { u.relatoriosUsados = r.relatoriosUsados; u.relatoriosMes = hojeLocal().slice(0, 7); }
    put('pfsync_user', JSON.stringify(u));
    avisarPlano();
  }
  /* v29.1: o servidor devolveu quantos resumos já foram usados no mês */
  function anotarRelatorios(n, planoServidor) {
    var u = {}; try { u = JSON.parse(get('pfsync_user') || '{}'); } catch (e) {}
    u.relatoriosUsados = Number(n) || 0; u.relatoriosMes = hojeLocal().slice(0, 7);
    if (PLANOS_OK.indexOf(planoServidor) >= 0) u.plano = planoServidor;
    put('pfsync_user', JSON.stringify(u));
    avisarPlano();
  }
  function avisarPlano() { try { document.dispatchEvent(new Event('profit:plano')); } catch (e) {} }

  /* v27/v29: pergunta papel e plano ao servidor 1 vez por abertura do app
     (plano mudado pelo admin ou vencido chega sem precisar sair e entrar) */
  var conferindoPapel = false;
  function conferirPapel() {
    if (!logado() || conferindoPapel) return;
    try { if (sessionStorage.getItem('pfsync_papel') === '2') return; sessionStorage.setItem('pfsync_papel', '2'); } catch (e) {}  // 1 vez por sessão
    conferindoPapel = true;
    api('admin', { session: get('pfsync_session'), op: 'eu' }).then(function (r) {
      conferindoPapel = false;
      if (!r || !r.ok) return;
      guardarPlano(r);
      renderUI();
    }, function () { conferindoPapel = false; });
  }

  var gsiIniciado = false;
  function temDadosLocais() { return Object.keys(snapshot()).length > 0; }

  /* Tela de entrada: aparece ao abrir o app, exceto se a pessoa já entrou
     ou escolheu o modo offline nesta sessão. */
  function modoOfflineEscolhido() {
    try { return sessionStorage.getItem('pfsync_offline') === '1'; } catch (e) { return false; }
  }
  function precisaLogin() {
    if (!configOk() || logado()) return false;
    return !modoOfflineEscolhido();
  }

  function iniciarGoogle(tentativas, alvoId) {
    if (logado() || !configOk()) return;
    var box = q(alvoId || 'googleBtn');
    if (!box) return;
    if (!(window.google && google.accounts && google.accounts.id)) {
      if (tentativas < 40) setTimeout(function () { iniciarGoogle(tentativas + 1, alvoId); }, 500);
      else setAviso('Não foi possível carregar o login do Google. Verifique a internet.');
      return;
    }
    if (!gsiIniciado) {
      google.accounts.id.initialize({ client_id: CFG.clientId, callback: aoReceberCredencial, auto_select: false });
      gsiIniciado = true;
    }
    // Só desenha o botão se o local estiver visível (o Google não desenha em áreas ocultas).
    if (box.offsetParent === null) return;
    box.innerHTML = '';
    var claro = !!(document.body && document.body.classList.contains('light'));
    google.accounts.id.renderButton(box, { theme: claro ? 'outline' : 'filled_black', size: 'large', text: 'continue_with', shape: 'pill', locale: 'pt-BR' });
    setTimeout(function () {
      if (!box.querySelector('iframe') && !logado()) {
        var msg = 'Não foi possível mostrar o botão de login. Confira a conexão e se o endereço do site está autorizado no Google Cloud.';
        setAviso(msg);
        if (alvoId && q('gateTexto')) q('gateTexto').textContent = msg;
        console.warn('PROFIT: botão do Google não apareceu. Origem:', location.origin);
      }
    }, 2500);
  }

  function atualizarGate() {
    var gate = q('loginGate');
    var banner = q('modoOfflineAviso');
    if (banner) banner.style.display = (configOk() && !logado() && modoOfflineEscolhido()) ? 'block' : 'none';
    var exige = precisaLogin();
    var estavaNaEntrada = !!(document.body && document.body.classList.contains('tela-entrada'));
    if (document.body) document.body.classList.toggle('tela-entrada', exige);
    if (document.documentElement) document.documentElement.classList.toggle('tela-entrada', exige);
    // Avisa os lembretes que o app já pode mostrar avisos (depois do login/modo offline).
    if (estavaNaEntrada && !exige) document.dispatchEvent(new Event('profit:entrada-liberada'));
    if (!gate) return;
    gate.style.display = exige ? 'flex' : 'none';
    if (!exige) return;
    var semNet = !navigator.onLine;
    q('gateTexto').textContent = semNet
      ? 'Sem internet no momento. Use o modo offline e entre com Google quando tiver conexão.'
      : '';
    q('gateBackup').style.display = temDadosLocais() ? 'block' : 'none';
    if (!semNet) iniciarGoogle(0, 'gateGoogleBtn');
  }

  function ligarAbaPerfil() {
    var abas = document.querySelectorAll('#profitBottomNav .bottom-nav-btn');
    Array.prototype.forEach.call(abas, function (b) {
      b.addEventListener('click', function () {
        if (b.dataset.screen === 'home' || b.dataset.screen === 'perfil') setTimeout(function () { iniciarGoogle(0); }, 350);
      });
    });
    var pb = q('perfilBtn');
    if (pb) pb.addEventListener('click', function () { setTimeout(function () { iniciarGoogle(0); }, 350); });
    var cb = q('abrirConfiguracaoBtn');
    if (cb) cb.addEventListener('click', function () { setTimeout(function () { iniciarGoogle(0); }, 350); });
  }

  /* ---------- Interface ---------- */
  var AVISO_PADRAO = 'Ao entrar, seus dados (alimentação, peso e medidas) são enviados e guardados em uma planilha Google controlada pelo responsável pelo app. Você pode excluir tudo a qualquer momento.';
  function setAviso(t) { var el = q('syncAviso'); if (el) el.textContent = t || AVISO_PADRAO; }
  function setStatus(t) {
    var el = q('syncStatus');
    if (!el) return;
    if (t) { el.textContent = t; return; }
    var ult = Number(get('pfsync_last') || 0);
    el.textContent = ult
      ? '☁️ Última sincronização: ' + new Date(ult).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
      : '☁️ Ainda não sincronizado.';
  }
  function renderUI() {
    atualizarGate();
    var off = q('syncDeslogado'), on = q('syncLogado'), cfg = q('syncSemConfig');
    if (!off || !on) return;
    if (!configOk()) { off.style.display = 'none'; on.style.display = 'none'; if (cfg) cfg.style.display = 'block'; return; }
    if (cfg) cfg.style.display = 'none';
    if (logado()) {
      var u = {}; try { u = JSON.parse(get('pfsync_user') || '{}'); } catch (e) {}
      var nome = u.nome || u.email || 'Conta Google';
      q('syncNome').textContent = nome;
      q('syncEmail').textContent = u.email || '';
      q('syncAvatar').textContent = (nome.trim().charAt(0) || '?').toUpperCase();
      off.style.display = 'none'; on.style.display = 'block';
      var adm = q('adminAbrirBtn');
      if (adm) adm.style.display = u.admin === true ? 'block' : 'none';
      setStatus();
      conferirPapel();
    } else {
      on.style.display = 'none'; off.style.display = 'block';
      setAviso();
      avisarPlano();   // v29: saiu da conta = Free neste aparelho
    }
  }

  function ligarBotoes() {
    var b;
    if ((b = q('gateOffline'))) b.onclick = function () { try { sessionStorage.setItem('pfsync_offline', '1'); } catch (e) {} atualizarGate(); };
    if ((b = q('gateBackup'))) b.onclick = function () { if (typeof window.exportarDados === 'function') window.exportarDados(); };
    if ((b = q('syncAgoraBtn'))) b.onclick = function () { sincronizar('manual'); };
    if ((b = q('syncSairBtn'))) b.onclick = async function () {
      if (!confirm('Sair da conta? Seus dados continuam salvos na nuvem.')) return;
      await sincronizar('manual');
      var apagar = confirm('Remover também os dados deste aparelho?\n\nEscolha OK se este aparelho é compartilhado (seus dados continuam na nuvem).\nCancelar = manter os dados aqui.');
      if (apagar && hash(snapshot()) !== get('pfsync_hash') &&
          !confirm('Atenção: há alterações ainda não sincronizadas que serão perdidas. Continuar mesmo assim?')) return;
      await sairLocal(apagar);
    };
    if ((b = q('syncExcluirBtn'))) b.onclick = async function () {
      if (!confirm('Excluir sua conta e TODOS os seus dados da nuvem?\n\nEssa ação não pode ser desfeita.')) return;
      if (!confirm('Confirmação final: apagar definitivamente seus dados da nuvem?')) return;
      try {
        var r = await api('delete', { session: get('pfsync_session'), confirmar: true });
        if (r.error === 'unauthorized') { sessaoExpirada(); return; }
        if (!r.ok) { aviso('Não foi possível excluir agora. Tente novamente.'); return; }
        limparSessaoLocal();
        del('pfsync_owner');
        aviso('Conta e dados da nuvem excluídos. Os dados deste aparelho foram mantidos.');
        renderUI();
        iniciarGoogle(0);
      } catch (e) { aviso('Sem conexão. Tente novamente.'); }
    };
  }

  /* ---------- Gatilhos ---------- */
  Storage.prototype.setItem = function (k, v) {
    setOrig.call(this, k, v);
    if (this === LS && deveSincronizar(k)) agendar();
  };
  Storage.prototype.removeItem = function (k) {
    removeOrig.call(this, k);
    if (this === LS && deveSincronizar(k)) agendar();
  };

  document.addEventListener('visibilitychange', function () {
    if (!logado()) return;
    if (document.visibilityState === 'hidden') { clearTimeout(timer); sincronizar('auto'); }
    else if (Date.now() - Number(get('pfsync_last') || 0) > 60000) sincronizar('abrir');
  });
  window.addEventListener('online', function () { atualizarGate(); sincronizar('abrir'); });
  window.addEventListener('offline', function () { atualizarGate(); });

  window.PROFIT_SYNC = { sincronizar: sincronizar, logado: logado, precisaLogin: precisaLogin,
    // v27: usados pelo painel admin (o servidor confere a conta em todo pedido)
    api: api, sessao: function () { return get('pfsync_session'); }, sessaoExpirada: sessaoExpirada,
    usuario: function () { try { return JSON.parse(get('pfsync_user') || '{}'); } catch (e) { return {}; } },
    plano: plano, anotarRelatorios: anotarRelatorios };   // v29 / v29.1

  ligarBotoes();
  ligarAbaPerfil();
  renderUI();
  avisarPlano();   // v29: o app já carregou antes deste arquivo; atualiza o contador de alimentos
  if (logado()) setTimeout(function () { sincronizar('abrir'); }, 1200);
  else iniciarGoogle(0);
})();
