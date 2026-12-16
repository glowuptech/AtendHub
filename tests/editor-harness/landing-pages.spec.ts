import { test, expect } from "@playwright/test";
import type { Entry } from "../../src/features/landing-pages/model";

test("cria uma oferta, edita pela prévia, publica e reabre o rascunho", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1480, height: 980 });
  let entries: Entry[] = [];
  await page.route("**/api/clients/*/landing-pages", (route) => {
    if (route.request().method() === "GET")
      return route.fulfill({ json: entries });
    const { id, draft, action, revision } = route.request().postDataJSON();
    const previous = entries.find((x) => x.id === id);
    expect(revision).toBe(previous?.revision ?? 0);
    const saved = {
      id,
      draft,
      revision: revision + 1,
      published_slug:
        action === "publish" ? draft.slug : (previous?.published_slug ?? null),
    };
    entries = [saved];
    return route.fulfill({ json: saved });
  });
  await page.goto("/tests/editor-harness/index.html?client-profile");
  await page
    .getByRole("button", { name: "Landing pages", exact: true })
    .click();
  await page.getByLabel("Template", { exact: true }).selectOption("Oferta");
  await page.getByRole("button", { name: "Criar página" }).click();
  const editor = page.getByRole("region", { name: "Editor de landing page" });
  await editor
    .getByRole("heading", { name: "Uma análise para sua clínica" })
    .click();
  await editor
    .getByRole("textbox", { name: "Conteúdo", exact: true })
    .fill("Análise de atendimento para clínicas");
  await editor
    .getByRole("complementary")
    .getByText("Quero contratar", { exact: true })
    .click();
  await editor
    .getByRole("textbox", { name: "URL HTTPS", exact: true })
    .fill("https://example.com/checkout");
  await editor.getByRole("button", { name: "Salvar rascunho" }).click();
  await expect(editor.getByRole("status")).toHaveText("Rascunho salvo.");
  await editor.getByRole("button", { name: "Publicar", exact: true }).click();
  await expect(editor.getByRole("status")).toHaveText("Página publicada.");
  await editor
    .locator("details[open]")
    .evaluateAll((nodes) => nodes.forEach((d) => d.removeAttribute("open")));
  if (process.env.LANDING_SHOTS) {
    await editor.screenshot({
      path: process.env.LANDING_SHOTS + "/landing-desktop.png",
    });
    await editor.getByRole("button", { name: "Ver celular" }).click();
    await editor
      .getByRole("complementary")
      .screenshot({ path: process.env.LANDING_SHOTS + "/landing-celular.png" });
  }
  await editor.getByRole("button", { name: "← Páginas" }).click();
  await page.getByRole("button", { name: "Editar", exact: true }).click();
  await expect(
    editor.getByRole("heading", {
      name: "Análise de atendimento para clínicas",
    }),
  ).toBeVisible();
});
