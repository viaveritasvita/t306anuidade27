/* ============================================================
   AppsScript-anuidades.gs · cobrança da anuidade 2027
   Uma planilha e um Apps Script por oficina. Este é o do site
   da oficina definida no bloco OFICINA abaixo.
   Adaptado do AppsScript-refeicoes.gs do ágape (mesma trava,
   mesmos centavos de identificação, mesmo comprovante no Drive).

   Página (sem senha):
   - GET  ?acao=membro&cod=CODIGO  → primeiro nome, oficina, cobrança,
                                     valor e situação. Nada mais. Registra o acesso.
   - GET  ?acao=buscar&q=NOME      → até 8 opções: nome completo e código pessoal.
                                     O irmão escolhe o seu e entra (Rogério, 13/12/2026:
                                     o link só circula entre os membros).
   - POST {acao:'registrar'}       → "Pix gerado" + centavos de identificação.
   - POST {acao:'pago'}            → "Pagamento informado".
   - POST {acao:'comprovante'}     → foto/PDF no Drive, ligado ao membro.
   Painel (com uma das senhas de USUARIOS_PAINEL):
   - GET  ?acao=listar&chave=SENHA → todos os membros.
   - POST {acao:'confirmar'|'isentar'|'reabrir'|'cobrado', chave, itens:[{codigo, obs}]}

   Menu "Anuidades" na planilha: Configurar e Importar membros.
   ============================================================ */

/* ---------------- OFICINA ----------------
   Tabernáculo Dom Aquino Corrêa nº 306 · site t306anuidade27
   https://t306.vvv.app.br/anuidade/ */
const SIGLA = 'T306';
const NOME_OFICINA = 'Tabernáculo Dom Aquino Corrêa nº 306';
const COR_CABECALHO = '#C11232';
const REFERENCIA_PADRAO = 'Anuidade 2027';
/* Valor em reais usado na importação quando o CSV não trouxer valor.
   Vazio = a definir (a página não gera Pix enquanto o config tiver valorBRL null).
   Quando o valor em reais da anuidade (£ 30,00) for definido, pôr o número aqui
   e no valorBRL do anuidades-config.js.
   Para outra cobrança (ex.: 'T306|Chamada de capital 2027'), acrescente aqui. */
const VALOR_PADRAO = {
  'T306|Anuidade 2027': 235, // £ 30 a R$ 7,85 (Rogério, 13/12/2026)
};
const NOTA_RESUMO = '';

/* Senha do painel.html deste site. Fica só aqui no Apps Script, nunca no GitHub. */
const USUARIOS_PAINEL = {
  // 'senha': 'Nome de quem usa' (uma senha por pessoa; o painel mostra quem entrou)
  'TROQUE-ESTA-SENHA': 'Tesoureiro',
};

const ABA = 'Membros';
const ABA_IMPORTAR = 'Importar';
const CABECALHO = [
  'Código', 'Oficina', 'Referência', 'Nome', 'WhatsApp', 'E-mail',
  'Valor (R$)', 'Centavos de identificação', 'Valor do Pix (R$)', 'Status',
  'Pix gerado em', 'Pagamento informado em', 'Confirmado em', 'Última cobrança em',
  'Titular da conta do Pix', 'Banco do Pix', 'Comprovante', 'Observação do tesoureiro',
  'Último acesso em', 'Acessos', 'Entrou por',
];
const COL = Object.fromEntries(CABECALHO.map((h, i) => [h, i + 1]));
const STATUS = ['Em aberto', 'Pix gerado', 'Pagamento informado', 'Confirmado', 'Isento', 'A confirmar'];
const OFICINAS = [SIGLA]; // linha de outra oficina no CSV é ignorada na importação
const ALFABETO = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // sem 0/O/1/I/L
const CODIGO = /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$/;
const CABECALHO_IMPORTAR = ['Oficina', 'Referência', 'Nome', 'WhatsApp', 'E-mail', 'Valor (R$)', 'Status', 'Observação'];

/* Menu da planilha */
function onOpen() {
  SpreadsheetApp.getUi().createMenu('Anuidades')
    .addItem('Importar membros (aba Importar)', 'importarMembros')
    .addItem('Configurar abas', 'configurar')
    .addToUi();
}

