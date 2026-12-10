# Validação

## Critérios (10/12/2026)

| Critério | Prova | Resultado |
|---|---|---|
| 058-C1 | Playwright na cópia local, 1366 px. Os cabeçalhos são "Data" e depois "Venda". A primeira célula traz `10/12/2026` e a coluna Venda traz só a referência. A coluna Venda não tem botão de ordenar. Dois cliques em "Data" pedem `ordering=sold_on` e depois `-sold_on`. | ok |
| 058-C2 | Testes em `period.test.ts`: este mês, mês passado (incluindo fevereiro bissexto), janeiro → dezembro do ano anterior, Todas e Personalizado vazios. No Playwright, "Este mês" pediu `date_from=2026-12-01&date_to=2026-12-10` e "Mês passado" pediu `2026-11-01` a `2026-11-30`, sem `periodo` na query. | ok |
| 058-C3 | No Playwright, depois de "Mês passado", "Personalizado" não faz nova busca e a lista segue em novembro. De/Até abrem com `2026-11-01` e `2026-11-30`. Preencher De deixa `min` de Até igual a De. Enter em Até aplica `2026-11-28` a `2026-11-29`, e as 30 linhas são de 28 ou 29/11. | ok |
| 058-C4 | `use-list-query.test.ts`: o período volta à página 1, conta como 1 filtro e "Limpar" volta ao inicial. No Playwright, o atalho depois da página 2 pede `page=1`; "Limpar filtros" volta para "Todas" e esconde De/Até. No celular aparece "Filtros (1)" com o período escolhido. | ok |
| 058-C5 | Recortes em 1366 e 390 px, claro e escuro. No celular, o título do cartão fica acima da Data (posição medida), sem rolagem lateral. O seletor tem o rótulo "Período", os campos têm rótulos De/Até, e o personalizado aplica com Enter. | ok |

## Checagens

- Frontend:
  - `lint`: 0 erros (os 13 avisos já existiam, nenhum nos arquivos tocados);
  - `tsc`: ok;
  - `test`: 64/64 (7 novos);
  - `build`: ok;
  - ponta a ponta: 4/4.
- Backend: sem mudança.

## Verificação independente

Um agente separado leu a spec e o diff sem ver este raciocínio. Os testes passaram, e ele não achou nada bloqueante.

Ele trouxe dois pontos menores, os dois corrigidos:
- **Regra do cartão no celular.** A regra que sobe o título no cartão valia para todas as tabelas. Ela mudava Caixa,
  Estoque, Entradas, Integrações e o histórico de Insumos, e na seleção desalinhava a ordem do Tab da ordem visual.
  Agora vale só com a classe `titulo-primeiro`, usada no histórico de vendas. No Playwright, a linha da Caixa no
  celular segue `display: block`, como antes.
- **"Personalizado" apagava o filtro na hora.** O painel mantém o filtro até o "Aplicar". Agora mantém e abre De/Até
  com as datas atuais. A spec (058-C3) e o plano foram ajustados.

Duas sugestões também foram adotadas:
- De/Até são lidos do filtro atual ao abrir, então não ficam valores velhos depois de "Limpar".
- "Hoje" usa o mesmo `iso()` de `period.ts`, sem depender do formato do idioma do navegador.

## Não verificado

- Produção.
- Leitor de tela de verdade. Só foram conferidos os rótulos e o uso pelo teclado.
- O formato do campo de data no navegador em português. O Chromium dos testes estava em inglês e mostrou `mm/dd/yyyy`.

## Percebi, mas não mexi

- Em Caixa, Estoque, Entradas, Integrações e Insumos, o título do cartão no celular não é a primeira linha (a Data ou
  a caixa de seleção vem antes). A classe `titulo-primeiro` resolveria, mas mexe na ordem do Tab das tabelas com
  seleção: fica para outra spec, se o dono quiser.
- Na produção, a venda de 04/12 do Baseus EP10 (pedido 275cecec) está com preço R$ 0,00 e lucro −R$ 58,31. É isso que
  deixa o lucro do produto no painel em R$ 25,69 nas 3 unidades de dezembro.
