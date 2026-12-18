# Lançamento: Anuidade 2027 do T306

Tabernáculo Dom Aquino Corrêa nº 306. Site próprio, planilha própria, Apps Script próprio.

| O quê | Endereço |
|---|---|
| Repositório | `viaveritasvita/t306anuidade27` (público) |
| GitHub Pages | `https://viaveritasvita.github.io/t306anuidade27/` |
| Endereço VVV (espelho do Pages) | `https://t306.vvv.app.br/anuidade/` e `https://t306.viaveritasvita.org/anuidade/` |
| Link pessoal do irmão | `https://t306.vvv.app.br/anuidade/?c=CODIGO` |
| Painel do Tesoureiro | `.../anuidade/painel.html` (senha) |

O site só usa caminhos relativos: funciona em qualquer subcaminho. Nenhum nome, telefone ou e-mail de irmão fica no repositório; eles moram só na planilha.

## Passos (uma vez)

1. Planilha: criar a planilha Google "Anuidade 2027 · T306", na conta que vai guardar os comprovantes.
2. Apps Script: Extensões, Apps Script. Colar `planilha\AppsScript-anuidades.gs` inteiro. Trocar `CHAVE_PAINEL` pela senha do painel do T306 (fica só ali). Salvar.
3. Rodar `configurar` (Executar). A autorização do Google é clique do Rogério. Cria as abas Membros, Importar e Resumo e a pasta "Comprovantes · Anuidade 2027 · T306".
4. Carga: rodar `python gerar_csv.py` em `C:\_Trestleboard\_tmp\anuidades27_carga\`. Na aba Importar, Arquivo, Importar, Fazer upload de `carga_membros_T306.csv`, "Substituir a página atual". Menu Anuidades, "Importar membros". Conferir: 25 membros, 21 Em aberto e 4 A confirmar.
5. Publicar: Implantar, Nova implantação, App da Web. Executar como: eu. Acesso: qualquer pessoa. Copiar a URL `/exec`.
6. Config (`anuidades-config.js`): colar a URL em `apiUrl` e preencher os `COLE_`: `pix.chave` (só chave aleatória), `pix.nome` (até 25 letras, sem acento), `pix.banco`, `pix.titular`, `tesoureiro.nome`, `tesoureiro.whatsapp` (55 + DDD + número). Enquanto `apiUrl` começar com `COLE_`, o site roda em modo de teste com `mock.js`.
7. GitHub: criar o repositório público `viaveritasvita/t306anuidade27`, subir o conteúdo desta pasta (nada da pasta de carga) e ativar o Pages (Settings, Pages, branch `main`, pasta raiz).
8. VVV: apontar `t306.vvv.app.br/anuidade/` (e `t306.viaveritasvita.org/anuidade/`) para o Pages acima. O link da mensagem de cobrança sai de `urlPublica` no config; se o endereço mudar, trocar ali.
9. Teste final: entrar no painel, "Copiar mensagem" no próprio nome e abrir o link.

## Valor em reais (pendente)

A anuidade é £ 30,00. Enquanto `valorBRL: null` no config, a página mostra "valor em reais a confirmar pelo Tesoureiro" e não gera Pix. Quando o Rogério der o valor em reais: pôr o número em `valorBRL` (config) e em `VALOR_PADRAO` (Apps Script), preencher a coluna "Valor (R$)" da aba Membros e subir o `CACHE` do `sw.js`.

## Cobrar (Tesoureiro)

Painel, senha, "Cobrar todos em aberto", depois "Abrir o próximo no WhatsApp" um a um. Quem pagar aparece como "Pagamento informado"; conferir no extrato pelo valor com centavos e clicar em "Confirmar". Os 4 "A confirmar" não recebem Pix até o Tesoureiro pôr em aberto ou isentar.

## Depois

- Prazo: 31/12/2026 (`prazo` no config).
- Mudou código ou config: subir o `CACHE` em `sw.js` (`t306-anuidade27-v2`, ...).
- Teste local: `python -m http.server 8732` na pasta-mãe e abrir `http://127.0.0.1:8732/anuidades27_t306/?c=TDAC22`. Painel de teste: senha fictícia `teste`.

