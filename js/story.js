/* story.js — PROFIT 4.0 (v23)
   Story da refeição: a pessoa escolhe uma refeição do dia, coloca a foto do prato
   e o app gera a imagem pronta no tamanho do story do Instagram (1080 × 1920),
   com 15 modelos. Baixar salva o PNG; Compartilhar abre os apps do celular.
   Usa dados do app.js (refeicoes, historico, dataAtual, meta, fibraDoItem, toast). */

(function(){
  'use strict';

  const W = 360, H = 640, S = 3;            /* desenha em 360×640 e exporta ×3 */
  const LS_MODELO = 'profit_story_modelo';
  const FONTE = 'Arial, Helvetica, sans-serif';
  const MONO = '"Courier New", Courier, monospace';
  const VERDE = '#22c55e', VERDE_CLARO = '#86efac';

  let foto = null;            /* HTMLImageElement da foto escolhida (só na memória) */
  let refeicaoSel = null;     /* chave de refeicoes (cafe, almoco...) */
  let modeloSel = Number(localStorage.getItem(LS_MODELO)) || 5;
  let quizOrdem = null;       /* ordem das respostas do quiz, sorteada ao abrir */
  let suportaFiltro = null;

  const $s = id => document.getElementById(id);

  /* ---------------- dados ---------------- */

  function nomeLimpo(nome){
    return String(nome || '').replace(/^[^A-Za-zÀ-ÿ0-9]+/, '').trim();
  }

  function itensDoDia(data){
    const h = (typeof historico !== 'undefined' && historico) ? historico : {};
    return Array.isArray(h[data]) ? h[data] : [];
  }

  function somar(lista){
    return lista.reduce((t, i) => {
      t.kcal += Number(i.kcal || 0); t.p += Number(i.p || 0);
      t.c += Number(i.c || 0); t.g += Number(i.g || 0);
      t.f += (typeof fibraDoItem === 'function') ? fibraDoItem(i) : Number(i.f || 0);
      return t;
    }, { kcal: 0, p: 0, c: 0, g: 0, f: 0 });
  }

  function refeicoesComItens(){
    const itens = itensDoDia(dataAtual);
    return Object.keys(refeicoes).map(tipo => {
      const lista = itens.filter(i => i.refeicao === tipo);
      return { tipo, nome: nomeLimpo(refeicoes[tipo].nome), lista, t: somar(lista) };
    }).filter(r => r.lista.length);
  }

  function metasMacros(){
    try{
      const p = JSON.parse(localStorage.getItem('profit_nutrition_profile_v31') || '{}');
      return { p: Number(p.proteina) || 0, c: Number(p.carbo) || 0, g: Number(p.gordura) || 0 };
    }catch(e){ return { p: 0, c: 0, g: 0 }; }
  }

  function isoMenosDias(iso, n){
    const [a, m, d] = iso.split('-').map(Number);
    const dt = new Date(a, m - 1, d - n);
    return dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0') + '-' + String(dt.getDate()).padStart(2, '0');
  }

  function diasSeguidos(){
    let n = 0;
    while(n < 3650 && itensDoDia(isoMenosDias(dataAtual, n)).length) n++;
    return n;
  }

  function dataBR(iso){
    const [a, m, d] = String(iso).split('-');
    return d + '/' + m + '/' + a;
  }

  function dataCurta(iso){
    const [, m, d] = String(iso).split('-');
    return d + '/' + m;
  }

  function montarDados(){
    const r = refeicoesComItens().find(x => x.tipo === refeicaoSel);
    if(!r) return null;
    const mm = metasMacros();
    const todos = itensDoDia(dataAtual);
    const dia = somar(todos);
    const tiposComItens = new Set(todos.map(i => i.refeicao));
    const linhaDia = Object.keys(refeicoes)
      .filter(t => t !== 'lanche' || tiposComItens.has(t))
      .filter(t => tiposComItens.has(t) || ['cafe', 'almoco', 'jantar'].includes(t))
      .map(t => ({ nome: nomeLimpo(refeicoes[t].nome), kcal: somar(todos.filter(i => i.refeicao === t)).kcal, feito: tiposComItens.has(t), atual: t === r.tipo }))
      .slice(0, 6);
    return {
      nome: r.nome,
      data: dataBR(dataAtual),
      dataCurta: dataCurta(dataAtual),
      itens: r.lista.map(i => ({ nome: String(i.alimento || ''), g: Number(i.gramas || 0) })),
      t: r.t,
      metaK: Number(typeof meta !== 'undefined' ? meta : 0) || 0,
      metaP: mm.p, metaC: mm.c, metaG: mm.g,
      seguidos: diasSeguidos(),
      dia, linhaDia
    };
  }

  /* ---------------- formatação ---------------- */

  const int = n => Math.round(Number(n) || 0).toLocaleString('pt-BR');
  const dec = n => (Math.round((Number(n) || 0) * 10) / 10).toLocaleString('pt-BR', { maximumFractionDigits: 1 });
  const gr = n => int(n) + ' g';
  const pct = (v, m) => m > 0 ? Math.round(v / m * 100) : 0;

  /* ---------------- desenho base ---------------- */

  function fonte(ctx, tam, peso, fam){ ctx.font = (peso || 'normal') + ' ' + tam + 'px ' + (fam || FONTE); }

  function cortar(ctx, txt, max){
    txt = String(txt);
    if(!max || ctx.measureText(txt).width <= max) return txt;
    while(txt.length > 1 && ctx.measureText(txt + '…').width > max) txt = txt.slice(0, -1);
    return txt.trim() + '…';
  }

  function texto(ctx, txt, x, y, o){
    o = o || {};
    fonte(ctx, o.tam || 13, o.peso, o.fam);
    ctx.fillStyle = o.cor || '#ffffff';
    ctx.textAlign = o.alinhar || 'left';
    ctx.textBaseline = o.base || 'alphabetic';
    if(o.sombra){ ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = o.sombra; ctx.shadowOffsetY = 1; }
    const t = cortar(ctx, txt, o.max);
    if(o.espaco){
      /* letter-spacing manual (canvas antigo não tem letterSpacing) */
      let cx = x;
      if(ctx.textAlign !== 'left'){
        const larg = [...t].reduce((s, ch) => s + ctx.measureText(ch).width + o.espaco, -o.espaco);
        cx = ctx.textAlign === 'center' ? x - larg / 2 : x - larg;
      }
      ctx.textAlign = 'left';
      for(const ch of t){ ctx.fillText(ch, cx, y); cx += ctx.measureText(ch).width + o.espaco; }
    } else {
      ctx.fillText(t, x, y);
    }
    ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    return ctx.measureText(t).width;
  }

  function rr(ctx, x, y, w, h, r){
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function caixa(ctx, x, y, w, h, r, cor, sombra){
    ctx.save();
    if(sombra){ ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 24; ctx.shadowOffsetY = 8; }
    rr(ctx, x, y, w, h, r); ctx.fillStyle = cor; ctx.fill();
    ctx.restore();
  }

  function cobrir(ctx, img, x, y, w, h, px, py){
    const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
    if(!iw || !ih) return;
    const esc = Math.max(w / iw, h / ih);
    const dw = iw * esc, dh = ih * esc;
    ctx.drawImage(img, x + (w - dw) * (px == null ? .5 : px), y + (h - dh) * (py == null ? .5 : py), dw, dh);
  }

  function fundo(ctx){
    if(foto){ cobrir(ctx, foto, 0, 0, W, H); return; }
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#0b1220'); g.addColorStop(.55, '#14532d'); g.addColorStop(1, '#0f172a');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }

  function escurecer(ctx, y0, y1, de, ate){
    const g = ctx.createLinearGradient(0, y0, 0, y1);
    g.addColorStop(0, 'rgba(0,0,0,' + de + ')'); g.addColorStop(1, 'rgba(0,0,0,' + ate + ')');
    ctx.fillStyle = g; ctx.fillRect(0, Math.min(y0, y1), W, Math.abs(y1 - y0));
  }

  function vidro(ctx, x, y, w, h, r, borda){
    if(suportaFiltro === null) suportaFiltro = typeof ctx.filter === 'string';
    ctx.save();
    rr(ctx, x, y, w, h, r); ctx.clip();
    let desfocou = false;
    if(foto && suportaFiltro){
      ctx.filter = 'blur(' + (12 * S) + 'px)';
      cobrir(ctx, foto, 0, 0, W, H);
      ctx.filter = 'none';
      desfocou = true;
    }
    ctx.fillStyle = desfocou ? 'rgba(15,23,42,.62)' : 'rgba(15,23,42,.78)';
    ctx.fillRect(x, y, w, h);
    ctx.restore();
    rr(ctx, x, y, w, h, r);
    ctx.lineWidth = 1; ctx.strokeStyle = borda || 'rgba(255,255,255,.22)'; ctx.stroke();
  }

  function marca(ctx, x, y, alinhar, cor){
    texto(ctx, 'PROFIT', x, y, { tam: 10, peso: 'bold', cor: cor || 'rgba(255,255,255,.9)', alinhar: alinhar || 'right', espaco: 2 });
  }

  /* lista de alimentos: até "max" linhas; o resto vira "+N itens" */
  function listaAlimentos(ctx, D, x, y, w, o){
    o = o || {};
    const max = o.max || 5, alt = o.alt || 17, tam = o.tam || 13;
    const mostrar = D.itens.length > max ? D.itens.slice(0, max - 1) : D.itens;
    let yy = y;
    mostrar.forEach(it => {
      fonte(ctx, tam, o.peso, o.fam);
      const gtxt = gr(it.g);
      const lg = ctx.measureText(gtxt).width;
      texto(ctx, it.nome, x, yy + tam, { tam, peso: o.peso, cor: o.cor || '#ffffff', max: w - lg - 10, fam: o.fam });
      texto(ctx, gtxt, x + w, yy + tam, { tam, cor: o.corG || 'rgba(255,255,255,.8)', alinhar: 'right', fam: o.fam });
      yy += alt + (o.gap == null ? 4 : o.gap);
    });
    if(D.itens.length > max){
      texto(ctx, '+' + (D.itens.length - mostrar.length) + ' itens', x, yy + tam, { tam: tam - 1, cor: o.corG || 'rgba(255,255,255,.8)', fam: o.fam });
      yy += alt + (o.gap == null ? 4 : o.gap);
    }
    return yy - y - (o.gap == null ? 4 : o.gap);
  }
  function alturaLista(D, o){
    o = o || {};
    const max = o.max || 5, alt = o.alt || 17, gap = o.gap == null ? 4 : o.gap;
    const n = Math.min(D.itens.length, max);
    return n * alt + (n - 1) * gap;
  }

  function totais4(ctx, D, x, y, w, o){
    o = o || {};
    const h = 44;
    rr(ctx, x, y, w, h, 14); ctx.fillStyle = o.fundo || 'rgba(34,197,94,.28)'; ctx.fill();
    const cel = [[int(D.t.kcal), 'kcal'], [gr(D.t.p), 'proteína'], [gr(D.t.c), 'carbo'], [gr(D.t.g), 'gordura']];
    cel.forEach((c, i) => {
      const cx = x + w / 8 + i * w / 4;
      texto(ctx, c[0], cx, y + 21, { tam: 15, peso: 'bold', alinhar: 'center', cor: o.cor || '#ffffff' });
      texto(ctx, c[1], cx, y + 35, { tam: 10, alinhar: 'center', cor: o.corL || '#ffffff' });
    });
    return h;
  }

  function anel(ctx, cx, cy, r, larg, partes, trilho){
    ctx.lineWidth = larg; ctx.lineCap = 'butt';
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.strokeStyle = trilho || '#e2e8f0'; ctx.stroke();
    let ini = -Math.PI / 2;
    partes.forEach(p => {
      if(p.v <= 0) return;
      const fim = ini + Math.PI * 2 * Math.min(1, p.v);
      ctx.beginPath(); ctx.arc(cx, cy, r, ini, fim); ctx.strokeStyle = p.cor; ctx.lineCap = p.cap || 'butt'; ctx.stroke();
      ini = fim;
    });
    ctx.lineCap = 'butt';
  }

  function barra(ctx, x, y, w, h, frac, cor, trilho){
    rr(ctx, x, y, w, h, h / 2); ctx.fillStyle = trilho; ctx.fill();
    const fw = Math.max(0, Math.min(1, frac)) * w;
    if(fw > 0){ rr(ctx, x, y, Math.max(fw, h), h, h / 2); ctx.fillStyle = cor; ctx.fill(); }
  }

  function linhaTexto(ctx, partes, x, y){ /* [{t, tam, peso, cor}] lado a lado, mesma base */
    let cx = x;
    partes.forEach(p => { cx += texto(ctx, p.t, cx, y, p) + (p.depois || 0); });
    return cx - x;
  }

  function quebrar(ctx, txt, max){
    const pal = String(txt).split(' '); const linhas = []; let l = '';
    pal.forEach(p => { const t = l ? l + ' ' + p : p; if(ctx.measureText(t).width > max && l){ linhas.push(l); l = p; } else l = t; });
    if(l) linhas.push(l);
    return linhas;
  }

  /* ---------------- os 15 modelos (coordenadas 360×640) ----------------
     Zonas seguras do Instagram: nada importante acima de y≈84 nem abaixo de y≈564. */

  function m1(ctx, D){ /* Resumo esportivo */
    fundo(ctx);
    const g = ctx.createLinearGradient(0, H - 330, 0, H);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(.42, 'rgba(0,0,0,.78)'); g.addColorStop(1, 'rgba(0,0,0,.9)');
    ctx.fillStyle = g; ctx.fillRect(0, H - 330, W, 330);
    const base = H - 76;
    marca(ctx, W - 20, base, 'right');
    const yM = base - 22;
    [[gr(D.t.p), 'proteína'], [gr(D.t.c), 'carbo'], [gr(D.t.g), 'gordura']].forEach((c, i) => {
      const x = 20 + i * (W - 40) / 3;
      texto(ctx, c[0], x, yM - 14, { tam: 20, peso: 'bold' });
      texto(ctx, c[1], x, yM, { tam: 11, cor: 'rgba(255,255,255,.85)' });
    });
    const yK = yM - 46;
    const lk = texto(ctx, int(D.t.kcal), 20, yK, { tam: 56, peso: 'bold' });
    texto(ctx, 'kcal', 20 + lk + 6, yK, { tam: 18, peso: 'bold', cor: VERDE_CLARO });
    texto(ctx, D.nome.toUpperCase(), 20, yK - 58, { tam: 12, peso: 'bold', cor: VERDE_CLARO, max: 240 });
    texto(ctx, D.dataCurta, W - 20, yK - 58, { tam: 12, peso: 'bold', alinhar: 'right', cor: 'rgba(255,255,255,.85)' });
  }

  function m2(ctx, D){ /* Meta do dia */
    fundo(ctx);
    const barras = [['Calorias', D.t.kcal, D.metaK, ' kcal', '#16a34a']];
    if(D.metaP) barras.push(['Proteína', D.t.p, D.metaP, ' g', '#0d9488']);
    if(D.metaC) barras.push(['Carboidrato', D.t.c, D.metaC, ' g', '#2563eb']);
    if(D.metaG) barras.push(['Gordura', D.t.g, D.metaG, ' g', '#ea580c']);
    const x = 18, w = W - 36, y = 84, h = 14 + 20 + 9 + 26 + barras.length * (30 + 9) - 9 + 14;
    caixa(ctx, x, y, w, h, 20, '#ffffff', true);
    texto(ctx, D.nome, x + 16, y + 28, { tam: 15, peso: 'bold', cor: '#0f172a', max: w - 90 });
    marca(ctx, x + w - 16, y + 28, 'right', '#15803d');
    const lp = texto(ctx, pct(D.t.kcal, D.metaK) + '%', x + 16, y + 62, { tam: 22, peso: 'bold', cor: '#15803d' });
    texto(ctx, ' da minha meta de hoje', x + 16 + lp, y + 62, { tam: 13, cor: '#334155' });
    let yy = y + 78;
    barras.forEach(b => {
      texto(ctx, b[0], x + 16, yy + 12, { tam: 12, peso: 'bold', cor: '#0f172a' });
      texto(ctx, int(b[1]) + ' de ' + int(b[2]) + b[3], x + w - 16, yy + 12, { tam: 12, cor: '#475569', alinhar: 'right' });
      barra(ctx, x + 16, yy + 18, w - 32, 8, b[2] ? b[1] / b[2] : 0, b[4], '#e2e8f0');
      yy += 39;
    });
  }

  function m3(ctx, D){ /* Anel de macros */
    fundo(ctx);
    const kp = D.t.p * 4, kc = D.t.c * 4, kg = D.t.g * 9, tot = kp + kc + kg || 1;
    const w = 190, x = W - 18 - w, y = 300, h = 214;
    caixa(ctx, x, y, w, h, 24, 'rgba(255,255,255,.95)', true);
    texto(ctx, D.nome.toUpperCase(), x + w / 2, y + 28, { tam: 12, peso: 'bold', cor: '#15803d', alinhar: 'center', max: w - 24 });
    anel(ctx, x + w / 2, y + 100, 46, 14, [{ v: kp / tot, cor: '#0d9488' }, { v: kc / tot, cor: '#2563eb' }, { v: kg / tot, cor: '#ea580c' }]);
    texto(ctx, int(D.t.kcal), x + w / 2, y + 104, { tam: 26, peso: 'bold', cor: '#0f172a', alinhar: 'center' });
    texto(ctx, 'kcal', x + w / 2, y + 120, { tam: 11, cor: '#475569', alinhar: 'center' });
    const leg = [['P ' + gr(D.t.p), '#0f766e'], ['C ' + gr(D.t.c), '#1d4ed8'], ['G ' + gr(D.t.g), '#c2410c']];
    fonte(ctx, 11, 'bold');
    const lt = leg.reduce((s, l) => s + ctx.measureText(l[0]).width, 0) + 20;
    let lx = x + (w - lt) / 2;
    leg.forEach(l => { lx += texto(ctx, l[0], lx, y + 186, { tam: 11, peso: 'bold', cor: l[1] }) + 10; });
    marca(ctx, x + w / 2, y + 204, 'center', '#64748b');
  }

  function m4(ctx, D){ /* Rótulo nutricional */
    fundo(ctx);
    const w = 236, h = 196, x = 22, y = H - 84 - h;
    ctx.save();
    ctx.translate(x + w / 2, y + h / 2); ctx.rotate(-3 * Math.PI / 180); ctx.translate(-w / 2, -h / 2);
    ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 24; ctx.shadowOffsetY = 10;
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, w, h);
    ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    ctx.lineWidth = 2; ctx.strokeStyle = '#000000'; ctx.strokeRect(1, 1, w - 2, h - 2);
    texto(ctx, 'INFORMAÇÃO NUTRICIONAL', w / 2, 24, { tam: 14, peso: 'bold', cor: '#000', alinhar: 'center', max: w - 16 });
    const porcao = D.itens.reduce((s, i) => s + i.g, 0);
    texto(ctx, D.nome + ' · porção ' + int(porcao) + ' g', w / 2, 40, { tam: 11, cor: '#000', alinhar: 'center', max: w - 16 });
    const linhas = [['Valor energético', int(D.t.kcal) + ' kcal', true], ['Proteínas', dec(D.t.p) + ' g'], ['Carboidratos', dec(D.t.c) + ' g'], ['Gorduras totais', dec(D.t.g) + ' g']];
    if(D.t.f > 0) linhas.push(['Fibras', dec(D.t.f) + ' g']);
    let yy = 48;
    linhas.forEach((l, i) => {
      ctx.fillStyle = '#000'; ctx.fillRect(10, yy, w - 20, i === 0 ? 6 : 1);
      yy += i === 0 ? 6 : 1;
      texto(ctx, l[0], 10, yy + 15, { tam: 12, peso: l[2] ? 'bold' : 'normal', cor: '#000' });
      texto(ctx, l[1], w - 10, yy + 15, { tam: 12, peso: l[2] ? 'bold' : 'normal', cor: '#000', alinhar: 'right' });
      yy += 21;
    });
    ctx.fillStyle = '#000'; ctx.fillRect(10, yy, w - 20, 3);
    texto(ctx, D.data, 10, yy + 17, { tam: 10, cor: '#000' });
    texto(ctx, 'PROFIT', w - 10, yy + 17, { tam: 10, peso: 'bold', cor: '#000', alinhar: 'right' });
    ctx.restore();
  }

  function cartaoVidroPadrao(ctx, D, extraTopo){ /* base dos modelos 5, 11 e 13 */
    const x = 16, w = W - 32, pad = 16;
    const hl = alturaLista(D);
    const h = 14 + (extraTopo ? 64 : 20) + 8 + hl + 10 + 44 + 14;
    const y = H - 76 - h;
    vidro(ctx, x, y, w, h, 22);
    let yy = y + 14;
    if(extraTopo){ extraTopo(x + pad, yy, w - pad * 2); yy += 64; }
    else {
      texto(ctx, D.nome, x + pad, yy + 15, { tam: 17, peso: 'bold', max: w - 90 });
      marca(ctx, x + w - pad, yy + 14, 'right');
      yy += 20;
    }
    yy += 8;
    listaAlimentos(ctx, D, x + pad, yy, w - pad * 2);
    yy += hl + 10;
    totais4(ctx, D, x + pad, yy, w - pad * 2);
    return y;
  }

  function m5(ctx, D){ /* Cartão de vidro */
    fundo(ctx);
    cartaoVidroPadrao(ctx, D);
  }

  function figurinha(ctx, cx, cy, w, h, graus, desenhar, cor){
    ctx.save();
    ctx.translate(cx, cy); ctx.rotate(graus * Math.PI / 180);
    caixa(ctx, -w / 2, -h / 2, w, h, 14, cor || '#ffffff', true);
    desenhar(-w / 2, -h / 2);
    ctx.restore();
  }

  function m6(ctx, D){ /* Figurinhas */
    fundo(ctx);
    fonte(ctx, 22, 'bold');
    const tt = cortar(ctx, D.nome.toUpperCase(), 280);
    const tw = ctx.measureText(tt).width + 28;
    figurinha(ctx, 20 + tw / 2, 116, tw, 40, -5, (x, y) => {
      texto(ctx, tt, x + 14, y + 28, { tam: 22, peso: 'bold', cor: '#052e16' });
    }, VERDE);
    fonte(ctx, 30, 'bold');
    const kw = Math.max(70, ctx.measureText(int(D.t.kcal)).width + 28);
    figurinha(ctx, W - 22 - kw / 2, 186, kw, 56, 4, (x, y) => {
      texto(ctx, int(D.t.kcal), x + kw / 2, y + 32, { tam: 30, peso: 'bold', cor: '#0f172a', alinhar: 'center' });
      texto(ctx, 'kcal', x + kw / 2, y + 47, { tam: 11, cor: '#475569', alinhar: 'center' });
    });
    const macros = [[gr(D.t.p), 'proteína', '#0f766e', -3], [gr(D.t.c), 'carbo', '#1d4ed8', 2], [gr(D.t.g), 'gordura', '#c2410c', -1]];
    let x = 18;
    macros.forEach(m => {
      fonte(ctx, 18, 'bold');
      const w = Math.max(64, ctx.measureText(m[0]).width + 24);
      figurinha(ctx, x + w / 2, H - 84 - 24, w, 48, m[3], (bx, by) => {
        texto(ctx, m[0], bx + 12, by + 23, { tam: 18, peso: 'bold', cor: m[2] });
        texto(ctx, m[1], bx + 12, by + 38, { tam: 10, cor: '#475569' });
      });
      x += w + 8;
    });
    caixa(ctx, W - 18 - 76, H - 96 - 88, 76, 22, 11, 'rgba(0,0,0,.55)');
    marca(ctx, W - 18 - 38, H - 96 - 73, 'center');
  }

  function m7(ctx, D){ /* Checklist */
    fundo(ctx);
    const x = 24, w = W - 84, y = 96;
    const n = Math.min(D.itens.length, 6);
    const h = 14 + 22 + n * 25 + (D.itens.length > 6 ? 25 : 0) + 26 + 16 + 10;
    ctx.save();
    ctx.translate(x + w / 2, y + h / 2); ctx.rotate(-2 * Math.PI / 180); ctx.translate(-w / 2, -h / 2);
    caixa(ctx, 0, 0, w, h, 6, '#fef9c3', true);
    texto(ctx, 'O que eu comi: ' + D.nome.toLowerCase(), 14, 30, { tam: 15, peso: 'bold', cor: '#1c1917', max: w - 28 });
    let yy = 40;
    const mostrar = D.itens.length > 6 ? D.itens.slice(0, 5) : D.itens;
    mostrar.forEach(it => {
      ctx.strokeStyle = '#15803d'; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(16, yy + 12); ctx.moveTo(15, yy + 12); ctx.lineTo(19, yy + 16); ctx.lineTo(26, yy + 7); ctx.stroke();
      fonte(ctx, 13);
      const gtxt = gr(it.g), lg = ctx.measureText(gtxt).width;
      texto(ctx, it.nome, 34, yy + 16, { tam: 13, cor: '#1c1917', max: w - 48 - lg - 8 });
      texto(ctx, gtxt, w - 14, yy + 16, { tam: 13, cor: '#57534e', alinhar: 'right' });
      ctx.fillStyle = '#e7d98f'; ctx.fillRect(14, yy + 23, w - 28, 1);
      yy += 25;
    });
    if(D.itens.length > 6){ texto(ctx, '+' + (D.itens.length - 5) + ' itens', 34, yy + 16, { tam: 12, cor: '#57534e' }); yy += 25; }
    texto(ctx, 'Total', 14, yy + 20, { tam: 14, peso: 'bold', cor: '#1c1917' });
    texto(ctx, int(D.t.kcal) + ' kcal', w - 14, yy + 20, { tam: 14, peso: 'bold', cor: '#1c1917', alinhar: 'right' });
    texto(ctx, 'P ' + gr(D.t.p) + ' · C ' + gr(D.t.c) + ' · G ' + gr(D.t.g) + ' · PROFIT', 14, yy + 38, { tam: 11, cor: '#57534e', max: w - 28 });
    ctx.restore();
  }

  function m8(ctx, D){ /* Polaroid */
    if(foto){
      ctx.save();
      if(suportaFiltro === null) suportaFiltro = typeof ctx.filter === 'string';
      if(suportaFiltro) ctx.filter = 'blur(' + (14 * S) + 'px) brightness(.7)';
      cobrir(ctx, foto, -20, -20, W + 40, H + 40);
      ctx.filter = 'none';
      if(!suportaFiltro){ ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(0, 0, W, H); }
      ctx.restore();
    } else fundo(ctx);
    const x = 40, w = W - 80, y = 104, h = 12 + 250 + 72;
    ctx.save();
    ctx.translate(x + w / 2, y + h / 2); ctx.rotate(-3 * Math.PI / 180); ctx.translate(-w / 2, -h / 2);
    caixa(ctx, 0, 0, w, h, 2, '#fafaf9', true);
    ctx.save(); ctx.beginPath(); ctx.rect(12, 12, w - 24, 250); ctx.clip();
    if(foto) cobrir(ctx, foto, 12, 12, w - 24, 250);
    else { ctx.fillStyle = '#14532d'; ctx.fillRect(12, 12, w - 24, 250); texto(ctx, 'sua foto aqui', w / 2, 140, { tam: 14, cor: '#bbf7d0', alinhar: 'center' }); }
    ctx.restore();
    texto(ctx, D.nome.toLowerCase() + ' · ' + int(D.t.kcal) + ' kcal', w / 2, 262 + 32, { tam: 18, cor: '#292524', alinhar: 'center', fam: '"Segoe Print", "Comic Sans MS", cursive', max: w - 20 });
    texto(ctx, 'P ' + gr(D.t.p) + ' · C ' + gr(D.t.c) + ' · G ' + gr(D.t.g), w / 2, 262 + 52, { tam: 11, cor: '#57534e', alinhar: 'center' });
    ctx.restore();
    marca(ctx, W / 2, H - 84, 'center');
  }

  function m9(ctx, D){ /* Recibo */
    fundo(ctx);
    const w = 196, n = Math.min(D.itens.length, 6);
    const h = 12 + 16 + 14 + 8 + n * 15 + (D.itens.length > 6 ? 15 : 0) + 8 + 18 + 14 + 8;
    const x = W - 22 - w, y = 230;
    ctx.save();
    ctx.translate(x + w / 2, y + h / 2); ctx.rotate(4 * Math.PI / 180); ctx.translate(-w / 2, -h / 2);
    ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 10;
    ctx.fillStyle = '#fffdf7';
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(w, 0); ctx.lineTo(w, h);
    for(let zx = w; zx > 0; zx -= 14){ ctx.lineTo(zx - 7, h + 7); ctx.lineTo(Math.max(0, zx - 14), h); }
    ctx.closePath(); ctx.fill();
    ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    const c = '#1c1917';
    texto(ctx, 'PROFIT', w / 2, 26, { tam: 12, peso: 'bold', cor: c, alinhar: 'center', fam: MONO, espaco: 3 });
    texto(ctx, (D.nome + ' · ' + D.dataCurta).toUpperCase(), w / 2, 40, { tam: 10, cor: c, alinhar: 'center', fam: MONO, max: w - 16 });
    const tracejado = yy => { ctx.save(); ctx.setLineDash([3, 3]); ctx.strokeStyle = '#78716c'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(12, yy); ctx.lineTo(w - 12, yy); ctx.stroke(); ctx.restore(); };
    tracejado(48);
    let yy = 52;
    const mostrar = D.itens.length > 6 ? D.itens.slice(0, 5) : D.itens;
    mostrar.forEach(it => {
      texto(ctx, it.nome, 12, yy + 11, { tam: 12, cor: c, fam: MONO, max: w - 70 });
      texto(ctx, gr(it.g), w - 12, yy + 11, { tam: 12, cor: c, fam: MONO, alinhar: 'right' });
      yy += 15;
    });
    if(D.itens.length > 6){ texto(ctx, '+' + (D.itens.length - 5) + ' ITENS', 12, yy + 11, { tam: 12, cor: c, fam: MONO }); yy += 15; }
    tracejado(yy + 4);
    texto(ctx, 'TOTAL', 12, yy + 22, { tam: 14, peso: 'bold', cor: c, fam: MONO });
    texto(ctx, int(D.t.kcal) + ' KCAL', w - 12, yy + 22, { tam: 14, peso: 'bold', cor: c, fam: MONO, alinhar: 'right' });
    texto(ctx, 'P ' + int(D.t.p) + ' · C ' + int(D.t.c) + ' · G ' + int(D.t.g), w / 2, yy + 38, { tam: 10, cor: c, fam: MONO, alinhar: 'center' });
    ctx.restore();
  }

  function m10(ctx, D){ /* Capa de revista */
    fundo(ctx);
    escurecer(ctx, 0, 240, .6, 0);
    escurecer(ctx, H - 220, H, 0, .7);
    texto(ctx, 'PROFIT · EDIÇÃO ' + D.dataCurta, 18, 84, { tam: 11, peso: 'bold', cor: VERDE_CLARO, espaco: 3, sombra: 8 });
    fonte(ctx, 46, 'bold');
    const linhas = quebrar(ctx, D.nome.toUpperCase(), W - 36).slice(0, 3);
    linhas.forEach((l, i) => texto(ctx, l, 18, 128 + i * 44, { tam: 46, peso: 'bold', sombra: 8, max: W - 36 }));
    const base = H - 78;
    texto(ctx, int(D.t.kcal), 18, base - 20, { tam: 50, peso: 'bold', sombra: 8 });
    texto(ctx, 'kcal nesta refeição', 18, base, { tam: 13, peso: 'bold', sombra: 8 });
    [gr(D.t.p) + ' proteína', gr(D.t.c) + ' carbo', gr(D.t.g) + ' gordura'].forEach((t, i) => {
      texto(ctx, t, W - 18, base - 42 + i * 21, { tam: 14, peso: 'bold', alinhar: 'right', sombra: 8 });
    });
  }

  function pilulaVidro(ctx, x, y, txt, numero){
    fonte(ctx, 13, 'bold');
    const w = ctx.measureText(txt).width + 8 + 26 + 8 + 14;
    vidro(ctx, x, y, w, 40, 20);
    ctx.beginPath(); ctx.arc(x + 8 + 13, y + 20, 13, 0, Math.PI * 2); ctx.fillStyle = '#f97316'; ctx.fill();
    texto(ctx, String(numero), x + 21, y + 24, { tam: 12, peso: 'bold', alinhar: 'center', max: 24 });
    texto(ctx, txt, x + 8 + 26 + 8, y + 25, { tam: 13, peso: 'bold' });
  }

  function m11(ctx, D){ /* Vidro com meta do dia */
    fundo(ctx);
    if(D.seguidos >= 2) pilulaVidro(ctx, 16, 84, D.seguidos + ' dias seguidos no foco', D.seguidos);
    const fr = D.metaK ? D.t.kcal / D.metaK : 0;
    cartaoVidroPadrao(ctx, D, (x, y, w) => {
      anel(ctx, x + 32, y + 32, 26, 7, [{ v: fr, cor: '#4ade80', cap: 'round' }], 'rgba(255,255,255,.2)');
      texto(ctx, pct(D.t.kcal, D.metaK) + '%', x + 32, y + 37, { tam: 14, peso: 'bold', alinhar: 'center' });
      texto(ctx, D.nome, x + 76, y + 28, { tam: 17, peso: 'bold', max: w - 76 - 60 });
      texto(ctx, D.metaK ? int(D.t.kcal) + ' de ' + int(D.metaK) + ' kcal da minha meta de hoje' : int(D.t.kcal) + ' kcal nesta refeição', x + 76, y + 46, { tam: 12, cor: '#cbd5e1', max: w - 76 });
      marca(ctx, x + w, y + 28, 'right');
    });
  }

  function m12(ctx, D){ /* Gancho e convite */
    fundo(ctx);
    texto(ctx, 'Eu sei exatamente', 18, 112, { tam: 25, peso: 'bold', sombra: 10, max: W - 36 });
    texto(ctx, 'o que estou comendo.', 18, 140, { tam: 25, peso: 'bold', sombra: 10, max: W - 36 });
    texto(ctx, 'E levei segundos pra registrar.', 18, 166, { tam: 14, peso: 'bold', cor: '#bbf7d0', sombra: 10, max: W - 36 });
    /* botão estilo adesivo de link */
    fonte(ctx, 14, 'bold');
    const bt = 'CONHEÇA O PROFIT';
    const bw = ctx.measureText(bt).width + 14 + 18 + 8 + 14;
    const by = H - 76 - 38;
    caixa(ctx, (W - bw) / 2, by, bw, 38, 12, '#ffffff', true);
    const ix = (W - bw) / 2 + 14, iy = by + 19;
    ctx.strokeStyle = '#2563eb'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(ix + 5, iy + 3, 4.5, Math.PI * .25, Math.PI * 1.25); ctx.stroke();
    ctx.beginPath(); ctx.arc(ix + 12, iy - 3, 4.5, Math.PI * 1.25, Math.PI * 2.25); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(ix + 6, iy + 2); ctx.lineTo(ix + 11, iy - 2); ctx.stroke();
    texto(ctx, bt, ix + 18 + 8, by + 24, { tam: 14, peso: 'bold', cor: '#2563eb' });
    const h = 14 + 20 + 8 + 44 + 14, y = by - 10 - h, x = 16, w = W - 32;
    vidro(ctx, x, y, w, h, 22);
    texto(ctx, D.nome, x + 16, y + 29, { tam: 17, peso: 'bold', max: w - 90 });
    marca(ctx, x + w - 16, y + 28, 'right');
    totais4(ctx, D, x + 16, y + 42, w - 32);
  }

  function m13(ctx, D){ /* Conquista do dia */
    fundo(ctx);
    let titulo, sub;
    if(D.t.p >= 20){ titulo = D.nome + ' com proteína de verdade'; sub = gr(D.t.p) + ' de proteína nesta refeição'; }
    else if(D.t.f >= 6){ titulo = D.nome + ' rico em fibras'; sub = gr(D.t.f) + ' de fibras nesta refeição'; }
    else if(D.metaK && D.t.kcal >= D.metaK * .15 && D.t.kcal <= D.metaK * .35){ titulo = D.nome + ' na medida certa'; sub = pct(D.t.kcal, D.metaK) + '% da meta do dia'; }
    else if(D.seguidos >= 2){ titulo = D.seguidos + ' dias seguidos registrando'; sub = 'Consistência antes da perfeição'; }
    else { titulo = D.nome + ' registrado'; sub = 'Mais um passo no foco'; }
    const w = 230, x = (W - w) / 2, y = 96;
    fonte(ctx, 20, 'bold');
    const linhas = quebrar(ctx, titulo, w - 28).slice(0, 3);
    const h = 14 + 40 + 6 + 14 + 8 + linhas.length * 23 + 6 + 14 + 14;
    ctx.save(); ctx.shadowColor = 'rgba(34,197,94,.45)'; ctx.shadowBlur = 30; rr(ctx, x, y, w, h, 22); ctx.fillStyle = 'rgba(15,23,42,.01)'; ctx.fill(); ctx.restore();
    vidro(ctx, x, y, w, h, 22, 'rgba(74,222,128,.55)');
    /* medalha */
    const mx = x + w / 2, my = y + 14 + 16;
    ctx.strokeStyle = '#fde047'; ctx.lineWidth = 2.4; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.arc(mx, my, 12, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(mx - 6, my + 10); ctx.lineTo(mx - 9, my + 26); ctx.lineTo(mx, my + 20); ctx.lineTo(mx + 9, my + 26); ctx.lineTo(mx + 6, my + 10); ctx.stroke();
    let yy = y + 14 + 40 + 6;
    texto(ctx, 'CONQUISTA DESBLOQUEADA', mx, yy + 11, { tam: 11, peso: 'bold', cor: '#bbf7d0', alinhar: 'center', espaco: 2 });
    yy += 14 + 8;
    linhas.forEach(l => { texto(ctx, l, mx, yy + 18, { tam: 20, peso: 'bold', alinhar: 'center' }); yy += 23; });
    texto(ctx, sub, mx, yy + 6 + 12, { tam: 12, cor: '#cbd5e1', alinhar: 'center', max: w - 24 });
    cartaoVidroPadrao(ctx, D);
  }

  function m14(ctx, D){ /* Quiz de calorias */
    fundo(ctx);
    const real = Math.round(D.t.kcal);
    const arred = v => Math.max(10, Math.round(v / 10) * 10);
    let baixo = arred(real * .55), alto = arred(real * 1.6);
    if(baixo === real) baixo -= 10; if(alto === real) alto += 10;
    const ops = [{ v: real, ok: true }, { v: baixo }, { v: alto }];
    if(!quizOrdem) quizOrdem = [0, 1, 2].sort(() => Math.random() - .5);
    const ordem = quizOrdem.map(i => ops[i]);
    const x = 22, w = W - 44, y = 96, h = 14 + 22 + 8 + 3 * 38 + 2 * 8 + 14;
    vidro(ctx, x, y, w, h, 22);
    texto(ctx, 'Quantas calorias tem esse ' + D.nome.toLowerCase() + '?', x + w / 2, y + 32, { tam: 17, peso: 'bold', alinhar: 'center', max: w - 24 });
    let yy = y + 14 + 22 + 8;
    ordem.forEach((o, i) => {
      rr(ctx, x + 14, yy, w - 28, 38, 12); ctx.fillStyle = o.ok ? VERDE : 'rgba(255,255,255,.14)'; ctx.fill();
      texto(ctx, 'ABC'[i] + '   ' + int(o.v) + ' kcal', x + 26, yy + 24, { tam: 15, peso: 'bold', cor: o.ok ? '#052e16' : '#ffffff' });
      if(o.ok) texto(ctx, 'certo!', x + w - 26, yy + 24, { tam: 15, peso: 'bold', cor: '#052e16', alinhar: 'right' });
      yy += 46;
    });
    const h2 = 12 + 18 + 8 + 44 + 12, y2 = H - 76 - h2;
    vidro(ctx, 16, y2, W - 32, h2, 22);
    texto(ctx, 'Resposta calculada pelo app', 32, y2 + 26, { tam: 14, peso: 'bold', max: W - 120 });
    marca(ctx, W - 32, y2 + 25, 'right');
    totais4(ctx, D, 32, y2 + 38, W - 64);
  }

  function m15(ctx, D){ /* Meu dia inteiro */
    fundo(ctx);
    const L = D.linhaDia;
    const x = 16, w = W - 32, pad = 16;
    const h = 14 + 20 + 10 + L.length * 16 + (L.length - 1) * 8 + 10 + 27 + 10 + 44 + 14;
    const y = H - 76 - h;
    vidro(ctx, x, y, w, h, 22);
    texto(ctx, 'Meu dia no PROFIT', x + pad, y + 29, { tam: 17, peso: 'bold' });
    texto(ctx, D.dataCurta, x + w - pad, y + 28, { tam: 11, peso: 'bold', alinhar: 'right', cor: 'rgba(255,255,255,.85)' });
    let yy = y + 14 + 20 + 10;
    L.forEach(r => {
      const cx = x + pad + 7, cy = yy + 8;
      ctx.beginPath(); ctx.arc(cx, cy, 7, 0, Math.PI * 2);
      if(r.feito){ ctx.fillStyle = '#4ade80'; ctx.fill(); } else { ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.stroke(); }
      texto(ctx, r.nome, x + pad + 24, yy + 12, { tam: 13, peso: r.atual ? 'bold' : 'normal', max: w - pad * 2 - 130 });
      texto(ctx, r.feito ? int(r.kcal) + ' kcal' : 'falta registrar', x + w - pad, yy + 12, { tam: 13, alinhar: 'right', cor: r.feito ? '#ffffff' : '#cbd5e1' });
      yy += 24;
    });
    yy += 2;
    const linhaMeta = D.metaK ? int(D.dia.kcal) + ' de ' + int(D.metaK) + ' kcal' : int(D.dia.kcal) + ' kcal no dia';
    texto(ctx, linhaMeta, x + pad, yy + 12, { tam: 12, peso: 'bold' });
    if(D.metaK){
      const status = D.dia.kcal <= D.metaK * 1.1 ? 'no ritmo certo' : 'acima da meta';
      texto(ctx, status, x + w - pad, yy + 12, { tam: 12, cor: '#bbf7d0', alinhar: 'right' });
    }
    barra(ctx, x + pad, yy + 19, w - pad * 2, 8, D.metaK ? D.dia.kcal / D.metaK : 0, '#4ade80', 'rgba(255,255,255,.2)');
    yy += 27 + 10;
    totais4(ctx, D, x + pad, yy, w - pad * 2);
  }

  const MODELOS = [
    { id: 5, nome: 'Cartão de vidro', fn: m5 },
    { id: 1, nome: 'Resumo esportivo', fn: m1 },
    { id: 11, nome: 'Vidro com meta', fn: m11 },
    { id: 12, nome: 'Conheça o PROFIT', fn: m12 },
    { id: 13, nome: 'Conquista', fn: m13 },
    { id: 14, nome: 'Quiz de calorias', fn: m14 },
    { id: 15, nome: 'Meu dia inteiro', fn: m15 },
    { id: 2, nome: 'Meta do dia', fn: m2 },
    { id: 3, nome: 'Anel de macros', fn: m3 },
    { id: 4, nome: 'Rótulo nutricional', fn: m4 },
    { id: 6, nome: 'Figurinhas', fn: m6 },
    { id: 7, nome: 'Checklist', fn: m7 },
    { id: 8, nome: 'Polaroid', fn: m8 },
    { id: 9, nome: 'Recibo', fn: m9 },
    { id: 10, nome: 'Capa de revista', fn: m10 }
  ];

  function desenhar(canvas, D, modeloId){
    const ctx = canvas.getContext('2d');
    if(!ctx) return false;
    canvas.width = W * S; canvas.height = H * S;
    ctx.setTransform(S, 0, 0, S, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const m = MODELOS.find(x => x.id === modeloId) || MODELOS[0];
    m.fn(ctx, D);
    return true;
  }

  /* ---------------- tela ---------------- */

  /* Estilos do Story ficam aqui dentro: assim a tela funciona mesmo que o celular
     ainda esteja com o app.css antigo guardado (primeira abertura após atualizar). */
  const CSS = `
#diarioCard .story-titulo{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}
#diarioCard .story-abrir{background:#14532d;color:#bbf7d0;border:1px solid #22c55e;border-radius:12px;min-height:40px;padding:8px 12px;font-size:12px;font-weight:bold;cursor:pointer}
#storyModal .story-modal{max-height:94vh;overflow:auto;-webkit-overflow-scrolling:touch}
#storyModal .story-refeicoes{display:grid;gap:8px}
#storyModal .story-refeicao{display:flex;flex-direction:column;align-items:flex-start;gap:3px;width:100%;min-height:58px;padding:11px 14px;border-radius:14px;border:1px solid var(--border,rgba(148,163,184,.25));background:var(--soft,#172338);color:var(--text,#f8fafc);text-align:left;font:inherit;cursor:pointer;touch-action:manipulation}
#storyModal .story-refeicao:active{transform:scale(.98)}
#storyModal .story-refeicao strong{font-size:15px}
#storyModal .story-refeicao span{font-size:12px;color:var(--muted,#94a3b8)}
#storyModal .story-foto-grande{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:6px 0 10px}
#storyModal .story-foto-grande button{min-height:96px;border-radius:16px;border:1px solid #22c55e;background:#14532d;color:#bbf7d0;font:inherit;font-weight:bold;font-size:15px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;cursor:pointer;touch-action:manipulation}
#storyModal .story-foto-grande button span{font-size:28px;line-height:1}
#storyModal .story-sem-foto,#storyModal .story-trocar{width:100%;min-height:44px;margin-top:8px;border-radius:12px;background:transparent;color:var(--muted,#94a3b8);border:1px solid var(--border,rgba(148,163,184,.25));font:inherit;cursor:pointer}
#storyModal .story-previa{display:flex;justify-content:center;margin:4px 0 10px}
#storyModal .story-previa canvas{display:block;border-radius:14px;box-shadow:0 10px 30px rgba(0,0,0,.35);background:#0b1220;max-width:100%}
#storyModal .story-foto-acoes{display:grid;grid-template-columns:1fr 1fr;gap:8px}
#storyModal .story-foto-acoes button{min-height:44px;border-radius:12px;border:1px dashed #22c55e;background:var(--soft,#172338);color:var(--text,#f8fafc);font:inherit;font-weight:bold;cursor:pointer}
#storyModal .story-modelos{display:flex;gap:6px;overflow-x:auto;padding:10px 2px 6px;scrollbar-width:thin}
#storyModal .story-chip{flex:0 0 auto;min-height:38px;padding:6px 12px;border-radius:999px;border:1px solid var(--border,rgba(148,163,184,.25));background:var(--soft,#172338);color:var(--text,#f8fafc);font:inherit;font-size:12px;font-weight:bold;white-space:nowrap;cursor:pointer}
#storyModal .story-chip.active{background:#22c55e;border-color:#22c55e;color:#052e16}
#storyModal [hidden]{display:none!important}
`;
  function injetarCSS(){
    if(document.getElementById('storyEstilo')) return;
    const st = document.createElement('style');
    st.id = 'storyEstilo'; st.textContent = CSS;
    document.head.appendChild(st);
  }

  function passo(nome){
    ['Escolha', 'Foto', 'Editor'].forEach(n => { const el = $s('storyPasso' + n); if(el) el.hidden = n !== nome; });
    const caixa = document.querySelector('#storyModal .story-modal');
    if(caixa) caixa.scrollTop = 0;
  }

  function abrir(){
    const lista = refeicoesComItens();
    if(!lista.length){ toast('Registre alimentos neste dia para criar o story. 📸'); return; }
    injetarCSS();
    quizOrdem = null;
    mostrarEscolha(lista);
    $s('storyModal').classList.add('show');
    $s('storyModal').setAttribute('aria-hidden', 'false');
  }

  function fechar(){
    $s('storyModal').classList.remove('show');
    $s('storyModal').setAttribute('aria-hidden', 'true');
  }

  function mostrarEscolha(lista){
    passo('Escolha');
    const box = $s('storyRefeicoes');
    box.innerHTML = '';
    (lista || refeicoesComItens()).forEach(r => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'story-refeicao';
      b.dataset.tipo = r.tipo;
      b.innerHTML = '<strong></strong><span></span>';
      b.querySelector('strong').textContent = refeicoes[r.tipo].nome;
      b.querySelector('span').textContent = r.lista.length + (r.lista.length === 1 ? ' alimento' : ' alimentos') + ' · ' + int(r.t.kcal) + ' kcal';
      b.addEventListener('click', ev => {
        ev.preventDefault(); ev.stopPropagation();
        refeicaoSel = r.tipo; quizOrdem = null;
        if(foto) mostrarEditor(); else passo('Foto');
      });
      box.appendChild(b);
    });
  }

  function mostrarEditor(){
    passo('Editor');
    montarModelos();
    atualizarPrevia();
  }

  function montarModelos(){
    const box = $s('storyModelos');
    box.innerHTML = '';
    MODELOS.forEach(m => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'story-chip' + (m.id === modeloSel ? ' active' : '');
      b.textContent = m.nome;
      b.setAttribute('aria-pressed', m.id === modeloSel ? 'true' : 'false');
      b.onclick = () => {
        modeloSel = m.id;
        try{ localStorage.setItem(LS_MODELO, String(m.id)); }catch(e){}
        box.querySelectorAll('.story-chip').forEach(c => { c.classList.remove('active'); c.setAttribute('aria-pressed', 'false'); });
        b.classList.add('active'); b.setAttribute('aria-pressed', 'true');
        atualizarPrevia();
      };
      box.appendChild(b);
    });
    const ativo = box.querySelector('.story-chip.active');
    if(ativo && ativo.scrollIntoView) try{ ativo.scrollIntoView({ block: 'nearest', inline: 'center' }); }catch(e){}
  }

  /* Tamanho da prévia na tela: calculado aqui, não depende do CSS.
     A imagem gerada continua com 1080 × 1920. */
  function tamanhoPrevia(larguraDisponivel, alturaJanela){
    const alt = Math.max(240, Math.min(alturaJanela * 0.52, 460));
    let w = Math.round(alt * 9 / 16);
    if(larguraDisponivel > 0) w = Math.min(w, Math.floor(larguraDisponivel));
    return { w, h: Math.round(w * 16 / 9) };
  }

  function ajustarPrevia(){
    const c = $s('storyCanvas');
    const caixa = c.parentElement;
    const lw = (caixa && caixa.clientWidth) || Math.min(window.innerWidth - 58, 446);
    const t = tamanhoPrevia(lw, window.innerHeight || 640);
    c.style.width = t.w + 'px';
    c.style.height = t.h + 'px';
  }

  function atualizarPrevia(){
    const D = montarDados();
    if(!D){ mostrarEscolha(); return; }
    desenhar($s('storyCanvas'), D, modeloSel);
    ajustarPrevia();
  }

  const MAX_LADO = 2160; /* fotos de câmera grandes são reduzidas: menos memória, desfoque mais rápido */

  function prepararFoto(img){
    const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
    if(!iw || !ih) return null;
    const esc = Math.min(1, MAX_LADO / Math.max(iw, ih));
    if(esc >= 1) return img;
    try{
      const c = document.createElement('canvas');
      c.width = Math.round(iw * esc); c.height = Math.round(ih * esc);
      const ctx = c.getContext('2d');
      if(!ctx) return img;
      ctx.drawImage(img, 0, 0, c.width, c.height);
      return c;
    }catch(e){ return img; }
  }

  function escolherFoto(ev){
    const arq = ev.target.files && ev.target.files[0];
    ev.target.value = '';
    if(!arq) return;
    if(arq.type && !/^image\//.test(arq.type)){ toast('Escolha uma imagem.'); return; }
    const url = URL.createObjectURL(arq);
    const img = new Image();
    img.onload = () => {
      const pronta = prepararFoto(img);
      URL.revokeObjectURL(url);
      if(!pronta){ toast('Não foi possível abrir essa foto.'); return; }
      foto = pronta;
      mostrarEditor();
    };
    img.onerror = () => { URL.revokeObjectURL(url); toast('Não foi possível abrir essa foto. Tente outra.'); };
    img.src = url;
  }

  function nomeArquivo(){
    const D = montarDados();
    const base = D ? D.nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-') : 'refeicao';
    return 'PROFIT-' + base + '-' + dataAtual + '.png';
  }

  function gerarBlob(){
    return new Promise(res => {
      const c = $s('storyCanvas');
      try{ c.toBlob(b => res(b), 'image/png'); }catch(e){ res(null); }
    });
  }

  async function baixar(){
    const blob = await gerarBlob();
    if(!blob){ toast('Não foi possível gerar a imagem neste aparelho.'); return; }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = nomeArquivo();
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    toast('Imagem salva no aparelho. 📥');
  }

  async function copiarLinkApp(){
    const link = location.origin + location.pathname;
    try{ await navigator.clipboard.writeText(link); return true; }catch(e){ return false; }
  }

  async function compartilhar(){
    const blob = await gerarBlob();
    if(!blob){ toast('Não foi possível gerar a imagem neste aparelho.'); return; }
    let copiou = false;
    if(modeloSel === 12) copiou = await copiarLinkApp();
    try{
      if(typeof File === 'function'){
        const file = new File([blob], nomeArquivo(), { type: 'image/png' });
        if(navigator.share && (!navigator.canShare || navigator.canShare({ files: [file] }))){
          await navigator.share({ files: [file], title: 'Minha refeição no PROFIT' });
          if(copiou) toast('Link do PROFIT copiado: cole no adesivo de link do Instagram. 🔗');
          return;
        }
      }
    }catch(e){ if(e && e.name === 'AbortError') return; }
    await baixar();
    toast(copiou ? 'Imagem salva e link do PROFIT copiado. Cole o link no adesivo do Instagram.' : 'Seu aparelho não compartilha direto. A imagem foi salva.');
  }

  function iniciar(){
    if(!$s('storyModal') || !$s('storyAbrirBtn')) return;
    injetarCSS();
    $s('storyAbrirBtn').onclick = abrir;
    $s('storyFecharBtn').onclick = fechar;
    $s('storyModal').addEventListener('click', e => { if(e.target === $s('storyModal')) fechar(); });
    $s('storyTrocarBtn').onclick = () => mostrarEscolha();
    const camera = () => $s('storyCameraInput').click();
    const galeria = () => $s('storyGaleriaInput').click();
    $s('storyCameraBtn').onclick = camera;
    $s('storyGaleriaBtn').onclick = galeria;
    $s('storyCameraBtn2').onclick = camera;
    $s('storyGaleriaBtn2').onclick = galeria;
    $s('storySemFotoBtn').onclick = () => { foto = null; mostrarEditor(); };
    $s('storyCameraInput').addEventListener('change', escolherFoto);
    $s('storyGaleriaInput').addEventListener('change', escolherFoto);
    $s('storyBaixarBtn').onclick = baixar;
    $s('storyCompartilharBtn').onclick = compartilhar;
    window.addEventListener('resize', () => { if(!$s('storyPassoEditor').hidden) ajustarPrevia(); });
  }

  window.profitStory = { abrir, desenhar, MODELOS, _m: { montarDados, tamanhoPrevia, prepararFoto, foto: img => { foto = img; } } };
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();
