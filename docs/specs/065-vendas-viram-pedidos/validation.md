# 065 — Validação (16/12/2026, local)

| Critério | Prova | Resultado |
|---|---|---|
| 065-C1 | busca por "venda" no código das telas e no texto das páginas abertas | só sobraram os casos dos itens 2 e 4 |
| 065-C2 | testes do backend com os textos novos | ok |
| 065-C3 a C6 | `test_pedido_apos_ads.py` | ok |
| 065-C5 | cópia local com os arquivos reais, três meses | soma dos pedidos e gasto dos anúncios que venderam diferem em até R$ 0,05 |

Navegador: 360 px sem rolagem lateral; a linha nova não aumentou a altura das linhas em 1366, 1440 e 1536 px.

Limite: gasto de anúncio que não vendeu no mês não entra em pedido nenhum. A tela explica e aponta para Ads e lucro.

Não verificado: produção e leitor de tela.
