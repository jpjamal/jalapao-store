# 052 — Aparência: fontes iguais em todo aparelho, escala de texto, ajuda recolhida e estados

Origem: auditoria de 29/11/2026, segunda passada (aparência). Medido nas telas Visão geral, Produtos, Vendas,
Caixa, Compras e produção e Estoque, em 1366 px.

## Antes

- **As fontes da marca só existem no Windows e no Mac.** O CSS pede Bahnschrift (títulos e interface), Iowan Old
  Style/Palatino (texto) e Consolas (números). Nenhuma delas vem no Android: no celular a loja aparece em Arial,
  Georgia e monoespaçada genérica. A cara do app muda de aparelho para aparelho.
- **Escala de texto sem regra:** 12, 14, 14,4, 16, 19,2, 30 e 43,2 px. 14 e 14,4 px convivem na mesma tela (tabela
  com `0.9rem`). Em Vendas, 83 textos têm 12 px (SKU, "Líquido R$", totais secundários).
- **Explicações longas antes da tarefa:** Compras e produção tem ~700 caracteres de explicação antes e depois do
  formulário; a Visão geral, ~750. Linhas chegam a ~140 caracteres (o confortável é até ~75).
- **Situação só em texto corrido:** "Recebida", "A receber", "Cancelada", "Ativo", "Rascunho" aparecem como texto
  normal na tabela; o olho não acha as pendências.
- **Estados vazios sem ação:** "Nenhum insumo encontrado." não diz o que fazer; Anúncios mostra um cartão grande
  vazio ("Escolha um produto…") ocupando meia tela.
- **Carregando** é só um texto ("Carregando indicadores…"); a tela pula quando os dados chegam.
- **Listas sem foto:** Produtos e Anúncios têm fotos cadastradas, mas a lista só mostra texto.

## Agora

1. **Fontes servidas pelo próprio app**, iguais no Android, iPhone, Windows e Mac, carregadas com `next/font` (sem
   pedir nada a servidor externo na hora de abrir a tela). A escolha mantém o estilo atual:
   - títulos e interface: uma fonte condensada de estilo DIN, como a Bahnschrift;
   - texto de ajuda: uma serifada de leitura, como a Iowan;
   - números: uma monoespaçada com algarismos tabulares.
   Escolha do dono: Barlow Semi Condensed, Source Serif 4 e IBM Plex Mono. Paleta de cores não muda.
2. **Escala de texto com 6 tamanhos** em tokens (`--text-xs` 12, `--text-sm` 14, `--text-base` 16, `--text-lg` 20,
   `--text-2xl` 28, `--text-display` 40 px, com `clamp` no título). 14,4 px some (tabela usa `--text-sm`); 12 px só
   para legenda e código de produto, nunca para valor em dinheiro.
3. **Ajuda recolhida:** cada tela tem uma frase curta abaixo do título; o resto da explicação vai para um bloco
   **Como funciona** recolhido (`<details>`), com largura máxima de 70 caracteres por linha.
4. **Selos de situação:** venda (Recebida, A receber, Cancelada), compra (Paga, A pagar, Cancelada), produto (Ativo,
   Inativo), rascunho (Rascunho, Publicado) e estoque (Sem estoque) viram selos com **texto e ícone**, cor do tema e
   contraste medido. Nunca só cor.
5. **Estados vazios com ação:** frase + botão da ação principal ("Nenhum insumo ainda. **Cadastrar insumo**");
   com filtro ativo, "Nada com esses filtros. **Limpar filtros**". O cartão vazio de Anúncios vira uma linha.
6. **Carregando com esqueleto:** listas e cartões mostram blocos cinza no lugar do conteúdo enquanto carregam,
   respeitando `prefers-reduced-motion` (sem brilho animado nesse caso).
7. **Foto na lista:** Produtos e Anúncios mostram a primeira foto em miniatura (40×40 px, `loading="lazy"`), com
   um ícone neutro quando não houver.

## Suposições

- **Fontes escolhidas pelo dono em 29/11/2026**, todas de licença livre (SIL OFL): **Barlow Semi Condensed**
  (títulos e interface), **Source Serif 4** (ajuda) e **IBM Plex Mono** (números).
- A foto da lista usa a mesma rota autenticada que já serve as fotos (bucket privado do SILO), numa versão pequena
  gerada uma vez: as fotos originais podem ter até 10 MB e não servem para lista.

## Fora do escopo

- Mudar paleta, logo ou ícone do app.
- Tema escolhido à mão.

## Aceitação

- **052-C1** No Android (ou no navegador com as fontes do sistema removidas) a loja usa as fontes escolhidas;
  nenhuma requisição de fonte sai para fora do domínio.
- **052-C2** Nas telas medidas, só os 6 tamanhos da escala aparecem (script de medição da auditoria); nenhum valor
  em dinheiro com menos de 14 px.
- **052-C3** Nenhum parágrafo de ajuda passa de 75 caracteres por linha; a explicação longa está em "Como funciona".
- **052-C4** Selos com texto e ícone em Vendas, Compras e produção, Insumos, Produtos e Anúncios; contraste de 4,5:1
  no texto do selo nos dois temas (verificador).
- **052-C5** Toda lista tem estado vazio com ação e estado "sem resultado com filtro".
- **052-C6** Listas e cartões mostram esqueleto ao carregar, sem pular a tela (CLS baixo no Lighthouse da Visão
  geral e de Vendas).
- **052-C7** Produtos e Anúncios mostram a miniatura; a miniatura tem no máximo 96 px de lado, exige login como a
  foto e some quando a foto é apagada (testes de API).
