# Validação

## Critérios (10/12/2026)

| Critério | Prova | Resultado |
|---|---|---|
| 059-C1 | `test_preco_venda.py`: último preço por canal e geral; produto nunca vendido fica fora da lista. `last-price.test.ts` cobre a ordem da sugestão e os textos. Playwright na cópia local, com o produto vendido na Shopee a 100,31 (09/12) e em Boca a boca a 90,00 (02/12): com Boca a boca vem 90,00 e "Última venda em Boca a boca em 02/12/2026"; com Shopee vem 100,31; com Site Jalapão vem 100,31 e "Sem venda no Site Jalapão; última venda na Shopee em 09/12/2026". No ponta a ponta, o produto nunca vendido vem com 25,00 e "Preço do cadastro (produto ainda não vendido)". | ok |
| 059-C2 | Testes: venda cancelada e excluída ficam de fora; no empate de data, vale a registrada por último; preço zero não vira sugestão. | ok |
| 059-C3 | Playwright: com 95,50 digitado, trocar o canal mantém 95,50. | ok |
| 059-C4 | Playwright: sem a caixinha, o envio não sai (nenhum POST), aparece "Confira o preço deste item." e o foco vai para a caixinha. Mudar a quantidade desmarca. Trocar o canal para um com outro preço desmarca; para um com o mesmo preço, continua marcada. | ok |
| 059-C5 | Testes de API: preço 0 recusado ao registrar (400, `items.0.unit_price`) e ao corrigir (preço alterado e item novo); venda antiga a zero ainda pode ser corrigida; prévia e `create_sale` (caminho da importação do Mercado Livre) aceitam zero. Playwright: com 0 na tela, a venda não envia e aparece "O mínimo é 0,01." no campo. | ok |
| 059-C6 | Playwright em 390 e 1366 px, claro e escuro, sem rolagem lateral; recortes conferidos. A caixinha marca com espaço pelo teclado. O preço com erro é descrito pelo erro e pela origem (`aria-describedby` com os dois). A origem é anunciada quando muda (`aria-live`). | ok |

## Checagens

- Backend:
  - testes: 484 ok (10 novos);
  - `check`;
  - `makemigrations --check`;
  - `spectacular --validate --fail-on-warn`: código 0.
- Frontend:
  - `lint`: 0 erros (os avisos já existiam);
  - `tsc`;
  - `test`: 68/68 (4 novos);
  - `build`;
  - ponta a ponta: 4/4 em três execuções. A primeira execução logo depois de reconstruir o container falhou nas varreduras de tela; as seguintes passaram sem mudança de código.

## Verificação independente

Um agente separado leu a spec e o diff, rodou os testes e não achou nada bloqueante. Dos achados menores:

Corrigidos:
- Última venda com preço zero era sugerida como 0,00 (justamente o caso do Baseus). Agora fica de fora da sugestão.
- A regra do zero na correção travava qualquer correção de venda antiga ou importada com item a zero. Agora só recusa
  preço alterado para zero e item novo a zero.
- O `aria-describedby` da origem apagava o do erro no campo de preço. Agora os dois ficam juntos; o texto de origem
  ganhou `aria-live`.

Mantido, e registrado:
- Na janela "Corrigir venda" o erro não vai para embaixo do campo. Essa janela nunca usou os erros por campo. O
  navegador barra o zero com o balão dele, e o erro da API aparece no topo da janela.
- Voltar a quantidade para o valor conferido volta a mostrar a caixinha marcada: produto, quantidade e preço são os
  mesmos que foram conferidos.

## Não verificado

- Produção antes do deploy.
- Leitor de tela de verdade. Foram conferidos atributos e teclado.
- Teste de componente da caixinha: a cobertura é do ponta a ponta e da conferência com Playwright.

## Percebi, mas não mexi

- Se a pessoa digita um valor inválido e clica direto na caixinha, a mensagem de erro aparece ao sair do campo e
  empurra a caixinha para baixo, e o clique pode cair fora dela. É o comportamento de mensagem que já existe nos
  formulários.