/* Rode UMA VEZ (Executar → configurar). Rodar de novo é seguro. */
function configurar() {
  pastaComprovantes_();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ss.setSpreadsheetTimeZone('America/Cuiaba');
  let sh = ss.getSheetByName(ABA);
  if (!sh) sh = ss.insertSheet(ABA, 0);
  sh.getRange(1, 1, 1, CABECALHO.length).setValues([CABECALHO])
    .setFontWeight('bold').setBackground(COR_CABECALHO).setFontColor('#ffffff');
  sh.setFrozenRows(1);
  sh.getRange(2, COL['Status'], 1000, 1).setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(STATUS, true).build());
  sh.getRange(2, COL['Oficina'], 1000, 1).setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(OFICINAS, true).build());
  ['Valor (R$)', 'Valor do Pix (R$)'].forEach(function (h) { sh.getRange(2, COL[h], 1000, 1).setNumberFormat('"R$" #,##0.00'); });
  sh.getRange(2, COL['Centavos de identificação'], 1000, 1).setNumberFormat('"R$" 0.00');
  sh.getRange(2, COL['WhatsApp'], 1000, 1).setNumberFormat('@');
  sh.getRange(2, COL['Código'], 1000, 1).setNumberFormat('@');
  ['Pix gerado em', 'Pagamento informado em', 'Confirmado em', 'Última cobrança em', 'Último acesso em'].forEach(function (h) {
    sh.getRange(2, COL[h], 1000, 1).setNumberFormat('dd/mm/yyyy hh:mm');
  });
  const faixa = sh.getRange(2, 1, 1000, CABECALHO.length);
  const st = letra_(COL['Status']);
  const f = (txt, cor) => SpreadsheetApp.newConditionalFormatRule()
    .whenFormulaSatisfied('=$' + st + '2="' + txt + '"').setBackground(cor).setRanges([faixa]).build();
  sh.setConditionalFormatRules([
    f('Confirmado', '#e3f1e6'),
    f('Pagamento informado', '#fdf3d8'),
    f('Isento', '#e6ecf5'),
    f('A confirmar', '#eeeeee'),
  ]);

  let imp = ss.getSheetByName(ABA_IMPORTAR);
  if (!imp) imp = ss.insertSheet(ABA_IMPORTAR);
  if (imp.getLastRow() < 1) {
    imp.getRange(1, 1, 1, CABECALHO_IMPORTAR.length).setValues([CABECALHO_IMPORTAR]).setFontWeight('bold');
    imp.getRange(1, 4, 1000, 1).setNumberFormat('@');
  }
  montarResumo_(ss);
}

/* Aba "Resumo" (fórmulas vivas, uma coluna: a oficina deste site).
   A cobrança resumida é a da célula B2 (troque o texto para ver outra). */
