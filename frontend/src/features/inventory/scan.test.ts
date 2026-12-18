import { describe, expect, it } from "vitest";
import { fromDetector, gtinError, normalizeGtin, purchaseDefaults } from "./scan";

/* Spec 074: mesmos casos do backend (apps/catalog/tests/test_gtin.py). */
describe("código de barras", () => {
  it("aceita códigos válidos de 8, 12, 13 e 14 dígitos", () => {
    for (const code of ["7891000100103", "4006381333931", "96385074", "036000291452", "10012345678902"]) {
      expect(gtinError(code)).toBeNull();
    }
  });
  it("074-C2: recusa letra, tamanho e dígito verificador", () => {
    expect(gtinError("78910001A0103")).toContain("apenas números");
    expect(gtinError("12345")).toContain("8, 12, 13 ou 14");
    expect(gtinError("7891000100104")).toContain("verificador");
    expect(gtinError("")).toContain("apenas números");
  });
  it("tira espaços e hífens", () => {
    expect(normalizeGtin(" 789-1000 100103 ")).toBe("7891000100103");
  });
});

describe("valores iniciais da compra (074-C3)", () => {
  it("usa fornecedor e custo da última compra", () => {
    expect(purchaseDefaults({ supplier: "Atual", unit_cost: "12.50" }, "9.00")).toEqual({
      quantity: "1", supplier: "Atual", unit_cost: "12.50",
    });
  });
  it("sem compra anterior: fornecedor em branco e o custo de referência do produto", () => {
    expect(purchaseDefaults(null, "9.00")).toEqual({ quantity: "1", supplier: "", unit_cost: "9.00" });
    expect(purchaseDefaults(undefined, null)).toEqual({ quantity: "1", supplier: "", unit_cost: "" });
  });
});

describe("leitura da câmera", () => {
  it("UPC-E vira UPC-A, com o mesmo dígito verificador", () => {
    // 04252614 (UPC-E) = 042100005264 (UPC-A)
    expect(fromDetector("04252614", "upc_e")).toBe("042100005264");
    expect(gtinError(fromDetector("04252614", "upc_e"))).toBeNull();
  });
  it("EAN-13 vem como está", () => {
    expect(fromDetector("7891000100103", "ean_13")).toBe("7891000100103");
  });
});
