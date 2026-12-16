# 063 — Validação

Feita em 16/12/2026. O banco de produção foi lido em sessão somente leitura, sem dado de cliente, para montar uma cópia em um
PostgreSQL 17 descartável. Nela foram usados os 14 arquivos reais (5 planilhas de pedidos, 5 "Dados Gerais" e 4 "GMV Max da Loja").
Nem a cópia nem os arquivos foram para o repositório; os testes usam arquivos sintéticos.

| Critério | Prova | Resultado |
|---|---|---|
| C1, C2, C3 | `marketplaces/tests/test_importacao.py`; 14 arquivos reais reconhecidos e 1 errado recusado sem parar os outros | ok |
| C4 | `test_importacao.py`, `test_casos_de_borda.py`; `test_concorrencia.py` (duas aplicações ao mesmo tempo, só no PostgreSQL); clique duplo em "Aplicar" | ok |
| C5, C6, C9, C10, C11 | `test_importacao.py`, `test_ads.py`, `test_casos_de_borda.py`; conferência com os dados reais | ok |
| C7, C8 | `test_casos_de_borda.py`: venda vai para o pedido de líquido igual, venda registrada com a tela aberta, venda refeita | ok |
| C12, C13, C14, C15 | `test_ads.py`, `test_casos_de_borda.py`; totais da tela iguais aos do ensaio | ok |
| C16 | `test_importacao.py` | ok |
| C17 | Chromium: 360, 768, 1024 e 1366 px sem rolagem lateral, temas claro e escuro, produto escolhido e detalhe aberto só pelo teclado, todo gráfico com tabela | ok |
| C18 | `sales/tests/test_numero_pedido.py`; no Chromium, venda sem número e com número repetido não são salvas | ok |
| C19, C20 | `test_extrato.py`; os dois extratos reais (01/09 a 29/11 e 01/11 a 16/12): 23 recargas, 1.165,00, nada de antes de 01/10; reenviar trouxe 0 novas | ok |
| C21 | `test_extrato.py`; no Chromium, 21 recargas achadas e 2 faltando, lançadas com clique duplo: 2 lançamentos, Caixa − 100,00, lucro e Resultado iguais | ok |
| C22 | `test_extrato.py`; com os dados reais, 3 pedidos sugeridos como recarga, e não 6 | ok |
| C23, C24 | `lib.test.ts`, `test_ads.py`; Chromium em 1366 e 360 px, claro e escuro | ok |
| C25 | Chromium: ajuda aberta na primeira vez e recolhida depois, aberta pelo teclado, em 1366 e 360 px, clara e escura; 12 arquivos reais, renomeados, enviados de uma vez | ok |

**Produção × planilhas:** 78 vendas e 78 pedidos válidos. 58 com o mesmo líquido, 18 com líquido diferente, 1 venda sem número e 1
pedido de dois itens com a venda de um só. Os 12 pedidos cancelados não têm venda.

**Ensaio na cópia:** 77 pedidos aplicados sem falha; o pedido de dois itens ficou para o dono corrigir e, corrigido, fechou.
Enviar os arquivos não mudou nada. Aplicar mudou, sem mexer no estoque:

| | Diferença |
|---|---|
| Faturamento | + 2.592,47 (preço cheio no lugar do líquido; as taxas sobem junto) |
| Caixa e lucro real | + 7,65, das vendas já recebidas em que se escolheu o líquido da planilha; Caixa − 100,00 com as 2 recargas que faltavam |
| Resultado do negócio | − 53,71: + 7,65 do lucro e − 61,36 ao trocar as recargas (1.115,00) pelo gasto real (1.176,36) |

**Revisão independente:** outro agente, sem ver o raciocínio da implementação, achou 9 defeitos altos e médios e 9 baixos. Todos os
altos e médios foram corrigidos com teste. Os principais: venda sem número que podia ser duplicada; cancelamento que não alcançava a
venda refeita; relatório detalhado cruzando dois gerais aumentava o gasto; recarga trocada por gasto zero sem relatório importado.

A revisão foi antes do extrato e dos critérios C19 a C24, que só têm os testes e a conferência acima.

**Checagens:** 616 testes do backend no PostgreSQL; 90 do frontend; ruff, `check`, `makemigrations --check` e spectacular sem
aviso; `tsc` e `next build` sem erro; eslint com 0 erros e 12 avisos, nenhum na pasta nova.

**Corrigido na conferência das telas:** a lista de pedidos ignorava o tamanho da página; pedido de 30/09 com venda de 01/10 sumia do
período (a lista agora usa a data da venda, igual aos totais); rolagem lateral em 768 e 1024 px nas duas telas.

**Ordem e nome dos arquivos:** os 12 arquivos, renomeados, deram o mesmo resultado final na ordem, ao contrário e embaralhados.

**Não verificado:** o botão de exportar do GMV Max da Loja e o do histórico de transações, que a ajuda da Shopee não mostra; as telas rodando em produção; celular de verdade; leitor de tela; desconto da loja, taxa de transação e frete de
devolução com valor (vieram zerados nas planilhas; só testados com arquivo sintético).

**Limites conhecidos:** anúncio que muda de código na Shopee com o mesmo título deixa os pedidos antigos no código anterior.
