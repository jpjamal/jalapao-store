# 051 — Fluxos entre telas: um caminho só para cada tarefa

Origem: auditoria de 29/11/2026, segunda passada (telas e fluxos).

## Antes

- **Dois caminhos para pôr estoque.** Em Estoque → "Ajustar inventário", os motivos **Compra / reposição** e
  **Produção 3D** aumentam o estoque com custo, mas **não** passam por Compras e produção: a compra não fica "a
  pagar", não sai do Caixa quando é paga, não entra no histórico de entradas e a produção **não baixa os insumos**
  (spec 041). Escolher o caminho errado deixa o lucro e o caixa errados sem aviso.
- **Categorias de produto** é um item do menu, mas as categorias de insumo e de caixa ficam dentro das próprias
  telas ("Gerenciar categorias"). Três padrões diferentes para a mesma coisa, e um item a mais no menu (12 itens).
- **Registrar venda**, a tarefa mais comum, só existe dentro de Vendas. Do celular são: menu → Vendas → Nova venda.
- **Formulários com padrões diferentes:** Vendas e Produtos abrem o formulário por botão; Compras e produção e
  Estoque deixam o formulário sempre aberto no topo.
- Da janela do produto não dá para ir direto a "vender", "registrar produção" ou "ver vendas deste produto".
- O título das telas é inconsistente: algumas têm a linha de cima (eyebrow) com o grupo do menu ("Marketplaces",
  "Ferramentas · simulação"), outras não.

## Agora

1. **Estoque só ajusta.** "Ajustar inventário" fica com os motivos de ajuste de verdade: **Contagem de inventário**,
   **Perda / defeito**, **Uso pessoal** e **Devolução**. No lugar dos outros dois, uma linha: "Comprou ou produziu?
   Registre em **Compras e produção**" (link). Movimentos antigos com esses motivos continuam no histórico como
   estão. A API recusa ajuste de entrada com os motivos "Compra / reposição" e "Produção 3D" (mensagem apontando
   para Compras e produção).
2. **Categorias dentro de Produtos.** O item "Categorias" sai do menu; Produtos ganha o botão "Gerenciar categorias",
   como Insumos e Caixa. A rota `/categorias` continua funcionando (leva à mesma tela) para não quebrar favoritos.
3. **"Nova venda" de qualquer lugar.** Botão fixo **Nova venda** no topo do menu lateral (computador) e na barra do
   topo (celular), que abre Vendas com o formulário aberto (`/vendas?nova=1`).
4. **Formulário por botão em todas as telas de cadastro.** Compras e produção ganha "Nova entrada"; Estoque ganha
   "Ajustar inventário" (spec 047). A lista aparece primeiro.
5. **Atalhos na janela do produto:** "Vender" (abre a venda com o produto preenchido), "Registrar produção" (só peça
   3D) ou "Registrar compra", e "Ver vendas" (lista de vendas filtrada pelo produto).
6. **Depois de registrar a venda**, o aviso de sucesso traz as próximas ações daquela venda: "Marcar como recebida",
   "Etiqueta" (quando tiver ZPL) e "Nova venda".
7. **Título igual em todas as telas:** eyebrow com o grupo do menu (Loja, Marketplaces, Apoio), título e uma frase
   curta. Explicação longa vai para o bloco "Como funciona" (spec 052).

## Suposições

- O dono usa "Ajustar inventário" com "Compra / reposição" por atalho, não porque precisa de uma compra sem
  pagamento. Se precisar lançar uma compra antiga já paga, Compras e produção já permite.
- Mudar o menu não quebra hábito importante: o item sai, mas a tela continua a um clique dentro de Produtos.

## Fora do escopo

- Corrigir movimentos antigos feitos pelo ajuste com motivo de compra.
- Atalhos de teclado.

## Aceitação

- **051-C1** O ajuste não oferece "Compra / reposição" nem "Produção 3D"; a API recusa entrada com esses motivos
  (teste), e o histórico antigo continua aparecendo.
- **051-C2** O menu tem 11 itens; Produtos tem "Gerenciar categorias"; `/categorias` ainda abre.
- **051-C3** "Nova venda" aparece no menu do computador e na barra do celular e abre o formulário de venda.
- **051-C4** Compras e produção e Estoque mostram a lista primeiro e o formulário por botão.
- **051-C5** A janela do produto tem "Vender", "Registrar produção"/"Registrar compra" e "Ver vendas", que abrem
  as telas já preenchidas ou filtradas.
- **051-C6** Depois de criar a venda, o aviso oferece receber, etiqueta (se houver) e nova venda.
- **051-C7** Todas as telas do menu usam o mesmo cabeçalho (eyebrow com o grupo).
