# 070 — Copiar produto para criar outra cor ou modelo

Origem: o dono, em 17/12/2026: o Porta escova lego precisa das cores amarelo e azul, e "ter que recadastrar dá trabalho". Ele quer
copiar o produto mudando o nome, com SKU novo.

## Agora

1. Na lista e na janela do produto, o botão **Copiar** abre o formulário de produto novo já preenchido com os dados do original.
2. O nome vem igual e precisa ser trocado antes de salvar (ex.: "Porta escova lego amarelo").
3. O SKU é novo, gerado a partir do nome, como em qualquer produto novo.
4. Vêm copiados: categoria, marca, modelo, peso, descrição, custo e preço de venda, parâmetros de impressão 3D (filamentos e
   componentes), embalagem padrão e, no kit, a lista de peças.
5. Não vêm: estoque (começa em zero), código de barras (é único), fotos e histórico de vendas.
6. As fotos podem ser copiadas com uma opção, marcada por padrão, para quem quiser trocar só depois.
7. Nada muda no produto original.

## Suposições

- Os dois produtos ficam independentes: mudar um não muda o outro.
- Na peça 3D, o filamento costuma mudar com a cor: o formulário abre já na parte do filamento para conferir.

## Fora do escopo

- Agrupar as cores num produto principal.

## Aceitação

- **070-C1** Copiar e salvar cria outro produto com SKU novo, estoque zero, sem código de barras e com os dados do item 4.
- **070-C2** Salvar com o nome igual ao do original não é aceito, com mensagem.
- **070-C3** Com a opção marcada, as fotos são copiadas como arquivos novos; apagar uma no produto novo não mexe no original.
- **070-C4** O original fica igual, inclusive estoque, fotos e vendas.
