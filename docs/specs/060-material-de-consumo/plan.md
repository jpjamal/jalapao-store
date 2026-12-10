# Plano

## Backend

- **Migração de dados `supplies/0010_material_de_consumo`** (`RunPython`, desfazer é `noop`):
  - cria "Material de consumo" com `counts_as_expense=True`; se já existir (nome sem diferenciar maiúsculas),
    reaproveita e garante ativa e contando como despesa;
  - cria os quatro insumos com unidade e a observação de não usar em venda, embalagem ou peça; insumo de mesmo
    nome na categoria é reaproveitado, sem mudar a unidade; garante o `SupplyStock` zerado;
  - desativa "Colas e fitas" só se ela não tiver nenhum insumo.
  - Os nomes ficam escritos na migração, como nas migrações 0001 e 0004.
- Não muda modelo, API nem tela: a categoria e os insumos aparecem nas telas que já existem.

## Testes

- `test_material_de_consumo.py`: 060-C1 a C4. A C2 registra e paga uma compra de Fita durex e confere que
  `supply_expense()` sobe o total.
- Testes antigos que contavam todos os insumos passam a tirar os semeados no `setUp`
  (`supplies/tests/semeados.py`); o teste da migração da spec 026 inclui a categoria nova na lista esperada.

## Ameaças

- Nenhuma: nenhum dado novo é exposto, nenhum valor sai do caixa. A migração não apaga nada.