function montarResumo_(ss) {
  let r = ss.getSheetByName('Resumo');
  if (!r) r = ss.insertSheet('Resumo');
  r.clear();
  const p = "'" + ABA + "'!";
  const col = function (h) { const l = letra_(COL[h]); return p + '$' + l + '$2:$' + l; };
  const of = col('Oficina'), rf = col('Referência'), st = col('Status'), vl = col('Valor (R$)'), vp = col('Valor do Pix (R$)');
  const base = function (c) { return of + ',' + c + '$4,' + rf + ',$B$2'; };
  const conta = function (c, status) { return '=COUNTIFS(' + base(c) + (status ? ',' + st + ',"' + status + '"' : '') + ')'; };
  const linha = function (rotulo, fn) { return [rotulo, fn('B')]; };
  const linhas = [
    linha('Membros', function (c) { return conta(c); }),
    linha('Pagos (Confirmado)', function (c) { return conta(c, 'Confirmado'); }),
    linha('Pagamento informado', function (c) { return conta(c, 'Pagamento informado'); }),
    linha('Pix gerado sem aviso', function (c) { return conta(c, 'Pix gerado'); }),
    linha('Em aberto', function (c) { return conta(c, 'Em aberto'); }),
    linha('A confirmar', function (c) { return conta(c, 'A confirmar'); }),
    linha('Isentos', function (c) { return conta(c, 'Isento'); }),
    linha('Valor previsto (R$)', function (c) { return '=SUMIFS(' + vl + ',' + base(c) + ',' + st + ',"<>Isento")'; }),
    linha('Valor recebido (R$)', function (c) {
      return '=SUMIFS(' + vp + ',' + base(c) + ',' + st + ',"Confirmado")+SUMIFS(' + vl + ',' + base(c) + ',' + st + ',"Confirmado",' + vp + ',"")';
    }),
    linha('Aguardando conferência (R$)', function (c) { return '=SUMIFS(' + vp + ',' + base(c) + ',' + st + ',"Pagamento informado")'; }),
  ];
  r.getRange('A1').setValue('Resumo da anuidade · ' + NOME_OFICINA).setFontWeight('bold').setFontSize(13);
  r.getRange('A2:B2').setValues([['Cobrança (referência)', REFERENCIA_PADRAO]]);
  r.getRange('A4:B4').setValues([['', SIGLA]]).setFontWeight('bold');
  r.getRange(5, 2, linhas.length, 1).setFormulas(linhas.map(function (l) { return [l[1]]; }));
  r.getRange(5, 1, linhas.length, 1).setValues(linhas.map(function (l) { return [l[0]]; }));
  r.getRange(12, 2, 3, 1).setNumberFormat('"R$" #,##0.00');
  if (NOTA_RESUMO) r.getRange('A16').setValue(NOTA_RESUMO).setFontStyle('italic');
  r.setColumnWidth(1, 260);
}

/* ---------------- carga dos membros ----------------
   Cole o CSV da oficina (carga_membros_SIGLA.csv) na aba "Importar": pelo menu
   Arquivo → Importar → Enviar → "Substituir a página atual", com a aba
   Importar aberta; ou colando o texto em A1 (uma linha por membro).
   Gera um código único de 6 caracteres por membro e cobrança e não
   duplica quem já está na aba Membros (mesma oficina, cobrança e nome). */
