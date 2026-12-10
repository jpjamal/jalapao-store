# 060 — Categoria "Material de consumo": fitas e colas como despesa do mês

Origem: conversa com o dono em 10/12/2026. Fita durex, fita dupla face e colas não têm como ser medidas por produto (o
sistema conta insumo em unidade inteira, sem metro ou centímetro). O dono decidiu tratá-las como **despesa do mês**,
como os anúncios da Shopee, e pediu uma categoria própria que conte como despesa, já com esses insumos.

Escolhas do dono:
- nome "Material de consumo";
- quatro insumos já cadastrados;
- desativar a categoria antiga "Colas e fitas".

## Antes

- A categoria "Colas e fitas" está com "Conta como despesa quando comprado" **desligado** (spec 026), porque se
  supunha que o custo entraria na peça 3D. Fita comprada nela e nunca usada numa venda some do lucro.
- Na produção ela está vazia, sem insumos, vendas, peças nem produção ligados (conferido em 10/12/2026).
- Não há fita nem cola cadastrada.

## Agora

1. Categoria **"Material de consumo"**, ativa, com "Conta como despesa quando comprado" **ligado** e sem ser de
   filamento. A compra paga de um insumo dela entra como despesa no Resultado do negócio.
2. Quatro insumos ativos nessa categoria, sem saldo e sem custo, como qualquer insumo novo:

   | Insumo | Unidade |
   |---|---|
   | Fita durex | rolo |
   | Fita dupla face | rolo |
   | Cola quente | bastão |
   | Super Bonder | tubo |

3. A categoria **"Colas e fitas" fica desativada**. Nada é apagado e dá para reativar pela tela. Isso só acontece se ela
   continuar sem insumos; se tiver algum, fica como está.
4. Tudo entra por migração de dados, no deploy, sem mexer direto no banco. Rodar de novo não duplica nada. Se já
   existir uma categoria ou um insumo com o mesmo nome (sem diferenciar maiúsculas), ele é reaproveitado e não é
   criado de novo.

## Suposições

- A categoria "Material de consumo" serve para o que não se mede por produto. Quem usar um desses insumos numa venda,
  na embalagem padrão ou num componente de peça conta o custo duas vezes. A descrição de cada insumo avisa isso.
- Desfazer a migração não apaga nada (não remove a categoria nem os insumos, que podem já ter compras).

## Fora do escopo

- Mudar a tela de insumos ou de categorias.
- Bloquear o uso desses insumos em venda, embalagem ou peça.
- Lançar compras.

## Aceitação

- **060-C1** Depois da migração existe "Material de consumo" ativa, que conta como despesa e não é de filamento. Nela
  estão Fita durex (rolo), Fita dupla face (rolo), Cola quente (bastão) e Super Bonder (tubo), ativos, sem saldo e
  sem custo, cada um com a observação de não usar em venda, embalagem ou peça.
- **060-C2** Uma compra paga de "Fita durex" entra como despesa no Resultado do negócio.
- **060-C3** "Colas e fitas" vazia fica desativada; com insumo, continua ativa e intocada.
- **060-C4** Rodar a migração de novo, ou com a categoria ou um insumo já existente com outro uso de maiúsculas, não
  cria duplicata.
