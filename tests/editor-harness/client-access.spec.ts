import { test, expect } from "@playwright/test";
test("agenda real e acessos com revelação explícita de senha", async ({
  page,
}) => {
  await page.goto("/tests/editor-harness/index.html?client-access");
  await page
    .getByLabel("Nome da plataforma", { exact: true })
    .fill("Agenda teste");
  await page
    .getByLabel("URL de agendamento", { exact: true })
    .fill("https://agenda.example/consulta");
  await page
    .getByRole("button", { name: "Salvar plataforma", exact: true })
    .click();
  await expect(
    page.getByRole("link", { name: "Abrir Agenda teste", exact: true }),
  ).toHaveAttribute("href", "https://agenda.example/consulta");
  await page
    .getByRole("button", { name: "Adicionar acesso", exact: true })
    .click();
  await page.getByLabel("Plataforma", { exact: true }).fill("Recepção");
  await page
    .getByLabel("Login ou e-mail", { exact: true })
    .fill("teste@example.com");
  await page.getByLabel("Senha", { exact: true }).fill("senha-de-teste");
  await page
    .getByRole("button", { name: "Salvar acesso", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Recepção", exact: true }),
  ).toBeVisible();
  await expect(page.getByText("senha-de-teste", { exact: true })).toHaveCount(
    0,
  );
  await page.reload();
  await expect(
    page.getByRole("link", { name: "Abrir Agenda teste", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Recepção", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Revelar senha", exact: true })
    .click();
  await expect(page.getByText("senha-de-teste", { exact: true })).toBeVisible();
  await page
    .getByRole("button", { name: "Ocultar senha", exact: true })
    .click();
  await expect(page.getByText("senha-de-teste", { exact: true })).toHaveCount(
    0,
  );
  await page.getByRole("button", { name: "Editar", exact: true }).click();
  await expect(
    page.getByLabel("Nova senha (deixe em branco para manter)"),
  ).toHaveValue("");
  await page.getByRole("button", { name: "Cancelar", exact: true }).click();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Excluir", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Recepção", exact: true }),
  ).toHaveCount(0);
});

test("organiza o onboarding em seções e preserva a resposta ao alternar", async ({ page }) => {
  await page.route("**/api/clients/*/onboarding", route => route.fulfill({ json: [] }));
  await page.route("**/api/clients/*/onboarding/brand-references", route => route.fulfill({ json: [] }));
  await page.goto("/tests/editor-harness/index.html?client-profile");
  await page.getByRole("button", { name: "Onboarding", exact: true }).click();
  const interview = page.getByRole("region", { name: "Entrevista da clínica" });
  const answer = interview.locator("textarea").first();
  await answer.fill("Resposta em rascunho");
  await expect(page.getByText("Referências de identidade visual")).toHaveCount(0);
  await page.getByRole("button", { name: "Identidade visual", exact: true }).click();
  await expect(page.getByText("Referências de identidade visual")).toBeVisible();
  await expect(answer).toBeHidden();
  await page.getByRole("button", { name: "Entrevista da clínica", exact: true }).click();
  await expect(answer).toHaveValue("Resposta em rascunho");
});

test("envia duas referências pela mesma seleção e abre uma prévia ampliada", async ({ page }) => {
  let uploads = 0;
  await page.route("**/api/clients/*/onboarding", route => route.fulfill({ json: [] }));
  await page.route("**/api/clients/*/onboarding/brand-references", route => {
    if (route.request().method() === "POST") {
      uploads++;
      return route.fulfill({ status: 201 });
    }
    return route.fulfill({ json: Array.from({ length: uploads }, (_, index) => ({
      id: String(index), url: "/tests/editor-harness/recognizable-background.png",
    })) });
  });
  await page.goto("/tests/editor-harness/index.html?client-profile");
  await page.getByRole("button", { name: "Onboarding", exact: true }).click();
  await page.getByRole("button", { name: "Identidade visual", exact: true }).click();
  await expect(page.getByRole("button", { name: "Adicionar imagens" })).toBeEnabled();
  await page.locator('input[type="file"][multiple]').setInputFiles([
    "tests/editor-harness/recognizable-background.png",
    "tests/editor-harness/recognizable-background-replacement.png",
  ]);
  await expect(page.getByRole("button", { name: /Ampliar referência/ })).toHaveCount(2);
  expect(uploads).toBe(2);
  await page.getByRole("button", { name: "Ampliar referência 2" }).click();
  await expect(page.getByRole("dialog", { name: "Referência de identidade visual 2" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
});

test("exibe identidade visual no onboarding de uma organização", async ({ page }) => {
  await page.route("**/api/clients/*/onboarding/brand-references", route => route.fulfill({ json: [
    { id: "referencia", url: "/tests/editor-harness/recognizable-background.png" },
  ] }));
  await page.goto("/tests/editor-harness/index.html?client-profile&organization-client");
  await page.getByRole("button", { name: "Onboarding", exact: true }).click();
  await expect(page.getByText("Referências de identidade visual")).toBeVisible();
  await expect(page.getByRole("button", { name: "Ampliar referência 1" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Diagnóstico", exact: true })).toHaveCount(0);
});
