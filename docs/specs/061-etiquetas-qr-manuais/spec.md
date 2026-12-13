# 061 — Etiquetas de QR code dos manuais

**Tamanho:** P1 · **Pedido (13/12/2026):** "gerar os qrcode em formato de etiqueta para imprimir, qr code do manual
do dummy aranha onde eu clico e já abro pra imprimir, pelo menos 3 por linha."

## O quê e por quê
Em Ferramentas, uma tela que gera a folha de etiquetas com o QR code do manual do produto, para imprimir, recortar e
colar na embalagem. Um clique abre a folha numa aba própria já pedindo para imprimir.

## Critérios
- **061-C1** O Dummy Aranha já vem na lista, apontando para `https://jpsys.duckdns.org/manuais/dummy-13.pdf`.
- **061-C2** O QR code lê o link certo, com a margem branca que a norma pede.
- **061-C3** A folha é A4, com 3 por linha por padrão (4 ou 5 opcionais), na quantidade pedida (1 a 200). Folha cheia:
  15, 24 ou 35 etiquetas; a etiqueta não quebra entre páginas.
- **061-C4** Nome e linha digitados em "Outro link" não viram HTML na folha.
- **061-C5** "Outro link" só aceita link web (http/https).

## Suposições
- A lista de manuais fica no código: o bucket do SILO não deixa listar. Manual novo = uma linha em `MANUAIS`.
- O link usa o domínio (`jpsys.duckdns.org`), com certificado válido, e não o IP.
- Nada é gravado no banco; nenhum endpoint novo.

## Fora de escopo
Subir manual pelo sistema, papel de etiqueta adesiva com medida específica, logo dentro do QR.
