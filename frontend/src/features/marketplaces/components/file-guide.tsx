"use client";
import { useState } from "react";

/* Quais arquivos enviar e onde baixar cada um na Shopee (spec 063, C25). Já vem aberta enquanto nenhum arquivo foi enviado.
   Os caminhos são os da ajuda da Shopee; ver docs/importacao-shopee.md. */
const FILES = [
  {
    name: "Pedidos", when: "Todo dia",
    path: ["Pedidos", "Meus Pedidos", "aba Todos", "Exportar"],
    period: "do dia 1 do mês até hoje",
    file: "começa com “Order.all” (.xlsx)",
    use: "Traz os pedidos para a sua loja, com preço cheio e taxas.",
  },
  {
    name: "Etiquetas", when: "Todo dia, depois de confirmar os pedidos",
    path: ["Pedidos", "Envio em massa", "Organizar Postagem em Massa", "Gerar Documentos", "marque os pedidos",
      "Apenas a Etiqueta de Envio, opção térmica", "Gerar Documento"],
    period: "os pedidos a enviar",
    file: "“Etiqueta de Envio ZPL…” (.zip), com um .txt dentro",
    use: "Cada etiqueta vai sozinha para o seu pedido, e você imprime todas de uma vez.",
  },
  {
    name: "Balanço", when: "Todo dia",
    path: ["Finanças", "Meu Saldo", "escolha o período", "Exportar"],
    period: "do dia 1 do mês anterior até hoje",
    file: "começa com “my_balance_transaction_report” (.xlsx)",
    use: "Diz quais pedidos a Shopee pagou, com a data e o valor. Traz também as recargas de Ads pagas com o saldo.",
  },
  {
    name: "Dados Gerais de Anúncios", when: "Toda semana",
    path: ["Shopee Ads", "escolha o período", "Exportar Dados", "Dados Gerais de Anúncios"],
    period: "do dia 1 do mês até ontem",
    file: "começa com “Dados+Gerais+de+Anúncios” (.csv)",
    use: "Diz o gasto total com Ads.",
  },
  {
    name: "GMV Max da Loja", when: "Toda semana",
    path: ["Shopee Ads", "campanha GMV Max da Loja, no topo da lista", "Exportar Dados"],
    period: "o mesmo do arquivo 3",
    file: "começa com “Dados-do-GMV-MAX-da-Loja” (.csv)",
    use: "Divide o gasto dessa campanha por produto.",
  },
  {
    name: "Extrato de Ads", when: "Só se quiser",
    path: ["Shopee Ads", "Minha Conta", "Histórico de Transações", "Exportar"],
    period: "do dia 1 do mês até hoje",
    file: "tem “adwords_bill” no meio (.csv)",
    use: "Mostra também a recarga paga por fora do saldo e o crédito grátis.",
  },
];

export function FileGuide({ startOpen }: { startOpen: boolean }) {
  const [open, setOpen] = useState(startOpen);
  return (
    <details open={open} onToggle={(e) => setOpen(e.currentTarget.open)} className="mb-4 rounded-md border p-4 text-sm">
      <summary className="cursor-pointer select-none font-semibold w-fit py-1">Onde baixar cada arquivo na Shopee</summary>
      <p className="mt-2 max-w-[65ch]">
        Baixe pelo computador, na{" "}
        <a href="https://seller.shopee.com.br" target="_blank" rel="noopener noreferrer" className="underline">Central do Vendedor da Shopee</a>.
      </p>
      <ol className="mt-3 grid gap-3 lg:grid-cols-2">
        {FILES.map((f, i) => (
          <li key={f.name} className="rounded-md bg-muted p-3 min-w-0">
            <p className="font-semibold">{i + 1}. {f.name} <span className="font-normal text-muted-foreground">· {f.when}</span></p>
            <p className="text-muted-foreground">{f.use}</p>
            <dl className="mt-2 space-y-1">
              <div><dt className="inline font-semibold">Onde: </dt><dd className="inline">{f.path.join(" → ")}</dd></div>
              <div><dt className="inline font-semibold">Período: </dt><dd className="inline">{f.period}</dd></div>
              <div><dt className="inline font-semibold">Nome do arquivo: </dt><dd className="inline break-words">{f.file}</dd></div>
            </dl>
          </li>
        ))}
      </ol>
      <ul className="mt-3 list-disc pl-5 space-y-1 max-w-[65ch]">
        <li><strong>Na primeira vez,</strong> envie os pedidos desde o mês anterior ao do primeiro pedido da Shopee cadastrado aqui, e
          o balanço e os Ads desde o mês dele. O que for de antes é ignorado.</li>
        <li><strong>Não demore a baixar.</strong> A Shopee só deixa exportar Ads dos últimos 90 dias.</li>
        <li><strong>Não abra e salve no Excel antes de enviar.</strong> Ele pode mudar números e datas. Renomear o arquivo pode.</li>
        <li><strong>O relatório “Ad-Group-Data” não serve.</strong> Ele só mostra grupos de anúncio.</li>
      </ul>
    </details>
  );
}
