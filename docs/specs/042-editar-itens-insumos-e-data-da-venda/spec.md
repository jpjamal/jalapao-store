# 042 — Editar itens, insumos e data da venda

Pedido do dono (29/11/2026): a edição de venda não deixa corrigir os insumos usados "e outros". Escopo escolhido
pelo dono: **insumos usados, quantidade dos itens, adicionar/remover produtos e a data da venda**. Falta de saldo:
**igual à criação da venda**.

A spec 030 deixou isso de fora de propósito ("Trocar itens/quantidades/insumos, alterar datas"). Esta spec amplia a
edição; o resto da 030 (caixa, histórico, versão, repetição, exclusão) continua valendo.

## Suposições

- **S1** Só venda **confirmada** se edita; cancelada ou excluída, não (como hoje).
- **S2** Corrigir é **devolver o que saiu a mais e tirar o que faltou**, só pela diferença. O que não mudou fica
  como estava, com o custo congelado de antes.
- **S3** A venda **não tem data própria** hoje: a data mostrada é a do registro. Passa a ter **data da venda**,
  que começa igual ao dia do registro (vendas antigas também) e pode ser corrigida.
- **S4** Venda importada do Mercado Livre pode ser corrigida aqui; a correção é só local, nada vai ao marketplace
  (como a correção de canal da spec 030).
- **S5** Mudar a data não mexe no caixa: o recebimento e os acertos continuam na data em que aconteceram.

## Comportamento

### Produtos e quantidades
1. Na edição, cada item tem **quantidade** editável, dá para **remover** o item e **adicionar** produto novo (com
   quantidade e preço). A venda precisa continuar com pelo menos um item, e o mesmo produto não pode aparecer duas
   vezes.
2. **Diminuir ou remover**: as unidades a menos **voltam ao estoque do produto** com o custo que saíram (a parte
   proporcional do custo congelado do item).
3. **Aumentar ou adicionar**: as unidades a mais **saem do estoque** pelo custo médio atual, como numa venda nova,
   e somam ao custo do item. Produto novo precisa estar ativo; item que já estava na venda pode ficar mesmo que o
   produto tenha sido desativado depois.
4. **Sem estoque do produto**: a edição inteira é recusada, sem efeito nenhum (como a venda nova).

### Insumos usados
5. A edição mostra os insumos da venda (com o que foi pedido e o que de fato saiu) e permite **mudar a quantidade,
   tirar ou adicionar** insumos. *Voltar para a embalagem padrão* refaz a lista pelos itens corrigidos.
6. **Diminuir ou tirar**: as unidades a menos **voltam ao saldo**. Primeiro voltam as que saíram **com custo**
   (o lucro sobe pelo custo delas); depois as que saíram sem custo, que voltam **sem custo**.
7. **Aumentar ou adicionar**: as unidades a mais saem como numa venda nova: a parte sem custo do saldo primeiro, o
   resto pelo custo unitário atual. **Falta de saldo não impede**: baixa até onde tem e avisa o que faltou.
8. A comparação é pelo que **de fato saiu**: se antes faltou saldo (pediu 3, saíram 2) e agora pede 3 de novo, a
   edição tenta tirar a unidade que faltou.
9. Filamento continua fora dos insumos da venda (spec 041).

### Data da venda
10. A venda ganha **data da venda**. Na criação, é o dia de hoje (a tela pode mostrar o campo já preenchido). Na
    edição, pode ser corrigida para qualquer dia **até hoje** (data futura é recusada).
11. A lista de vendas mostra, filtra por período e ordena pela **data da venda**.

### Valores, caixa e histórico
12. Depois de qualquer correção, bruto, líquido, custo dos produtos, custo dos insumos e lucro são **recalculados**
    pela mesma regra da criação: `lucro = líquido − custo dos produtos − custo dos insumos`.
13. Venda **a receber**: só muda o valor a receber. Venda **recebida**: a diferença do líquido vai ao caixa, como
    na spec 030 (entrada ou saída, na data da correção).
14. O **histórico interno** da edição guarda, antes e depois: itens (quantidade, preço, custo), insumos (pedido,
    baixado, custo) e a data da venda.
15. **Cancelar ou excluir** depois de corrigir devolve exatamente o que está na venda corrigida (produtos e
    insumos), e estorna o líquido corrigido.
16. Versão desatualizada é recusada e repetir a mesma correção não repete estoque nem caixa (como na spec 030).

### Permissões
17. Corrigir itens exige, além de alterar venda, **movimentar o estoque**; corrigir insumos exige **movimentar o
    estoque de insumos**; acerto de venda recebida continua exigindo **lançar caixa**. Sem a permissão, a edição é
    recusada sem efeito.

## Fora do escopo

- Corrigir a venda no marketplace (Mercado Livre, Shopee).
- Editar venda cancelada ou excluída; desfazer exclusão.
- Mudar a data do recebimento ou dos acertos de caixa.
- Recalcular o custo dos itens que não mudaram pelo custo médio de hoje.

## Aceitação

- **042-C1** Diminuir/remover item devolve as unidades ao estoque com o custo proporcional; aumentar/adicionar tira
  pelo custo médio atual; o lucro e os totais são recalculados.
- **042-C2** Sem estoque do produto, a edição é recusada e nada muda (estoque, insumos, caixa, histórico).
- **042-C3** Venda sem item, produto repetido e produto novo inativo são recusados.
- **042-C4** Insumo a menos volta ao saldo (com custo primeiro, depois sem custo); insumo a mais sai pela regra da
  criação; falta de saldo não impede e é avisada; o custo dos insumos e o lucro mudam de acordo.
- **042-C5** Data da venda: migração preenche as vendas existentes com o dia do registro; correção aceita até hoje
  e recusa futuro; lista filtra e ordena por ela.
- **042-C6** Venda recebida com líquido diferente lança só a diferença no caixa; venda a receber não lança.
- **042-C7** O histórico guarda antes/depois de itens, insumos e data.
- **042-C8** Cancelar depois de corrigir devolve exatamente o que está na venda corrigida e estorna o líquido
  corrigido.
- **042-C9** Versão desatualizada recusada; repetir a mesma correção não duplica nada.
- **042-C10** Sem a permissão de estoque (itens) ou de insumos (insumos), a edição é recusada sem efeito.
- **042-C11** Tela: a edição mostra itens, insumos e data editáveis, o custo estimado dos insumos, o aviso de acerto
  no caixa para venda recebida e o que faltou de insumo depois de salvar.
