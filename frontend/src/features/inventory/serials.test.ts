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
    expect(acceptSerial("AB 12", null)).toBeNull();
  });
  it("075: a câmera ignora qualquer código de produto válido e link", () => {
    // o caso real: UPC da caixa do controle, lido como número de série
    expect(acceptSerial("900021505990", null)).toBeNull();
    expect(acceptSerial("7891000100103", null)).toBeNull();
    expect(acceptSerial("17891000100100", null)).toBeNull();
    expect(acceptSerial("https://exemplo.com/manual", null)).toBeNull();
    expect(acceptSerial("www.exemplo.com", null)).toBeNull();
    // número que não fecha o dígito verificador, ou de outro tamanho, passa
    expect(acceptSerial("900021505991", null)).toBe("900021505991");
    expect(acceptSerial("2203154871", null)).toBe("2203154871");
    expect(acceptSerial("LUM-LUA-0001", null)).toBe("LUM-LUA-0001");
  });
});
