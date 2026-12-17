# 071 — Importação por blocos e etiquetas em lote

Origem: o dono, em 17/12/2026. Na Shopee, **Envio em massa → Gerar Documentos → Apenas a Etiqueta de Envio** (térmica) baixa um
zip com um `.txt` de ZPL. Ele quer soltar esse arquivo e ter cada etiqueta guardada no pedido certo, e prefere a tela de importação
com um campo por tipo de arquivo.

## Agora

1. A tela **Importações** mostra três blocos, cada um com o seu campo de arquivo e a data do último envio daquele tipo:
   - **Pedidos** (todo dia): a planilha de pedidos e, logo abaixo, as **etiquetas** (zip ou `.txt`).
   - **Balanço** (todo dia).
   - **Ads** (toda semana): os dois relatórios e, se precisar, o extrato.
2. A área geral de "enviar tudo" continua, para quem baixa tudo de uma vez. Arquivo enviado no bloco errado é recusado com aviso.
3. **Etiquetas:** o sistema separa cada etiqueta do arquivo, lê o número do pedido na imagem e guarda a etiqueta no pedido da loja
   com esse número.
4. Pedido que já tem etiqueta não é trocado. Pedido não encontrado, ou número não lido, fica numa lista "Etiquetas sem pedido",
   com o pedido escolhido à mão. Depois de **Confirmar tudo**, as que ficaram sem pedido são tentadas de novo.
5. Um botão **Imprimir etiquetas** abre um PDF com as etiquetas guardadas naquele envio.
6. Nada muda no estoque nem no Caixa por causa da etiqueta.

## Suposições

- A lista de etiquetas sem pedido fica só na tela aberta. Fechar a página a perde; o arquivo pode ser enviado de novo.
- A etiqueta é desenhada pelo Labelary, como hoje no pedido: a imagem sai do computador só para esse serviço.

## Fora do escopo

- Baixar as etiquetas direto da Shopee (depende da API).
- Declaração de conteúdo e lista de empacotamento.

## Aceitação

- **071-C1** Etiqueta com o número de um pedido da loja é guardada nele; o servidor só aceita quando o número é de exatamente um
  pedido confirmado.
- **071-C2** Pedido que já tem etiqueta não muda; a tela diz que já tinha.
- **071-C3** Número que não é de nenhum pedido não guarda nada e vai para a lista.
- **071-C4** Um arquivo com várias etiquetas é separado em uma por pedido; o zip da Shopee é aberto no navegador.
- **071-C5** Cada bloco aceita só o seu tipo de arquivo e mostra a data do último envio.
- **071-C6** Na tela de 360 px os blocos ficam um embaixo do outro, sem rolagem para o lado.
