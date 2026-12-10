# 058 — Data em coluna própria e período no histórico de vendas

Origem: print do dono em 10/12/2026 do "Histórico de vendas": "preciso que seja mostrado também a data e ter filtro
por data, vendas do mês, último mês ou período". Escolhas do dono: coluna Data própria e um seletor de período igual
ao do painel.

## Antes

- A data aparece colada ao pedido no título da linha ("10/12/2026 · 261210GEK8NCNJ"). Não há coluna Data, e a coluna
  "Venda" é a que ordena por data.
- O filtro de data são dois campos soltos, De e Até, sempre visíveis. Para ver "vendas deste mês" é preciso digitar as
  duas datas.

## Agora

1. **Coluna Data**, a primeira da tabela, com a data da venda (dd/mm/aaaa). É ela que ordena por data (clicar no
   cabeçalho alterna mais nova / mais antiga). No celular, a linha mostra "Data" como os outros campos.
2. A coluna **Venda** passa a mostrar só o pedido (ou "Sem referência" quando não houver), com os itens e insumos
   embaixo, como hoje. Ela deixa de ordenar.
3. **Seletor Período** no lugar dos campos De/Até soltos, com as opções:
   - **Todas** (padrão, igual a hoje: sem filtro de data);
   - **Este mês**: do dia 1 do mês atual até hoje;
   - **Mês passado**: do dia 1 ao último dia do mês anterior;
   - **Personalizado**: mostra De e Até, já preenchidos com o filtro atual; o filtro anterior continua valendo até o
     botão "Aplicar", como no painel.
4. Escolher um período volta para a página 1, como os outros filtros. "Limpar filtros" volta o período para "Todas".
   O período escolhido conta no número de filtros ativos.
5. As datas dos atalhos são as do fuso do navegador (o dono está no Brasil); "hoje" é o dia local, não o UTC.

## Suposições

- A API já filtra por `date_from` e `date_to` (inclusivos); a mudança é só na tela.
- A ordem padrão da lista continua a de hoje (mais novas primeiro).

## Fora do escopo

- Somar totais do período (faturamento, lucro) no topo da lista.
- Guardar o período na URL ou entre visitas.
- Outros atalhos (últimos 30 dias, este ano) e o mesmo seletor nas outras listas (caixa, entradas, estoque).
- A venda de 04/12 do Baseus com preço R$ 0,00: é dado, o dono corrige pela edição da venda.

## Aceitação

- **058-C1** A tabela tem a coluna Data primeiro, com a data da venda; clicar em "Data" ordena por data nos dois
  sentidos. A coluna Venda mostra o pedido sem a data e não ordena.
- **058-C2** "Este mês" em 10/12/2026 pede `date_from=2026-12-01&date_to=2026-12-10`; "Mês passado" pede
  `date_from=2026-11-01&date_to=2026-11-30`; em janeiro, "Mês passado" é dezembro do ano anterior; "Todas" não manda
  data.
- **058-C3** "Personalizado" mostra De e Até com as datas do filtro atual, mantém o filtro anterior e só troca ao
  clicar em "Aplicar"; Até não pode ser antes de De.
- **058-C4** Trocar o período volta à página 1; "Limpar filtros" volta para "Todas" e esconde De/Até.
- **058-C5** No celular (390 px) e no desktop (1366 px), claro e escuro, a coluna Data e o seletor ficam legíveis e
  alinhados com os outros filtros; seletor e campos acessíveis por teclado, com rótulo.