function importarMembros() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const imp = ss.getSheetByName(ABA_IMPORTAR);
  const sh = ss.getSheetByName(ABA);
  if (!imp || !sh) throw new Error('Rode "configurar" primeiro.');
  // valores brutos: telefone tratado como número pelo Sheets volta com todos os dígitos
  let linhas = imp.getDataRange().getValues().map(function (r) {
    return r.map(function (c) { return typeof c === 'number' ? String(c) : String(c == null ? '' : c); });
  }).filter(function (r) { return r.join('').trim(); });
  if (!linhas.length) return aviso_('A aba Importar está vazia.');
  // texto colado numa coluna só: separa como CSV
  const larguraUsada = Math.max.apply(null, linhas.map(function (r) { return r.filter(function (c) { return c !== ''; }).length; }));
  if (larguraUsada === 1) {
    const texto = linhas.map(function (r) { return r.filter(function (c) { return c !== ''; })[0]; }).join('\n');
    const sep = (linhas[0].join('').indexOf(';') >= 0) ? ';' : ',';
    linhas = Utilities.parseCsv(texto, sep);
  }
  const cab = linhas.shift().map(function (h) { return chave_(h); });
  const idx = function (nome) { return cab.indexOf(chave_(nome)); };
  const iOf = idx('Oficina'), iRef = idx('Referência'), iNome = idx('Nome'), iW = idx('WhatsApp'),
    iE = idx('E-mail'), iV = idx('Valor (R$)') >= 0 ? idx('Valor (R$)') : idx('Valor'), iS = idx('Status'), iO = idx('Observação');
  if (iOf < 0 || iNome < 0) return aviso_('Cabeçalho do CSV sem as colunas Oficina e Nome.');

  const existentes = {};
  const codigos = {};
  const ultima = sh.getLastRow();
  if (ultima >= 2) {
    sh.getRange(2, 1, ultima - 1, CABECALHO.length).getValues().forEach(function (r) {
      if (!r[0]) return;
      codigos[r[0]] = true;
      existentes[r[COL['Oficina'] - 1] + '|' + (r[COL['Referência'] - 1] || REFERENCIA_PADRAO) + '|' + chave_(r[COL['Nome'] - 1])] = true;
    });
  }

  const novas = [];
  let repetidos = 0;
  const ignorados = [];
  linhas.forEach(function (r, n) {
    const oficina = String(r[iOf] || '').trim().toUpperCase();
    const nome = String(r[iNome] || '').trim();
    if (!nome) return;
    if (OFICINAS.indexOf(oficina) < 0) { ignorados.push('linha ' + (n + 2) + ' (oficina "' + oficina + '")'); return; }
    const ref = (iRef >= 0 && String(r[iRef]).trim()) || REFERENCIA_PADRAO;
    const k = oficina + '|' + ref + '|' + chave_(nome);
    if (existentes[k]) { repetidos++; return; }
    existentes[k] = true;
    let valor = iV >= 0 ? numero_(r[iV]) : '';
    if (valor === '') valor = VALOR_PADRAO[oficina + '|' + ref] !== undefined ? VALOR_PADRAO[oficina + '|' + ref] : '';
    let status = iS >= 0 ? String(r[iS] || '').trim() : '';
    if (STATUS.indexOf(status) < 0) status = 'Em aberto';
    const v = {
      'Código': novoCodigo_(codigos),
      'Oficina': oficina,
      'Referência': ref,
      'Nome': texto_(nome, 120),
      'WhatsApp': texto_(String(iW >= 0 ? r[iW] : '').replace(/\D/g, ''), 20),
      'E-mail': texto_(iE >= 0 ? r[iE] : '', 120),
      'Valor (R$)': valor,
      'Status': status,
      'Observação do tesoureiro': texto_(iO >= 0 ? r[iO] : '', 300),
    };
    novas.push(CABECALHO.map(function (h) { return v[h] !== undefined ? v[h] : ''; }));
  });

  if (novas.length) {
    const lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      const ini = sh.getLastRow() + 1;
      sh.getRange(ini, COL['WhatsApp'], novas.length, 1).setNumberFormat('@');
      sh.getRange(ini, 1, novas.length, CABECALHO.length).setValues(novas);
    } finally {
      lock.releaseLock();
    }
  }
  aviso_('Importação concluída.\n\nNovos: ' + novas.length + '\nJá existiam (não duplicados): ' + repetidos
    + (ignorados.length ? '\nIgnorados: ' + ignorados.join(', ') : ''));
}