## Entrada por nome e acompanhamento (13/12/2026)

- Endereço geral: o irmão digita o nome (3 letras ou mais), escolhe o seu na lista e cai direto na cobrança. Decisão do Rogério: o link só circula entre os membros, então a lista mostra o nome completo.
- Link pessoal (`?c=CODIGO`) continua para a cobrança individual na mensagem do Tesoureiro.
- Cada entrada grava na planilha: Último acesso em, Acessos, Entrou por (Nome ou Link). No painel aparece "acessou dd/mm pelo nome" ou "não acessou".
- Painel: botão "Relatório para o grupo" copia a lista de quem pagou, por nome, e o resto em números.
- Planilha já existente: rodar Anuidades > Configurar abas de novo para criar as 3 colunas novas.

## No ar (17/12/2026)

- Publicado com OK do Rogério (16/12/2026): `https://t306.vvv.app.br/anuidade/` e `https://t306.viaveritasvita.org/anuidade/` (GitHub Pages do repositório viaveritasvita `t306anuidade27`, servido pelo proxy `SITE_EXTERNO` do portal VVV, Worker versão fa0f6d98).
- Planilha no Google do Rogério: https://docs.google.com/spreadsheets/d/11cmfW-LgqrxxAPl3NoSJa1d36yb3CbHI2TG2q1552HY/edit
- Apps Script: https://script.google.com/d/1NpxNKhaUujxX4kjBDW6wCmaOQnfFUGwiE0y43oYNktuiHVGNFwjAxu2U/edit (projeto local em `_tmp\anuidades27_planilhas\t306`, enviado com `clasp push -f`). Implantação `AKfycbwDoW0RIl1ImlPDIGwGa2bHW44T6zUULtkxZQnrlKg-uxiN4YuzrGtHU6pyUaF6K4w3og`, versão 1. Mudou o Code.gs: `clasp push -f` e nova versão na mesma implantação.
- Carga pelo `instalar`, rodado pelo Rogério em 17/12/2026: 25 Irmãos, 21 em aberto e 4 a confirmar. O Carga.gs saiu do script e foi para `_lixeira\anuidades27_carga_gs`.
- Valor: £ 30 = R$ 235, fixo no gerador da carga (o controle traz o valor em libras). Composição: £ 23 do Grand College = R$ 181 (câmbio a R$ 7,85 com IOF e taxas da remessa, arredondado para cima) e £ 7 do Tabernáculo = R$ 54.
- Pix: chave aleatória da M. R. X. Soluções em Websites Ltda (PicPay), empresa do Tesoureiro Marcos Rogério Cabral; o site avisa do favorecido.
- Senha do painel: só em `_tmp\anuidades27_planilhas\SENHAS_PAINEL.txt` e no script.
- WhatsApp do Tesoureiro no config em 17/12/2026, com OK do Rogério (número do contato no WhatsApp); botão de comprovante ativo.
- 18/12/2026: o site consultava o código no parâmetro `c`, reservado pelo Google no /exec (o Apps Script devolvia página de erro e o site dizia "não foi possível consultar"); passou a `cod`. doGet e doPost agora devolvem erro em JSON. Senha do painel trocada por uma simples, a pedido do Rogério (ver SENHAS_PAINEL.txt); para trocar: CHAVE_PAINEL no Code.gs, `clasp push -f` e `clasp deploy -i` com o id da implantação.
- 18/12/2026 (tarde): uma senha por pessoa (USUARIOS_PAINEL no Code.gs, 'senha': 'Nome'). O painel mostra "você entrou como"; a aba "Registro do painel" da planilha guarda cada entrada (no máximo uma a cada 30 min por pessoa) e cada confirmação, isenção, reabertura e cobrança, com quem fez; a observação do Irmão ganha "confirmado por Fulano em dd/mm". Lista de senhas em SENHAS_PAINEL.txt.
