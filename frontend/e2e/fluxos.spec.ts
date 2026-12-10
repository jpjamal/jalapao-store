/* Spec 049-C6: login, registrar venda, receber, cancelar, e cada tela do menu em 375 e 1366 px sem erro no console
   e sem rolagem lateral. Só local, contra o `docker compose` (ver o README do frontend). */
import { expect, test, type Page } from "@playwright/test";

const USER = process.env.E2E_USER || "";
const PASSWORD = process.env.E2E_PASSWORD || "";

const TELAS = [
  "", "produtos", "categorias", "insumos", "estoque", "entradas", "vendas", "caixa",
  "anuncios", "pesquisa-precos", "integracoes", "ferramentas",
];

test.skip(!USER || !PASSWORD, "Defina E2E_USER e E2E_PASSWORD (usuário de teste do banco local).");

async function entrar(page: Page) {
  await page.goto("login");
  await page.getByLabel("Usuário").fill(USER);
  await page.getByLabel("Senha").fill(PASSWORD);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByRole("heading", { name: "Visão geral" })).toBeVisible();
}

/* produto com 3 unidades em estoque, criado pela API de dentro da página: o BFF só aceita chamada com a origem
   do próprio app (proteção contra outro site usando a sessão), como faz a tela */
async function produtoComEstoque(page: Page, nome: string) {
  const api = (path: string, data: unknown) =>
    page.evaluate(
      async ({ path, data }) => {
        const res = await fetch(`/jalapao-store/api/${path}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        });
        return { ok: res.ok, body: await res.text() };
      },
      { path, data },
    );
  const criado = await api("products", { name: nome, sale_price: "25.00", cost_price: "10.00" });
  expect(criado.ok, criado.body).toBeTruthy();
  const produto = JSON.parse(criado.body);
  const ajuste = await api("movements", {
    product: produto.id, delta: 3, reason: "Contagem de inventário", unit_cost: "10.00",
  });
  expect(ajuste.ok, ajuste.body).toBeTruthy();
  return produto;
}

test("login, registrar venda, receber e cancelar", async ({ page }) => {
  await entrar(page);
  const nome = `E2E caneca ${Date.now()}`;
  await produtoComEstoque(page, nome);

  await page.goto("vendas");
  await page.getByRole("button", { name: "Nova venda" }).click();
  await page.getByRole("combobox", { name: "Produto" }).fill(nome);
  await page.getByRole("option", { name: nome }).click();
  // spec 059: produto nunca vendido vem com o preço do cadastro e precisa ser conferido
  await expect(page.getByLabel("Preço unitário (R$)")).toHaveValue("25.00");
  await expect(page.getByText("Preço do cadastro (produto ainda não vendido)")).toBeVisible();
  await page.getByRole("checkbox", { name: "Conferi o preço" }).check();
  const referencia = `E2E-${Date.now()}`;
  await page.getByLabel("Referência / número do pedido").fill(referencia);
  await page.getByRole("button", { name: "Confirmar venda e baixar estoque" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Venda registrada" })).toBeVisible();

  await page.getByRole("searchbox").fill(referencia);
  const linha = page.getByRole("row").filter({ hasText: referencia });
  await expect(linha).toHaveCount(1);
  await linha.getByRole("button", { name: "Marcar como recebida" }).click();
  // a janela pergunta "Recebido em" (spec 044); hoje já vem preenchido
  await expect(page.getByLabel("Recebido em")).toHaveValue(new Date().toLocaleDateString("en-CA"));
  await page.getByRole("button", { name: "Confirmar recebimento" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Recebimento registrado." })).toBeVisible();

  // confirmação na janela da loja, não no window.confirm (spec 046)
  await linha.getByRole("button", { name: "Cancelar venda" }).click();
  const janela = page.getByRole("dialog", { name: "Cancelar venda?" });
  await expect(janela).toBeVisible();
  await janela.getByRole("button", { name: "Cancelar venda" }).click();
  await expect(janela).toBeHidden();
  await expect(page.getByRole("status").filter({ hasText: "Venda cancelada e estoque reposto." })).toBeVisible();
  await expect(linha).toContainText("Cancelada");
});

for (const largura of [375, 1366]) {
  test(`todas as telas do menu em ${largura} px, sem erro no console nem rolagem lateral`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const erros: string[] = [];
    // falha de JavaScript e erro do servidor (5xx) reprovam; resposta 4xx esperada (ex.: marketplace sem conta
    // conectada no banco local) só gera o aviso do navegador "Failed to load resource", que não conta
    page.on("console", (msg) => {
      if (msg.type() === "error" && !msg.text().startsWith("Failed to load resource"))
        erros.push(`${page.url()}: ${msg.text()}`);
    });
    page.on("response", (res) => {
      if (res.status() >= 500) erros.push(`${res.status()} ${res.url()}`);
    });
    page.on("pageerror", (err) => erros.push(`${page.url()}: ${err.message}`));
    await entrar(page);
    for (const tela of TELAS) {
      await page.goto(tela);
      await expect(page.locator("main h1").first()).toBeVisible();
      // mede depois que os dados chegam: número grande que estoura o cartão só aparece com eles
      await page.waitForLoadState("networkidle");
      const lateral = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
      if (lateral) erros.push(`rolagem lateral em /${tela}`);
    }
    // junta tudo e reprova no fim, para a falha mostrar todas as telas com problema de uma vez
    expect(erros).toEqual([]);
  });
}

/* Spec 047-C1/C4: no celular os filtros ficam atrás de "Filtros (n)", com o foco no primeiro filtro ao abrir. */
test("filtros recolhidos no celular", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await entrar(page);
  await page.goto("vendas");
  const botao = page.getByRole("button", { name: /^Filtros/ });
  await expect(botao).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByLabel("Canal")).toBeHidden();
  await expect(page.getByRole("searchbox")).toBeVisible();
  await botao.click();
  await expect(botao).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByLabel("Canal")).toBeFocused();
  await page.getByLabel("Canal").selectOption("direct");
  await expect(page.getByRole("button", { name: "Filtros (1)" })).toBeVisible();
});
