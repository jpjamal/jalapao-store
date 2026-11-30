"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { api } from "@/shared/api/client";
import {
  brl, calcular, composicaoCusto, horasTexto, type Entradas3D,
} from "@/features/tools/lib/custo3d";
import { FilamentLines, linesToCalc, type FilamentLine } from "@/features/catalog/components/filament-lines";
import {
  ComponentLines, componentsPayload, componentsToCalc, type ComponentLine,
} from "@/features/catalog/components/component-lines";
import { allSupplies } from "@/features/supplies/api";
import { useLoad } from "@/shared/hooks/use-api";
import { type Supply } from "@/features/supplies/types";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Card } from "@/shared/ui/card";
import { ErrorMessage } from "@/shared/components/feedback";
import { PageHeader } from "@/shared/components/page-header";
import { ChartCard } from "@/shared/components/charts/chart-card";
import { CompositionBar, CompositionTable } from "@/shared/components/charts/composition-bar";

/* A conta vive em lib/ferramentas/custo3d.ts e é a mesma de antes.
   Esta tela só coleta os números e mostra o resultado. */

const CHAVE = "jalapao_impressao3d";

const vazio: Entradas3D = {
  precoKg: "115",
  gramas: "",
  consumo: "200",
  horas: "",
  minutos: "",
  kwh: "1.56",
  maoDeObra: "",
  custoFixo: "",
  margem: "100",
};

/* o que descreve a impressora, e não a peça: volta preenchido na próxima visita */
const daMaquina = ["precoKg", "consumo", "kwh"] as const;

const campos: {
  chave: keyof Entradas3D;
  rotulo: string;
  dica?: string;
  passo?: string;
}[] = [
  { chave: "precoKg", rotulo: "Filamento (R$ por kg)", passo: "0.01" },
  { chave: "gramas", rotulo: "Peso da peça (g)", passo: "0.1" },
  { chave: "consumo", rotulo: "Consumo da impressora (W)", passo: "1" },
  { chave: "horas", rotulo: "Tempo — horas", passo: "1" },
  { chave: "minutos", rotulo: "Tempo — minutos", passo: "1" },
  { chave: "kwh", rotulo: "Energia (R$ por kWh)", passo: "0.0001" },
  { chave: "maoDeObra", rotulo: "Mão de obra (R$)", passo: "0.01" },
  { chave: "custoFixo", rotulo: "Custos fixos (R$)", passo: "0.01" },
  { chave: "margem", rotulo: "Margem de lucro (%)", passo: "1" },
];

const paraApi = {
  precoKg: "filament_price_kg",
  gramas: "weight_g",
  consumo: "power_w",
  horas: "hours",
  minutos: "minutes",
  kwh: "energy_price_kwh",
  maoDeObra: "labor_cost",
  custoFixo: "fixed_cost",
  margem: "markup_percent",
} as const;

const NO_SUPPLIES: Supply[] = [];

