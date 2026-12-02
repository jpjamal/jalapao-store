# 055 — Aviso de produção 3D no Ajustar inventário

Origem: relato do dono em 02/12/2026. Em 30/11 ele deu entrada de 2 "Luminaria Onepiece GOMU Media" pelo
**Ajustar inventário** (Estoque), com o motivo "producao". O ajuste só mexe no saldo do produto, então os 2 LEDs
usados nas peças não saíram dos insumos; ele corrigiu o LED à mão (−2) em 02/12. A produção do mesmo dia, feita em
**Compras e produção**, baixou os LEDs certo.

## Antes

- O formulário do Ajustar inventário já tem uma linha cinza ("Comprou ou produziu? Registre em Compras e
  produção…"), igual para qualquer produto e quantidade. Ela passou despercebida.
- Nada muda quando o produto é uma peça 3D e a quantidade é de entrada, o caso em que o ajuste deixa os insumos
  errados.

## Agora

1. No Ajustar inventário, quando o produto escolhido tem **parâmetros 3D** e a quantidade é **positiva**, aparece
   um aviso em destaque (selo de atenção, texto e ícone), logo abaixo da quantidade:
   - diz que o ajuste **não baixa insumos**;
   - lista o que a produção dessa quantidade baixaria (filamento em gramas e componentes, mesma regra da tela de
     produção), ou diz que a peça não tem filamento nem componente cadastrado;
   - traz o botão **"Registrar como produção"**, que abre Compras e produção com o formulário de produção já
     preenchido (produto e quantidade).
2. O ajuste continua possível (contagem que achou peça a mais, por exemplo): o aviso não bloqueia.
3. O link de Compras e produção (spec 051) passa a aceitar a quantidade (`quantidade=`).

## Suposições

- "Peça 3D" = produto com parâmetros 3D (`printing` não nulo), o mesmo critério que faz a produção baixar insumos.
- O dono escolheu avisar, não bloquear (02/12/2026).

## Fora do escopo

- Baixar insumos pelo Ajustar inventário (ajuste de contagem não consome insumo).
- Mudar a API: a informação já vem na lista de produtos; a regra de consumo continua só no backend
  (`production_requirements`).

## Aceitação

- **055-C1** Produto com parâmetros 3D e quantidade positiva mostra o aviso com o que a produção baixaria; saída
  (quantidade negativa), quantidade zero ou produto sem parâmetros 3D não mostram.
- **055-C2** "Registrar como produção" abre Compras e produção com "Produção própria / 3D", o produto e a quantidade
  preenchidos.
- **055-C3** A conta do que a produção baixa é a mesma na tela de produção e no aviso (uma função só, com teste).
