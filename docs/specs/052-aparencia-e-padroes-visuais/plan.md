# Plano

**Fontes**
- `app/layout.tsx`: `next/font/google` com `Barlow_Semi_Condensed`, `Source_Serif_4` e `IBM_Plex_Mono`
  (conferir os nomes exportados no `next/font/google` da versão instalada) (subconjunto `latin`, `display: "swap"`,
  pesos usados: 400/600/700 na interface, 400 na serifada, 400 na mono), expostas como variáveis CSS
  (`--font-display`, `--font-body`, `--font-data`). O `next/font` baixa os arquivos no build e serve do próprio app.
- `app/globals.css`: as variáveis de fonte passam a vir do `layout`; manter as fontes antigas como reserva na pilha.

**Escala de texto**
- Tokens `--text-*` no `:root` e no `@theme inline` (Tailwind v4 gera `text-xs`… a partir de `--text-*`; conferir a
  convenção do Tailwind 4.3 instalado). `table { font-size: var(--text-sm) }`.
- Trocar `text-[...]` e tamanhos soltos pelas classes da escala (`grep "text-\["`).

**Ajuda recolhida**
- `shared/components/how-it-works.tsx`: `<details>` com `<summary>Como funciona</summary>` e `max-w-[70ch]`.
- `PageHeader`: `description` limitada a uma frase; telas com texto longo movem o resto para `HowItWorks`.

**Selos**
- `shared/ui/badge.tsx` (padrão shadcn com `cva`): variantes `success`, `warning`, `danger`, `neutral`, `info`;
  ícone `lucide-react` + texto. Tokens de cor de fundo e texto para cada variante nos dois temas, medidos com
  `checar_tokens.py`.
- Mapa de situação → selo em `shared/lib/status.ts`.

**Vazio e carregando**
- `shared/components/feedback.tsx`: `Empty` ganha `action?: ReactNode` e `filtered?: boolean` (+ `onClear`).
- `shared/ui/skeleton.tsx` e `TableSkeleton` (n linhas) usados pelo `useApi` da spec 049 quando `loading`.

**Miniatura**
- Backend: a lista de produtos (e de rascunhos) passa a devolver `cover_image` (id da primeira foto, ou `null`), com
  `prefetch_related` para não fazer uma consulta por linha. A rota que já entrega a foto (`ProductImageViewSet`,
  hoje com `FileResponse`) aceita `?thumb=1`: gera com Pillow (já é dependência) uma JPEG de 96 px de lado na
  primeira vez, guarda no mesmo armazenamento (SILO ou disco) ao lado da original e devolve a guardada nas
  próximas. Foto apagada apaga a miniatura junto. Teste da miniatura (tamanho, tipo, permissão igual à da foto).
- `ProductThumb` em `features/catalog/components/`, com `width`/`height` fixos para não pular a tela.

**Verificação**
- Script de medição da auditoria (tamanhos, famílias, largura de linha) colado no `validation.md`, antes e depois.
