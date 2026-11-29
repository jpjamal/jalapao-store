/* Teste de ponta a ponta local (spec 049): roda contra o `docker compose` da raiz, com banco descartável.
   Usuário e senha vêm do ambiente (E2E_USER, E2E_PASSWORD), nunca do código. Ver o README do frontend. */
import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: process.env.E2E_BASE_URL || "http://localhost:8080/jalapao-store/",
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