/* ---------------- entrada pela página e pelo painel ---------------- */
function doPost_(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const d = JSON.parse(e.postData.contents);
    const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ABA);
    garantirCabecalho_(sh);
    const agora = new Date();

    /* ações do painel: exigem a senha */
    /* painel: nova cobrança (ex.: anuidade anterior, chamada de capital) a partir da linha do irmão.
       itens: [{ codigo, referencia, valor, obs }]; copia oficina, nome, WhatsApp e e-mail; não repete a mesma referência. */
    if (d.acao === 'novaCobranca') {
      const quem = usuario_(d.chave);
      if (!quem) return json_({ ok: false, erro: 'senha incorreta' });
      const todas = linhas_(sh);
      const usados = {};
      todas.forEach(function (x) { if (x[0]) usados[x[0]] = true; });
      const criados = [], ignorados = [];
      (d.itens || []).forEach(function (it) {
        const l = acharLinha_(sh, String(it.codigo || ''));
        const ref = texto_(it.referencia, 60);
        const valor = Math.round((Number(it.valor) || 0) * 100) / 100;
        if (!l || !ref || !(valor > 0)) { ignorados.push(it.codigo); return; }
        const r = sh.getRange(l, 1, 1, CABECALHO.length).getValues()[0];
        const ja = todas.some(function (x) {
          return x[COL['Oficina'] - 1] === r[COL['Oficina'] - 1] && chave_(x[COL['Nome'] - 1]) === chave_(r[COL['Nome'] - 1]) && x[COL['Referência'] - 1] === ref;
        });
        if (ja) { ignorados.push(it.codigo); return; }
        const nova = CABECALHO.map(function () { return ''; });
        const cod = novoCodigo_(usados);
        nova[COL['Código'] - 1] = cod;
        ['Oficina', 'Nome', 'WhatsApp', 'E-mail'].forEach(function (h) { nova[COL[h] - 1] = r[COL[h] - 1]; });
        nova[COL['Referência'] - 1] = ref;
        nova[COL['Valor (R$)'] - 1] = valor;
        nova[COL['Status'] - 1] = 'Em aberto';
        nova[COL['Observação do tesoureiro'] - 1] = texto_(it.obs || '', 300);
        sh.getRange(sh.getLastRow() + 1, 1, 1, CABECALHO.length).setValues([nova]);
        registrarPainel_(quem, 'nova cobrança: ' + ref, cod, r[COL['Nome'] - 1], it.obs || '');
        criados.push(cod);
      });
      return json_({ ok: true, criados: criados, ignorados: ignorados });
    }

    if (['confirmar', 'isentar', 'reabrir', 'cobrado'].indexOf(d.acao) >= 0) {
      const quem = usuario_(d.chave);
      if (!quem) return json_({ ok: false, erro: 'senha incorreta' });
      const feitos = [], ausentes = [];
      (d.itens || []).forEach(function (it) {
        const l = acharLinha_(sh, String(it.codigo || ''));
        if (!l) { ausentes.push(it.codigo); return; }
        if (d.acao === 'confirmar') {
          sh.getRange(l, COL['Status']).setValue('Confirmado');
          sh.getRange(l, COL['Confirmado em']).setValue(agora);
        } else if (d.acao === 'isentar') {
          sh.getRange(l, COL['Status']).setValue('Isento');
        } else if (d.acao === 'reabrir') {
          sh.getRange(l, COL['Status']).setValue('Em aberto');
          sh.getRange(l, COL['Confirmado em']).setValue('');
        } else if (d.acao === 'cobrado') {
          sh.getRange(l, COL['Última cobrança em']).setValue(agora);
        }
        /* observação: só o texto digitado; vazio na reabertura limpa. Quem fez fica na aba Registro do painel. */
        if (it.obs || d.acao === 'reabrir') sh.getRange(l, COL['Observação do tesoureiro']).setValue(texto_(it.obs || '', 300));
        registrarPainel_(quem, d.acao, it.codigo, sh.getRange(l, COL['Nome']).getValue(), it.obs || '');
        feitos.push(it.codigo);
      });
      return json_({ ok: true, feitos: feitos, naoEncontrados: ausentes });
    }

    const codigo = String(d.codigo || '').toUpperCase();
    if (!CODIGO.test(codigo)) return json_({ ok: false, erro: 'código inválido' });
    const linha = acharLinha_(sh, codigo);
    if (!linha) return json_({ ok: false, erro: 'código não encontrado' });
    const status = sh.getRange(linha, COL['Status']).getValue();

    if (d.acao === 'registrar') {
      if (['Confirmado', 'Isento', 'A confirmar'].indexOf(status) >= 0) return json_({ ok: false, erro: 'situação não permite Pix', status: status });
      const naPlanilha = Number(sh.getRange(linha, COL['Valor (R$)']).getValue()) || 0;
      const base = naPlanilha > 0 ? Math.round(naPlanilha * 100) / 100 : Math.round((Number(d.valorBase) || 0) * 100) / 100;
      if (!(base > 0)) return json_({ ok: false, erro: 'valor a definir' });
      const r = sh.getRange(linha, 1, 1, CABECALHO.length).getValues()[0];
      const cent = escolherCentavos_(sh, linha, r[COL['Oficina'] - 1], r[COL['Referência'] - 1], base, d.centavosFixos);
      const valorFinal = Math.round((base + cent / 100) * 100) / 100;
      const valores = {
        'Valor (R$)': base,
        'Centavos de identificação': cent / 100,
        'Valor do Pix (R$)': valorFinal,
        'Titular da conta do Pix': texto_(d.pagadorOutro ? d.pagador : 'O próprio irmão', 120),
        'Banco do Pix': texto_(d.bancoPagador, 60),
      };
      if (status === 'Em aberto' || !status) valores['Status'] = 'Pix gerado';
      if (!r[COL['Pix gerado em'] - 1]) valores['Pix gerado em'] = agora;
      Object.keys(valores).forEach(function (h) { sh.getRange(linha, COL[h]).setValue(valores[h]); });
      return json_({ ok: true, centavos: cent, valor: valorFinal });
    }

    if (d.acao === 'comprovante') {
      const tipos = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/heic': 'heic', 'application/pdf': 'pdf' };
      const ext = tipos[d.mime];
      if (!ext) return json_({ ok: false, erro: 'tipo de arquivo não aceito' });
      if (!d.dados || d.dados.length > 8 * 1024 * 1024) return json_({ ok: false, erro: 'arquivo grande demais' });
      const oficina = sh.getRange(linha, COL['Oficina']).getValue();
      const nome = String(sh.getRange(linha, COL['Nome']).getValue()).slice(0, 60);
      const blob = Utilities.newBlob(Utilities.base64Decode(d.dados), d.mime, oficina + ' - ' + codigo + ' - ' + nome + '.' + ext);
      const arq = pastaComprovantes_().createFile(blob);
      sh.getRange(linha, COL['Comprovante']).setValue(arq.getUrl());
      if (status === 'Pix gerado' || status === 'Em aberto') {
        sh.getRange(linha, COL['Status']).setValue('Pagamento informado');
        sh.getRange(linha, COL['Pagamento informado em']).setValue(agora);
      }
      return json_({ ok: true });
    }

    if (d.acao === 'pago') {
      if (status === 'Pix gerado' || status === 'Em aberto') sh.getRange(linha, COL['Status']).setValue('Pagamento informado');
      sh.getRange(linha, COL['Pagamento informado em']).setValue(agora);
      return json_({ ok: true });
    }

    return json_({ ok: false, erro: 'ação desconhecida' });
  } finally {
    lock.releaseLock();
  }
}

