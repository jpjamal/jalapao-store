# Auditoria do app — 29/11/2026

Revisão completa pedida pelo dono: código do backend e do frontend, telas, fluxos, validações, usabilidade,
painel e uso em celular, tablet e computador. Feita com as skills spec-driven-dev, visualizacao-dados,
design-system-ui-ux, django-patterns e frontend-patterns. Cada achado virou uma spec (043 a 054), pronta para outro
agente implementar.

## Como foi feito

- Leitura do código: `backend/apps/*` (modelos, serviços, serializers, views, settings) e `frontend/src`
  (telas, `shared/`, cliente da API, CSS).
- App rodando local (`docker compose up`, banco local) com um usuário de teste e 12 vendas de exemplo.
- Telas medidas por script em 375 px (celular), 768 px (tablet), 1024 px e 1366 px, nos temas claro e escuro:
  rolagem lateral, tabelas cortadas, alvos de toque, campos sem rótulo.
- Validações testadas direto na API (pelo BFF, logado): valores zero, negativos, enormes, datas futuras.
- Contraste das cores do `globals.css` medido com o verificador da skill de design (`checar_tokens.py`).

## O que está bom (manter)

- Backend: camadas por contexto, transação e trava nas vendas, idempotência na criação e na edição de venda,
  dinheiro em Decimal, permissões por modelo, 391 testes, OpenAPI validado no CI.
- Validações de venda corretas: estoque insuficiente, desconto maior que o bruto, produto inativo, item repetido.
- Frontend: menu do celular com foco e Esc, "pular para o conteúdo", tabelas viram cartões no celular, alvos de
  44 px no celular, campos com 16 px (sem zoom no iPhone), `prefers-reduced-motion`, rótulo em todos os campos.
- Nenhuma tela tem rolagem lateral no celular (375 px).

## Achados

Gravidade: **alta** = dado errado ou decisão errada; **média** = atrapalha o uso todo dia; **baixa** = acabamento.

| # | Achado | Onde | Gravidade | Spec |
|---|---|---|---|---|
| 1 | Lançamento manual do Caixa aceita **data futura** (compra e pagamento recusam) | `finance/api/serializers.py` | alta | 043 |
| 2 | Caixa aceita valor de **R$ 999.999.999.999,99**; o cartão do painel estoura e corta o número | `CashEntrySerializer`, painel | alta | 043, 046 |
| 3 | Venda não tem **data própria**: vale a hora do cadastro. Venda importada do Mercado Livre fica com o dia da importação, não do pedido | `sales/models.py`, `pedidos.py` | alta | 042 (outra sessão) e 044 |
| 4 | Recebimento sempre com a data de hoje (pendência da 028) | `receive_sale` | média | 044 |
| 5 | Painel só tem **totais de sempre**: sem período, sem comparação, sem gráfico, sem canal nem produto | `DashboardView`, `dashboard-page.tsx` | alta | 045 |
| 6 | Conta do painel está na view, sem serviço próprio | `common/api/views.py` | baixa | 045 |
| 7 | Cartão "Comece pelo estoque" fica para sempre no painel | `dashboard-page.tsx` | baixa | 045 |
| 8 | Borda dos campos com contraste **1,75:1** no claro (mínimo 3:1); no escuro também reprova | `globals.css` `--input` | média | 046 |
| 9 | Erro de formulário aparece num bloco no topo; o campo errado não é marcado (`aria-invalid` em 0 telas) e no celular o aviso fica fora da vista | todas as telas com formulário | média | 046 |
| 10 | Três confirmações usam `window.confirm` do navegador; o resto usa janela própria | vendas, compras, insumos | baixa | 046 |
| 11 | Caixas de seleção com 20×20 px (mínimo 24) | Orçamento | baixa | 046 |
| 12 | No celular, os filtros ocupam a tela inteira antes da primeira linha (Vendas: 6 campos) | listagens | média | 047 |
| 13 | No tablet (768–1023 px) a tabela de Produtos passa da tela e esconde a coluna de ações | `products-page.tsx`, CSS da tabela | média | 047 |
| 14 | Estoque no celular tem ~7.500 px de altura com 6 produtos (formulário, posição e histórico empilhados) | `stock-page.tsx` | média | 047 |
| 15 | Formulário de venda mostra só o bruto: **não mostra líquido nem lucro** antes de confirmar | `sales-page.tsx` | média | 048 |
| 16 | Venda com preço zero ou abaixo do custo passa **sem aviso** | venda (front e API) | média | 048 |
| 17 | Listagens não descartam resposta antiga: digitar rápido pode mostrar o resultado da busca anterior | `loadRows` nas telas | média | 049 |
| 18 | Frontend **sem nenhum teste** e sem ESLint (o código tem `eslint-disable`, mas o ESLint não está instalado) | `frontend/package.json`, CI | média | 049 |
| 19 | `sales-page.tsx` com 705 linhas (formulário, lista, edição e importação juntos) | frontend | baixa | 049 |
| 20 | Backend sem `LOGGING`: erro 500 em produção não aparece no log do container | `config/settings` | média | 050 |

