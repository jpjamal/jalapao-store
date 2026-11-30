"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { api, BASE } from "@/shared/api/client";
import { brl } from "@/shared/lib/format";
import { type Page } from "@/shared/api/types";
import { type Product } from "@/features/catalog/types";
import { ProductPicker } from "@/features/catalog/components/product-picker";
import { Button } from "@/shared/ui/button";
import { Card } from "@/shared/ui/card";
import { Input } from "@/shared/ui/input";
import { ErrorMessage, Empty } from "@/shared/components/feedback";
import { CategoriaEAtributos } from "@/features/listings/components/category-attributes";
import { RelatorioValidacao } from "@/features/listings/components/validation-report";
import type { Atributos, Categoria, Relatorio } from "@/features/listings/types";
import { FormActions } from "@/shared/components/form-actions";
import { PageHeader } from "@/shared/components/page-header";
import { useClientList } from "@/shared/hooks/use-list-query";
import { ClearFilters, FilterSelect, ListToolbar, SearchBox, SortSelect } from "@/shared/components/list-toolbar";
import { SortableTh } from "@/shared/components/sortable-th";
import { type SortColumn } from "@/shared/lib/list";
import { ListAction } from "@/shared/components/list-action";
import { DetailDialog, DetailList, RowTitle, rowOpen } from "@/shared/components/detail-dialog";
import { ChevronLeft, ChevronRight, ImagePlus } from "lucide-react";
import { StatusBadge } from "@/shared/lib/status";
import { ProductThumb } from "@/features/catalog/components/product-thumb";

type Channel = "mercado_livre" | "shopee";
type ProductImage = {
  id: string;
  product: string;
  alt_text: string;
  position: number;
  width: number;
  height: number;
};
type Draft = {
  id: string;
  product: string;
  product_name: string;
  product_sku: string;
  channel: Channel;
  title: string;
  description: string;
  price: string | null;
  brand: string;
  model: string;
  condition: string;
  category_id: string;
  attributes: Atributos;
  image_ids: string[];
  /* capa: primeira foto escolhida ou do produto (spec 052) */
  cover_image?: string | null;
  published_item_id: string | null;
  pending_changes: boolean;
};
type Publicacao = {
  acao?: "publicado" | "atualizado";
  item_id: string;
  permalink: string;
  status: string;
  titulo: string;
  fotos: number;
  fotos_novas: number;
  estoque: number | null;
  avisos: string[];
};
const channels: Record<Channel, string> = {
  mercado_livre: "Mercado Livre",
  shopee: "Shopee",
};
const imageUrl = (id: string) => `${BASE}/api/product-images/${id}/content`;

const draftColumns: SortColumn[] = [
  { key: "product", label: "Produto", kind: "text" },
  { key: "channel", label: "Canal", kind: "text" },
  { key: "title", label: "Título", kind: "text" },
  { key: "status", label: "Situação", kind: "text" },
];

