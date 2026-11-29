# 043 — Caixa sem data futura e teto para valores em dinheiro

Origem: auditoria de 29/11/2026 ([auditoria](../../auditoria-2026-11.md), achados 1 e 2).

## Antes

- O **lançamento manual do Caixa** aceita data futura (testado: 01/01/2031 passa). Compra, produção e pagamento
  já recusam data futura; o Caixa é a única porta aberta. Um lançamento no futuro entra no saldo e no Resultado do
  negócio hoje.
- Nenhum valor em dinheiro tem teto de negócio, só o limite técnico do banco (14 dígitos). Testado: um lançamento
  de **R$ 999.999.999.999,99** foi aceito. Um zero a mais digitado por engano vai direto para o saldo e o painel,
  e o cartão do painel estoura com o número.

## Agora

1. **Caixa:** a data do lançamento manual não pode ser depois de hoje (data local da loja). Mensagem:
   "O lançamento não pode ter data futura."
2. **Teto de valor:** todo valor em dinheiro digitado pelo dono tem teto de **R$ 1.000.000,00**. Vale para:
   lançamento do Caixa; preço e custo do produto; custo unitário de compra/produção; preço, custo e compra de
   insumo; preço unitário, desconto, taxa e frete da venda (criar e corrigir). Mensagem:
   "Valor acima do limite de R$ 1.000.000,00. Confira se não sobrou um zero."
3. O teto é uma constante só, num lugar só do backend; as telas usam o mesmo número no `max` dos campos para
   avisar antes de enviar.
4. Nada muda nos dados já gravados: o teto vale para o que entrar daqui em diante.

## Suposições

- R$ 1.000.000,00 cobre qualquer valor real da loja hoje; teto **confirmado pelo dono em 29/11/2026**. Se um dia
  precisar mudar, muda só a constante.
- A data do Caixa pode ser antiga (lançar algo esquecido de meses atrás é normal); só o futuro é recusado.

## Fora do escopo

- Corrigir o lançamento de teste gigante do banco local (só existe na cópia local; o Caixa não apaga lançamento).
- Data mínima para lançamentos.

## Aceitação

- **043-C1** `POST /cash` com `occurred_on` de amanhã devolve 400 com a mensagem; com hoje e com data passada, 201.
- **043-C2** Cada campo de dinheiro listado no item 2 recusa R$ 1.000.000,01 com 400 e aceita R$ 1.000.000,00.
- **043-C3** A correção de venda (`PATCH /sales/{id}`) respeita o mesmo teto.
- **043-C4** As telas mostram o erro no próprio campo antes de enviar (atributo `max`), sem depender só da API.
