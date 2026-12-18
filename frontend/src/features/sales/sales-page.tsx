"use client";
import { useCallback, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { api } from "@/shared/api/client";
import { brl } from "@/shared/lib/format";
import { type Product } from "@/features/catalog/types";
import { type Page } from "@/shared/api/types";
import { allProducts } from "@/features/catalog/api";
import { allSupplies } from "@/features/supplies/api";
import { type Supply } from "@/features/supplies/types";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { ErrorMessage } from "@/shared/components/feedback";
import { PageHeader } from "@/shared/components/page-header";
import { ConfirmDialog } from "@/shared/components/confirm-dialog";
import { ListAction } from "@/shared/components/list-action";
import { useListQuery } from "@/shared/hooks/use-list-query";
import { useApi, useLoad } from "@/shared/hooks/use-api";
import { type Sale } from "@/features/sales/types";
import { ImportarVendasML } from "@/features/sales/components/importar-vendas-ml";
import { EditSaleDialog } from "@/features/sales/components/edit-sale-dialog";
import { SaleLabelDialog } from "@/features/sales/components/sale-label-dialog";
import { SaleForm } from "@/features/sales/components/sale-form";
import { SalesList } from "@/features/sales/components/sales-list";
import { SaleDetailDialog } from "@/features/sales/components/sale-detail-dialog";
import { NextActions } from "@/features/sales/components/next-actions";
import { diaBr } from "@/features/sales/supply-kit";

/* Vendas: a página junta o formulário, a lista e as janelas, e cuida das ações (spec 049). */

const hoje = () => new Date().toLocaleDateString("en-CA");

type Aux = { products: Product[]; supplies: Supply[]; suppliesError: string };
const NO_AUX: Aux = { products: [], supplies: [], suppliesError: "" };

/* produtos e insumos para vender; sem permissão de insumos a venda continua, com o motivo na tela */
async function loadAux(signal: AbortSignal): Promise<Aux> {
  const [products, s] = await Promise.all([
    allProducts(signal),
    allSupplies(signal).then(
      (list) => ({ list, failure: "" }),
      (e: Error) => ({ list: [] as Supply[], failure: e.message }),
    ),
  ]);
  // filamento sai na produção da peça, não na venda (spec 041)
  return { products, supplies: s.list.filter((x) => !x.category_is_filament), suppliesError: s.failure };
}

// o endereço não muda enquanto a tela está aberta: nada a assinar
const semAssinatura = () => () => {};

const faltouTexto = (sale: Sale) => {
  const faltou = (sale.supplies || []).filter((u) => u.shortfall > 0);
  return faltou.length
    ? ` Faltou saldo de insumo: ${faltou.map((u) => `${u.supply_name} (pedido ${u.requested}, baixado ${u.taken})`).join("; ")}.`
    : "";
};

export default function Sales() {
  const [viewing, setViewing] = useState<Sale | null>(null);
  const [editing, setEditing] = useState<Sale | null>(null);
  const [labelSale, setLabelSale] = useState<Sale | null>(null);
  const [deleting, setDeleting] = useState<Sale | null>(null);
  // "Marcar como recebida" pergunta o dia em que o dinheiro entrou (spec 044)
  const [receiving, setReceiving] = useState<Sale | null>(null);
  const [receivedOn, setReceivedOn] = useState("");
  const [receiveError, setReceiveError] = useState("");
  const [deleteError, setDeleteError] = useState("");
  const deletingNow = useRef(false);
  const feedback = useRef<HTMLDivElement>(null);
  // busca, filtros, ordem e página do histórico, no servidor (spec 027); só a última resposta entra (spec 049)
  const q = useListQuery(
    { channel: "", status: "", received: "", periodo: "", date_from: "", date_to: "" },
    { uiOnly: ["periodo"], uncounted: ["date_from", "date_to"] },
  );
  // atalhos de outras telas (spec 051): ?nova=1 abre o formulário; ?produto=<id> preenche o produto (com nova) ou
  // filtra a lista pelas vendas dele (sem nova). Lido do endereço depois de montar, igual no servidor e no navegador.
  const search = useSyncExternalStore(semAssinatura, () => window.location.search, () => "");
  const url = new URLSearchParams(search);
  const novaPeloLink = url.get("nova") === "1";
  const produtoDoLink = url.get("produto") || "";
  const filtroProduto = novaPeloLink ? "" : produtoDoLink;
  const rowsQuery = useApi<Page<Sale>>(`sales?${q.queryString}${filtroProduto ? `&product=${filtroProduto}` : ""}`);
  const auxQuery = useLoad<Aux>("sales:aux", loadAux);
  const aux = auxQuery.data ?? NO_AUX;
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [openState, setOpen] = useState<boolean | null>(null);
  const open = openState ?? novaPeloLink;
  // a última venda criada, para oferecer as próximas ações no aviso (spec 051)
  const [created, setCreated] = useState<Sale | null>(null);
  const [importando, setImportando] = useState(false);
  const { reload: reloadRows } = rowsQuery;
  const { reload: reloadAux } = auxQuery;
  const load = useCallback(() => {
    reloadAux();
    reloadRows();
  }, [reloadAux, reloadRows]);
  const done = (message: string) => {
    setNotice(message);
    load();
    feedback.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  // cancelar pede confirmação na janela da loja (spec 046), com o erro dentro dela
  const [cancelling, setCancelling] = useState<Sale | null>(null);
  const [cancelError, setCancelError] = useState("");
  async function cancelSale() {
    if (!cancelling) return;
    setBusy(true);
    setCancelError("");
    try {
      await api(`sales/${cancelling.id}/cancel`, { method: "POST", body: "{}" });
      setCancelling(null);
      done("Pedido cancelado e estoque reposto.");
    } catch (e) {
      setCancelError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  // voltar para A receber (spec 067): para o que foi marcado antes de o dinheiro entrar
  const [undoing, setUndoing] = useState<Sale | null>(null);
  const [undoError, setUndoError] = useState("");
  async function undoReceive() {
    if (!undoing) return;
    setBusy(true);
    setUndoError("");
    try {
      await api(`sales/${undoing.id}/undo-receive`, { method: "POST", body: "{}" });
      setUndoing(null);
      done("O pedido voltou para A receber e o valor saiu do Caixa.");
    } catch (e) {
      setUndoError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function receive() {
    if (!receiving) return;
    setBusy(true);
    setReceiveError("");
    try {
      await api(`sales/${receiving.id}/receive`, { method: "POST", body: JSON.stringify({ received_on: receivedOn }) });
      setReceiving(null);
      done(receivedOn === hoje() ? "Recebimento registrado." : `Recebimento registrado em ${diaBr(receivedOn)}.`);
    } catch (e) {
      setReceiveError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function saleActions(s: Sale, text: boolean) {
    return (
      <>
        {s.status !== "cancelled" && (
          <>
            <ListAction showText={text} kind="edit" label="Editar pedido" disabled={busy} onClick={async () => {
              setBusy(true); setError("");
              try { setEditing(await api<Sale>(`sales/${s.id}`)); }
              catch (err) { setError((err as Error).message); }
              finally { setBusy(false); }
            }} />
            {s.received_at ? (
              <ListAction showText={text} kind="undo" label="Desfazer recebimento" disabled={busy}
                onClick={() => { setUndoError(""); setUndoing(s); }} />
            ) : (
              <ListAction showText={text} kind="receive" label="Marcar como recebido" variant="default"
                disabled={busy} onClick={() => { setReceivedOn(hoje()); setReceiveError(""); setReceiving(s); }} />
            )}
            <ListAction showText={text} kind="cancel" label="Cancelar pedido" disabled={busy}
              onClick={() => { setCancelError(""); setCancelling(s); }} />
          </>
        )}
        <ListAction showText={text} kind="label" label={s.has_label ? "Abrir etiqueta" : "Adicionar etiqueta"}
          disabled={busy} onClick={() => setLabelSale(s)} />
        <ListAction showText={text} kind="delete" label="Excluir pedido" variant="destructive" disabled={busy}
          onClick={() => { setDeleting(s); setDeleteError(""); }} />
      </>
    );
  }
  return (
    <>
      <PageHeader
        title="Pedidos"
        description="Da saída do produto ao dinheiro recebido."
        howItWorks={<>
          <p>Pedido de marketplace, do site ou venda direta: todos baixam o estoque na hora e entram no caixa quando o dinheiro é recebido. O da Shopee é recebido quando ela paga:
            o balanço enviado em <Link href="/importacoes" className="underline">Importações</Link> marca por você.</p>
          <p><strong>Lucro</strong> já desconta taxas, frete, produto e embalagem. <strong>Após Ads</strong> desconta também a parte dos
            anúncios. É uma estimativa, porque a Shopee não informa o gasto por pedido: o gasto do anúncio no mês é dividido pelas
            unidades vendidas. Só aparece em mês com relatório de Ads importado. O gasto de anúncio que não vendeu nada no mês
            fica fora dos pedidos e aparece em <Link href="/ads" className="underline">Ads e lucro</Link>.</p>
        </>}
        actions={<>
          <Button aria-expanded={open} onClick={() => { setOpen(!open); setImportando(false); }}>
            {open ? "Fechar formulário" : "Novo pedido"}
          </Button>
          <Button variant="outline" aria-expanded={importando}
            onClick={() => { setImportando(!importando); setOpen(false); }}>
            {importando ? "Fechar importação" : "Importar do Mercado Livre"}
          </Button>
        </>}
      />
      {importando && <ImportarVendasML onImportado={load} />}
      <div ref={feedback}>
        <ErrorMessage message={error || rowsQuery.error || auxQuery.error} />
        {notice && <p role="status" className="text-success mb-4">{notice}</p>}
        {created && <NextActions sale={created}
          onReceive={() => { setReceivedOn(hoje()); setReceiveError(""); setReceiving(created); setCreated(null); }}
          onLabel={() => { setLabelSale(created); setCreated(null); }}
          onNew={() => { setCreated(null); setNotice(""); setOpen(true); }} />}
        {filtroProduto && (
          <p className="text-sm mb-4">
            Mostrando só os pedidos de{" "}
            <strong>{aux.products.find((p) => p.id === filtroProduto)?.name ?? "um produto"}</strong>.{" "}
            <Link href="/vendas" className="underline">Ver todos</Link>
          </p>
        )}
      </div>
      {viewing && (
        <SaleDetailDialog sale={viewing} actions={saleActions(viewing, true)} onClose={() => setViewing(null)}
          onChange={(updated) => { setViewing(updated); reloadRows(); }} />
      )}
      {editing && <EditSaleDialog key={editing.id} sale={editing} products={aux.products} supplies={aux.supplies}
        onClose={() => setEditing(null)} onSaved={(saved) => {
          // falta de saldo de insumo não impede a correção (spec 042): avisa o que faltou
          setEditing(null);
          done("Pedido corrigido. Estoque, insumos e totais foram atualizados; eventual diferença foi registrada no Caixa." + faltouTexto(saved));
        }} />}
      {labelSale && <SaleLabelDialog key={labelSale.id} sale={labelSale} onClose={() => setLabelSale(null)} onSaved={() => {
        setLabelSale(null);
        done("Etiqueta salva no pedido. Ela pode ser gerada novamente pelo histórico.");
      }} />}
      <ConfirmDialog open={!!receiving} title="Marcar como recebido?" confirmLabel="Confirmar recebimento"
        busy={busy} error={receiveError} onCancel={() => setReceiving(null)} onConfirm={receive}>
        <p>{receiving?.reference || "Pedido selecionado"} · líquido {brl(receiving?.net || "0")}</p>
        <p className="mt-2 text-sm text-muted-foreground">O líquido entra no Caixa com a data abaixo.</p>
        {receiving?.channel === "shopee" && (
          <p className="mt-2 text-sm"><strong>Só marque quando a Shopee pagar,</strong> não quando o cliente receber. O balanço enviado em
            Importações faz isso sozinho, com a data e o valor certos.</p>
        )}
        <label htmlFor="received_on" className="mt-3 block">Recebido em</label>
        <Input id="received_on" type="date" required value={receivedOn}
          min={receiving?.sold_on} max={hoje()} onChange={(e) => setReceivedOn(e.target.value)} />
      </ConfirmDialog>
      <ConfirmDialog open={!!undoing} title="Desfazer o recebimento?" confirmLabel="Desfazer recebimento"
        busy={busy} error={undoError} onCancel={() => setUndoing(null)} onConfirm={undoReceive}>
        <p>{undoing?.reference || "Pedido selecionado"} · líquido {brl(undoing?.net || "0")}</p>
        <p className="mt-2 text-sm text-muted-foreground">O pedido volta para A receber, e o valor sai do Caixa no dia em que tinha entrado. Estoque e lucro não mudam.</p>
      </ConfirmDialog>
      <ConfirmDialog open={!!cancelling} title="Cancelar pedido?" confirmLabel="Cancelar pedido" danger
        busy={busy} error={cancelError} onCancel={() => setCancelling(null)} onConfirm={cancelSale}>
        <p>{cancelling?.reference || "Pedido selecionado"} · líquido {brl(cancelling?.net || "0")}</p>
        <p className="mt-2 text-sm text-muted-foreground">
          O estoque é reposto, os insumos voltam ao saldo e o recebimento, se houver, é estornado no Caixa. O pedido
          continua no histórico como cancelado.
        </p>
      </ConfirmDialog>
      <ConfirmDialog open={!!deleting} title="Excluir pedido?" confirmLabel="Excluir pedido" danger
        busy={busy} error={deleteError} onCancel={() => setDeleting(null)} onConfirm={async () => {
          if (!deleting || deletingNow.current) return;
          deletingNow.current = true; setBusy(true); setDeleteError("");
          try {
            await api(`sales/${deleting.id}`, { method: "DELETE" });
            setDeleting(null);
            q.setPage(1);
            done("Pedido excluído da lista. Estoque e eventual recebimento estornados; histórico preservado.");
          } catch (err) { setDeleteError((err as Error).message); }
          finally { deletingNow.current = false; setBusy(false); }
        }}>
        <p>{deleting?.reference || "Pedido selecionado"} · líquido {brl(deleting?.net || "0")}</p>
        <p className="mt-2">O pedido sairá da lista. Os produtos e insumos consumidos serão devolvidos ao estoque,
          e o recebimento será estornado no Caixa. Se já foi cancelado, esses efeitos não serão repetidos.
          O histórico interno será mantido.</p>
      </ConfirmDialog>
      {open && (!(novaPeloLink && produtoDoLink) || auxQuery.data) && (
        <SaleForm products={aux.products} supplies={aux.supplies} suppliesError={aux.suppliesError}
          initialProduct={novaPeloLink ? aux.products.find((p) => p.id === produtoDoLink) : undefined}
          onCreated={(sale) => {
            // falta de saldo de insumo não impede a venda: baixa só o que tem e avisa o que faltou
            setOpen(false);
            setCreated(sale);
            setNotice("Pedido registrado. O estoque foi atualizado; marque como recebido quando o dinheiro entrar." +
              (faltouTexto(sale) ? `${faltouTexto(sale)} Confira o estoque de insumos.` : ""));
            load();
          }} />
      )}
      <SalesList rows={rowsQuery.data} q={q} onView={setViewing} actions={(s) => saleActions(s, false)}
        onNew={() => { setCreated(null); setNotice(""); setImportando(false); setOpen(true); }} />
    </>
  );
}
