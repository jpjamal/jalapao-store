# 075 — Número de série na venda

## Por quê

Pedido do dono (18/12/2026): proteger a loja de devolução trocada e fraude (o comprador devolve outra unidade, velha ou
quebrada) e guardar o histórico de cada unidade para análise futura. Vale para todos os produtos.

## Pesquisa (18/12/2026)

- O jeito usual é gravar o número de série **na saída**, ligado ao pedido, e **conferir na devolução**: se o número
  devolvido não é o que saiu, há base para recusar ([Sellercloud](https://sellercloud.com/blog/how-to-prevent-fraudulent-returns-and-other-benefits-of-serial-number-tracking/),
  [Inbound Logistics](https://www.inboundlogistics.com/articles/make-serial-numbers-work-for-you/)). Gravar também na
  entrada ajuda no controle de fornecedor, mas dobra o trabalho; para loja pequena, começar pela saída e pela devolução.
- Na disputa de devolução da Shopee, a prova é o **vídeo da embalagem** com o número de série aparecendo, mais fotos do
  número, comprovante e rastreio; o prazo para contestar é curto, de poucos dias
  ([log18k](https://log18k.com.br/devolucao-shopee-vendedor/), [Destrave Escale](https://blog.destraveescale.com.br/como-se-proteger-de-golpes-em-devolucoes-na-shopee-e-marketplaces/)).
  O registro no sistema não substitui o vídeo: ele diz, na hora, se a unidade devolvida é a que saiu e em qual pedido.
- Mesmo com prova, a disputa pode ser perdida; o número de série reduz o risco, não zera.

## O que muda

1. Cada unidade com número de série vira um registro com o produto, o número e o **histórico**: entrada (spec 076),
   venda, devolução e correções, com data e quem fez. O histórico nunca é apagado.
2. **Na janela do pedido**, cada produto mostra quantos números já foram lidos ("2 de 3"). Para cada unidade, o dono:
   - lê pela câmera (código de barras de qualquer formato comum ou QR) ou digita o número; ou
   - marca **"sem número de série"** (cabo sem série, etiqueta perdida, pedido antigo).
   Leitura errada pode ser desfeita; desfazer fica no histórico.
3. Ao ler, a câmera ignora o código de barras do próprio produto (GTIN), que costuma estar ao lado do número de série.
4. **Número repetido:** se o mesmo número do mesmo produto já saiu em outro pedido ativo, o sistema recusa e diz em
   qual pedido e quando. Número que saiu num pedido cancelado ou que já voltou por devolução pode sair de novo.
5. **Número de outro produto:** se o número já existe ligado a outro produto (ex.: etiqueta da spec 076), o sistema recusa
   e diz de qual produto é.
6. **Tela Números de série** (menu Loja): procurar pelo número (digitado ou pela câmera) e ver o histórico; lista das
   unidades mais recentes, com filtro por situação.
7. **Conferir devolução:** na tela Números de série, lê o número da unidade que voltou. Se ela saiu num pedido, mostra o
   pedido e o botão **"Registrar devolução"**. Se o número nunca saiu da loja, ou saiu em outro pedido, o aviso é
   vermelho: "Não é uma unidade enviada por nós" / "Esta unidade saiu no pedido X". Registrar devolução não mexe no
   estoque nem no dinheiro (isso continua no cancelamento do pedido); só marca a unidade como devolvida.

## Critérios

- **075-C1** Ler um número para um produto do pedido grava a unidade e o evento de venda; o mesmo número no mesmo pedido
  de novo não duplica.
- **075-C2** Não passa da quantidade: números lidos + "sem número" ≤ quantidade do produto no pedido.
- **075-C3** Mesmo produto e número já vendido em outro pedido confirmado e não devolvido: recusado, com o pedido e a data.
  Pedido cancelado ou excluído, ou unidade devolvida: aceito, e o histórico guarda as duas vendas.
- **075-C4** Número já ligado a outro produto: recusado, com o nome do produto.
- **075-C5** Desfazer a leitura tira a unidade do pedido. Número do fabricante que só existia por essa leitura é apagado
  de vez (foi engano, não é uma unidade); com outro histórico (venda anterior, devolução, gerado na produção), grava o
  evento de correção e o histórico continua. Ajuste de 18/12/2026, a pedido do dono: um código lido por engano ficava na
  lista como "Na loja".
- **075-C6** "Sem número de série" conta para a quantidade e pode ser desfeito.
- **075-C7** O número é guardado sem espaços nas pontas e em maiúsculas; vazio, com espaço no meio, com mais de 64
  caracteres ou caractere de controle é recusado.
- **075-C8** Procurar pelo número acha a unidade (sem diferenciar maiúscula) e mostra o histórico em ordem.
- **075-C9** Conferir devolução: unidade que saiu num pedido confirmado mostra o pedido; registrar grava o evento de
  devolução e a unidade fica "devolvida". Número desconhecido ou que não está vendido: nada é gravado e o aviso explica.
- **075-C10** A janela do pedido mostra, por produto, os números lidos e quantos faltam, nos dois temas e em 360 px.
- **075-C11** A lista de pedidos não faz uma consulta por pedido para trazer os números.
- **075-C12** Corrigir o pedido não deixa a quantidade de um produto abaixo dos números lidos dele; o "sem número" se
  ajusta sozinho à nova quantidade.
- **075-C13** A câmera não grava sozinha: mostra o que leu e só grava com "Gravar número" ("Ler de novo" volta à
  câmera). Ela lê QR, Data Matrix e os códigos de barras de S/N (Code 128, 39, 93, Codabar, ITF, Aztec, PDF417), e ignora
  código de produto (EAN/UPC, ou número de 8, 12, 13 ou 14 dígitos com dígito verificador de GTIN válido) e link.
  Digitado, vale qualquer número. Ajuste de 18/12/2026: um UPC da caixa foi gravado como número de série.

## Suposições

- Kit é tratado como um produto: o número é do kit, não das peças.
- Não há leitura obrigatória: o pedido pode ficar com números faltando; a janela mostra quantos.
- Precisa da permissão de alterar pedido para ler, desfazer e registrar devolução; ver exige ver pedidos.

## Fora de escopo

Ler o número na compra de revenda (dá para acrescentar depois), vídeo da embalagem, abrir disputa na Shopee, estoque por
unidade (o estoque segue por quantidade e custo médio), relatórios de análise (o histórico fica pronto para eles).
