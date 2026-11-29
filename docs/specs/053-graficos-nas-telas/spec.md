# 053 — Gráficos nas telas onde ajudam a decidir

Origem: auditoria de 29/11/2026, segunda passada (visualização de dados fora do painel). O painel é a spec 045;
esta spec usa os mesmos componentes e as mesmas regras de gráfico de lá.

## Antes

As ferramentas e as telas de dinheiro mostram tudo em listas de números:

- **Taxas de marketplace:** o resultado é uma lista (taxa da plataforma, taxa fixa, recarga de Ads, repasse, lucro).
  Para ver quanto do preço fica com a Shopee e quanto sobra, é preciso fazer conta de cabeça. Comparar Shopee e
  Mercado Livre exige trocar de aba e lembrar os números.
- **Custo de impressão 3D:** filamento, componentes, energia, mão de obra e custos fixos aparecem em linhas; não dá
  para ver o que pesa mais no custo da peça.
- **Caixa:** a tabela "Por categoria" traz entradas e saídas somadas desde sempre; não mostra como o caixa andou mês
  a mês nem onde o dinheiro está indo agora.
- **Janela do produto:** não mostra se o produto vende ou está parado.

## Agora

1. **Taxas de marketplace — "Para onde vai o preço".** Uma barra horizontal única, de 0 ao preço de venda, dividida
   em: custo do produto, taxa da plataforma, taxa fixa, Ads e **lucro** (o lucro em destaque, o resto em tons
   neutros). Rótulo de valor e porcentagem em cada parte que couber; as que não couberem vão para a legenda logo
   abaixo, na mesma ordem. Lucro negativo aparece como uma parte à direita do preço, marcada "prejuízo".
   **Comparar canais:** uma segunda barra com o mesmo preço no outro marketplace, na mesma escala, uma em cima da
   outra.
2. **Custo de impressão 3D — "Do que é feito o custo".** A mesma barra de composição: filamento, componentes,
   energia, mão de obra, custos fixos e margem até o preço sugerido.
3. **Caixa:**
   - **Entradas e saídas por mês** (últimos 12 meses): colunas pareadas por mês, com o saldo do mês escrito acima
     (positivo ou negativo, com sinal e texto, não só cor);
   - **Saídas por categoria** no período escolhido nos filtros: barras horizontais ordenadas do maior para o menor,
     com valor escrito. "A classificar" aparece sempre por último, em neutro, com o link para classificar.
4. **Janela do produto — "Vendas por mês".** Pequeno gráfico de colunas dos últimos 6 meses (quantidade vendida),
   com o total escrito e o mês atual marcado como parcial. Sem venda: "Sem vendas nos últimos 6 meses."
5. Todo gráfico desta spec tem título descritivo, "Ver como tabela", texto alternativo com a conclusão e funciona
   no celular (375 px) sem rolagem lateral, como na spec 045.

## Suposições

- A ferramenta de taxas continua sendo simulação: o gráfico mostra a mesma conta de hoje, sem regra nova.
- 12 meses no Caixa e 6 meses no produto bastam para a loja; período maior fica para depois.

## Fora do escopo

- Gráfico na Pesquisa de mercado: o Mercado Livre não entrega o preço dos concorrentes nessa consulta (dito na
  própria tela), então não há dado para mostrar.
- Gráfico em ROAS (a tabela de faixas já responde).

## Aceitação

- **053-C1** Na calculadora de taxas, as partes da barra somam o preço de venda (teste unitário do cálculo que
  monta as partes), com lucro negativo tratado; a comparação usa a mesma escala nos dois canais.
- **053-C2** No custo 3D, as partes somam o preço sugerido (teste unitário).
- **053-C3** A API do Caixa devolve entradas e saídas por mês (12 meses, meses vazios com zero) e saídas por
  categoria no período (testes); os totais batem com a lista de lançamentos filtrada.
- **053-C4** A API devolve as vendas do produto por mês (6 meses, só confirmadas e não excluídas, pela data da
  venda) (teste).
- **053-C5** Todos os gráficos com "Ver como tabela", texto alternativo e sem informação só por cor; conferidos em
  375 e 1366 px, claro e escuro.