export default function Impressao3D() {
  const [entradas, setEntradas] = useState<Entradas3D>(vazio);
  const [nome, setNome] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [aviso, setAviso] = useState("");
  const [erro, setErro] = useState("");
  // filamentos cadastrados (spec 024): a peça pode ser multicolor, com uma linha por filamento
  // sem insumos a calculadora continua (lista vazia); só a resposta da última chamada entra (spec 049)
  const supplies = useLoad<Supply[]>("supplies:all", (signal) => allSupplies(signal)).data ?? NO_SUPPLIES;
  const [filLines, setFilLines] = useState<FilamentLine[]>([]);
  // componentes da peça (spec 041): LED, parafuso; somam no custo
  const [parts, setParts] = useState<ComponentLine[]>([]);
  const comLinhas = filLines.length > 0;

  // valores da impressora ficam guardados neste navegador; a peça não
  useEffect(() => {
    try {
      const cru = localStorage.getItem(CHAVE);
      // lido depois de montar, para o HTML do servidor e o do navegador serem iguais
      // eslint-disable-next-line react-hooks/set-state-in-effect -- ver o comentário acima
      if (cru) setEntradas((e) => ({ ...e, ...JSON.parse(cru) }));
    } catch {
      /* navegador sem localStorage: segue com os padrões */
    }
  }, []);

  const trocar = (chave: keyof Entradas3D, valor: string) => {
    setEntradas((e) => {
      const novo = { ...e, [chave]: valor };
      if ((daMaquina as readonly string[]).includes(chave)) {
        try {
          localStorage.setItem(
            CHAVE,
            JSON.stringify(
              Object.fromEntries(daMaquina.map((k) => [k, novo[k]])),
            ),
          );
        } catch {
          /* sem localStorage, só não guarda */
        }
      }
      return novo;
    });
  };

  const r = useMemo(
    () =>
      calcular({
        ...entradas,
        filamentos: linesToCalc(filLines, supplies),
        componentes: componentsToCalc(parts, supplies),
      }),
    [entradas, filLines, parts, supplies],
  );

  async function salvar() {
    if (!nome.trim()) {
      setErro("Informe o nome do produto.");
      return;
    }
    setSalvando(true);
    setErro("");
    setAviso("");
    try {
      // com linhas, o peso e o preço por kg vêm delas e o servidor calcula
      const printing = {
        ...Object.fromEntries(
          Object.entries(paraApi)
            .filter(([meu]) => !(comLinhas && ["precoKg", "gramas"].includes(meu)))
            .map(([meu, deles]) => [deles, Number(entradas[meu as keyof Entradas3D] || 0)]),
        ),
        filaments: filLines.map((l) => ({ filament: l.filament, grams: l.grams })),
        components: componentsPayload(parts),
      };
      await api("products", {
        method: "POST",
        body: JSON.stringify({
          name: nome.trim(),
          printing,
        }),
      });
      setAviso(`"${nome.trim()}" entrou no catálogo da loja.`);
      setNome("");
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setSalvando(false);
    }
  }

  const linhas: [string, string, string?][] = [
    ["Filamento", brl(r.filamento), `${Number(r.gramasTotal.toFixed(3))} g`],
    ...(parts.length ? [["Componentes", brl(r.componentes)] as [string, string]] : []),
    ["Energia", brl(r.energia), `${r.kwhGastos.toFixed(3)} kWh`],
    ["Mão de obra", brl(r.maoDeObra)],
    ["Custos fixos", brl(r.custoFixo)],
  ];

  return (
    <>
      <PageHeader
        back={{ href: "/ferramentas", label: "Ferramentas" }}
        eyebrow="Ferramentas · simulação"
        title="Custo de impressão 3D"
        description="Filamento, energia, tempo e margem. A mesma conta que o catálogo usa para sugerir o preço de uma peça."
      />

      <div className="grid lg:grid-cols-[1fr_380px] gap-6 items-start">
        <Card>
          <h2>Dados da peça e da impressora</h2>
          <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {campos
              .filter((c) => !(comLinhas && ["precoKg", "gramas"].includes(c.chave)))
              .map((c) => (
              <div key={c.chave}>
                <label htmlFor={c.chave}>{c.rotulo}</label>
                <Input
                  id={c.chave}
                  type="number"
                  min="0"
                  step={c.passo}
                  inputMode="decimal"
                  value={String(entradas[c.chave] ?? "")}
                  onChange={(e) => trocar(c.chave, e.target.value)}
                />
              </div>
            ))}
          </div>
          <FilamentLines lines={filLines} onChange={setFilLines} supplies={supplies} />
          <ComponentLines lines={parts} onChange={setParts} supplies={supplies} />
          {comLinhas && (
            <p className="text-sm text-muted-foreground">
              Peso e custo do filamento vêm das linhas acima.
            </p>
          )}
          <p className="text-sm text-muted-foreground mt-4">
            Filamento, consumo e preço do kWh ficam guardados neste navegador —
            na próxima peça já vêm preenchidos. O tempo entra em horas e minutos
            separados de propósito: 4 h 30 não é 4,30.
          </p>
        </Card>

        <Card>
          <h2>Resultado</h2>
          {!r.completo && (
            <p className="text-sm text-muted-foreground mb-4">
              Preencha filamento, peso, consumo, tempo e energia para a conta
              fechar.
            </p>
          )}
          <dl className="grid grid-cols-2 gap-y-3 mb-5">
            {linhas.map(([rotulo, valor, extra]) => (
              <div key={rotulo} className="contents">
                <dt className="text-muted-foreground text-sm self-center">
                  {rotulo}
                  {extra ? (
                    <span className="block text-xs opacity-70">{extra}</span>
                  ) : null}
                </dt>
                <dd className="money text-right">{valor}</dd>
              </div>
            ))}
            <div className="contents">
              <dt className="text-muted-foreground text-sm self-center">
                Tempo de impressão
              </dt>
              <dd className="money text-right">{horasTexto(r.tempoHoras)}</dd>
            </div>
          </dl>
          <div className="border-t pt-4 grid grid-cols-2 gap-y-3">
            <span className="text-muted-foreground text-sm self-center">
              Custo total
            </span>
            <span className="money text-right text-lg">
              {brl(r.custoTotal)}
            </span>
            <span className="text-muted-foreground text-sm self-center">
              Lucro
            </span>
            <span className="money text-right">{brl(r.lucro)}</span>
            <span className="text-sm self-center font-semibold">
              Preço sugerido
            </span>
            <span className="money text-right text-2xl text-primary">
              {brl(r.precoFinal)}
            </span>
          </div>
        </Card>
      </div>

      {r.precoFinal > 0 && (
        <div className="mt-6">
          <ChartCard
            title="Do que é feito o custo"
            subtitle={`Preço sugerido de ${brl(r.precoFinal)} repartido em custos e margem`}
            summary={(() => {
              const maior = composicaoCusto(r).filter((p) => p.kind === "cost").sort((x, y) => y.value - x.value)[0];
              return `Preço sugerido de ${brl(r.precoFinal)}: ${maior ? `${maior.label.toLowerCase()} é o maior custo (${brl(maior.value)})` : "sem custos"} e a margem é ${brl(r.lucro)}.`;
            })()}
            table={<CompositionTable parts={composicaoCusto(r)} total={r.precoFinal} totalLabel="Preço sugerido" />}
          >
            <CompositionBar parts={composicaoCusto(r)} total={r.precoFinal} totalLabel="Preço sugerido" />
          </ChartCard>
        </div>
      )}

      <Card className="mt-6">
        <h2>Guardar no catálogo</h2>
        <p className="text-muted-foreground mb-4">
          Salva a peça como produto de impressão 3D com estes parâmetros. O
          estoque começa em zero — a quantidade entra depois, em compras e
          produção.
        </p>
        <ErrorMessage message={erro} />
        {aviso && (
          <p
            role="status"
            className="border border-[var(--success)] text-[var(--success)] rounded-md p-3 mb-4"
          >
            {aviso}{" "}
            <Link href="/produtos" className="font-semibold underline">
              ver no catálogo
            </Link>
          </p>
        )}
        <div className="flex flex-col sm:flex-row sm:flex-wrap gap-3 sm:items-end">
          <div className="grow sm:min-w-60">
            <label htmlFor="nomeProduto">Nome do produto</label>
            <Input
              id="nomeProduto"
              value={nome}
              maxLength={200}
              placeholder="Luminária Air Form"
              onChange={(e) => setNome(e.target.value)}
            />
          </div>
          <Button onClick={salvar} disabled={salvando || !r.completo}>
            {salvando ? "Salvando…" : "Salvar produto"}
          </Button>
        </div>
      </Card>
    </>
  );
}
