# 044 — Data da venda no cadastro e na importação, e data do recebimento

Origem: auditoria de 29/11/2026 (achados 3 e 4). **Complementa a spec 042** (editar itens, insumos e data da
venda), que cria o campo "data da venda", a migração das vendas antigas, a correção da data e o filtro e a ordem
da lista por ela. Esta spec cobre o que a 042 deixa de fora. É a base do painel por período (spec 045).

## Antes (depois da 042)

- A venda nova nasce com a data de hoje; para lançar uma venda de ontem é preciso criar e depois corrigir.
- Venda **importada do Mercado Livre** nasce com o dia da importação, não o dia do pedido. Quem importa 30 dias de
  pedidos de uma vez joga todos para hoje.
- O **recebimento** sempre entra no Caixa com a data de hoje, mesmo quando o dinheiro caiu antes (a 042 deixou
  "mudar a data do recebimento" fora do escopo).

## Agora

1. **Data no cadastro.** O formulário "Registrar venda" tem o campo **Data da venda**, já com hoje, que aceita
   qualquer dia até hoje. A API aceita a data na criação; sem data, hoje; futura, recusada.
2. **Importação do Mercado Livre** grava como data da venda o dia do pedido (`date_created` do pedido, no fuso da
   loja). Sem data no pedido, hoje.
3. **Data do recebimento.** "Marcar como recebida" abre a confirmação com o campo **Recebido em**, já com hoje. A
   entrada no Caixa sai com essa data. Não pode ser futura nem antes da data da venda.
4. Corrigir a data da venda (spec 042) passa a recusar também data **depois do recebimento**.

## Suposições

- A data é só o dia, sem hora (como na 042).
- A data da venda não mexe em estoque nem custo: a baixa e o custo médio continuam no momento do cadastro.
- Vendas importadas antes desta spec ficam com o dia do cadastro (a migração da 042 não sabe o dia do pedido); o
  dono corrige à mão as que importarem.

## Fora do escopo

- Escolher a data em lote ao receber várias vendas.
- Shopee (sem conta conectada).

## Aceitação

- **044-C1** Venda criada sem data fica com hoje; com data passada, grava a data; com data futura, 400.
- **044-C2** Importação do ML grava o dia do pedido (teste com `date_created` de outro dia e de perto da
  meia-noite UTC, para provar o fuso da loja).
- **044-C3** Receber com data grava o Caixa com essa data; recusa futura e antes da data da venda; sem data, hoje.
- **044-C4** Corrigir a data da venda para depois do recebimento é recusado.
- **044-C5** Tela: campo de data no cadastro e "Recebido em" ao receber.
