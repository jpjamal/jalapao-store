# 048 — Prévia do líquido e do lucro antes de confirmar a venda

Origem: auditoria de 29/11/2026 (achados 15 e 16).

## Antes

- O formulário "Registrar venda" mostra só o **valor bruto**. O dono só descobre o líquido e o lucro depois de
  confirmar, quando o estoque já baixou. Para corrigir, precisa editar a venda (que gera histórico) ou cancelar.
- Venda com **preço zero** ou **abaixo do custo** passa sem nenhum aviso (testado: preço R$ 0,00 aceito na API).
  Às vezes é de propósito (brinde, queima), às vezes é erro de digitação.

## Agora

1. **Resumo da venda** no fim do formulário, atualizado enquanto o dono digita:
   - Bruto
   - − Desconto, − Taxas, − Frete
   - **= Líquido**
   - − Custo dos produtos (custo médio atual de cada um × quantidade)
   - − Insumos da venda (estimativa que a tela já calcula)
   - **= Lucro previsto** e a margem (lucro ÷ bruto).
   O resumo diz que é **estimativa**: o custo final é o do momento da confirmação.
2. **Avisos que não bloqueiam**, ao lado do item e repetidos no resumo:
   - "Preço zero: a venda não vai gerar receita." quando o preço unitário for 0;
   - "Abaixo do custo (custo R$ X por unidade)." quando o preço unitário for menor que o custo médio;
   - "Lucro negativo" no resumo quando o lucro previsto for menor que zero.
   O botão continua ativo: o dono decide.
3. **Prévia pela API.** O cálculo do resumo vem do backend (mesma regra da venda), para a tela não ter uma conta
   própria que possa divergir. A tela pede a prévia quando os itens ou valores mudam (com espera de 400 ms).
4. A resposta da criação da venda continua igual; a prévia não grava nada nem baixa estoque.

## Suposições

- O custo da prévia é o custo médio no momento da prévia; pode mudar até a confirmação (outra venda ou entrada no meio).
- Vender abaixo do custo às vezes é de propósito, por isso aviso e não bloqueio.

## Fora do escopo

- Bloquear venda abaixo do custo.
- Prévia na correção de venda (fica para depois, se o dono pedir).

## Aceitação

- **048-C1** `POST /sales/preview` com os mesmos campos da venda devolve bruto, líquido, custo dos itens, custo
  estimado dos insumos, lucro, margem e avisos por item (`preco_zero`, `abaixo_do_custo`), sem gravar nada (nenhuma
  venda, movimento ou lançamento novo).
- **048-C2** A prévia usa a mesma regra de totais e de custo da criação: para os mesmos dados, o líquido e o custo
  dos itens da prévia são iguais aos da venda criada logo depois.
- **048-C3** A prévia devolve os mesmos erros de validação da venda (desconto maior que o bruto, estoque
  insuficiente, produto inativo).
- **048-C4** A tela mostra o resumo e os avisos; confirmar uma venda com aviso funciona.
