# Plano

**Backend**
- `sales/models.py`: `Sale.sold_on` (data, padrão hoje no fuso da loja, com índice); ordem padrão
  `-sold_on, -created_at, -id`. Migração `sales/0008`: campo, preenchimento com o dia local de `created_at` e a
  nova ordem.
- `sales/services.py`:
  - `_edit_items`: linha com `id` (preço e, opcional, quantidade nova) ou com `product_id` (produto novo);
    `remove_items` tira itens. Devoluções antes das saídas. Unidade a menos volta com o custo proporcional do
    item (`cost_total × unidades ÷ quantidade`, exato quando volta tudo); unidade a mais sai por `outgoing_cost`
    (custo médio atual). Sem estoque, `adjust_stock` recusa e a transação inteira volta.
  - `edit_sale`: chama `_edit_items`, `change_supplies_for_sale` (só se `supplies` veio) e grava `sold_on`
    (recusa futuro); recalcula `cost_total`, `supplies_cost` e o lucro; o acerto de caixa da spec 030 segue
    igual.
  - `create_sale`: aceita `sold_on` (padrão hoje; recusa futuro).
  - `_snapshot`: inclui `sold_on` e os insumos (pedido, baixado, sem custo, custo).
- `supplies/services.py`: `change_supplies_for_sale` compara a lista nova com o que **saiu** (`taken`); a menos
  devolve primeiro as unidades com custo (pela média do custo da linha) e depois as sem custo (que voltam sem
  custo); a mais sai pela regra da criação (sem custo primeiro, depois o custo unitário atual; baixa até onde
  tem). Insumo fora da lista sai da venda. Filamento novo é recusado.
- API: `ItemEditInput` (no lugar de `ItemPriceInput`; o corpo antigo continua aceito), `remove_items`,
  `supplies`, `sold_on` em `SaleEditInput`; `sold_on` em `SaleInput`. A view exige `inventory.add_movement`
  quando mexe em itens/quantidades e `supplies.add_supplymovement` quando manda insumos. Filtro de período e
  ordenação pela data da venda. `docs/openapi.yml` regerado.

**Frontend**
- `features/sales/supply-kit.ts` (novo): `kitFor`, `supplyCost` e `diaBr`, usados pela venda nova e pela edição.
- `components/edit-sale-dialog.tsx`: data, produtos (quantidade, remover, adicionar com busca), insumos (mudar,
  tirar, adicionar, voltar para a embalagem padrão) com custo estimado. Só manda o que mudou: quantidade só se
  mudou; `supplies` só se a pessoa mexeu nos insumos (assim abrir e salvar não tenta de novo um insumo que faltou).
- `sales-page.tsx`: campo "Data da venda" no cadastro; lista e janela pela data da venda ("Registrada em" na
  janela); aviso do que faltou de insumo depois da correção.

**Ameaças**
- Estoque e caixa inconsistentes numa correção parcial: tudo numa transação; produto sem estoque recusa antes de
  gravar; teste de que nada muda (042-C2).
- Correção concorrente ou repetida: versão (`expected_updated_at`) e chave da requisição da spec 030 (042-C9).
- Quem só pode alterar venda mexendo em estoque: permissões de estoque e de insumos na view (042-C10).
