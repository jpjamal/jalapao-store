# 062 — Insumo que se usa até acabar: botão "Acabou", aviso de comprar e duração média

Origem: conversa com o dono em 15/12/2026. Fita e cola não se medem por pedaço; ele quer marcar quando o rolo acaba, sem
gambiarra. Aprovou a proposta: botão "Acabou", aviso "Comprar" e duração média.

## Agora

1. A categoria de insumo ganha a opção **"Usar até acabar"**. "Material de consumo" (spec 060) já sai com ela ligada;
   dá para ligar em outras pela tela. Não vale para filamento, que é contado em gramas.
2. Insumo dessas categorias tem o botão **"Acabou"** no lugar de "Dar baixa": uma confirmação e sai 1 do saldo, com o
   motivo "Acabou" no histórico. Não mexe no caixa nem na despesa, que já entrou na compra paga.
3. Com saldo 0, o insumo ativo que já teve movimento mostra o selo **"Comprar"**.
4. A tela mostra a **duração média**: "dura cerca de N dias".

## Como a duração é contada

- Uma unidade por vez: ela começa quando a anterior acaba, ou quando o saldo sai de 0. Se o saldo saiu de 0 por uma
  compra, vale a data da compra, nunca antes do último "Acabou".
- Termina no clique em "Acabou". A média é dos dias de todas as unidades que acabaram.
- Baixa, ajuste ou venda que zera o saldo interrompe a contagem, sem entrar na média.

## Suposições

- O dia que vale é o do clique em "Acabou"; não se escolhe outra data.
- Clique por engano se corrige em "Ajustar estoque" (+1). O dia do engano continua na média.

## Fora do escopo

Previsão de data de compra, notificação fora da tela, duração de baixas antigas.

## Aceitação

- **062-C1** "Material de consumo" fica com a opção ligada depois da migração; as outras, desligada. Categoria de
  filamento não aceita a opção.
- **062-C2** "Acabou" tira exatamente 1, grava o movimento "Acabou" e não cria lançamento de caixa.
- **062-C3** "Acabou" é recusado sem saldo, em categoria sem a opção, sem permissão e quando o saldo mudou desde que a
  tela abriu (clique repetido não tira 2).
- **062-C4** "Comprar" só com saldo 0, insumo ativo, categoria com a opção e algum movimento anterior.
- **062-C5** A duração média segue as regras acima.
- **062-C6** A lista não faz uma consulta por insumo.
