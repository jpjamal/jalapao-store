/* Parte de uma barra de composição (spec 053): quanto de um total vai para cada coisa. `loss` é prejuízo: fica além
   do total, à direita, porque custo e taxas juntos passaram do preço. */
export type CompositionPart = {
  label: string;
  value: number;
  kind: "cost" | "fee" | "profit" | "loss";
};
