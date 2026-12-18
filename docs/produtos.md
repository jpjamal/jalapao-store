# Produtos

O catálogo da loja: o que existe para vender, quanto custa e quanto tem guardado.
Fica em **/jalapao-store/produtos**, atrás do login.

> Até 23/09/2026 isto era uma lista em arquivo JSON, editada por uma página estática
> com senha própria. Agora é tabela em PostgreSQL, com login e permissões do Django.
> O sistema antigo está em `site/` e `api/`, guardado só para consulta e rollback.

## O que é um produto

Todo produto pertence a uma **categoria** (menu **Categorias**, cadastrável). Desde a spec
022 a categoria substitui o antigo "tipo". As duas que já existem:

- **Eletrônicos** — você digita o custo e o preço de venda.
- **Produção Impressão 3D** — você informa os parâmetros da peça (filamento, peso, consumo,
  tempo, energia, mão de obra, custos fixos e margem) e o sistema calcula custo e
  preço sugerido, com a mesma conta da ferramenta de impressão 3D.

O que decide isso é a opção *Produção de impressão 3D* da categoria: quem escolhe uma categoria
com ela ligada vê os parâmetros 3D. Categorias novas nascem com ela desligada, e a opção
trava depois que a categoria recebe o primeiro produto. Categoria não se apaga: desative, e os
produtos que já estão nela continuam.

Na categoria de produção 3D, a peça pode ser **multicolor**: em vez de digitar o preço por kg e o
peso, você adiciona **linhas de filamento**, uma por cor, escolhendo o filamento cadastrado em
**Insumos** e informando as gramas usadas. O custo do filamento é a soma das linhas, e o peso da
peça é a soma das gramas. O preço de cada linha é copiado na hora de salvar: se o filamento ficar
mais caro depois, a peça **não muda sozinha**, só aparece um aviso e você escolhe se atualiza.

Campos opcionais para identificar e despachar: **marca**, **modelo** e **peso do produto**
em gramas. O peso do produto (embalagem, frete) não é o peso do filamento dos parâmetros 3D.

Todo produto tem um **código de barras (GTIN/EAN)** opcional e único: 8, 12, 13 ou 14
dígitos, com o dígito verificador conferido. Serve para o leitor a laser na busca de produto
e, no futuro, para plataformas que peçam o GTIN. Não substitui o SKU.

**Escanear no celular** ([spec 074](specs/074-escanear-codigo-de-barras/spec.md)): na tela **Escanear**, a câmera lê
o código (Chrome no Android; em outro navegador, digite o número). Produto achado abre a compra com quantidade 1, data
de hoje, e fornecedor e custo da última compra (sem compra anterior, o custo de referência). Código sem produto: ligar a
um produto que ainda não tem código, ou cadastrar um novo com o código preenchido e voltar para a compra. Nada é gravado
sem confirmar. UPC-A (12 dígitos) e o mesmo código com um 0 na frente (EAN-13) acham o mesmo produto.

**Números de série** ([spec 075](specs/075-numero-de-serie-na-venda/spec.md) e
[076](specs/076-numeros-de-serie-na-producao/spec.md)): na janela do pedido, a seção **Números de série** lê pela
câmera (ou por digitação) o número de cada unidade que sai; o código de barras do próprio produto é ignorado. Unidade sem
número vai como "Sem número de série". Na tela **Números de série**, procurar um número mostra por onde a unidade passou
e, numa devolução, se ela saiu da loja e em qual pedido; "Registrar devolução" marca a unidade como devolvida, sem mexer
em estoque nem dinheiro. Na produção, "Gerar números de série e etiquetas" cria `<SKU>-0001`, `-0002`… e abre a folha de
etiquetas QR para colar nas peças; lida na venda, a etiqueta já diz o produto.

Todo produto tem um **código (SKU)** único. Os que vieram do sistema anterior guardam
o identificador antigo em `legacy_id` — por isso uma reimportação nunca duplica nem
sobrescreve o que você editou depois.

## Três custos diferentes, e quando cada um vale

É a parte que mais confunde, então vale devagar:

| Custo | O que é | Onde manda |
|---|---|---|
| **do cadastro** | o que você estima que a peça custa | vira sugestão ao registrar uma entrada |
| **da entrada** | o que você realmente pagou naquele lote | forma o custo médio |
| **médio do estoque** | valor guardado ÷ quantidade guardada | é o que sai na venda |

Mexer no cadastro **não** muda o custo das unidades que já estão no estoque. Se o
filamento subiu, isso entra na próxima compra ou produção — não reescreve o passado.

E o lucro de uma venda usa o custo **congelado no momento da venda**. Comprar mais caro
depois não muda o lucro de uma venda antiga.

## Como usar

1. **Produtos → Novo produto**: nome, categoria e, se quiser, marca, modelo, peso e código
   de barras. Se a categoria for de impressão 3D, os parâmetros da peça.
2. O estoque começa em **zero** — quantidade não se digita no cadastro, entra por
   **Compras / produção**.
