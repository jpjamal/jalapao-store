# Plano

Só frontend. A API já filtra por `date_from` e `date_to`, então o backend não muda.

- **`features/sales/period.ts`** (novo): `PERIODOS_VENDAS` (`""` Todas, `mes`, `mes_passado`, `personalizado`) e
  `intervaloDoPeriodo(periodo, hoje: Date)`, que devolve `{ date_from, date_to }` em `aaaa-mm-dd` no dia local.
  - "Este mês" vai do dia 1 até hoje.
  - "Mês passado" vai do dia 1 até o último dia do mês anterior, virando o ano em janeiro.
  - "Todas" e "Personalizado" devolvem vazio. No personalizado, as datas vêm do formulário.
  - É uma função pura, testada com datas fixas (058-C2).
- **`use-list-query.ts`**: duas opções novas, que as outras listas não usam e por isso não mudam.
  - `uiOnly`: chaves que ficam no estado mas não vão para a API (`periodo`).
  - `uncounted`: chaves que não somam no "Filtros (n)" (`date_from`, `date_to`); o período conta uma vez só.
  - `setFilters(parcial)`: troca várias chaves de uma vez e volta à página 1.
- **`features/sales/components/sales-period.tsx`** (novo): o seletor Período.
  - Um atalho preenche `periodo` e as duas datas de uma vez.
  - "Personalizado" mantém as datas do filtro atual (preenchendo De/Até com elas) e mostra o formulário com
    "Aplicar"; Até tem `min` igual a De. Ajuste depois da verificação independente: antes limpava as datas na hora,
    diferente do painel.
  - O personalizado aparece quando `filters.periodo === "personalizado"`, então "Limpar filtros" o esconde (058-C3, C4).
- **`globals.css`**: classe `titulo-primeiro` na tabela de vendas faz o título abrir o cartão no celular (a Data vem
  antes na ordem das colunas). Só nessa tabela: as outras seguem a ordem das colunas, como hoje.
- **`sales-list.tsx`**:
  - Primeira coluna `SortableTh` "Data" (`sold_on`), com `data-label="Data"`.
  - "Venda" vira `th` simples, e o título da linha fica só com a referência ou "Sem referência".
  - `DateRange` sai e entra `SalesPeriod`.
  - Em `saleColumns`, o rótulo "Data da venda" continua.
- **`sales-page.tsx`**: filtros iniciais ganham `periodo: ""`, mais as opções `uiOnly` e `uncounted`.

## Ameaças

Nenhuma. A tela só monta datas e manda os mesmos parâmetros que a API já valida.