## Segunda passada: telas, fluxos, aparência e gráficos

Todas as telas do menu vistas em 1366 px no tema claro, com medição de fontes, tamanhos de texto e largura de
linha em seis delas (Visão geral, Produtos, Vendas, Caixa, Compras e produção, Estoque).

| # | Achado | Onde | Gravidade | Spec |
|---|---|---|---|---|
| 21 | "Ajustar inventário" aceita **Compra / reposição** e **Produção 3D**: o estoque entra com custo, mas a compra não fica a pagar, não sai do Caixa e a produção não baixa insumos | Estoque | alta | 051 |
| 22 | Categorias de produto no menu; as de insumo e de caixa dentro das telas (três padrões) | menu, Produtos | baixa | 051 |
| 23 | "Nova venda", a tarefa mais comum, só existe dentro de Vendas | menu | média | 051 |
| 24 | Formulário por botão em Vendas e Produtos, sempre aberto em Compras e produção e Estoque | telas de cadastro | baixa | 051 |
| 25 | Janela do produto sem atalho para vender, produzir ou ver as vendas dele; venda criada sem "próximas ações" | Produtos, Vendas | média | 051 |
| 26 | Cabeçalho das telas inconsistente (uns com o grupo do menu acima do título, outros sem) | todas | baixa | 051 |
| 27 | Fontes da marca (Bahnschrift, Iowan, Consolas) **não existem no Android**: no celular a loja aparece em Arial e Georgia | `globals.css` | média | 052 |
| 28 | Escala de texto solta: 12, 14, 14,4, 16, 19,2, 30 e 43,2 px; 83 textos de 12 px em Vendas | todas | baixa | 052 |
| 29 | Explicação longa antes da tarefa (~700 caracteres em Compras e produção e na Visão geral), linhas de ~140 caracteres | várias | média | 052 |
| 30 | Situação (Recebida, A receber, Paga, Ativo, Rascunho) em texto corrido; pendência não salta aos olhos | listas | média | 052 |
| 31 | Estado vazio sem ação ("Nenhum insumo encontrado."); cartão vazio grande em Anúncios; carregando só com texto | várias | baixa | 052 |
| 32 | Produtos e Anúncios têm fotos, mas a lista não mostra nenhuma | Produtos, Anúncios | baixa | 052 |
| 33 | Calculadora de taxas e custo 3D só em lista de números: não se vê para onde vai o preço nem compara canais | Ferramentas | média | 053 |
| 34 | Caixa sem evolução por mês e sem "para onde vai o dinheiro" no período | Caixa | média | 053 |
| 35 | Janela do produto não diz se ele vende ou está parado | Produtos | baixa | 053 |
| 36 | Produtos sem coluna de margem; preço abaixo do custo passa despercebido | Produtos | média | 054 |
| 37 | Estoque não diz quantos dias o saldo dura nem o que está parado | Estoque | média | 054 |

Pesquisa de mercado ficou sem gráfico de propósito: o Mercado Livre não entrega o preço dos concorrentes nessa
consulta, então não há dado para desenhar.

## Ordem sugerida de implementação

1. **043** validações e **051** item 1 (fechar o ajuste de estoque com motivo de compra): rápidas e protegem os
   dados que o painel vai somar.
2. **042** (editar venda e data da venda, escrita em outra sessão no mesmo dia) e depois **044** data no cadastro, na importação e no recebimento. O painel por período depende das duas.
3. **045** painel com período e gráficos (cria os componentes de gráfico que a 053 reaproveita).
4. **048** formulário de venda e o resto da **051** (fluxos).
5. **052** aparência (fontes já escolhidas pelo dono), **046** e **047** acessibilidade e telas por tamanho.
6. **053** gráficos nas telas e **054** margem e cobertura.
7. **049** e **050** qualidade do frontend e logs podem andar em paralelo a qualquer momento; a 049 antes da 048
   facilita (a tela de vendas já dividida).

## Não verificado nesta auditoria

- Leitor de tela de verdade (NVDA/TalkBack) e navegação completa só por teclado em todas as telas.
- Produção: tudo foi visto na cópia local, com dados de exemplo.
- Integrações reais (Mercado Livre e Shopee) e o envio de e-mail.
- Desempenho com volume grande de vendas.

## Dados de teste deixados no banco local

Usuário `auditoria`, 20 unidades de entrada em cada produto, 13 vendas `TESTE-*` e lançamentos de teste no Caixa
(um deles de R$ 999.999.999.999,99, usado para provar o achado 2). Só no volume local `jalapao-local_postgres_data`;
nada foi para produção.
