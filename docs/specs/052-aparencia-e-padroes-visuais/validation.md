# Validação

## Critérios (29/11/2026)

| Critério | Prova | Resultado |
|---|---|---|
| 052-C1 | `app/layout.tsx` carrega Barlow Semi Condensed (400/500/600/700), Source Serif 4 (400) e IBM Plex Mono (400) com `next/font/google` (nomes conferidos no `next` 16.3.6 instalado); o build baixa os arquivos e o app serve. App local: `document.fonts` com as três carregadas, as famílias usadas nas telas são só essas três (as do sistema ficam de reserva na pilha), 6 arquivos de fonte vindos do próprio domínio e **0 requisições de fonte para fora**. | ok |
| 052-C2 | Script de medição (tamanho calculado de todo texto visível em `main`, `nav` e `header`) em 1366 px. Antes (auditoria): 12; 14; 14,4; 16; 19,2; 30; 43,2 px. Depois: Visão geral 12/14/16/20/28/40; Produtos 12/14/16/40; Vendas 12/14/16/20/40; Caixa, Estoque, Compras e produção, Insumos e Anúncios dentro de 12/14/16/20/40. **Nenhum valor em R$ abaixo de 14 px** nas 8 telas (na primeira medição a Visão geral tinha o eixo do gráfico e as linhas "lucro R$ …" em 12 px; subiram para 14). | ok |
| 052-C3 | Parágrafos em `main` limitados a 65ch; a medição não achou nenhum com mais de 75 caracteres por linha nas 8 telas. Vendas, Insumos, Compras e produção, Estoque, Integrações e Pesquisa de mercado ficaram com uma frase no cabeçalho e o resto em "Como funciona" (`<details>`), aberto e conferido em Vendas. | ok |
| 052-C4 | Selos com texto e ícone em Vendas (Recebida, A receber, Cancelada), Compras e produção e compras de insumo (Paga, A pagar, Cancelada), Produtos e Insumos (Ativo, Inativo), Anúncios (Rascunho, Publicado) e estoque (Sem estoque). Contraste com `checar_tokens.py`, texto sobre o fundo do selo: claro 4,93 / 5,42 / 6,74 / 5,65 / 5,34:1; escuro 6,31 / 6,39 / 4,85 / 6,45 / 5,78:1 (sucesso, aviso, perigo, info, neutro). No navegador, tema escuro, medido nos selos de Vendas: 6,31, 6,39 e 4,85:1. Teste `shared/components/feedback.test.ts`: todo selo tem texto e ícone. | ok |
| 052-C5 | Listas sem nada mostram a frase e a ação (Cadastrar produto, Cadastrar insumo, Cadastrar categoria, Registrar venda, Registrar entrada, Registrar lançamento, Registrar compra ou produção); com filtro ativo, "Nada com esses filtros" e "Limpar filtros". Navegador: Compras e produção vazia mostra "Registrar entrada"; em Vendas, busca sem resultado mostra o aviso e o botão limpa a busca (volta a 24 linhas). O cartão vazio de Anúncios virou uma linha. Teste unitário dos dois estados. | ok |
| 052-C6 | Esqueleto (`ListSkeleton`, `Skeleton`) nas listas e nos cartões e gráfico da Visão geral, com `role="status"` e o nome; sem animação com `prefers-reduced-motion` (`motion-safe:`). Deslocamento de layout medido com `PerformanceObserver` (`layout-shift`) depois de carregar: Visão geral 0,000 (1366 e 375 px), Vendas 0,043 e Produtos 0,019 (375 px), abaixo de 0,1 (faixa "bom"). | ok |
| 052-C7 | `apps/catalog/tests/test_miniatura.py`, 7 testes: miniatura JPEG com 96 px no maior lado e a mesma proporção; foto pequena não é aumentada; gerada uma vez e reaproveitada; exige login (401); apagar a foto apaga a miniatura; `cover_image` na lista de produtos é a primeira foto (posição); rascunho sem foto escolhida usa a primeira do produto. Navegador: Produtos mostra a miniatura do produto com foto e o ícone neutro nos outros, 40×40 px, `loading="lazy"`. | ok |

## Checagens

- Backend: suíte completa em PostgreSQL 17 descartável, **456 testes, 456 passaram, 0 ignorados** (7 novos);
  `ruff`, `check`, `makemigrations --check` (sem migração) e OpenAPI aprovados (`cover_image` em produtos e
  rascunhos, parâmetro `thumb` na rota da foto).
- Frontend: `lint` 0 erros, `typecheck`, `test` 39/39 (4 novos) e `build`; ponta a ponta 3/3 (todas as telas do
  menu em 375 e 1366 px sem erro no console nem rolagem lateral).
- App local em Docker: 1366 px claro e escuro, 375 px claro e escuro; sem rolagem lateral.

## Decisões

- Miniatura sem coluna nova no banco: o nome é derivado da foto (`<nome>_thumb.jpg`) no mesmo armazenamento
  (disco ou SILO). Duas requisições ao mesmo tempo: fica a primeira gravada.
- Selos com tokens próprios (`--badge-*` e `--badge-*-bg`) em vez de misturar a cor com o fundo da linha: o
  contraste fica o mesmo em qualquer linha (inclusive a avermelhada de "sem estoque") e no cartão do celular. A
  paleta da marca não mudou.
- As classes do Tailwind foram reapontadas para a escala (`text-lg`/`text-xl` = 20, `text-2xl`/`text-3xl` = 28,
  `text-4xl` = 40) em vez de trocar cada uso: as telas existentes caem na escala sem mexer em cada uma.
- O teste da miniatura fecha só o arquivo da resposta: `response.close()` dispara o fim de requisição e o Django
  fecha a conexão com o PostgreSQL no meio do teste (no SQLite não aparece).

## Não verificado

- Lighthouse de verdade (o CLS foi medido pela API do navegador, que é a mesma métrica, sem o relatório).
- Android e iPhone de verdade (as fontes vêm do próprio app, então não dependem do aparelho; conferido no
  navegador).
- Leitor de tela de verdade (conferidos `role="status"`, nomes e `aria-hidden` no DOM).
- 768 px nesta spec.
- Produção (a miniatura no SILO é gerada na primeira visita a cada foto).

## Percebi, mas não mexi

- O orçamento (`quote-page`) monta o documento para o cliente com Arial e tamanhos próprios (12, 14, 18 px): é o
  documento impresso, fora das telas medidas.
- Fotos privadas saem com `Cache-Control: no-store` pelo BFF, então a miniatura é baixada de novo a cada visita;
  um cache privado curto só para `?thumb=1` deixaria a lista mais leve.
- Insumos e Compras e produção no banco local estão vazios, então os selos de pagamento foram vistos só pelo
  teste unitário e pelo código, não numa linha real.
