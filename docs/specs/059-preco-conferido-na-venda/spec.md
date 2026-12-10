# 059 — Preço conferido na venda: sem preço zero e com o preço da última venda

Origem: em 10/12/2026 o dono achou a venda de 04/12 do Baseus EP10 salva com preço R$ 0,00 e lucro −R$ 58,31, o que
deixou o lucro do produto errado no painel. O pedido foi:
- venda sem preço não pode salvar;
- o sistema avisa sempre para conferir o valor;
- o preço vem pré-preenchido com o da última venda do produto, e não com o do cadastro (vale para peças 3D e para os
  outros produtos);
- a pessoa é obrigada a confirmar o preço.

Escolhas do dono: uma caixinha "Conferi o preço" por item, o preço da última venda no mesmo canal, e o bloqueio do
preço zero só na nova venda e na correção.

## Antes

- Ao escolher o produto em "Registrar venda", o preço vem do cadastro (`sale_price`). Se o cadastro está sem preço
  (caso do Baseus, R$ 0,00), o campo vem com 0.
- Preço 0 salva. A prévia só mostra "Preço zero: a venda não vai gerar receita." e não impede.
- "Corrigir venda" também aceita preço 0.

## Agora

1. **Preço da última venda.** Ao escolher um produto em "Registrar venda", o preço vem, nesta ordem:
   - da última venda confirmada (não cancelada, não excluída, com preço maior que zero) desse produto **no canal
     escolhido**;
   - se não houver venda nesse canal, da última venda em qualquer canal;
   - se o produto nunca foi vendido, do preço do cadastro, quando for maior que zero;
   - se não houver nenhum deles, o campo fica **vazio**, para a pessoa digitar.

   "Última" é a de data de venda mais recente; no empate, a registrada por último. Se a venda tinha desconto, o preço
   usado é o preço unitário do item, sem descontar.
2. **Origem visível.** Embaixo do preço aparece de onde ele veio, por exemplo:
   - "Última venda na Shopee em 09/12/2026";
   - "Sem venda no Site Jalapão; última venda na Shopee em 09/12/2026";
   - "Preço do cadastro (produto ainda não vendido)";
   - "Produto sem preço anterior: digite o preço".
3. **Troca de canal.** Ao trocar o canal, os preços que a pessoa ainda não editou passam para a última venda do canal
   novo. Preço digitado à mão não muda.
4. **Caixinha "Conferi o preço"** em cada item, obrigatória. Sem marcar, a venda não salva: o foco vai para a
   caixinha, com a mensagem "Confira o preço deste item". Mudar o preço, a quantidade ou o produto desmarca a caixinha
   do item.
5. **Preço zero não salva** em "Registrar venda" nem em "Corrigir venda". O campo exige pelo menos R$ 0,01, e a API
   recusa item com preço zero, com a mensagem "Informe o preço de venda (maior que zero).".
   - Na correção, a regra vale para preço alterado e para item novo.
   - Item que já estava a zero (venda antiga ou importada do Mercado Livre) pode continuar assim, para corrigir só a
     data ou a taxa.

## Suposições

- A caixinha é só da tela; a API não guarda se o preço foi conferido.
- A importação do Mercado Livre continua como está, porque o preço vem do pedido. Ela não usa a caixinha nem o
  bloqueio.
- A prévia da venda (resumo do líquido e do lucro) continua aceitando preço zero só para calcular. Quem bloqueia é o
  envio.
- Brinde ou troca sem cobrança deixa de poder ser registrado como venda. Fica como ajuste de estoque.

## Fora do escopo

- Mudar o preço do cadastro do produto automaticamente.
- Mostrar o histórico de preços do produto.
- A caixinha "Conferi o preço" na correção de venda (lá só entra o bloqueio do zero).
- Vendas antigas já salvas com preço zero.

## Aceitação

- **059-C1** Com vendas do produto na Shopee (09/12, R$ 100,31) e em Boca a boca (02/12, R$ 90,00), escolher o produto
  com o canal Shopee preenche 100,31 com "Última venda na Shopee em 09/12/2026". Trocar para Boca a boca muda para
  90,00. Num canal sem venda, vem a última de qualquer canal. Sem nenhuma venda, vem o preço do cadastro. Sem venda e
  com cadastro zero, o campo fica vazio, com o aviso para digitar.
- **059-C2** Venda cancelada ou excluída, ou item com preço zero, não conta como "última venda". No empate de data, vale
  a registrada por último.
- **059-C3** Ao trocar o canal, o preço digitado à mão não muda.
- **059-C4** Sem a caixinha marcada em todos os itens, "Confirmar venda" não envia e mostra "Confira o preço deste
  item" no item. Mudar preço, quantidade ou produto desmarca a caixinha.
- **059-C5** A API recusa preço 0 ao registrar e ao corrigir a venda (400, erro em `items.N.unit_price`). A tela mostra
  o erro no campo. A importação do Mercado Livre continua aceitando.
- **059-C6** Caixinha e aviso com rótulo, usáveis pelo teclado, legíveis no celular (390 px) e no computador (1366 px),
  nos temas claro e escuro.
