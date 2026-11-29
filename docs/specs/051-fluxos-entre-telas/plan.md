# Plano

**Backend**
- `inventory/api/serializers.py` (entrada do ajuste): recusar `delta > 0` com `reason` em
  `{"Compra / reposição", "Produção 3D"}`. Mensagem: "Compra e produção se registram em Compras e produção, para
  entrar no caixa e baixar os insumos." Constante `ADJUST_REASONS_BLOCKED` em `inventory/domain/`.
- `sales/api/filters.py`: filtro `product` (vendas que têm item do produto) para o atalho "Ver vendas".

**Frontend**
- `features/inventory/stock-page.tsx`: tirar os dois motivos da lista; linha com link para `/entradas`.
- `shared/layout/shell.tsx`: tirar "Categorias" do grupo Loja; botão "Nova venda" (link para `/vendas?nova=1`)
  acima da navegação no `aside` e na barra do celular.
- `features/catalog/products-page.tsx`: botão "Gerenciar categorias" abrindo o mesmo painel de
  `categories-page.tsx` (extrair o conteúdo para `features/catalog/components/categories-panel.tsx`, como
  `cash-categories-panel.tsx` e `supply-categories-panel.tsx`). `app/(store)/categorias/page.tsx` continua.
- `features/sales/sales-page.tsx` (ou `sale-form.tsx` da spec 049): lê `?nova=1` e `?produto=<id>` para abrir o
  formulário com o produto; lê `?produto=` para filtrar a lista. O aviso de sucesso ganha os botões de próxima ação.
- `features/inventory/receipts-page.tsx`: formulário por botão "Nova entrada"; lê `?produto=<id>&origem=producao`.
- Janela do produto (`products-page.tsx`, `DetailDialog`): três links novos.
- `shared/components/page-header.tsx`: `eyebrow` obrigatório; cada tela passa o grupo do menu.

**Ameaças**
- Nenhuma nova; a regra do ajuste fica na API.
