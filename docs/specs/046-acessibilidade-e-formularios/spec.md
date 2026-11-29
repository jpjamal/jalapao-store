# 046 — Acessibilidade: contraste dos campos, erro no campo e confirmações iguais

Origem: auditoria de 29/11/2026 (achados 2, 8, 9, 10 e 11).

## Antes

- A **borda dos campos** (`--input`) tem contraste de **1,75:1** sobre o fundo no tema claro e também reprova no
  escuro (`#574026` sobre `#17100a`). O mínimo da WCAG 2.2 para borda de campo é 3:1: hoje, para quem enxerga pouco
  ou usa o celular no sol, o campo some.
- Quando a API recusa um formulário, o erro aparece num bloco no topo da tela, juntando todos os campos num texto
  só. O campo errado não fica marcado nem recebe o foco. No celular, com o formulário rolado, o dono aperta
  "Confirmar" e parece que nada aconteceu. Nenhuma tela usa `aria-invalid`.
- Validação do próprio navegador (balão "Preencha este campo") em umas telas, bloco do topo em outras.
- Três confirmações usam o `window.confirm` do navegador (cancelar venda, cancelar compra, histórico de insumo); as
  outras usam janela própria, com o visual da loja.
- Caixas de seleção de 20×20 px no Orçamento (mínimo 24×24).
- Valor muito longo estoura o cartão (visto no painel com um valor de 13 dígitos).

## Agora

1. **Contraste.** `--input` ajustado nos dois temas para no mínimo 3:1 contra `--background` e `--card`, mantendo a
   paleta da marca (mesmo tom, mais escuro no claro e mais claro no escuro). Conferido com o verificador.
2. **Erro no campo.** Erro da API com nome de campo aparece **embaixo do próprio campo**, em texto vermelho com
   ícone, o campo ganha `aria-invalid` e `aria-describedby`, e o foco vai para o primeiro campo com erro (rolando
   até ele). Erro sem campo (geral) continua no bloco do topo, e a tela rola até o bloco.
3. **Um jeito só de validar.** Os formulários deixam de depender do balão do navegador (`noValidate`) e mostram o
   erro do mesmo jeito do item 2, ao sair do campo e ao enviar. A regra continua no backend; a tela só antecipa.
4. **Confirmação igual.** O `ConfirmDialog` que o app já tem substitui os três `window.confirm`. Botão de ação com verbo ("Cancelar venda") e cor de perigo quando apagar ou
   estornar; "Voltar" como saída.
5. **Alvos.** Caixas de seleção e botões de ícone com área de toque de pelo menos 24×24 px no computador e 44×44 px
   no celular (a área pode ser maior que o desenho, pelo rótulo).
6. **Valor longo.** Cartões e células de dinheiro quebram ou diminuem a fonte em vez de cortar.

## Suposições

- O tema continua seguindo o sistema (claro/escuro); só a cor da borda dos campos muda.
- As cores sugeridas foram medidas na auditoria; o implementador pode escolher outra no mesmo tom, desde que passe no verificador.

## Fora do escopo

- Tema escolhido à mão (claro/escuro pelo menu): hoje segue o sistema e continua assim.
- Revisão com leitor de tela em todas as telas (fica como conferência na validação das telas mexidas).

## Aceitação

- **046-C1** `checar_tokens.py --par` aprova `--input` sobre `--background` e `--card` com 3:1 nos dois temas.
- **046-C2** Erro de campo da API aparece no campo, com `aria-invalid="true"` e foco no primeiro erro, em Vendas,
  Produtos, Compras e produção, Insumos e Caixa.
- **046-C3** Nenhum `window.confirm` no código (`grep` vazio); as três confirmações usam o `ConfirmDialog`, que fecha
  com Esc.
- **046-C4** Nenhum controle visível em `main` menor que 24×24 px (script de medição da auditoria).
- **046-C5** Um valor de 13 dígitos não estoura cartão nem célula em 375 px e 1366 px.
