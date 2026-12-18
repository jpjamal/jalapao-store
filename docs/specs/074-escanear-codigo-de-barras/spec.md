# 074 — Escanear código de barras no celular

## Por quê

Pedido do dono (18/12/2026): ao chegar mercadoria de revenda, lançar a compra no celular apontando a câmera para o código
de barras, em vez de procurar o produto na lista. Se o código for de um produto que ainda não existe, cadastrar o produto
a partir dele. O dono usa Android.

## O que muda

1. Nova tela **Escanear** (no menu, em Loja), pensada para o celular. Abre a câmera traseira e lê códigos EAN-13, EAN-8,
   UPC-A e UPC-E (os de produto de varejo).
2. O número também pode ser digitado, para quando a câmera não ler, o navegador não tiver leitor ou a permissão da câmera
   for negada.
3. Código lido passa pela mesma conferência do cadastro (só números, 8/12/13/14 dígitos, dígito verificador). Código
   inválido não procura nada e diz o que houve.
4. **Código de produto cadastrado:** abre a compra desse produto, com quantidade 1, data de hoje, e fornecedor e custo
   por unidade da última compra confirmada dele (sem compra anterior: fornecedor em branco e o custo de referência do
   cadastro, como na tela Compras / produção). O dono muda o que precisar e confirma.
   A compra é a mesma da tela Compras / produção: entra no estoque e fica a pagar.
5. **Código sem produto:** duas saídas.
   - **Ligar a um produto existente**: o dono escolhe um produto sem código na lista; o código fica salvo nele e a compra
     abre como no item 4.
   - **Cadastrar produto novo**: abre o cadastro de produto com o código já preenchido; ao salvar, volta para a compra
     do produto novo.
6. Nada é gravado só por ler o código: compra, ligação e cadastro sempre pedem confirmação. Depois de confirmar, a tela
   volta a ler o próximo código.
7. A câmera desliga ao sair da tela, ao abrir a compra e quando o app vai para o fundo.

## Critérios

- **074-C1** `GET /products/?gtin=<código>` devolve só o produto com esse código exato (ignorando espaços e hífens), ou
  lista vazia; busca parcial não acontece nesse filtro. UPC-A de 12 dígitos acha o mesmo código cadastrado como EAN-13
  com um 0 na frente, e vice-versa (o celular lê UPC-A com 12).
- **074-C2** Código com dígito verificador errado ou tamanho inválido mostra o erro e não consulta o servidor.
- **074-C3** Código de produto cadastrado abre a compra com o produto, quantidade 1, data de hoje, e fornecedor e custo da
  última compra confirmada do produto (cancelada não conta); sem compra anterior, fornecedor em branco e o custo de
  referência do produto.
- **074-C4** Confirmar grava uma compra igual à da tela Compras / produção (mesma API, chave de idempotência; tocar duas
  vezes não duplica).
- **074-C5** Código sem produto oferece ligar a produto existente (só os sem código aparecem) e cadastrar novo com o
  código preenchido; ligar grava o código no produto e abre a compra.
- **074-C6** Sem leitor no navegador ou sem permissão da câmera, a tela explica e deixa digitar o código; nada quebra.
- **074-C7** Sem permissão de movimentar estoque ou de editar produto, o servidor recusa e a tela mostra o motivo (o
  frontend não conhece as permissões; mesma regra das outras telas).
- **074-C8** Em 360 px a tela cabe sem rolagem lateral, com botões de pelo menos 44 px, nos dois temas.

## Suposições

- O dono usa Chrome no Android, que tem leitor de código embutido no navegador (`BarcodeDetector`). Por isso não entra
  biblioteca nova; em outro navegador sem leitor, fica a digitação (C6).
- Uma leitura = uma compra. Para várias unidades, o dono muda a quantidade, em vez de ler cada unidade.
- Peças 3D não têm código de barras; seguem lançadas na tela Compras / produção.

## Fora de escopo

Leitor no iPhone (precisaria de biblioteca), leitor USB/Bluetooth dedicado, QR code, ler vários códigos numa compra só,
baixa de estoque por leitura (venda), impressão de etiqueta com código.

## Validação (18/12/2026, local)

| Critério | Prova | Resultado |
|---|---|---|
| 074-C1 | `GtinScanLookupTests` (exato, espaços e hífens, UPC-A × EAN-13, sem busca parcial) | ok |
| 074-C2 | `scan.test.ts`; navegador: `7891000100104` mostra o erro e não consulta o servidor | ok |
| 074-C3 | `test_074_c3_ultima_compra_confirmada` (cancelada fica de fora); `scan.test.ts`; navegador: Fone com compra anterior veio com 1, R$ 41,50, "Distribuidora Teste" e hoje; Carregador sem compra veio com R$ 15,00 e fornecedor em branco | ok |
| 074-C4 | navegador: duplo toque em Registrar compra com quantidade 3 → estoque 4 → 7 e uma compra nova só | ok |
| 074-C5 | navegador: código sem produto, lista sem os produtos que já têm código, ligar ao Carregador abriu a compra; cadastrar novo abriu o produto com o código e, ao salvar, voltou para a compra dele | ok |
| 074-C6 | navegador sem leitor (Chromium no computador): explica e deixa digitar | ok |
| 074-C7 | regra das outras telas: erro do servidor aparece no topo do cartão | não testado à parte |
| 074-C8 | navegador 360 px, temas escuro e claro, com câmera falsa e leitor simulado (leitura errada ignorada, a certa abre a compra e fecha o vídeo): sem rolagem lateral, botões e campos com 44 px ou mais | ok |

Checagens gerais: 710 testes do backend (SQLite) ok, `makemigrations --check` sem mudança, ruff sem erro, contrato da API
com o parâmetro `gtin`; frontend com `tsc` e `eslint` sem erro, 120 testes do vitest.

Não verificado: câmera e leitor reais no celular (o leitor do Chrome só existe no Android, conferir depois do deploy),
suíte no PostgreSQL (roda no deploy), leitor de tela.

## Dúvidas

Nenhuma. Respondidas pelo dono em 18/12/2026: usa Android; fornecedor e custo vêm preenchidos da última compra.
