# Caixa e resultado do negócio

O Caixa mostra o dinheiro que **entrou e saiu de verdade**. Fica em **/jalapao-store/caixa**, atrás do
login. Especificação em [026](specs/026-categorias-do-caixa/spec.md).

No topo ficam o **saldo de hoje** (todas as entradas menos todas as saídas, o mesmo número da Visão geral) e o que
entrou e saiu no mês ([spec 066](specs/066-saldo-no-caixa/spec.md)). Busca e filtros não mudam esses números.

## O que entra no Caixa

- **Automático:** venda recebida (e o estorno, se cancelada), compra de produto paga (e estorno), compra de
  insumo paga (e estorno). Você não lança nada à mão para isso.
  O pedido da Shopee é recebido quando ela paga, com a data e o valor do balanço
  ([importação](importacao-shopee.md#recebido-é-o-que-a-shopee-pagou)).
- **Manual:** conta de luz, imposto, empréstimo, aporte e retirada do dono, qualquer outra entrada ou saída.

Lançamento não se apaga nem se edita. Para corrigir valor, data ou descrição, faça um lançamento inverso
com o motivo. **Só a categoria** de um lançamento manual pode ser trocada depois.

## Categorias

Todo lançamento tem categoria. Nos manuais **você escolhe**; nos automáticos o sistema escolhe pela origem,
e elas aparecem como "do sistema" (Venda recebida, Estorno de venda, Compra de produtos, Estorno de compra de
produtos, Compra de insumos, Estorno de compra de insumos). O botão **Gerenciar categorias** cria e edita as
suas. Categoria não se apaga: desative.

Cada categoria tem **direção** (entrada, saída ou ambas), que não muda depois do primeiro lançamento, e a marca
**conta no resultado**. As iniciais:

| Categoria | Direção | Conta no resultado |
|---|---|---|
| Energia | saída | **não** (a energia estimada já está no custo da peça) |
| Internet e telefone, Impostos e taxas, Frete e envio, Divulgação, Equipamentos e manutenção, Outras despesas | saída | sim |
| Outras receitas | entrada | sim |
| Empréstimo recebido | entrada | não |
| Pagamento de empréstimo | saída | não |
| Aporte do dono | entrada | não |
| Retirada do dono | saída | não |

**Aporte do dono** é dinheiro seu que você coloca na loja; **Retirada do dono** é dinheiro que você tira para
uso pessoal. Os dois movimentam o saldo do Caixa, mas não são receita nem despesa do negócio. O empréstimo
funciona do mesmo jeito.

## A classificar

Os lançamentos manuais que já existiam antes das categorias foram para **A classificar**, e o sistema não
adivinha a categoria. Eles **ficam fora do Resultado do negócio** até você escolher a categoria de cada um, na
lista de movimentações (cada lançamento manual tem um seletor de categoria). A tela do Caixa e a tela inicial
avisam quantos faltam.

## Resultado do negócio

Cartão da tela inicial:

```
resultado = lucro real
          + entradas manuais cujas categorias contam
          − saídas manuais cujas categorias contam
          − compras de insumo pagas (menos estornos) marcadas como despesa quando foram cadastradas
          − gasto com Ads dos relatórios importados (só depois de escolher a categoria das recargas)
          + crédito grátis de Ads da Shopee, pelo extrato de Ads (spec 073; nunca mais que o gasto)
```

- **Lucro real** é o das vendas já recebidas ([lucro real](specs/025-lucro-real/spec.md)).
- **Regra única: o que já está no custo da peça 3D não vira despesa.** O custo da peça inclui o filamento (linhas
  de filamento) e uma energia estimada, por isso a categoria **Energia** e os insumos **Filamentos**,
  **Acabamento** e **Colas e fitas** começam sem contar. Etiquetas e papelaria, Ferramentas e Outros contam, porque
  não estão em custo nenhum. **Embalagens** deixou de contar na compra com a [spec 040](specs/040-custo-das-embalagens-na-venda/spec.md):
  o custo da embalagem entra no lucro de cada venda, só pelo que foi usado (compras antigas continuam como foram
  classificadas). **Componentes** (LED, parafuso; [spec 041](specs/041-componentes-e-producao-3d/spec.md)) nasce sem
  contar: o custo entra no custo da peça 3D.
- **Recarga de Ads não é despesa depois que o gasto é importado** ([spec 063](specs/063-importacao-shopee/spec.md)): ela vira
  crédito na Shopee, e a despesa é o gasto dos relatórios. Ao escolher a categoria das recargas em Importações, ela deixa de
  contar no resultado e não pode ser religada enquanto estiver em uso. A recarga que a Shopee tirou do pedido já saiu do lucro da
  venda, por isso é descontada do gasto. O saldo do Caixa não muda. Ver [importação da Shopee](importacao-shopee.md).
- **Compra de produto não é despesa**: é estoque, e o custo do produto já está no lucro de cada venda.
- Empréstimo, aporte e retirada não entram, mas estão no saldo do Caixa.
- Tudo desde o começo, como os outros números da tela inicial; não há filtro por período.

Mudar **conta no resultado** de uma categoria manual do Caixa vale na hora, também para os lançamentos
manuais antigos daquela categoria. Nas compras de insumo, a regra fica congelada em cada compra: mudar
**conta como despesa** ou trocar o insumo de categoria afeta apenas compras futuras. Pagamento e estorno
usam a mesma classificação gravada na compra. Nada disso muda o saldo do Caixa, o estoque nem o lucro de
cada venda.

## Onde isso vive

| O quê | Onde |
|---|---|
| Telas | `frontend/src/features/finance/` (`cash-page.tsx` e `components/`) e o cartão em `features/dashboard/` |
| Modelos | `backend/apps/finance/models.py` (`CashCategory`, `CashEntry.category`) |
| Origem e categorias do sistema | `backend/apps/finance/domain/categories.py` |
| Resultado | `backend/apps/finance/services.py` e `DashboardView` |
| API | `/api/v1/cash/`, `cash/summary/`, `cash/balance/`, `cash-categories/` (rede interna; o navegador usa o BFF `/jalapao-store/api/`) |
| Testes | `backend/apps/finance/tests/` |
