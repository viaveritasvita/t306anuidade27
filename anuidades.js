/* ============================================================
   anuidades.js — MOTOR DA PÁGINA DE ANUIDADES
   Adaptado do motor do ágape (refeicoes.js, amdjornada26/osmjornada26).
   O irmão entra pelo link pessoal (index.html?c=CODIGO); a planilha
   devolve só o primeiro nome, a oficina, a cobrança, o valor e a
   situação. A planilha dá os centavos de identificação; a página gera
   o Pix (BR Code com valor e código) e recebe o comprovante.
   O que se edita fica em anuidades-config.js, não aqui.
   ============================================================ */
(function () {
  'use strict';

  const C = ANUIDADES_CONFIG;
  const A = window.ANU;
  const LS = {
    codigo: A.prefixo + '.codigo',  // último código usado neste aparelho
    nome: A.prefixo + '.nome',      // primeiro nome desse código, para o "Continuar como"
    fila: A.prefixo + '.fila',      // envios que falharam (sem internet) e serão reenviados
  };

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const brl = A.brl;

  function lsGet(k, fallback) {
    try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : fallback; } catch (e) { return fallback; }
  }
  function lsSet(k, v) {
    try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* modo privado: segue sem memória */ }
  }

  /* ---------- estado ---------- */
  const state = { membro: null, of: null, cob: null, pedido: null };

  /* ============================================================
     PIX — BR Code estático com valor (padrão EMV do Banco Central)
     ============================================================ */
  function semAcento(s, max) {
    return String(s).normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/[^A-Za-z0-9 ]/g, '').toUpperCase().trim().slice(0, max);
  }
  const tlv = (id, v) => id + String(v.length).padStart(2, '0') + v;
  function crc16(str) {
    let crc = 0xFFFF;
    for (let i = 0; i < str.length; i++) {
      crc ^= str.charCodeAt(i) << 8;
      for (let j = 0; j < 8; j++) crc = (crc & 0x8000) ? ((crc << 1) ^ 0x1021) & 0xFFFF : (crc << 1) & 0xFFFF;
    }
    return crc.toString(16).toUpperCase().padStart(4, '0');
  }
  function pixPayload(pix, valor, txid) {
    const conta = tlv('00', 'br.gov.bcb.pix') + tlv('01', pix.chave.trim());
    const p = tlv('00', '01')
      + tlv('26', conta)
      + tlv('52', '0000')
      + tlv('53', '986')
      + tlv('54', valor.toFixed(2))
      + tlv('58', 'BR')
      + tlv('59', semAcento(pix.nome, 25))
      + tlv('60', semAcento(pix.cidade, 15))
      + tlv('62', tlv('05', txid))
      + '6304';
    return p + crc16(p);
  }

  /* ============================================================
     ENVIO À PLANILHA (Apps Script, ou mock no modo de teste)
     ============================================================ */
  async function enviar(dados) {
    try {
      const json = await A.post(dados);
      return json.ok !== false;
    } catch (e) {
      if (A.MOCK) return false;
      try {
        await fetch(C.apiUrl, { method: 'POST', mode: 'no-cors', body: JSON.stringify(dados) });
        return true;
      } catch (e2) {
        const fila = lsGet(LS.fila, []);
        fila.push(dados);
        lsSet(LS.fila, fila);
        return false;
      }
    }
  }
  async function esvaziarFila() {
    const fila = lsGet(LS.fila, []);
    if (!fila.length) return;
    lsSet(LS.fila, []);
    for (const d of fila) await enviar(d);
  }

  /* Registra e ESPERA a resposta: a planilha devolve os centavos de
     identificação (únicos entre os membros da mesma cobrança e valor). */
  async function registrarComCentavos(dados) {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 15000);
    try {
      const json = await A.post(dados, ctl.signal);
      return json;
    } catch (e) {
      return null;
    } finally {
      clearTimeout(t);
    }
  }

  /* ============================================================
     OFICINA: brasão, cores e textos do cabeçalho
     ============================================================ */
  function aplicarOficina(of) {
    const raiz = document.documentElement.style;
    const c = of.cores;
    raiz.setProperty('--navy-900', c.escuro);
    raiz.setProperty('--navy-800', c.medio);
    raiz.setProperty('--navy-950', c.profundo);
    raiz.setProperty('--navy-975', c.fundo);
    raiz.setProperty('--acento', c.acento);
    raiz.setProperty('--acento-2', c.acento2);
    document.body.dataset.oficina = of.sigla;
    const meta = $('meta[name="theme-color"]');
    if (meta) meta.content = c.escuro;
    $('#mhBrasoes').innerHTML = `<img class="medallion" src="${of.brasao}" width="240" height="240" alt="Brasão do ${of.nome}">`;
    $('#mhOrdem').textContent = of.ordem + ' · ' + of.oriente;
    $('#mhOficina').textContent = of.nome;
    $('#ftOficina').textContent = of.nome;
    $('#ftOrdem').textContent = of.ordem + ' · ' + of.oriente;
    document.title = 'Anuidade 2027 · ' + of.nome;
  }

  /* ============================================================
     TELAS
     ============================================================ */
  const telas = ['#anEntrada', '#anCarregando', '#anCobranca', '#rfPagamento', '#rfFeito'];
  function mostrar(sel) {
    telas.forEach((s) => { $(s).hidden = s !== sel; });
    $('#btnTrocar').hidden = sel === '#anEntrada' || sel === '#anCarregando';
    window.scrollTo({ top: 0 });
  }

  function mostrarEntrada(msg) {
    mostrar('#anEntrada');
    const e = $('#anErroCodigo');
    e.textContent = msg || '';
    e.hidden = !msg;
    if (msg) $('#anTenhoCodigo').open = true;
    voltarBusca();
    $('#rfDemo').hidden = !A.MOCK;
    if (A.MOCK) $('#rfDemo').innerHTML = '<strong>Modo de teste.</strong> ' + (window.ANUIDADES_MOCK.dica || 'veja os códigos em mock.js') + '.';
    setTimeout(() => (msg ? $('#fCodigo') : $('#fNome')).focus(), 50);
  }

  /* ============================================================
     ENTRADA POR NOME: o irmão digita, escolhe o seu nome e entra
     ============================================================ */
  let tBusca = 0, nBusca = 0;
  function erroNome(msg) {
    const e = $('#anErroNome');
    e.textContent = msg || '';
    e.hidden = !msg;
  }
  function voltarBusca() {
    erroNome('');
  }
  function infoBusca(msg) {
    $('#anBuscaInfo').textContent = msg || '';
    $('#anBuscaInfo').hidden = !msg;
  }
  async function buscarNome() {
    const q = $('#fNome').value.trim();
    const lista = $('#anOpcoes');
    erroNome('');
    if (q.normalize('NFD').replace(/[^A-Za-z]/g, '').length < 3) { lista.hidden = true; infoBusca(''); return; }
    const meu = ++nBusca;
    let json = null;
    try { json = await A.get({ acao: 'buscar', q }); } catch (e) { json = null; }
    if (meu !== nBusca) return; // chegou resposta de uma busca mais nova
    lista.innerHTML = '';
    lista.hidden = true;
    if (!json || !json.ok) return infoBusca('Não foi possível buscar agora. Verifique a internet e tente de novo.');
    if (json.muitos) return infoBusca('Muitos nomes parecidos: digite também um sobrenome.');
    if (!json.opcoes.length) return infoBusca('Nenhum nome encontrado. Confira a grafia ou fale com o Tesoureiro.');
    infoBusca('Toque no seu nome:');
    json.opcoes.forEach((o) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('role', 'option');
      b.textContent = o.rotulo;
      b.addEventListener('click', () => escolher(o));
      lista.appendChild(b);
    });
    lista.hidden = false;
  }
  function escolher(o) {
    const lista = document.querySelector('#anOpcoes'); if (lista) lista.innerHTML = '';
    const info = document.querySelector('#anBuscaInfo'); if (info) info.textContent = '';
    if (A.CODIGO.test(o.codigo)) irParaCodigo(o.codigo, 'nome');
  }

  async function carregarMembro(codigo, via) {
    mostrar('#anCarregando');
    let json = null;
    try { json = await A.get(via ? { acao: 'membro', cod: codigo, via } : { acao: 'membro', cod: codigo }); } catch (e) { json = null; }
    if (!json) return mostrarEntrada('Não foi possível consultar agora. Verifique a internet e tente de novo.');
    if (!json.ok || !json.membro || !A.oficina(json.membro.oficina)) {
      try { localStorage.removeItem(LS.codigo); } catch (e) { /* segue */ }
      return mostrarEntrada('Código não encontrado. Confira o código na mensagem do Tesoureiro.');
    }
    lsSet(LS.codigo, codigo);
    const m = json.membro;
    lsSet(LS.nome, m.primeiroNome || '');
    state.membro = m;
    state.of = A.oficina(m.oficina);
    state.cob = A.cobranca(m.oficina, m.referencia);
    aplicarOficina(state.of);
    // Pix já gerado antes: refaz o QR com o mesmo valor (o código Pix é determinístico)
    state.pedido = m.valorPix ? montarPedido(m.valorPix - (m.centavos || 0) / 100, m.centavos || 0) : null;
    renderCobranca();
  }

  function rotuloStatus(st) {
    return st === 'Pix gerado' ? 'Em aberto · Pix gerado' : st;
  }

  function renderCobranca() {
    const m = state.membro, of = state.of, cob = state.cob;
    const ref = m.referencia || C.referenciaPadrao;
    $('#anSaudacao').textContent = `Prezado ${of.tratamento} ${m.primeiroNome},`;
    $('#anReferencia').textContent = ref;
    const ano = String(ref).match(/\d{4}/); const ac = $('#mhTitulo .title-accent'); if (ano && ac) ac.textContent = ano[0];
    if (cob && cob.valorHTML && !(Number(m.valor) > 0 && Number(m.valor) !== Number(cob.valorBRL))) $('#anValor').innerHTML = cob.valorHTML; // composição fixa do config
    else $('#anValor').textContent = cob ? A.valorTexto(m.oficina, ref, m.valor).replace(/, valor em reais a confirmar pelo Tesoureiro$/, '') : '';
    const st = m.status;
    const badge = $('#anStatus');
    badge.textContent = rotuloStatus(st);
    badge.className = 'rf-badge' + (st === 'Confirmado' || st === 'Isento' ? ' is-ok' : '');
    const quitado = st === 'Confirmado' || st === 'Isento';
    const prazo = A.situacaoPrazo(m.oficina, ref);
    $('#anPrazo').textContent = !quitado && prazo ? prazo.charAt(0).toUpperCase() + prazo.slice(1) : '';
    $('#anPrazo').classList.toggle('is-atraso', A.atrasado(m.oficina, ref));
    $('#anPrazo').hidden = quitado || !prazo;
    $('#anTexto').textContent = cob ? cob.texto : 'Cobrança ainda não configurada no site. Fale com o Tesoureiro.';
    /* outra cobrança em aberto do mesmo irmão (ex.: anuidade anterior) */
    const outras = (m.outras || []).filter((o) => A.CODIGO.test(o.codigo));
    const box = $('#anOutras');
    box.innerHTML = '';
    box.hidden = !outras.length;
    outras.forEach((o) => {
      const p = document.createElement('p');
      const a = document.createElement('a');
      a.href = '?c=' + o.codigo;
      a.textContent = 'Ver e pagar';
      a.addEventListener('click', (ev) => { ev.preventDefault(); irParaCodigo(o.codigo); });
      p.append('Consta também em aberto: ' + o.referencia + (o.valor ? ', ' + A.brl(o.valor) : '') + '. ', a);
      box.appendChild(p);
    });

    const reais = A.valorPix(m.oficina, ref, m.valor);
    const aberto = st === 'Em aberto' || st === 'Pix gerado';
    $('#anConfirmado').hidden = st !== 'Confirmado';
    $('#anIsento').hidden = st !== 'Isento';
    $('#anAConfirmar').hidden = st !== 'A confirmar';
    $('#anSemValor').hidden = !(aberto && cob && reais == null);
    $('#rfForm').hidden = !(aberto && reais != null);
    $('#btnGerar').textContent = state.pedido ? 'Ver o Pix' : 'Gerar Pix';

    const pixOk = A.pixOk(m.oficina);
    $('#rfDemo').hidden = pixOk && !A.MOCK;
    $('#rfDemo').innerHTML = A.MOCK
      ? '<strong>Modo de teste.</strong> Dados fictícios: não faça pagamentos por esta página.'
      : '<strong>Versão de avaliação.</strong> O Pix desta oficina ainda será configurado: não faça pagamentos por esta página.';
    if (!A.MOCK) $('#rfFootNote').textContent = 'Pagamentos registrados para conferência do Tesoureiro';

    atualizarWhats();
    if (st === 'Pagamento informado') return mostrarFeito();
    mostrar('#anCobranca');
  }

  /* ============================================================
     GERAÇÃO DO PIX
     ============================================================ */
  function erro(msg) {
    const el = $('#rfErro');
    el.textContent = msg;
    el.hidden = !msg;
  }

  const pagadorOutro = () => $('input[name="pagador"]:checked').value === 'outro';
  function marcarPagador(outro) {
    $$('input[name="pagador"]').forEach((el) => {
      el.checked = (el.value === 'outro') === outro;
      el.closest('label').classList.toggle('is-on', el.checked);
    });
    $('#fPagadorBox').hidden = !outro;
  }

  function montarPedido(base, centavos) {
    const m = state.membro;
    const valor = Math.round((base + centavos / 100) * 100) / 100;
    const payload = A.pixOk(m.oficina) ? pixPayload(state.of.pix, valor, m.codigo) : '';
    return { codigo: m.codigo, base, centavos, valor, payload };
  }

  function ocupado(sim) {
    const b = $('#btnGerar');
    b.disabled = sim;
    b.textContent = sim ? 'Gerando seu Pix…' : 'Gerar Pix';
  }

  async function gerarPix(ev) {
    if (ev) ev.preventDefault();
    if ($('#btnGerar').disabled) return;
    const m = state.membro;
    if (state.pedido) return mostrarPagamento(); // Pix já gerado: mesmo valor, mesmo código
    const base = A.valorPix(m.oficina, m.referencia, m.valor);
    if (base == null) return erro('Valor em reais a confirmar pelo Tesoureiro.');
    erro('');
    const dados = {
      acao: 'registrar',
      codigo: m.codigo,
      pagadorOutro: pagadorOutro(),
      pagador: pagadorOutro() ? $('#fPagador').value.trim() : '',
      bancoPagador: $('#fBanco').value.trim(),
      valorBase: base,
    };
    ocupado(true);
    const r = await registrarComCentavos(dados);
    ocupado(false);
    let centavos = 0;
    let baseFinal = base;
    if (r && r.ok && typeof r.centavos === 'number') {
      centavos = r.centavos;
      if (typeof r.valor === 'number') baseFinal = Math.round((r.valor - centavos / 100) * 100) / 100;
    } else if (r && r.ok === false) {
      return erro(r.erro === 'valor a definir' ? 'Valor em reais a confirmar pelo Tesoureiro.' : 'A planilha não aceitou o pedido (' + (r.erro || 'erro') + '). Fale com o Tesoureiro.');
    } else {
      enviar({ ...dados, centavosFixos: 0 }); // sem resposta: segue sem centavos e avisa a planilha
    }
    state.pedido = montarPedido(baseFinal, centavos);
    if (m.status === 'Em aberto') m.status = 'Pix gerado';
    mostrarPagamento();
  }

  function desenharQr(texto) {
    const qr = qrcode(0, 'M');
    qr.addData(texto);
    qr.make();
    $('#payQr').innerHTML = qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
  }

  /* ---------- comprovante (foto ou PDF) ----------
     Fotos são reduzidas (lado maior 1600 px, JPEG) antes de subir. */
  function lerComoBase64(blob) {
    return new Promise((ok, falha) => {
      const fr = new FileReader();
      fr.onload = () => ok(String(fr.result).split(',')[1]);
      fr.onerror = falha;
      fr.readAsDataURL(blob);
    });
  }
  async function reduzirFoto(file) {
    try {
      const bmp = await createImageBitmap(file);
      const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
      const cv = document.createElement('canvas');
      cv.width = Math.round(bmp.width * k);
      cv.height = Math.round(bmp.height * k);
      cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
      const blob = await new Promise((ok) => cv.toBlob(ok, 'image/jpeg', 0.82));
      return blob ? { blob, mime: 'image/jpeg' } : { blob: file, mime: file.type };
    } catch (e) {
      return { blob: file, mime: file.type }; // formato que o navegador não abre (ex.: HEIC): vai como está
    }
  }
  async function enviarComprovante(input) {
    const file = input.files && input.files[0];
    const box = input.closest('.rf-upload');
    const msg = $('.rf-upload-msg', box);
    if (!file) return;
    const m = state.membro;
    const ehPdf = file.type === 'application/pdf';
    if (!ehPdf && !/^image\//.test(file.type)) { msg.textContent = 'Envie uma foto ou um PDF.'; return; }
    if (file.size > 6 * 1024 * 1024 && ehPdf) { msg.textContent = 'PDF grande demais (máximo 6 MB).'; return; }
    box.classList.add('is-busy');
    msg.textContent = 'Enviando o comprovante…';
    try {
      const { blob, mime } = ehPdf ? { blob: file, mime: 'application/pdf' } : await reduzirFoto(file);
      const dados = await lerComoBase64(blob);
      const json = await A.post({ acao: 'comprovante', codigo: m.codigo, mime, dados });
      if (!json.ok) throw new Error(json.erro || 'erro');
      m.comprovante = true;
      if (m.status === 'Pix gerado' || m.status === 'Em aberto') m.status = 'Pagamento informado';
      atualizarUpload();
      if (!$('#rfPagamento').hidden) setTimeout(mostrarFeito, 900);
    } catch (e) {
      msg.textContent = 'Não foi possível enviar agora. Tente de novo ou mande pelo WhatsApp.';
    } finally {
      box.classList.remove('is-busy');
      input.value = '';
    }
  }
  function atualizarUpload() {
    const enviado = state.membro && state.membro.comprovante;
    $$('.rf-upload').forEach((b) => {
      b.hidden = false;
      b.classList.toggle('is-ok', !!enviado);
      $('.rf-btn', b).textContent = enviado ? 'Comprovante enviado' : 'Enviar o comprovante';
      $('.rf-upload-msg', b).textContent = enviado ? 'Recebido. Obrigado. (pode enviar outro, se precisar)' : 'Foto (print) ou PDF do comprovante do Pix.';
    });
  }

  /* ---------- WhatsApp do Tesoureiro da oficina ----------
     A mensagem já vai escrita com o código, a cobrança e o valor. */
  function textoWhats(tipo) {
    const m = state.membro, of = state.of, p = state.pedido;
    const ref = m.referencia || C.referenciaPadrao;
    if (tipo === 'comprovante') {
      const v = p ? brl(p.valor) : A.valorTexto(m.oficina, ref, m.valor);
      return `Saudações fraternas, Tesoureiro. Sou o ${of.tratamento} ${m.primeiroNome}, do ${of.nome}. Paguei a ${ref} (código ${m.codigo}), no valor de ${v}. Segue o comprovante do Pix:`;
    }
    return `Saudações fraternas, Tesoureiro. Sou o ${of.tratamento} ${m.primeiroNome}, do ${of.nome}. Tenho uma dúvida sobre a ${ref} (código ${m.codigo}):`;
  }
  function atualizarWhats() {
    const w = state.membro ? A.whatsTesoureiro(state.membro.oficina) : '';
    $$('[data-whats]').forEach((a) => {
      a.hidden = !w;
      if (w) a.href = `https://wa.me/${w}?text=${encodeURIComponent(textoWhats(a.dataset.whats))}`;
    });
  }

  function mostrarPagamento() {
    const p = state.pedido, m = state.membro, of = state.of;
    mostrar('#rfPagamento');
    document.body.dataset.modo = 'pagamento';
    $('#payCodigo').textContent = p.codigo;
    $('#payCodigo2').textContent = p.codigo;
    $('#payTotal').textContent = brl(p.valor);
    $('#payQuem').textContent = `${m.primeiroNome} · ${m.referencia || C.referenciaPadrao} · ${of.sigla}`;
    $('#payChave').textContent = of.pix.chave;
    $('#payFavorecido').textContent = A.configurado(of.pix.titular) ? of.pix.titular : of.pix.nome;
    const banco = A.configurado(of.pix.banco) ? of.pix.banco : '';
    $('#payBanco').textContent = banco;
    $('#payBanco').hidden = $('#payBancoLbl').hidden = !banco;
    $('#payValor').textContent = brl(p.valor);
    const cent = p.centavos || 0;
    $('#payCentavos').hidden = !cent;
    if (cent) $('#payCentavos').innerHTML = `Os <strong>${cent} ${cent > 1 ? 'centavos' : 'centavo'}</strong> a mais identificam o seu Pix no extrato. Pague o <strong>valor exato</strong>.`;
    atualizarUpload();
    $('#btnCopiaCola').hidden = $('#btnCopiaChave').hidden = !p.payload;
    if (p.payload) desenharQr(p.payload);
    else $('#payQr').innerHTML = '<p class="rf-qr-demo">Versão de avaliação<br><small>O QR Code do Pix aparece aqui, já com o valor.</small></p>';
    atualizarWhats();
  }

  async function informarPagamento() {
    const m = state.membro;
    m.status = 'Pagamento informado';
    enviar({ acao: 'pago', codigo: m.codigo });
    mostrarFeito();
  }

  function mostrarFeito() {
    const m = state.membro, p = state.pedido;
    mostrar('#rfFeito');
    document.body.dataset.modo = 'feito';
    $('#doneNome').textContent = `${state.of.tratamento} ${m.primeiroNome}`;
    $('#doneCodigo').textContent = m.codigo;
    $('#doneTotal').textContent = p ? brl(p.valor) : '';
    $('#btnVerPix').hidden = !p;
    atualizarWhats();
    atualizarUpload();
  }

  /* ---------- utilidades ---------- */
  let toastTimer;
  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('is-visible'), 2200);
  }
  async function copiar(texto, msg) {
    try { await navigator.clipboard.writeText(texto); }
    catch (e) {
      const ta = document.createElement('textarea');
      ta.value = texto; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); } catch (e2) { /* sem cópia */ }
      ta.remove();
    }
    toast(msg);
  }

  function irParaCodigo(codigo, via) {
    const url = new URL(location.href);
    url.searchParams.set('c', codigo);
    history.replaceState(null, '', url.pathname + url.search);
    carregarMembro(codigo, via);
  }

  /* ============================================================
     INÍCIO
     ============================================================ */
  function init() {
    $('#anFormCodigo').addEventListener('submit', (ev) => {
      ev.preventDefault();
      const c = A.limparCodigo($('#fCodigo').value);
      if (!A.CODIGO.test(c)) return mostrarEntrada('O código tem 6 letras e números. Confira na mensagem do Tesoureiro.');
      irParaCodigo(c);
    });
    $('#fCodigo').addEventListener('input', (ev) => { ev.target.value = ev.target.value.toUpperCase(); });
    $('#fNome').addEventListener('input', () => { clearTimeout(tBusca); tBusca = setTimeout(buscarNome, 350); });
    $('#anFormNome').addEventListener('submit', (ev) => { ev.preventDefault(); clearTimeout(tBusca); buscarNome(); });

    $$('input[name="pagador"]').forEach((el) => el.addEventListener('change', () => {
      marcarPagador(el.value === 'outro');
      if (el.value === 'outro') $('#fPagador').focus();
    }));
    $('#rfForm').addEventListener('submit', gerarPix);
    $('#btnCopiaCola').addEventListener('click', () => copiar(state.pedido.payload, 'Código Pix copiado'));
    $('#btnCopiaChave').addEventListener('click', () => copiar(state.of.pix.chave, 'Chave Pix copiada'));
    $('#btnPaguei').addEventListener('click', informarPagamento);
    $('#btnVoltar').addEventListener('click', () => { document.body.dataset.modo = ''; renderCobranca(); });
    $('#btnVerPix').addEventListener('click', mostrarPagamento);
    $('#btnTrocar').addEventListener('click', () => {
      try { localStorage.removeItem(LS.codigo); } catch (e) { /* segue */ }
      location.href = location.pathname;
    });
    $$('.rf-upload input[type="file"]').forEach((el) => el.addEventListener('change', () => enviarComprovante(el)));
    if (A.MOCK) $('#rfFootNote').textContent = 'Modo de teste · planilha ainda não conectada';
    if (A.unica) aplicarOficina(A.unica); // site de uma oficina: cores e brasão desde a entrada

    const daUrl = A.limparCodigo(new URLSearchParams(location.search).get('c'));
    const salvo = lsGet(LS.codigo, '');
    if (A.CODIGO.test(daUrl)) carregarMembro(daUrl);
    else if (daUrl) mostrarEntrada('Código não encontrado. Confira o código na mensagem do Tesoureiro.');
    else {
      /* endereço geral: sempre a busca por nome; quem já entrou neste aparelho ganha um atalho */
      mostrarEntrada();
      const nomeSalvo = lsGet(LS.nome, '');
      if (A.CODIGO.test(salvo)) {
        const a = $('#lnkContinuar');
        a.textContent = nomeSalvo ? 'Continuar como ' + nomeSalvo : 'Continuar com o último código usado';
        a.addEventListener('click', (ev) => { ev.preventDefault(); irParaCodigo(salvo); });
        $('#anContinuar').hidden = false;
      }
    }

    esvaziarFila();
    window.addEventListener('online', esvaziarFila);
    if ('serviceWorker' in navigator && !A.MOCK) navigator.serviceWorker.register('sw.js').catch(() => {});
  }

  init();
})();
