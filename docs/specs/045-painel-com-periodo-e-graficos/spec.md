# 045 — Painel com período, comparação e gráficos

Origem: auditoria de 29/11/2026 (achados 5, 6 e 7). Depende das specs 042 e 044 (data da venda).

## Antes

A Visão geral tem oito cartões com totais **desde o primeiro dia**: estoque, faturamento, lucro previsto, lucro
real, resultado, saldo, a receber e produtos ativos. Não dá para responder as perguntas do dia a dia:

- Este mês está melhor ou pior que o passado?
- Qual canal vende mais, e qual dá mais lucro?
- Quais produtos puxam as vendas?
- O que precisa de atenção agora (sem estoque, dinheiro parado)?

Um número sem comparação não diz se está bom. E o cartão "Comece pelo estoque" continua lá mesmo depois de meses
de venda.

## Para quem e para quê

O dono, no celular e no computador, uma ou duas vezes por dia. Decisões: repor estoque, onde investir em
anúncio, se a margem caiu, cobrar o que está a receber.

## Agora

A tela tem três blocos, nesta ordem.

### 1. Avisos (como hoje)

Autorização de marketplace a vencer, certificado e lançamentos "A classificar" continuam no topo, sem mudança.

### 2. Período

- Seletor de período no topo do bloco: **Este mês** (padrão), **Mês passado**, **Últimos 30 dias**,
  **Este ano**, **Personalizado** (De / Até). O período escolhido fica na URL (`?periodo=` ou `?de=&ate=`), para
  recarregar e compartilhar o mesmo recorte.
- Quatro números do período, cada um com a comparação ao **período anterior do mesmo tamanho** (ex.: este mês até
  hoje × o mesmo número de dias do mês passado):
  - **Faturamento** (bruto das vendas confirmadas).
  - **Lucro previsto** (lucro das vendas confirmadas, recebidas ou não).
  - **Margem** (lucro ÷ faturamento). A variação é escrita em **p.p.** ("+2,1 p.p.").
  - **Vendas** (quantidade) e o **ticket médio** (faturamento ÷ vendas) na linha de apoio.
  - A variação diz o sentido em texto e com seta ("↑ 12% sobre o período anterior"), nunca só pela cor. Sem base
    de comparação (período anterior zerado), mostra "sem vendas no período anterior".
- **Gráfico 1 — Faturamento e lucro por mês**, últimos 12 meses (independe do seletor; marca o mês atual como
  parcial). Colunas agrupadas, eixo começando em zero, lucro negativo desce abaixo do zero. Título descritivo
  ("Faturamento e lucro por mês"), legenda direta.
- **Gráfico 2 — Vendas por canal** no período: barras horizontais ordenadas pelo faturamento, valor escrito na
  ponta da barra e o lucro do canal na linha de apoio.
- **Gráfico 3 — Produtos mais vendidos** no período: os 10 de maior faturamento, barras horizontais, com a
  quantidade e o lucro escritos ao lado. Clicar no nome abre o produto.
- Cada gráfico tem **"Ver como tabela"**, que mostra os mesmos números numa tabela (acesso por teclado e leitor de
  tela), e um texto alternativo com a conclusão principal gerada dos dados (ex.: "Mercado Livre teve 62% do
  faturamento do período").
- Período sem venda: os gráficos 2 e 3 mostram "Nenhuma venda neste período" em vez de eixo vazio.

### 3. Situação de hoje (não depende do período)

- **Saldo de caixa**, **A receber**, **Estoque a custo**, **Resultado do negócio** e **Lucro real**, com as regras
  de hoje (ver `docs/architecture.md`), e o rótulo "desde o início" onde for acumulado.
- **Precisa de atenção**, uma lista curta com link para a tela certa:
  - produtos ativos **sem estoque** (quantos, e os 5 primeiros);
  - **vendas a receber há mais de 15 dias** (quantas e o total);
  - insumos com **saldo zero** que fazem parte do kit padrão ou dos componentes de algum produto.
  Lista vazia mostra "Nada pendente".
- O cartão "Comece pelo estoque" só aparece enquanto não houver nenhuma venda.
- "Produtos ativos" sai do painel (não apoia decisão; continua na tela de Produtos).

## Regras

- Toda conta é feita no backend e testada; a tela só desenha.
- Vendas que contam: confirmadas e não excluídas, pela **data da venda** (specs 042 e 044).
- Valores em pt-BR (`R$ 1,2 mil` nos eixos, valor exato no texto e na tabela).
- Cores dos gráficos saem dos tokens do tema (claro e escuro), com contraste mínimo de 3:1 contra o fundo do
  cartão, medido com o verificador de paleta.

## Suposições

- O dono usa o painel para decidir reposição, anúncio e cobrança; metas e previsão não são pedidas agora.
- "Este mês" compara com o mesmo número de dias do mês anterior, para não comparar mês parcial com mês cheio.
- Lucro por produto é o do item, antes de taxas, frete e insumos da venda (a venda inteira não se divide por produto sem um rateio que o dono não pediu).

## Fora do escopo

- Meta de vendas, previsão, estoque mínimo por produto (pode virar spec futura).
- Exportar o painel.
- Gráfico de fluxo de caixa diário.

## Aceitação

- **045-C1** A API devolve, para um período, faturamento, lucro, margem, quantidade, ticket e os mesmos números do
  período anterior do mesmo tamanho; vendas canceladas, excluídas e fora do período não entram.
- **045-C2** A série mensal tem sempre 12 meses, inclusive os sem venda (zero), na ordem.
- **045-C3** Vendas por canal e top 10 produtos batem com a soma das vendas do período (teste com dados montados).
- **045-C4** "Precisa de atenção" lista sem estoque, a receber há mais de 15 dias e insumos zerados em uso.
- **045-C5** A tela mostra os três blocos; o seletor muda os números e a URL; recarregar mantém o período.
- **045-C6** Cada gráfico tem "Ver como tabela" e texto alternativo; nenhuma informação depende só da cor.
- **045-C7** Em 375 px não há rolagem lateral; gráficos ocupam a largura e as barras horizontais não cortam rótulo.
- **045-C8** Tema claro e escuro conferidos; paleta dos gráficos aprovada no verificador.
