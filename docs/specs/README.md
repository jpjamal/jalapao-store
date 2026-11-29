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
| [042](042-editar-itens-insumos-e-data-da-venda/spec.md) | Editar itens, quantidades, insumos e data da venda | conferir em produção |
| [041](041-componentes-e-producao-3d/spec.md) | Componentes da peça 3D no custo, filamento em gramas e baixa dos insumos na produção | conferir em produção |
| [040](040-custo-das-embalagens-na-venda/spec.md) | Custo das embalagens no lucro da venda e embalagem padrão por produto | conferir em produção |
| [039](039-recuperar-senha-por-email/spec.md) | Recuperar a senha por e-mail ("Esqueci minha senha") e e-mail do `jpmorais` | criar variáveis no GitHub; conferir em produção |

Próxima spec: **043**.
