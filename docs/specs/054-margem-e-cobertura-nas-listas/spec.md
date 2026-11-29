# 054 — Margem nos produtos e cobertura no estoque

Origem: auditoria de 29/11/2026, segunda passada (dados nas tabelas). Nem todo dado precisa de gráfico: aqui uma
coluna certa na tabela responde a pergunta melhor.

## Antes

- **Produtos** mostra custo de referência e preço lado a lado, mas não a **margem**. Para achar o produto que dá
  pouco (ou nenhum) lucro, o dono faz conta linha a linha. Produto com preço abaixo do custo passa despercebido.
- **Estoque** mostra unidades e valor, mas não diz **por quanto tempo o estoque dura**. "11 unidades" pode ser muito
  (vende 1 por mês) ou pouco (vende 1 por dia). Também não mostra o que está **parado**.

## Agora

1. **Coluna "Margem" em Produtos:** `(preço − custo de referência) ÷ preço`, em %, com uma casa ("48,6%"), ordenável.
   Rótulo da coluna: "Margem (antes de taxas)", porque comissão e frete do marketplace ainda não saíram. Margem
   negativa ganha o selo "Abaixo do custo" (texto e ícone). Sem preço: "—".
2. **Coluna "Dura" em Estoque:** quantos dias o saldo atual dura no ritmo de venda dos últimos 60 dias
   (`saldo ÷ (unidades vendidas em 60 dias ÷ 60)`), arredondado para baixo ("≈ 23 dias"), ordenável.
   - Menos de 15 dias: selo "Repor".
   - Sem venda em 60 dias e com saldo: selo "Parado".
   - Sem saldo: "Sem estoque" (como hoje).
   A conta vale só para vendas confirmadas e não excluídas, pela data da venda.
3. A janela de visualização de cada linha mostra a conta por extenso ("Vendeu 14 em 60 dias, 0,23 por dia; 11 em
   estoque duram cerca de 47 dias").

## Suposições

- 60 dias é janela boa para a loja (pega sazonalidade curta sem depender de um mês só); 15 dias para "Repor" cobre
  o tempo de imprimir ou comprar. Os dois números ficam em constantes.
- A margem usa o custo de referência (o que o dono vê e edita no produto), não o custo médio do estoque, para
  responder "o preço que eu pus está bom?".

## Fora do escopo

- Estoque mínimo por produto, aviso automático.
- Margem depois das taxas de cada marketplace (precisaria escolher o canal; a calculadora já faz isso).

## Aceitação

- **054-C1** A API de produtos devolve e ordena por `margin` (teste com preço maior, menor e zero).
- **054-C2** A API de produtos devolve `sold_60d` e `days_left` (teste com produto que vende, parado e sem saldo;
  vendas canceladas e excluídas não contam); a tela de Estoque ordena por "Dura".
- **054-C3** As telas mostram as colunas, os selos com texto e a conta por extenso na janela; no celular a
  informação aparece no cartão.
