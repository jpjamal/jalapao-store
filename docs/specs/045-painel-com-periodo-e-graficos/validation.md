# Validação

## Critérios (29/11/2026)

| Critério | Prova | Resultado |
|---|---|---|
| 045-C1 | `apps/common/tests/test_painel.py`: limites de "Este mês" (01 a 29/11, anterior 03/10 a 31/10), mês passado, 30 dias, ano e personalizado; faturamento, lucro, quantidade, ticket e margem do período e do anterior, com cancelada, excluída e fora do período de fora; sem venda no anterior, sem variação. Pela API: período personalizado, situação de hoje, e entrada inválida (início depois do fim, futuro, mais de 3 anos, sem datas, período desconhecido) → 400. | ok |
| 045-C2 | Série com 12 meses em ordem (dez/25 a nov/26), mês sem venda em zero, lucro negativo mantido, mês atual parcial; venda de 13 meses atrás fora. | ok |
| 045-C3 | Canais ordenados pelo faturamento, com rótulo; soma dos canais = faturamento do período; top produtos com quantidade, faturamento e lucro do item. No app local: painel R$ 1.037,60 / R$ 665,90 / 15 vendas = a lista de vendas filtrada no mesmo período (mesmos três números); soma dos canais e barra de novembro iguais. | ok |
| 045-C4 | Produto ativo sem estoque, venda a receber há mais de 15 dias (a de 10 dias fica de fora) e insumos zerados em uso (embalagem padrão e componente), sem o insumo zerado que ninguém usa. | ok |
| 045-C5 | App local em Docker: três blocos (avisos, Período, Situação de hoje); escolher "Últimos 30 dias" grava `?periodo=30d`; recarregar com o endereço mantém o período e o texto "31/10/2026 a 29/11/2026, comparado a 01/10/2026 a 30/10/2026". | ok |
| 045-C6 | Cada gráfico tem "Ver como tabela" (botão com `aria-expanded`, alcançado pelo foco do teclado) e texto alternativo gerado dos dados, lido pelo leitor de tela: "Faturamento e lucro dos últimos 12 meses. Maior faturamento em nov/26: R$ 1.037,60.", "Mercado Livre teve 34,6% do faturamento do período (R$ 359,10).", "DUMMY ARANHA foi o produto de maior faturamento no período…". A variação é escrita com seta ("↑ 12% sobre o período anterior", "sem vendas no período anterior"); `features/dashboard/lib.test.ts` (3 testes). | ok |
| 045-C7 | 375 px (escuro), 768 px (claro) e 1366 px (claro): sem rolagem lateral e nenhum número cortado (nenhum elemento com conteúdo mais largo que a caixa). As barras de canal e de produto são HTML, com o nome em cima da barra: nunca cortam o rótulo. O teste de ponta a ponta da spec 049 passou inteiro (3/3), inclusive a Visão geral em 375 e 1366 px. | ok |
| 045-C8 | Cores dos gráficos em tokens do tema, medidas no verificador de paleta contra o fundo do cartão: claro `#c8670f` 3,83:1 e `#3d5a2a` 7,67:1; escuro `#de8a2b` 6,53:1 e `#a9c98a` 9,58:1. Sem reprovação nem aviso: distintas para protanopia, deuteranopia e tritanopia (≥ 0,107) e em escala de cinza (luminância 2,01:1 e 1,47:1). Telas vistas nos dois temas. | ok |

## Checagens

- Backend: suíte completa em PostgreSQL 17 descartável, **443 testes, 443 passaram, 0 ignorados** (10 novos);
  `ruff`, `check`, `makemigrations --check` (sem migração) e OpenAPI aprovados.
- Frontend: `lint` 0 erros, `typecheck`, `test` **35 de 35**, `build` aprovados.
- Recharts **3.11.2**, versão exata, conferida no npm (React 19 aceito). A 3.11.3 saiu no mesmo dia; ficou a anterior,
  publicada dois dias antes. `react-is` 19.3.0, a mesma versão do React, que o Recharts pede.

## Decisões e diferenças

- **Período anterior:** a spec fala em "o mesmo número de dias do mês passado" e o plano em "mesmo número de dias,
  terminando no dia antes do início". Segui o plano: é a regra única para todos os períodos. Documentado em
  `docs/architecture.md`.
- **Contrato do painel:** a resposta ficou com `period`, `metrics`, `monthly`, `channels`, `top_products`,
  `attention` e `today`; os campos soltos antigos (`gross`, `profit`, `product_count`…) saíram (o plano permitia; só
  esta tela usa). Quatro testes antigos passaram a ler os mesmos números em `today` e `metrics.current`. A resposta
  agora é descrita no OpenAPI campo a campo.
- **Dinheiro sempre com duas casas** na resposta (o SQLite devolvia "100" e o PostgreSQL "100.00").
- **Barras horizontais em HTML**, não em SVG: rótulo sempre inteiro e link no nome do produto. O gráfico mensal usa
  Recharts, carregado à parte (`next/dynamic`).
- **Clicar no produto abre o produto:** `/produtos?ver=<id>` abre a janela dele (a tela de Produtos passou a aceitar
  o atalho).
- **Número grande:** a classe global `.money` não quebra linha e vence a classe utilitária do Tailwind; o valor dos
  cartões quebra com estilo no próprio elemento. Isso resolveu o achado 2 no painel (o cartão que estourava) e fechou
  o teste de ponta a ponta da spec 049.
- Lucro do período sem base quando o lucro anterior é zero ou negativo ("sem base de comparação"), para não mostrar
  variação sem sentido.

## Não verificado

- Leitor de tela de verdade (NVDA/TalkBack): a ordem e o texto alternativo foram conferidos pelo DOM.
- Produção e celular de verdade; desempenho com muitas vendas (uma consulta por bloco, com índice em `sold_on`).

## Percebi, mas não mexi

- O cartão de saldo continua mostrando o lançamento de teste de R$ 999 bilhões que a auditoria deixou no banco local.
- `.money` não quebra linha em nenhuma tela; outras telas com número grande podem estourar (spec 046).
- O navegador embutido do app de teste mostra "An unknown error occurred when fetching the script" ao abrir o login;
  o teste de ponta a ponta (Chromium do Playwright) não acusa erro no console. Parece ser o service worker do PWA
  nesse navegador.