/* ---------------- consultas ---------------- */
function doGet_(e) {
  const q = e.parameter || {};
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ABA);

  /* Só o mínimo para a página: nunca telefone, e-mail ou nome completo. */
  if (q.acao === 'membro') {
    const c = String(q.cod || q.c || '').toUpperCase(); // 'c' é reservado pelo Google no /exec; o site manda 'cod'
    if (!CODIGO.test(c)) return json_({ ok: false });
    const linha = acharLinha_(sh, c);
    if (!linha) return json_({ ok: false });
    garantirCabecalho_(sh);
    const r = sh.getRange(linha, 1, 1, CABECALHO.length).getValues()[0];
    const v = function (h) { return r[COL[h] - 1]; };
    sh.getRange(linha, COL['Último acesso em'], 1, 3).setValues([[
      new Date(), (Number(v('Acessos')) || 0) + 1, q.via === 'nome' ? 'Nome' : 'Link']]);
    return json_({ ok: true, membro: {
      codigo: c,
      primeiroNome: String(v('Nome')).trim().split(/\s+/)[0],
      oficina: v('Oficina'),
      referencia: v('Referência') || REFERENCIA_PADRAO,
      valor: Number(v('Valor (R$)')) || null,
      centavos: Math.round((Number(v('Centavos de identificação')) || 0) * 100),
      valorPix: Number(v('Valor do Pix (R$)')) || null,
      status: v('Status') || 'Em aberto',
      comprovante: !!v('Comprovante'),
      outras: outras_(sh, c, v('Nome'), v('Oficina')),
    } });
  }

  /* Busca por nome: nome completo e código, no máximo 8 (nome curto demais não busca). */
  if (q.acao === 'buscar') {
    const partes = chave_(q.q).replace(/[^a-z ]/g, ' ').split(' ').filter(Boolean);
    if (partes.join('').length < 3) return json_({ ok: false, erro: 'curto' });
    const achados = linhas_(sh).filter(function (r) { return r[0] && casa_(r[COL['Nome'] - 1], partes); });
    if (achados.length > 8) return json_({ ok: true, muitos: true, opcoes: [] });
    return json_({ ok: true, opcoes: achados.map(function (r) {
      const ref = r[COL['Referência'] - 1];
      return { codigo: r[0], rotulo: String(r[COL['Nome'] - 1]).trim() + (ref && ref !== REFERENCIA_PADRAO ? ' · ' + ref : '') };
    }) });
  }

  if (q.acao === 'listar') {
    const quem = usuario_(q.chave);
    if (!quem) return json_({ ok: false, erro: 'senha incorreta' });
    registrarEntrada_(quem);
    const dados = sh.getDataRange().getValues();
    const cab = dados.shift();
    const membros = dados.filter(function (r) { return r[0]; }).map(function (r) {
      const o = {};
      cab.forEach(function (h, i) { o[h] = r[i] instanceof Date ? r[i].toISOString() : r[i]; });
      return o;
    });
    return json_({ ok: true, usuario: quem, membros: membros, atualizado: new Date().toISOString() });
  }

  return json_({ ok: true, servico: 'Anuidade 2027 · ' + SIGLA });
}