export default function Anuncios() {
  const [products, setProducts] = useState<Product[]>([]);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [viewing, setViewing] = useState<Draft | null>(null);
  // foto sendo arrastada para mudar a ordem e foto sobre a qual ela está (só as usadas no anúncio)
  const [arrastando, setArrastando] = useState<string | null>(null);
  const [sobre, setSobre] = useState<string | null>(null);
  // rascunhos salvos: a lista é curta e já vem inteira, então busca, filtros e ordem acontecem na tela (spec 027)
  const draftList = useClientList(drafts, {
    texts: (d) => [d.product_name, d.product_sku, d.title],
    filters: {
      channel: (d, v) => d.channel === v,
      status: (d, v) => (v === "published" ? !!d.published_item_id : !d.published_item_id),
    },
    getters: {
      product: (d) => d.product_name,
      channel: (d) => channels[d.channel],
      title: (d) => d.title,
      status: (d) => (d.published_item_id ? "Publicado" : "Rascunho"),
    },
  });
  const [productId, setProductId] = useState("");
  const [channel, setChannel] = useState<Channel>("mercado_livre");
  const [images, setImages] = useState<ProductImage[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("");
  const [brand, setBrand] = useState("");
  const [model, setModel] = useState("");
  const [condition, setCondition] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [attributes, setAttributes] = useState<Atributos>({});
  const [categoria, setCategoria] = useState<Categoria | null>(null);
  const [relatorio, setRelatorio] = useState<Relatorio | null>(null);
  const [confirmando, setConfirmando] = useState(false);
  const [publicacao, setPublicacao] = useState<Publicacao | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    const [productsPage, draftsPage] = await Promise.all([
      api<Page<Product>>("products"),
      api<Page<Draft>>("listing-drafts"),
    ]);
    setProducts(productsPage.results);
    setDrafts(draftsPage.results);
  }, []);
  useEffect(() => {
    // produto vindo do atalho de Produtos (?product=); lido
    // depois de montar para o HTML do servidor e o do navegador serem iguais (spec 049)
    // eslint-disable-next-line react-hooks/set-state-in-effect -- ver o comentário acima
    setProductId(new URLSearchParams(window.location.search).get("product") || "");
    load().catch((e) => setError((e as Error).message));
  }, [load]);

  const product = products.find((item) => item.id === productId);
  const draft = useMemo(
    () => drafts.find((item) => item.product === productId && item.channel === channel),
    [drafts, productId, channel],
  );
  useEffect(() => {
    // fotos do produto escolhido; o envio também mexe em
    // `images`, então elas ficam em estado; resposta velha descartada por `active` (spec 049)
    // eslint-disable-next-line react-hooks/set-state-in-effect -- ver o comentário acima
    if (!productId) { setImages([]); return; }
    let active = true;
    api<Page<ProductImage>>(`product-images?product=${productId}`)
      .then((page) => { if (active) setImages(page.results); })
      .catch((e) => { if (active) setError((e as Error).message); });
    return () => { active = false; };
  }, [productId]);
  useEffect(() => {
    // trocar produto ou canal recarrega o formulário com o
    // rascunho salvo; refazer com `key` no formulário é refatoração maior, anotada na validação da spec 049
    // eslint-disable-next-line react-hooks/set-state-in-effect -- ver o comentário acima
    setTitle(draft?.title || "");
    setDescription(draft?.description || "");
    setPrice(draft?.price || "");
    setBrand(draft?.brand || "");
    setModel(draft?.model || "");
    setCondition(draft?.condition || "");
    setCategoryId(draft?.category_id || "");
    setAttributes(draft?.attributes || {});
    setSelected(draft?.image_ids || []);
    setRelatorio(null);
    setConfirmando(false);
  }, [draft, productId, channel]);

  // O servidor recebe uma foto por pedido; várias fotos escolhidas (ou soltas) de uma vez vão em fila.
  async function upload(files: File[]) {
    if (!productId || !files.length) return;
    const imagens = files.filter((f) => /^image\/(jpeg|png|webp)$/.test(f.type));
    setBusy(true); setError(""); setNotice("");
    const falhas: string[] = [];
    if (imagens.length < files.length) falhas.push(`${files.length - imagens.length} arquivo(s) ignorado(s): só JPG, PNG ou WebP.`);
    let enviadas = 0;
    for (const file of imagens) {
      try {
        const body = new FormData();
        body.append("product", productId);
        body.append("file", file);
        const result = await fetch(`${BASE}/api/product-images`, { method: "POST", body });
        const data = await result.json();
        if (!result.ok) throw new Error(
          Object.values(data.errors || data).flat().join(" ") || "Falha ao enviar foto."
        );
        setImages((before) => [...before, data as ProductImage]);
        setSelected((before) => [...before, (data as ProductImage).id]);
        enviadas += 1;
      } catch (e) { falhas.push(`${file.name}: ${(e as Error).message}`); }
    }
    if (enviadas) setNotice(
      `${enviadas === 1 ? "Foto adicionada" : `${enviadas} fotos adicionadas`} ao produto. Salve o rascunho para usar no canal.`
    );
    if (falhas.length) setError(falhas.join(" "));
    setBusy(false);
  }

  // solta a foto `id` na posição da foto `alvo`
  function reordenar(id: string, alvo: string) {
    setSelected((before) => {
      const de = before.indexOf(id);
      const para = before.indexOf(alvo);
      if (de < 0 || para < 0 || de === para) return before;
      const next = [...before];
      next.splice(de, 1);
      next.splice(para, 0, id);
      return next;
    });
  }

  function move(id: string, direction: number) {
    setSelected((before) => {
      const next = [...before];
      const index = next.indexOf(id);
      const target = index + direction;
      if (index < 0 || target < 0 || target >= next.length) return before;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }

  async function gravar(): Promise<string> {
    const salvo = await api<Draft>(`listing-drafts${draft ? `/${draft.id}` : ""}`, {
        method: draft ? "PATCH" : "POST",
        body: JSON.stringify({
          ...(draft ? {} : { product: productId, channel }), title, description,
          price: price || null, brand, model, condition, category_id: categoryId,
          attributes, image_ids: selected,
        }),
      });
    await load();
    return salvo.id;
  }

  async function save() {
    if (!productId) return;
    setBusy(true); setError(""); setNotice(""); setRelatorio(null);
    try {
      await gravar();
      setNotice("Rascunho salvo. Nenhum anúncio ou estoque foi enviado ao marketplace.");
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }

  // Salva antes: a validação confere o rascunho gravado, não o que está só na tela.
  async function validar() {
    if (!productId) return;
    setBusy(true); setError(""); setNotice(""); setRelatorio(null);
    try {
      const id = await gravar();
      setRelatorio(await api<Relatorio>(`listing-drafts/${id}/validate`, { method: "POST", body: "{}" }));
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }

  // Publicar cria o anúncio de verdade. O backend valida de novo antes e recusa se o
  // rascunho já foi publicado, então um segundo clique não duplica o anúncio.
  async function publicar() {
    if (!draft) return;
    setBusy(true); setError(""); setNotice(""); setPublicacao(null);
    try {
      const r = await api<Publicacao>(`listing-drafts/${draft.id}/publish`, { method: "POST", body: "{}" });
      setPublicacao({ ...r, acao: "publicado" });
      setRelatorio(null);
      setConfirmando(false);
      await load();
    } catch (e) { setError((e as Error).message); setConfirmando(false); }
    finally { setBusy(false); }
  }

  // Cria ou substitui a descrição do anúncio já publicado e mostra o que ficou gravado lá.
  // Rascunho publicado: salva e manda ao anúncio o que mudou (preço, fotos, atributos, descrição).
  async function enviar() {
    if (!draft) return;
    setBusy(true); setError(""); setNotice(""); setPublicacao(null);
    try {
      await gravar();
      const r = await api<Publicacao>(`listing-drafts/${draft.id}/push`, { method: "POST", body: "{}" });
      setPublicacao({ ...r, acao: "atualizado" });
      await load();
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }

  const publicado = draft?.published_item_id || "";
  const podePublicar = channel === "mercado_livre" && !publicado && relatorio?.pode_publicar;

  // as fotos usadas aparecem primeiro, na ordem do anúncio (a capa é a primeira); as demais vêm depois
  const exibidas = [
    ...selected.flatMap((id) => images.filter((i) => i.id === id)),
    ...images.filter((i) => !selected.includes(i.id)),
  ];

  function editarRascunho(item: Draft) {
    setProductId(item.product);
    setChannel(item.channel);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return <>
    <PageHeader
      title="Anúncios"
      description="Prepare um rascunho para cada canal. Salvar não publica; publicar e enviar alterações são ações à parte."
    />
    <ErrorMessage message={error} />
    {notice && <p role="status" className="text-success mb-4">{notice}</p>}

    <Card className="mb-5">
      <h2>1. Produto e canal</h2>
      <div className="grid sm:grid-cols-2 gap-4">
        <div>
          <label htmlFor="draft-product">Produto</label>
          <ProductPicker products={products} value={productId}
            onChange={(id) => { setProductId(id); setNotice(""); }} id="draft-product"
            mostrarQuantidade={false} somenteAtivos={false} />
        </div>
        <div>
          <label htmlFor="draft-channel">Canal</label>
          <select id="draft-channel" value={channel} onChange={(e) => setChannel(e.target.value as Channel)}>
            <option value="mercado_livre">Mercado Livre</option>
            <option value="shopee">Shopee</option>
          </select>
        </div>
      </div>
      {product && <dl className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted-foreground mt-4">
        <div><dt className="inline">SKU </dt><dd className="inline">{product.sku}</dd></div>
        <div><dt className="inline">Estoque </dt><dd className="inline">{product.quantity} un.</dd></div>
        <div><dt className="inline">Preço de referência </dt><dd className="inline">{brl(product.sale_price)}</dd></div>
      </dl>}
      {publicado && <p className={`mt-4 rounded-md border px-3 py-2 text-sm ${
        draft?.pending_changes ? "border-primary" : "border-[var(--success)]"}`}>
        <b>Publicado no Mercado Livre · {publicado}</b>
        <span className="block text-muted-foreground">
          {draft?.pending_changes
            ? "Há alterações no rascunho que ainda não foram enviadas ao anúncio."
            : "O anúncio está igual ao rascunho."}
        </span>
      </p>}
    </Card>

    {product ? <>
      <Card className="mb-5">
        <h2>2. Conteúdo</h2>
        <p className="text-sm text-muted-foreground mb-4">
          Pode ficar incompleto enquanto você prepara o anúncio para {channels[channel]}.
        </p>
        <div className="grid sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2"><label htmlFor="draft-title">Título</label>
            <Input id="draft-title" maxLength={300} value={title} onChange={(e) => setTitle(e.target.value)} />
            {channel === "mercado_livre" && categoria?.max_title_length && <p
              className={`text-xs mt-1 ${title.length > categoria.max_title_length ? "text-destructive" : "text-muted-foreground"}`}>
              {title.length} de {categoria.max_title_length} caracteres aceitos pela categoria
            </p>}</div>
          <div className="sm:col-span-2"><label htmlFor="draft-description">Descrição</label>
            <textarea id="draft-description" rows={8} value={description}
              onChange={(e) => setDescription(e.target.value)} className="w-full rounded-md border bg-background p-3" /></div>
          <div><label htmlFor="draft-price">Preço (R$)</label>
            <Input id="draft-price" type="number" inputMode="decimal" min="0" step="0.01" value={price}
              onChange={(e) => setPrice(e.target.value)} /></div>
          <div><label htmlFor="draft-condition">Condição</label>
            <select id="draft-condition" value={condition} onChange={(e) => setCondition(e.target.value)}>
              <option value="">A definir</option><option value="new">Novo</option>
              <option value="used">Usado</option><option value="reconditioned">Recondicionado</option>
            </select></div>
          <div><label htmlFor="draft-brand">Marca</label>
            <Input id="draft-brand" maxLength={100} value={brand} onChange={(e) => setBrand(e.target.value)} /></div>
          <div><label htmlFor="draft-model">Modelo</label>
            <Input id="draft-model" maxLength={100} value={model} onChange={(e) => setModel(e.target.value)} /></div>
        </div>
      </Card>

      <Card className="mb-5">
        <h2>3. Fotos</h2>
        <p className="text-sm text-muted-foreground mb-4">
          Toque na foto para usar ou tirar do anúncio. A primeira marcada é a capa. Para mudar a ordem, arraste
          a foto sobre outra (no computador) ou use as setas. JPG, PNG ou WebP, até 10 MB cada; escolha ou solte várias fotos de uma vez.
        </p>
        <label htmlFor="photo-file"
          className={`flex items-center justify-center gap-2 rounded-lg border border-dashed min-h-14 px-4 text-sm cursor-pointer hover:bg-muted ${busy ? "opacity-50 pointer-events-none" : ""}`}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => { e.preventDefault(); void upload(Array.from(e.dataTransfer.files)); }}>
          <ImagePlus size={18} aria-hidden /> Adicionar fotos do produto (várias de uma vez)
        </label>
        <input id="photo-file" type="file" multiple className="sr-only" accept="image/jpeg,image/png,image/webp"
          disabled={busy} onChange={(e) => {
            const files = Array.from(e.target.files ?? []);
            if (files.length) void upload(files);
            e.target.value = "";
          }} />
        {images.length ? <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 mt-4">
          {exibidas.map((image) => {
            const position = selected.indexOf(image.id);
            const usada = position >= 0;
            return <li key={image.id}
              className={`rounded-lg border-2 p-1.5 ${usada ? "border-primary" : "border-transparent bg-muted/40"} ${
                arrastando === image.id ? "opacity-40" : ""} ${sobre === image.id && arrastando !== image.id ? "ring-2 ring-primary ring-offset-2" : ""}`}
              draggable={usada}
              onDragStart={(e) => { if (!usada) return; setArrastando(image.id); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", image.id); }}
              onDragOver={(e) => { if (arrastando && usada) { e.preventDefault(); setSobre(image.id); } }}
              onDragLeave={() => setSobre((atual) => (atual === image.id ? null : atual))}
              onDrop={(e) => { e.preventDefault(); if (arrastando && usada) reordenar(arrastando, image.id); setArrastando(null); setSobre(null); }}
              onDragEnd={() => { setArrastando(null); setSobre(null); }}>
              <button type="button" aria-pressed={usada}
                aria-label={usada ? `Tirar a foto ${position + 1} do anúncio` : "Usar esta foto no anúncio"}
                className="relative block w-full cursor-pointer rounded-md overflow-hidden"
                onClick={() => setSelected((before) =>
                  usada ? before.filter((id) => id !== image.id) : [...before, image.id])}>
                <img src={imageUrl(image.id)} alt={image.alt_text || `Foto do produto ${product.name}`}
                  className={`w-full aspect-square object-contain bg-background ${usada ? "" : "opacity-60"}`} draggable={false} />
                <span className={`absolute top-1.5 left-1.5 rounded-full px-2 py-0.5 text-xs font-semibold ${
                  usada ? "bg-primary text-primary-foreground" : "bg-card text-muted-foreground border"}`}>
                  {usada ? (position === 0 ? "Capa" : `${position + 1}ª`) : "Não usada"}
                </span>
              </button>
              {usada && <div className="flex justify-center gap-2 mt-1.5">
                <Button size="sm" variant="outline" type="button" aria-label="Mover foto para antes"
                  disabled={position === 0} onClick={() => move(image.id, -1)}><ChevronLeft size={16} aria-hidden /></Button>
                <Button size="sm" variant="outline" type="button" aria-label="Mover foto para depois"
                  disabled={position === selected.length - 1} onClick={() => move(image.id, 1)}><ChevronRight size={16} aria-hidden /></Button>
              </div>}
            </li>;
          })}
        </ul> : <Empty>Nenhuma foto cadastrada para este produto.</Empty>}
        {images.length > 0 && <p className="text-sm text-muted-foreground mt-3" aria-live="polite">
          {selected.length} de {images.length} foto{images.length === 1 ? "" : "s"} no anúncio
        </p>}
      </Card>

      <Card className="mb-5">
        <h2>4. Categoria{channel === "mercado_livre" ? " e atributos" : ""}</h2>
        <div className="grid sm:grid-cols-2 gap-4">
          {channel === "mercado_livre" ? <CategoriaEAtributos
            titulo={title} categoryId={categoryId} onCategoria={setCategoryId}
            atributos={attributes} onAtributos={setAttributes} onInfo={setCategoria} />
          : <div><label htmlFor="draft-category">Código da categoria no canal</label>
            <Input id="draft-category" maxLength={80} value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)} /></div>}
        </div>
      </Card>

      {/* ações sempre à mão: no celular a barra fica presa ao pé da tela */}
      <div className="sticky bottom-0 z-20 -mx-4 sm:mx-0 border-t sm:border bg-background/95 backdrop-blur px-4 py-3 sm:rounded-xl sm:bg-card sm:p-4 mb-5">
        <FormActions>
          {channel === "mercado_livre" && !publicado && <Button disabled={busy}
            onClick={() => void validar()}>{busy ? "Aguarde…" : "Salvar e validar no Mercado Livre"}</Button>}
          {channel === "mercado_livre" && publicado && <Button disabled={busy}
            onClick={() => void enviar()}>{busy ? "Enviando…" : "Salvar e enviar ao Mercado Livre"}</Button>}
          <Button variant={channel === "mercado_livre" ? "outline" : "default"} disabled={busy} onClick={() => void save()}>
            {busy && channel !== "mercado_livre" ? "Salvando…" : "Salvar rascunho"}
          </Button>
        </FormActions>
        {channel === "mercado_livre" && <p className="text-xs text-muted-foreground mt-2 hidden sm:block">
          {publicado
            ? "Enviar atualiza no anúncio o preço, as fotos, os atributos e a descrição. Categoria e estoque não mudam por aqui."
            : "Validar confere o rascunho e simula a publicação no Mercado Livre sem criar o anúncio."}
        </p>}
        {/* o erro também aparece no topo, mas aqui fica à vista de quem acabou de clicar */}
        {error && <p role="alert" className="text-sm text-destructive mt-2 whitespace-pre-wrap">{error}</p>}
      </div>

      {(relatorio || publicacao || podePublicar) && <Card className="mb-5">
        <h2>Resultado</h2>
        {relatorio && <RelatorioValidacao relatorio={relatorio} />}
        {podePublicar && !confirmando && <FormActions className="mt-4">
          <Button disabled={busy} onClick={() => setConfirmando(true)}>Publicar no Mercado Livre</Button>
        </FormActions>}
        {podePublicar && confirmando && <div role="alertdialog" aria-labelledby="confirma-titulo"
          aria-describedby="confirma-texto" className="rounded-lg border border-primary p-4 mt-4">
          <p id="confirma-titulo" className="font-semibold mb-1">Publicar de verdade?</p>
          <p id="confirma-texto" className="text-sm mb-3">
            O anúncio fica ativo no Mercado Livre com {selected.length} foto{selected.length === 1 ? "" : "s"},
            preço de {brl(price || 0)} e o estoque atual do produto como quantidade disponível. Para tirar
            do ar depois, é pelo painel do Mercado Livre.
          </p>
          <FormActions>
            <Button disabled={busy} onClick={() => void publicar()}>
              {busy ? "Publicando…" : "Confirmar publicação"}
            </Button>
            <Button variant="outline" disabled={busy} onClick={() => setConfirmando(false)}>Cancelar</Button>
          </FormActions>
        </div>}
        {publicacao && <div role="status" className="rounded-lg border border-[var(--success)] p-4 mt-4">
          <p className="font-semibold">
            {publicacao.acao === "publicado" ? "Publicado no Mercado Livre" : "Anúncio atualizado"}: {publicacao.item_id}
          </p>
          <p className="text-sm">
            {publicacao.fotos} foto{publicacao.fotos === 1 ? "" : "s"}
            {publicacao.acao === "atualizado" && ` (${publicacao.fotos_novas} nova${publicacao.fotos_novas === 1 ? "" : "s"})`}
            {publicacao.acao === "publicado" && publicacao.estoque !== null &&
              `, ${publicacao.estoque} unidade${publicacao.estoque === 1 ? "" : "s"} disponíve${publicacao.estoque === 1 ? "l" : "is"}`}
            {publicacao.status ? ` · situação: ${publicacao.status}` : ""}.
            {publicacao.acao === "publicado" && " A sincronização de estoque fica desligada até você ligar em Integrações."}
          </p>
          {publicacao.permalink && <a className="inline-block underline text-sm py-2" href={publicacao.permalink}
            target="_blank" rel="noopener noreferrer">Ver o anúncio no Mercado Livre</a>}
          {publicacao.avisos.map((a, i) => <p key={i} className="text-sm mt-1">! {a}</p>)}
        </div>}
      </Card>}
    </> : <p className="text-muted-foreground mb-5">Escolha um produto acima para preparar o anúncio.</p>}

    {viewing && (
      <DetailDialog
        title={viewing.title || "Sem título"}
        subtitle={`${viewing.product_name} · ${viewing.product_sku}`}
        onClose={() => setViewing(null)}
        actions={<ListAction showText kind="edit" label="Editar rascunho" onClick={() => editarRascunho(viewing)} />}
      >
        <DetailList
          items={[
            ["Canal", channels[viewing.channel]],
            [
              "Situação",
              viewing.published_item_id
                ? `Publicado · ${viewing.published_item_id}${viewing.pending_changes ? " · alterações não enviadas" : ""}`
                : "Rascunho",
            ],
            ["Preço", viewing.price ? brl(viewing.price) : ""],
            ["Marca", viewing.brand],
            ["Modelo", viewing.model],
            ["Condição", viewing.condition],
            ["Fotos", viewing.image_ids.length ? String(viewing.image_ids.length) : ""],
          ]}
        />
        {viewing.description && <p className="text-sm whitespace-pre-line">{viewing.description}</p>}
      </DetailDialog>
    )}
    {drafts.length > 0 && <Card>
      <h2>Rascunhos salvos</h2>
      <ListToolbar activeCount={draftList.activeFilterCount}>
        <SearchBox value={draftList.search} onChange={draftList.setSearch} placeholder="Produto, código ou título…" />
        <FilterSelect
          label="Canal"
          value={draftList.filters.channel ?? ""}
          onChange={(v) => draftList.setFilter("channel", v)}
          options={Object.entries(channels)}
        />
        <FilterSelect
          label="Situação"
          value={draftList.filters.status ?? ""}
          onChange={(v) => draftList.setFilter("status", v)}
          options={[["published", "Publicados"], ["draft", "Só rascunho"]]}
        />
        <SortSelect columns={draftColumns} sort={draftList.sort} onChange={draftList.setSort} />
        <ClearFilters visible={draftList.hasActiveFilters} onClick={draftList.clear} />
      </ListToolbar>
      {!draftList.visible?.length && (draftList.hasActiveFilters
        ? <Empty onClear={draftList.clear} />
        : <Empty>Nenhum rascunho ainda. Escolha um produto acima para preparar o primeiro.</Empty>)}
      <div className="overflow-auto"><table className="data-table">
        <thead><tr>
          <SortableTh label="Produto" sortKey="product" sort={draftList.sort} onSort={draftList.toggle} />
          <SortableTh label="Canal" sortKey="channel" sort={draftList.sort} onSort={draftList.toggle} />
          <SortableTh label="Título" sortKey="title" sort={draftList.sort} onSort={draftList.toggle} />
          <SortableTh label="Situação" sortKey="status" sort={draftList.sort} onSort={draftList.toggle} />
          <th><span className="sr-only">Ações</span></th>
        </tr></thead>
        <tbody>{(draftList.visible ?? []).map((item) => <tr key={item.id} {...rowOpen(() => setViewing(item))}>
          <td data-role="title"><div className="flex items-start gap-3"><ProductThumb imageId={item.cover_image} />
            <RowTitle onOpen={() => setViewing(item)}>{item.product_name}<span className="block text-xs text-muted-foreground font-normal">{item.product_sku}</span></RowTitle></div></td>
          <td data-label="Canal">{channels[item.channel]}</td>
          <td data-label="Título">{item.title || "Sem título"}</td>
          <td data-label="Situação">{item.published_item_id ? (
            <span className="inline-flex flex-col items-end sm:items-start gap-1">
              <StatusBadge status="published" />
              <span className="text-xs text-muted-foreground">
                {item.published_item_id}{item.pending_changes ? " · alterações não enviadas" : ""}
              </span>
            </span>
          ) : <StatusBadge status="draft" />}</td>
          <td data-role="actions"><ListAction kind="edit" label="Editar rascunho" onClick={() => editarRascunho(item)} /></td>
        </tr>)}</tbody></table></div>
    </Card>}
  </>;
}
