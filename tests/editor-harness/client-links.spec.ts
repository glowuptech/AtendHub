import { test, expect } from "@playwright/test";
import { emptyLinkPage, type LinkPageState } from "../../src/features/client-links/model";

test("edit and publish a client's page with categories, links and a live preview", async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 950 });
  let state: LinkPageState = {
    draft: emptyLinkPage("Clínica Exemplo", "00000000-0000-4000-8000-000000000001"),
    revision: 0, publishedSlug: null, media: {},
  };
  const actions: string[] = [];
  await page.route("**/api/clients/*/links", async route => {
    if (route.request().method() === "PUT") {
      const { action, draft, revision } = route.request().postDataJSON();
      expect(revision).toBe(state.revision);
      actions.push(action);
      state = { ...state, draft, revision: revision + 1,
        publishedSlug: action === "publish" ? draft.slug : state.publishedSlug };
    }
    await route.fulfill({ json: state });
  });

  await page.goto("/tests/editor-harness/index.html?client-profile");
  await page.getByRole("button", { name: "Links da bio", exact: true }).click();
  const editor = page.getByRole("region", { name: "Links da bio" });
  await editor.getByLabel("Arroba", { exact: true }).fill("@clinicaexemplo");
  await editor.getByLabel("Descrição", { exact: true }).fill("Conheça a clínica e agende uma consulta.");
  await editor.getByRole("button", { name: "Adicionar categoria", exact: true }).click();
  await editor.getByLabel("Título", { exact: true }).first().fill("Atendimento");
  await editor.getByRole("button", { name: "Adicionar botão com link", exact: true }).click();
  await expect(editor.getByLabel("Título", { exact: true }).last()).toBeFocused();
  await editor.getByLabel("Título", { exact: true }).last().fill("Agendar consulta");
  await editor.getByLabel("Link do botão (URL)", { exact: true }).fill("https://example.com/agenda");
  await editor.getByLabel("Formato dos botões").selectOption("square");
  const preview = editor.getByRole("complementary", { name: "Prévia da página de links" });
  await expect(preview.getByText("@clinicaexemplo")).toBeVisible();
  await expect(preview.getByRole("heading", { name: "Atendimento" })).toBeVisible();
  await expect(preview.getByText("Agendar consulta")).toBeVisible();

  await editor.getByRole("button", { name: "Salvar rascunho" }).click();
  await expect(editor.getByRole("status")).toHaveText("Rascunho salvo.");
  await expect(editor.getByRole("link", { name: "Abrir página" })).toHaveCount(0);
  await editor.getByRole("button", { name: "Publicar página" }).click();
  await expect(editor.getByRole("link", { name: "Abrir página" })).toHaveAttribute("href", /\/links\/clinica-exemplo$/);
  expect(actions).toEqual(["save", "publish"]);
  expect(state.draft.shape).toBe("square");
  if (process.env.ATENDHUB_LINKS_SCREENSHOT) await editor.screenshot({ path: process.env.ATENDHUB_LINKS_SCREENSHOT });
});
