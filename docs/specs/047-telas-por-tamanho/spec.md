# 047 — Telas no celular e no tablet: filtros recolhidos, tabelas que cabem e Estoque mais curto

Origem: auditoria de 29/11/2026 (achados 12, 13 e 14). Medição feita em 375, 768, 1024 e 1366 px.

## Antes

- **Celular (375 px):** em Vendas, a busca e os filtros (canal, situação, recebimento, de, até, ordenar) ocupam
  uma tela inteira antes da primeira venda. O mesmo acontece, em menor grau, em Produtos, Caixa, Estoque e
  Anúncios. Quem abre a lista para achar a venda de hoje precisa rolar antes de ver qualquer venda.
- **Tablet (768 a 1023 px):** a tabela de Produtos tem 8 colunas e passa da tela: a coluna de ações fica escondida e
  a página ganha rolagem lateral (768 px) ou a tabela rola dentro do cartão (1024 px). As tabelas viram cartões
  só abaixo de 768 px.
- **Estoque no celular:** com 6 produtos a página tem cerca de 7.500 px: o formulário "Ajustar inventário", a
  posição atual e o histórico de movimentações ficam todos empilhados e abertos.

## Agora

1. **Filtros recolhidos no celular.** Abaixo de 768 px, a barra da listagem mostra só a **busca** e um botão
   **Filtros**, com o número de filtros ativos ("Filtros (2)"). O botão abre os filtros e a ordenação no mesmo
   lugar (expande abaixo, sem janela). "Limpar filtros" continua lá dentro. No computador nada muda.
2. **Tabelas que cabem.** Cada listagem tem colunas **essenciais** e **secundárias**. Entre 768 e 1279 px, as
   secundárias somem da tabela (continuam na janela de visualização da linha, spec 034). Para Produtos:
   essenciais = Produto, Preço, Estoque, Status e ações; secundárias = Categoria, Custo de referência, Custo médio.
   Vendas, Caixa, Compras e Insumos passam pela mesma revisão e o resultado fica anotado no `validation.md`. Meta:
   nenhuma tabela rola para o lado em 768, 1024 e 1366 px.
3. **Estoque mais curto.** "Ajustar inventário" vira um botão que abre o formulário (como "Nova venda"); o
   histórico de movimentações passa a ser paginado pelo servidor (20 por página, com a paginação que as outras
   listas já usam) em vez de vir inteiro.
4. **Mesma regra em todas as telas novas:** listas com mais de 3 filtros usam o "Filtros" recolhível; formulários
   longos abrem por botão.

## Suposições

- O dono usa mais o celular para consultar e o computador para cadastrar; o tablet é uso ocasional.
- Esconder coluna secundária no tablet é aceitável porque a janela de visualização da linha (spec 034) mostra tudo.

## Fora do escopo

- Mudar o menu (já está bom no celular e no tablet).
- Telas de Ferramentas (já estão boas no celular).

## Aceitação

- **047-C1** Em 375 px, a primeira linha de Vendas, Produtos, Caixa, Estoque e Anúncios aparece sem rolar (com
  cabeçalho e busca visíveis); "Filtros (n)" mostra quantos estão ativos.
- **047-C2** Em 768, 1024 e 1366 px nenhuma página nem tabela rola para o lado, e a coluna de ações está sempre
  visível (medido com o script da auditoria).
- **047-C3** Estoque abre com o formulário fechado e o histórico em páginas de 20.
- **047-C4** Teclado: o botão Filtros tem `aria-expanded` e `aria-controls`; o foco vai para o primeiro filtro ao
  abrir.