/* Quando o Tesoureiro marca "Confirmado" direto na planilha, grava a data sozinho. */
function onEdit(e) {
  const sh = e.range.getSheet();
  if (sh.getName() !== ABA || e.range.getColumn() !== COL['Status'] || e.range.getRow() < 2) return;
  if (e.value === 'Confirmado') sh.getRange(e.range.getRow(), COL['Confirmado em']).setValue(new Date());
}

/* ---------------- centavos de identificação ----------------
   Cada membro recebe centavos (R$ 0,01 a 0,99) que nenhum outro membro
   da mesma oficina e cobrança, com o mesmo valor base, usa. Quem gera o
   Pix de novo mantém os centavos se o valor base não mudou. */
function escolherCentavos_(sh, linha, oficina, referencia, base, fixos) {
  if (fixos !== undefined && fixos !== null && fixos !== '') return Math.max(0, Math.min(99, Number(fixos) || 0));
  const ultima = sh.getLastRow();
  const usados = {};
  if (ultima >= 2) {
    const vals = sh.getRange(2, 1, ultima - 1, CABECALHO.length).getValues();
    vals.forEach(function (r, i) {
      if (!r[0] || r[COL['Status'] - 1] === 'Isento') return;
      if (r[COL['Oficina'] - 1] !== oficina || (r[COL['Referência'] - 1] || REFERENCIA_PADRAO) !== (referencia || REFERENCIA_PADRAO)) return;
      const c = Math.round((Number(r[COL['Centavos de identificação'] - 1]) || 0) * 100);
      const b = Math.round((Number(r[COL['Valor (R$)'] - 1]) || 0) * 100) / 100;
      if (!c || b !== base) return;
      if (linha && i + 2 === linha) { usados.proprio = c; return; }
      usados[c] = true;
    });
  }
  if (usados.proprio && !usados[usados.proprio]) return usados.proprio;
  const livres = [];
  for (let c = 1; c <= 99; c++) if (!usados[c]) livres.push(c);
  return livres.length ? livres[Math.floor(Math.random() * livres.length)] : 0;
}

/* Pasta "Comprovantes · Anuidade 2027 · SIGLA" no Drive do dono da planilha */
function pastaComprovantes_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('PASTA_COMPROVANTES');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) { /* apagada: cria outra */ } }
  const pasta = DriveApp.createFolder('Comprovantes · Anuidade 2027 · ' + SIGLA);
  props.setProperty('PASTA_COMPROVANTES', pasta.getId());
  return pasta;
}

