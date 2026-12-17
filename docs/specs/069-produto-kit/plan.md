# 069 — Plano

- `catalog`: `KitPart(kit, part, quantity)`; `Product.is_kit`. Validação: kit sem peças, peça kit ou inativa, kit com estoque ou
  entrada.
- `inventory`/`sales`: a baixa e a devolução passam a trabalhar com "o que sai do estoque" de um item. Para kit, uma linha por peça,
  guardada em `SaleItemPart(item, product, quantity, cost_total)`; a devolução lê essas linhas, nunca a lista atual do kit.
- Disponível do kit: mínimo de `estoque da peça // quantidade`, calculado numa consulta para a lista.
- Frontend: opção "É um kit" no produto, lista de peças com o seletor que já existe; na venda e nos relatórios o kit é um produto.
- Migração só cria tabelas; nada existente muda.

## Ameaças

- Baixa parcial se uma peça falhar: tudo na mesma transação, com as peças travadas na mesma ordem para não haver impasse.
- Devolver peças erradas depois de mudar o kit: por isso as peças saídas ficam gravadas na venda (069-C2).
