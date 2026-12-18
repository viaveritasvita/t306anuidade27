/* ============================================================
   anuidades-config.js · TUDO O QUE SE EDITA NO SITE DE ANUIDADES
   Tabernáculo Dom Aquino Corrêa nº 306 (T306) · Sorriso/MT
   Repositório: viaveritasvita/t306anuidade27
   Endereço público: https://t306.vvv.app.br/anuidade/

   ATENÇÃO: repositório PÚBLICO.
   - Nenhum nome, telefone ou e-mail de irmão aqui. Os dados dos
     membros ficam só na planilha (aba Membros).
   - Use só chave Pix ALEATÓRIA.
   - Tudo que começa com COLE_ conta como "não configurado":
     sem Pix completo a página não gera QR Code; sem WhatsApp os
     botões de WhatsApp somem.
   ============================================================ */

const ANUIDADES_CONFIG = {
  /* Identificador do site: prefixo do localStorage e do cache do sw.js.
     Não repetir em outro site (os repositórios dividem a origem github.io). */
  id: 't306anuidade27',

  /* URL /exec do Apps Script da planilha de anuidades do T306.
     Enquanto começar com COLE_, a página e o painel rodam em MODO DE
     TESTE com os dados fictícios de mock.js. */
  apiUrl: 'https://script.google.com/macros/s/AKfycbwDoW0RIl1ImlPDIGwGa2bHW44T6zUULtkxZQnrlKg-uxiN4YuzrGtHU6pyUaF6K4w3og/exec',

  /* Endereço público usado no link pessoal da mensagem de cobrança
     (https://t306.vvv.app.br/anuidade/?c=CODIGO).
     Vazio: usa o endereço da própria página. */
  urlPublica: 'https://t306.vvv.app.br/anuidade/',

  oficinas: {
    T306: {
      sigla: 'T306',
      nome: 'Tabernáculo Dom Aquino Corrêa nº 306',
      nomeCurto: 'Tabernáculo Dom Aquino Corrêa',
      ordem: 'H.R.A.K.T.P.',
      oriente: 'Sorriso/MT',
      brasao: 'assets/brasao-t306.png',
      tratamento: 'Sacerdote Cavaleiro',  // "Prezado Sacerdote Cavaleiro Fulano"
      /* carmim e roxo do Tabernáculo */
      cores: {
        escuro: '#C11232', medio: '#A30F2A', profundo: '#660055', fundo: '#3D0033',
        acento: '#C11232', acento2: '#660055',
      },
      pix: {
        chave: '4a51b281-1609-46c1-92b0-85561e49aecb', // aleatória, conta do Tabernáculo (Marcos Cabral, WhatsApp 13/12/2026)
        nome: 'MRX SOLUCOES EM WEBSITES', // até 25 letras; titular da chave no PicPay (print do Rogério, 16/12/2026)
        cidade: 'SORRISO',                // vai só dentro do código Pix
        banco: 'PicPay',
        titular: 'M. R. X. SOLUCOES EM WEBSITES LTDA',  // como aparece em "Favorecido"
      },
      tesoureiro: {
        nome: 'Marcos Rogério Cabral',    // aparece na assinatura da mensagem
        whatsapp: '5566996985511',       // 55 + DDD + número, só dígitos
      },
      /* Uma entrada por cobrança (a "Referência" da planilha).
         Para uma nova chamada de capital, acrescente outra entrada com
         a mesma estrutura, ex.: 'Chamada de capital 2027': { ... }. */
      cobrancas: {
        'Anuidade 2027': {
          valorBRL: 235,                  // £ 30 a R$ 7,85 (cotação, IOF e taxas; Rogério, 13/12/2026):
                                          // £ 23 do Grand College = R$ 181,00 e £ 7 do Tabernáculo = R$ 54,00
          valorExibido: '£ 30,00',        // como o valor aparece na mensagem
          valorHTML: '<span class="an-nw">£ 23,00 <small class="an-valor-parte">(Annual Dues)</small></span> + <span class="an-nw">£ 7,00 <small class="an-valor-parte">(anuidade TDAC306)</small></span> = <span class="an-nw">R$ 235,00 por Pix</span>', // como aparece na página
          prazo: '2026-12-31',            // AAAA-MM-DD; vencido, mostra "em atraso desde"
          texto: 'Anuidade 2027 de £ 30,00, paga em reais por Pix ao Tesoureiro: £ 23,00 do Grand College (R$ 181,00, já com câmbio, IOF e taxas da remessa) e £ 7,00 do Tabernáculo (R$ 54,00). O favorecido do Pix aparece como M. R. X. Soluções em Websites Ltda, empresa do Tesoureiro.',
        },
      },
      /* Mensagem de cobrança do painel. Campos: {tratamento} {primeiroNome}
         {nome} {referencia} {valor} {prazo} {situacaoPrazo} {link} {codigo}
         {oficina} {tesoureiro} {assinatura}
         ({assinatura} = nome do tesoureiro + "Tesoureiro"; sem nome, "Tesouraria do ...") */
      mensagem:
        'Prezado {tratamento} {primeiroNome},\n\n'
        + 'Saudações fraternas. Consta em aberto a sua {referencia} no {oficina}, no valor de {valor} ({situacaoPrazo}).\n\n'
        + 'Composição: £ 23,00 do Grand College (R$ 181,00, com câmbio, IOF e taxas da remessa) e £ 7,00 do Tabernáculo (R$ 54,00).\n'
        + 'O favorecido do Pix aparece como M. R. X. Soluções em Websites Ltda, empresa do Tesoureiro.\n\n'
        + 'Para pagar por Pix, use o seu link pessoal:\n{link}\n\n'
        + 'Se já pagou, desconsidere esta mensagem ou envie o comprovante pelo mesmo link.\n\n'
        + 'Fraternalmente,\n{assinatura}',
    },
  },

  /* Cobrança usada quando a planilha não informar a referência. */
  referenciaPadrao: 'Anuidade 2027',
};
