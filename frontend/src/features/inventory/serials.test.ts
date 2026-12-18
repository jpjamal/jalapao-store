import { describe, expect, it } from "vitest";
import { acceptSerial, normalizeSerial, serialError } from "./serials";

/* Specs 075 e 076: mesmos casos do backend (apps/inventory/tests/test_numeros_de_serie.py). */
describe("número de série", () => {
  it("075-C7: normaliza", () => {
    expect(normalizeSerial("  ab12-cd/3 \n")).toBe("AB12-CD/3");
  });
  it("075-C7: recusa vazio, espaço no meio, tamanho e controle", () => {
    expect(serialError("")).toContain("Informe");
    expect(serialError("AB 12")).toContain("espaço");
    expect(serialError("A".repeat(65))).toContain("64");
    expect(serialError("AB\u000012")).toContain("caractere");
    expect(serialError("A".repeat(64))).toBeNull();
  });
  it("075: a leitura ignora o código de barras do próprio produto", () => {
    expect(acceptSerial("7891000100103", "7891000100103")).toBeNull();
    expect(acceptSerial("036000291452", "0036000291452")).toBeNull();
    expect(acceptSerial("sn-001", "7891000100103")).toBe("SN-001");
    expect(acceptSerial("7891000100103", null)).toBe("7891000100103");
    expect(acceptSerial("AB 12", null)).toBeNull();
  });
});