3. Para vender, o produto precisa estar **ativo** e ter saldo.

Produto que já participou de venda ou movimento **não pode ser apagado**: o banco protege
o histórico com `PROTECT`. Para tirar de circulação, desmarque *ativo* — ele some das
telas de venda e continua nos relatórios.

## Pela ferramenta de impressão 3D

Em **Ferramentas → Impressão 3D** você faz a conta de uma peça e, se gostar do resultado,
dá um nome e clica em **Salvar produto**. Ele entra no catálogo na categoria de produção
3D, com esses parâmetros e estoque zero.

## Componentes da peça 3D (spec 041)

Na peça 3D, além das linhas de filamento, a seção **Componentes da peça** lista o que vai dentro dela (LED,
parafuso, cabo) e quantos por peça. O custo entra no custo e no preço sugerido. Ao registrar a **Produção**, o
filamento e os componentes saem do estoque de insumos. A janela do produto mostra a *Composição da peça*. Não
confunda com a embalagem padrão: componente vai **na peça** (custo do produto); embalagem vai **no envio** (lucro da
venda).

## Embalagem padrão (spec 040)

No formulário do produto, a seção **Embalagem padrão** lista os insumos usados para enviar **uma unidade** (caixa,
saco, etiqueta…), com o custo atual. Ao registrar a venda eles vêm preenchidos (multiplicados pela quantidade) e o
custo sai do lucro da venda. Filamento não entra: o custo dele já está na peça. Ver [insumos](insumos.md).

## Kit (spec 069)

Marque **É um kit** para vender várias peças juntas com um SKU só, como carregador com cabo. O kit não tem estoque
próprio: em **Peças do kit** diga o que vai em cada um, e a venda tira as peças do estoque. O custo do kit é a soma do
custo médio das peças, e a lista mostra quantos kits **dá para montar** (a peça mais escassa manda). Kit não recebe
compra nem ajuste de estoque e não entra em outro kit. Cancelar a venda devolve as mesmas peças, mesmo que a lista do
kit tenha mudado depois. Na Shopee, use o SKU do kit no anúncio; `SKU-…-KITx2` conta como 2 kits.

## Copiar produto (spec 070)

O botão **Copiar produto** abre o formulário já preenchido, para criar outra cor ou modelo. Troque o nome (igual ao
original não salva). A cópia ganha SKU novo e começa sem estoque, sem código de barras e sem vendas. Vêm junto
categoria, marca, modelo, peso, descrição, preços, dados da impressão 3D, embalagem padrão e peças do kit. As fotos
vêm se a opção **Copiar as fotos** ficar marcada; viram arquivos novos, então apagar uma não mexe no original.

## Busca e listagem

Busca por nome, código (SKU), código de barras, marca e modelo, paginação de 100 em 100. Cada linha mostra quantidade, custo
médio unitário do estoque (com o valor total do saldo embaixo), preço e situação; a janela de visualização
(spec 034) traz os mesmos dados. Produto com saldo zero aparece com fundo avermelhado e o selo "Sem estoque" (aqui e na
posição do Estoque); no seletor de produto, "sem estoque" em vermelho (spec 029).

Na entrada de estoque (Compras e produção, ou Estoque → Ajustar inventário), o custo por unidade já vem com o custo
do cadastro — na peça 3D, o custo de produção calculado. Troque se o lote custou diferente.

Para tirar um produto do estoque para **uso pessoal** (nem venda, nem perda, nem defeito), use *Estoque → Ajustar
inventário* com quantidade negativa e o motivo **Uso pessoal**: sai ao custo médio e não mexe no Caixa (spec 037).

## Fotos para os anúncios

Em **Anúncios**, a etapa *Fotos* usa as fotos do produto. Dá para escolher várias de uma vez (ou soltá-las
na área); JPG, PNG ou WebP, até 10 MB cada. Tocar numa foto a usa ou a tira do anúncio; a primeira usada é a
capa. No computador, arrastar uma foto usada sobre outra muda a ordem; as setas fazem o mesmo no teclado e no
celular. A ordem vale no anúncio depois de salvar o rascunho (spec 035).

## Onde isso vive

| O quê | Onde |
|---|---|
| Tela | `frontend/src/features/catalog/products-page.tsx` |
| Modelo | `backend/apps/catalog/models.py` — `Product`, `PrintingProfile` |
| Conta do 3D | `backend/apps/catalog/domain/pricing.py` e `frontend/src/features/tools/lib/custo3d.ts` |
| SKU automático | `backend/apps/catalog/domain/sku.py` (specs 010 e 016) |
| API | `/api/v1/products/` (rede interna; o navegador usa o BFF `/jalapao-store/api/`) |
| Importação do legado | `backend/apps/catalog/management/commands/import_legacy.py` |

Ver também [custo de impressão 3D](custo-impressao-3d.md),
[estoque e custo médio](specs/002-stock-cost/spec.md) e [arquitetura](architecture.md).