/* ---------------- utilidades ---------------- */
function novoCodigo_(usados) {
  for (let t = 0; t < 1000; t++) {
    let s = '';
    for (let i = 0; i < 6; i++) s += ALFABETO.charAt(Math.floor(Math.random() * ALFABETO.length));
    if (!usados[s]) { usados[s] = true; return s; }
  }
  throw new Error('não foi possível gerar código único');
}
function chave_(s) {
  return String(s == null ? '' : s).replace(/^﻿/, '').normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/\s+/g, ' ').trim();
}
function numero_(s) {
  s = String(s == null ? '' : s).replace(/[^\d,.-]/g, '');
  if (!s) return '';
  if (s.indexOf(',') >= 0) s = s.replace(/\./g, '').replace(',', '.');
  const n = Number(s);
  return isNaN(n) || n <= 0 ? '' : n;
}
function aviso_(msg) {
  try { SpreadsheetApp.getUi().alert(msg); } catch (e) { Logger.log(msg); }
}
function garantirCabecalho_(sh) {
  const atual = sh.getRange(1, 1, 1, CABECALHO.length).getValues()[0];
  if (atual.join('|') === CABECALHO.join('|')) return;
  sh.getRange(1, 1, 1, CABECALHO.length).setValues([CABECALHO])
    .setFontWeight('bold').setBackground(COR_CABECALHO).setFontColor('#ffffff');
}
function letra_(n) {
  let s = '';
  while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); }
  return s;
}
function acharLinha_(sh, codigo) {
  if (!codigo) return 0;
  const ultima = sh.getLastRow();
  if (ultima < 2) return 0;
  const achou = sh.getRange(2, 1, ultima - 1, 1).createTextFinder(codigo).matchEntireCell(true).findNext();
  return achou ? achou.getRow() : 0;
}
/* impede fórmula injetada (=, +, -, @ no início) e corta tamanho */
function texto_(s, max) {
  s = String(s == null ? '' : s).slice(0, max);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}
function linhas_(sh) {
  const ultima = sh.getLastRow();
  return ultima < 2 ? [] : sh.getRange(2, 1, ultima - 1, CABECALHO.length).getValues();
}
/* cada pedaço digitado tem de ser começo de uma palavra do nome */
function casa_(nome, partes) {
  const palavras = chave_(nome).replace(/[^a-z ]/g, ' ').split(' ').filter(Boolean);
  return partes.every(function (p) { return palavras.some(function (w) { return w.indexOf(p) === 0; }); });
}
function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/* Erro inesperado volta como JSON (sem isso o Google mostra uma página de erro e o site só diz "não foi possível"). */
function doGet(e) {
  try { return doGet_(e); } catch (err) { console.error(err); return json_({ ok: false, erro: 'falha: ' + (err && err.message || err) }); }
}
function doPost(e) {
  try { return doPost_(e); } catch (err) { console.error(err); return json_({ ok: false, erro: 'falha: ' + (err && err.message || err) }); }
}

/* ---------------- quem usa o painel ---------------- */
function usuario_(chave) {
  const k = String(chave || '');
  if (!k || k === 'TROQUE-ESTA-SENHA') return '';
  return Object.prototype.hasOwnProperty.call(USUARIOS_PAINEL, k) ? USUARIOS_PAINEL[k] : '';
}
/* Aba "Registro do painel": quem entrou e o que fez. Entrada repetida em 30 min não grava de novo. */
function registrarPainel_(quem, acao, codigo, nome, obs) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let log = ss.getSheetByName('Registro do painel');
  if (!log) {
    log = ss.insertSheet('Registro do painel');
    log.getRange(1, 1, 1, 6).setValues([['Data', 'Quem', 'Ação', 'Código', 'Irmão', 'Observação']])
      .setFontWeight('bold').setBackground(COR_CABECALHO).setFontColor('#ffffff');
    log.setFrozenRows(1);
    log.getRange('A:A').setNumberFormat('dd/mm/yyyy hh:mm');
  }
  log.appendRow([new Date(), quem, acao, codigo || '', nome || '', texto_(obs || '', 300)]);
}
function registrarEntrada_(quem) {
  const cache = CacheService.getScriptCache();
  const k = 'entrou:' + quem;
  if (cache.get(k)) return;
  cache.put(k, '1', 1800);
  registrarPainel_(quem, 'entrou no painel', '', '', '');
}

/* Outras cobranças em aberto do mesmo irmão (mesmo nome e oficina), para a página avisar. */
function outras_(sh, codigo, nome, oficina) {
  const k = chave_(nome);
  return linhas_(sh).filter(function (x) {
    return x[0] && x[0] !== codigo && x[COL['Oficina'] - 1] === oficina && chave_(x[COL['Nome'] - 1]) === k
      && ['Confirmado', 'Isento'].indexOf(x[COL['Status'] - 1]) < 0;
  }).map(function (x) {
    return { codigo: x[0], referencia: x[COL['Referência'] - 1] || REFERENCIA_PADRAO,
      valor: Number(x[COL['Valor (R$)'] - 1]) || null, status: x[COL['Status'] - 1] || 'Em aberto' };
  });
}
