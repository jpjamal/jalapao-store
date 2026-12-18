# Specs

Uma pasta por mudança: `spec.md` (o quê e por quê) → `plan.md` (como) → `tasks.md` (o que
foi feito e o que falta) → `validation.md` (evidência). Regras em
[constituição](../constitution.md); a organização do código atual em
[arquitetura](../architecture.md). Specs antigas citam os caminhos de código da época.

| Spec | Assunto | Pendente |
|---|---|---|
| [001](001-platform/spec.md) | Gestão Jalapão Store — regras gerais, contrato do backend e critérios da interface | — |
| [002](002-stock-cost/spec.md) | Compras, produção e custo médio do estoque | — |
| [003](003-ferramentas-no-app/spec.md) | Ferramentas no app e aviso de certificado | — |
| [004](004-busca-de-produto/spec.md) | Busca de produto por digitação | — |
| [005](005-integracao-marketplaces/spec.md) | Integração com marketplaces (Shopee primeiro) | primeira conexão real da Shopee |
| [006](006-mercado-livre/spec.md) | Mercado Livre: conexão | — |
| [007](007-tokens-e-entrega-estoque/spec.md) | Tokens protegidos e entrega de estoque por anúncio | — |
| [008](008-dominio-jpsys/spec.md) | Domínio jpsys.duckdns.org | retorno nos painéis do Mercado Livre e da Shopee |
| [009](009-rascunhos-anuncios/spec.md) | Fotos do produto e rascunhos de anúncio | atributos e publicação da Shopee |
| [010](010-sku-automatico/spec.md) | SKU automático | — |
| [011](011-validacao-anuncio-ml/spec.md) | Validar o rascunho no Mercado Livre | — |
| [012](012-publicacao-ml/spec.md) | Publicar e editar anúncio no Mercado Livre | — |
| [013](013-pesquisa-precos-ml/spec.md) | Pesquisa de mercado no Mercado Livre | — |
| [014](014-app-instalavel/spec.md) | App instalável (PWA) com o ícone da marca | instalar no Android e conferir |
| [015](015-vendas-marketplace/spec.md) | Canais da venda e importação de vendas do Mercado Livre | primeira venda real; Shopee |
| [016](016-padronizar-sku/spec.md) | Padronizar o SKU dos produtos antigos | — |
| [017](017-reestruturacao-ddd/spec.md) | Reestruturação do código por contexto (DDD) | conferir as telas com login |
| [018](018-https-no-traefik/spec.md) | HTTPS no Traefik (antes numerada 007) | certificados órfãos |
| [019](019-traefik-unico/spec.md) | Traefik como único proxy (sem Nginx; Certbot central) | apagar os volumes antigos de certificados (renovação real já feita em 01/10) |
| [020](020-servidor-de-arquivos/spec.md) | Servidor de arquivos (SILO): fotos e manuais em buckets | — |
| [021](021-codigo-de-barras/spec.md) | Código de barras (GTIN/EAN) opcional no produto | conferir com leitor de verdade; enviar GTIN aos marketplaces |
| [022](022-categorias-e-dados-do-produto/spec.md) | Categorias no lugar do tipo; marca, modelo e peso do produto | conferir as telas com login |
| [023](023-cancelar-compra/spec.md) | Cancelar compra ou produção lançada errada, sem apagar o histórico | conferir as telas com login |
| [024](024-insumos/spec.md) | Insumos (filamentos, embalagens, etiquetas, ferramentas) e peça 3D multicolor | alerta de pouco estoque, kit padrão e custo de insumo no lucro (se o dono pedir) |
| [025](025-lucro-real/spec.md) | Lucro real na tela inicial, ao lado do lucro previsto | — |
| [026](026-categorias-do-caixa/spec.md) | Categorias nos lançamentos do Caixa e resultado do negócio | classificar os lançamentos antigos (o dono) |
| [027](027-busca-filtros-e-ordenacao/spec.md) | Busca, filtros e ordenação em todas as listagens | guardar busca e ordem na URL (se o dono pedir) |
| [028](028-pagar-varias-compras/spec.md) | Janela de confirmação ao pagar compra e pagamento de várias de uma vez | escolher a data do pagamento (se o dono pedir) |
| [029](029-custo-sugerido-e-sem-estoque/spec.md) | Custo sugerido no ajuste de estoque e produtos sem estoque destacados | — |
| [030](030-editar-excluir-vendas/spec.md) | Corrigir canal e valores da venda; excluir com estorno e histórico interno | — |
| [031](031-classificacao-historica-insumos/spec.md) | Congelar por compra a classificação de despesa dos insumos | — |
| [032](032-etiqueta-zpl-na-venda/spec.md) | Etiqueta confiável e ZPL salvo na venda para regenerar o PDF | conferir com etiquetas reais da Shopee |
| [033](033-formulario-venda-e-acoes-compactas/spec.md) | Arrastar ZPL, reorganizar a venda e usar ações compactas nas listagens | conferir em produção com etiqueta real da Shopee |
| [034](034-visualizar-item-da-listagem/spec.md) | Janela de visualização ao clicar numa linha das listagens, com os botões de ação | conferir em produção e no celular |
| [035](035-fotos-dos-anuncios/spec.md) | Fotos dos anúncios: várias de uma vez e ordem por arrastar | conferir em produção o envio em lote |
| [036](036-orcamento-de-pecas-3d/spec.md) | Orçamento de peças 3D para o cliente, só com o valor final | conferir o PDF em produção |
| [037](037-retirada-uso-pessoal/spec.md) | Motivo "Uso pessoal" para retirar produto do estoque sem ser venda, perda ou defeito | conferir em produção |
| [038](038-calculadora-de-roas/spec.md) | Calculadora de ROAS (empate, visibilidade e rentabilidade) ao lado das taxas de marketplace | conferir em produção e no celular |
| [041](041-componentes-e-producao-3d/spec.md) | Componentes da peça 3D no custo, filamento em gramas e baixa dos insumos na produção | conferir em produção |
| [040](040-custo-das-embalagens-na-venda/spec.md) | Custo das embalagens no lucro da venda e embalagem padrão por produto | conferir em produção |
| [039](039-recuperar-senha-por-email/spec.md) | Recuperar a senha por e-mail ("Esqueci minha senha") e e-mail do `jpmorais` | criar variáveis no GitHub; conferir em produção |
| [042](042-editar-itens-insumos-e-data-da-venda/spec.md) | Editar itens, quantidades, insumos e data da venda | conferir em produção |
| [043](043-validacoes-do-caixa-e-valores/spec.md) | Caixa sem data futura e teto de R$ 1 milhão nos valores em dinheiro | no ar (29/11/2026) |
| [044](044-data-da-venda-e-do-recebimento/spec.md) | Data da venda no cadastro e na importação do Mercado Livre; data do recebimento | publicada; conferir a importação com a conta real |
| [045](045-painel-com-periodo-e-graficos/spec.md) | Painel com período, comparação, gráficos por mês, canal e produto, e "precisa de atenção" | no ar (29/11/2026) |
| [046](046-acessibilidade-e-formularios/spec.md) | Contraste da borda dos campos, erro no próprio campo e confirmações iguais | no ar (29/11/2026) |
| [047](047-telas-por-tamanho/spec.md) | Filtros recolhidos no celular, tabelas que cabem no tablet e Estoque mais curto | no ar (29/11/2026) |
| [048](048-previa-da-venda/spec.md) | Prévia do líquido e do lucro antes de confirmar a venda, com aviso de preço zero ou abaixo do custo | no ar (29/11/2026) |
| [049](049-qualidade-do-frontend/spec.md) | Testes e ESLint no frontend, resposta antiga descartada e tela de vendas dividida | publicada; ponta a ponta passa inteiro desde a 045 |
| [050](050-logs-do-backend/spec.md) | Logs do backend no container, sem dado sensível | publicada; o dono confere o log de produção |
| [051](051-fluxos-entre-telas/spec.md) | Um caminho só por tarefa: ajuste de estoque sem compra/produção, categorias em Produtos, "Nova venda" global, atalhos | no ar (29/11/2026); Estoque por botão vem da 047 |
| [052](052-aparencia-e-padroes-visuais/spec.md) | Fontes iguais em todo aparelho, escala de texto, ajuda recolhida, selos, vazios, esqueletos e miniaturas | no ar (29/11/2026) |
| [053](053-graficos-nas-telas/spec.md) | Gráficos nas ferramentas (para onde vai o preço), no Caixa e na janela do produto | no ar (29/11/2026) |
| [054](054-margem-e-cobertura-nas-listas/spec.md) | Margem em Produtos e "quantos dias dura" no Estoque | no ar (29/11/2026) |
| [055](055-producao-3d-pelo-estoque/spec.md) | Aviso de produção 3D no Ajustar inventário | no ar (02/12/2026) |
| [056](056-lucro-real-por-produto/spec.md) | Lucro real por produto no painel (rateio dos custos da venda) | no ar (03/12/2026) |
| [057](057-campos-alinhados-com-erro/spec.md) | Campos lado a lado alinhados com mensagem de erro | implementada; conferir em produção |
| [058](058-data-e-periodo-nas-vendas/spec.md) | Data em coluna própria e período no histórico de vendas | no ar (10/12/2026) |
| [059](059-preco-conferido-na-venda/spec.md) | Preço conferido na venda: sem preço zero e com o preço da última venda | no ar (10/12/2026) |
| [060](060-material-de-consumo/spec.md) | Categoria Material de consumo: fitas e colas como despesa do mês | no ar (10/12/2026) |
| [061](061-etiquetas-qr-manuais/spec.md) | Etiquetas de QR code dos manuais (Dummy Aranha), folha A4 para imprimir | no ar (15/12/2026) |
| [062](062-insumo-acabou/spec.md) | Insumo usado até acabar: botão "Acabou", aviso de comprar e duração média | no ar (16/12/2026) |
| [063](063-importacao-shopee/spec.md) | Importar pedidos e Ads da Shopee; lucro depois dos Ads por produto | no ar (16/12/2026) |
| [064](064-anuncio-pelo-sku/spec.md) | Anúncio da Shopee reconhecido pelo SKU da loja | no ar (16/12/2026) |
| [065](065-vendas-viram-pedidos/spec.md) | "Vendas" vira "Pedidos", e o lucro após Ads na lista | no ar (16/12/2026) |
| [066](066-saldo-no-caixa/spec.md) | Saldo na tela do Caixa | no ar (16/12/2026) |
| [067](067-recebido-quando-a-shopee-paga/spec.md) | Recebido só quando a Shopee paga: balanço e tela Recebimentos | no ar (16/12/2026) |
| [068](068-importacao-simples/spec.md) | Importação simples: um botão para confirmar tudo | no ar (16/12/2026) |
| [069](069-produto-kit/spec.md) | Produto kit: um SKU que tira várias peças do estoque | no ar (17/12/2026) |
| [070](070-copiar-produto/spec.md) | Copiar produto para criar outra cor ou modelo | no ar (17/12/2026) |
| [071](071-importacao-por-blocos/spec.md) | Importação por blocos e etiquetas em lote | no ar (17/12/2026) |
| [072](072-etiquetas-junto-com-pedidos/spec.md) | Etiquetas junto com os pedidos, com leitura tolerante | no ar (17/12/2026) |
| [073](073-bonus-de-ads-e-separacao-de-itens/spec.md) | Crédito grátis de Ads no resultado e separação entre itens | no ar (17/12/2026) |
| [074](074-escanear-codigo-de-barras/spec.md) | Escanear código de barras no celular para lançar compra ou cadastrar produto | no ar (18/12/2026), testada no Android |
| [075](075-numero-de-serie-na-venda/spec.md) | Número de série lido na saída do pedido, histórico e conferência da devolução | pronta |
| [076](076-numeros-de-serie-na-producao/spec.md) | Números de série gerados na produção 3D, com etiqueta QR | pronta |

Specs 043 a 054 vêm da [auditoria de 29/11/2026](../auditoria-2026-11.md), que também diz a ordem sugerida.

Próxima spec: **077**.
