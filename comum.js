/* ============================================================
   comum.js — peças usadas pela página e pelo painel
   - API: fala com o Apps Script; com apiUrl em COLE_, usa mock.js.
   - Textos de valor, prazo e mensagem de cobrança, por oficina.
   - Link pessoal (urlPublica do config) e oficina única do site.
   ============================================================ */
(function () {
  'use strict';

  const C = ANUIDADES_CONFIG;
  const MOCK = /^COLE_/.test(C.apiUrl || 'COLE_') || !C.apiUrl;
  const configurado = (v) => !!v && !/^COLE_/.test(String(v));

  const brl = (v) => (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const dataBR = (iso) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
    return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
  };

  /* ---------- API ---------- */
  async function get(params) {
    if (MOCK) return window.ANUIDADES_MOCK.get(params);
    const qs = Object.keys(params).map((k) => k + '=' + encodeURIComponent(params[k])).join('&');
    const res = await fetch(C.apiUrl + '?' + qs + '&_=' + Date.now());
    return res.json();
  }
  async function post(dados, sinal) {
    if (MOCK) return window.ANUIDADES_MOCK.post(dados);
    const res = await fetch(C.apiUrl, { method: 'POST', body: JSON.stringify(dados), signal: sinal });
    return res.json();
  }

  /* ---------- oficina e cobrança ---------- */
  const oficina = (sigla) => C.oficinas[sigla] || null;
  function cobranca(sigla, ref) {
    const of = oficina(sigla);
    if (!of) return null;
    return of.cobrancas[ref || C.referenciaPadrao] || null;
  }
  /* valor do Pix em reais: o da planilha (se houver) ou o do config.
     Com valorBRL null no config, a cobrança fica "a confirmar". */
  function valorPix(sigla, ref, valorPlanilha) {
    const cob = cobranca(sigla, ref);
    if (!cob || cob.valorBRL == null) return null;
    return Number(valorPlanilha) > 0 ? Number(valorPlanilha) : Number(cob.valorBRL);
  }
  function valorTexto(sigla, ref, valorPlanilha) {
    const cob = cobranca(sigla, ref);
    if (!cob) return '';
    const reais = valorPix(sigla, ref, valorPlanilha);
    if (reais == null) return cob.valorExibido + ', valor em reais a confirmar pelo Tesoureiro';
    if (/^R\$/.test(cob.valorExibido) && Number(valorPlanilha) > 0 && Number(valorPlanilha) !== Number(cob.valorBRL)) return brl(reais);
    return /^R\$/.test(cob.valorExibido) ? cob.valorExibido : `${cob.valorExibido}, ${brl(reais)} por Pix`;
  }
  /* "vence em 10/12/2026" ou "em atraso desde 10/12/2026" */
  function situacaoPrazo(sigla, ref, hoje) {
    const cob = cobranca(sigla, ref);
    if (!cob || !cob.prazo) return '';
    const fim = Date.parse(cob.prazo + 'T23:59:59-04:00'); // horário de Mato Grosso
    return ((hoje || Date.now()) > fim ? 'em atraso desde ' : 'vence em ') + dataBR(cob.prazo);
  }
  const atrasado = (sigla, ref) => /^em atraso/.test(situacaoPrazo(sigla, ref));

  function nomeTesoureiro(sigla) {
    const of = oficina(sigla);
    return of && configurado(of.tesoureiro.nome) ? of.tesoureiro.nome : 'O Tesoureiro';
  }
  function whatsTesoureiro(sigla) {
    const of = oficina(sigla);
    const w = of && of.tesoureiro && of.tesoureiro.whatsapp;
    return /^\d{12,13}$/.test(w || '') ? w : '';
  }
  function pixOk(sigla) {
    const of = oficina(sigla);
    return !!of && configurado(of.pix.chave) && configurado(of.pix.nome);
  }

  /* Mensagem de cobrança do painel (texto do config da oficina). */
  function mensagem(m, link) {
    const sigla = m['Oficina'], ref = m['Referência'] || C.referenciaPadrao;
    const of = oficina(sigla);
    if (!of) return '';
    const nome = String(m['Nome'] || '').trim();
    const campos = {
      tratamento: of.tratamento,
      primeiroNome: nome.split(/\s+/)[0] || '',
      nome,
      referencia: ref,
      valor: valorTexto(sigla, ref, m['Valor (R$)']),
      prazo: dataBR((cobranca(sigla, ref) || {}).prazo),
      situacaoPrazo: situacaoPrazo(sigla, ref),
      composicao: (cobranca(sigla, ref) || {}).composicao ? cobranca(sigla, ref).composicao + '\n\n' : '',
      link,
      codigo: m['Código'],
      oficina: of.nome,
      tesoureiro: nomeTesoureiro(sigla),
      assinatura: configurado(of.tesoureiro.nome) ? of.tesoureiro.nome + '\nTesoureiro' : 'Tesouraria do ' + of.nome,
    };
    return of.mensagem.replace(/\{(\w+)\}/g, (x, k) => (campos[k] !== undefined ? campos[k] : x)).replace(/ \(\)/g, '');
  }

  /* Link pessoal do irmão: endereço público do config (urlPublica);
     vazio ou COLE_, usa a pasta da página atual (funciona em subcaminho). */
  function linkPessoal(codigo) {
    const base = configurado(C.urlPublica) ? String(C.urlPublica) : new URL('./', location.href).href;
    return base.replace(/[?#].*$/, '').replace(/\/?$/, '/') + '?c=' + encodeURIComponent(codigo);
  }

  /* Oficina única do site (o config traz uma só). */
  const siglas = Object.keys(C.oficinas || {});
  const unica = siglas.length === 1 ? C.oficinas[siglas[0]] : null;

  /* Prefixo das chaves de localStorage e do cache: cada site tem o seu,
     porque os dois repositórios dividem a origem viaveritasvita.github.io. */
  const prefixo = C.id || 'anuidades27';

  /* Normaliza o código digitado: maiúsculas, sem espaço nem traço. */
  const CODIGO = /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$/;
  const limparCodigo = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);

  window.ANU = {
    C, MOCK, configurado, brl, dataBR, get, post, oficina, cobranca, valorPix, valorTexto,
    situacaoPrazo, atrasado, nomeTesoureiro, whatsTesoureiro, pixOk, mensagem, CODIGO, limparCodigo,
    linkPessoal, unica, prefixo,
  };
})();
