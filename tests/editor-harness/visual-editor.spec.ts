import { test, expect } from "@playwright/test";
import { makePersistedPathForm } from "./path-fixture";
test("edita um percurso publicado, salva no formulário, clona a versão e preserva o cadastro", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1600, height: 980 });
  const source = makePersistedPathForm("snapshot");
  await page.addInitScript((f) => {
    if (!localStorage.getItem("editor-test-draft"))
      localStorage.setItem("editor-test-draft", JSON.stringify(f));
  }, source);
  await page.goto("/tests/editor-harness/index.html");
  const studio = page.locator('[aria-label="Mapa de perguntas"]');
  await expect(studio).toBeVisible();
  await expect(page.getByRole("button", { name: /^05 Caminhos$/ })).toHaveCount(0);
  const first = studio.locator("[data-flow-node]").first();
  await first.getByTitle("Configurar Manhã").click();
  await page.getByRole("dialog").getByLabel("Destino").selectOption("@end");
  await page
    .getByRole("dialog")
    .getByLabel("Evento Meta desta resposta")
    .fill("Schedule");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Fechar" })
    .click();
  const a = source.versions[0].steps[1];
  // This question lost its only incoming connection when the shortcut was created.
  const orphan = studio.locator('[data-flow-node="' + a.id + '"]');
  page.once("dialog", (d) => d.accept());
  await orphan.getByRole("button", { name: /Excluir / }).click();
  await page.getByRole("button", { name: "Desfazer exclusão" }).click();
  await expect(orphan).toBeVisible();
  page.once("dialog", (d) => d.accept());
  await orphan.getByRole("button", { name: /Excluir / }).click();
  await expect(
    page.getByRole("button", { name: "0 pendências" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Salvar rascunho", exact: true })
    .click();
  await expect(page.locator("p.notice")).toContainText("rascunho");
  await page.reload();
  await expect(studio.locator('[data-flow-node="' + a.id + '"]')).toHaveCount(
    0,
  );
  await page.getByRole("button", { name: "Salvar e publicar" }).click();
  await expect(page.locator("p.notice")).toContainText("publicado");
  await page.evaluate(() => {
    const published = JSON.parse(localStorage.getItem("editor-test-draft")!);
    localStorage.setItem(
      "public-test-form",
      JSON.stringify({ ...published, clinicName: "Clínica de teste" }),
    );
  });
  await page.getByRole("button", { name: "Editar em novo rascunho" }).click();
  await expect(
    page.getByRole("button", { name: "0 pendências" }),
  ).toBeVisible();
  await page.locator("summary").getByText("Histórico de versões", { exact: true }).click();
  await expect(page.getByText(/Versão 3 · Rascunho/)).toBeVisible();
  let submitted: Record<string, unknown> | null = null;
  await page.route("**/api/public/forms/*", (route) => {
    const body = route.request().postDataJSON();
    if (body.complete) submitted = body.answers;
    return route.fulfill({
      json: { ok: true, complete: true, leadId: crypto.randomUUID() },
    });
  });
  await page.goto("/tests/editor-harness/index.html?public-form");
  await page.getByRole("radio", { name: "Manhã" }).click();
  await page.getByLabel("Nome", { exact: false }).fill("Paciente de teste");
  await page.getByLabel("WhatsApp", { exact: false }).fill("11987654321");
  await expect(page.locator(".form-progress")).toContainText("100%");
  const bar = page.getByRole("progressbar", { name: "Progresso do formulário" });
  await expect(bar).toHaveAttribute("value", "2");
  await expect(bar).toHaveAttribute("max", "2");
  await page.getByRole("button", { name: "Enviar cadastro" }).click();
  await expect(
    page.getByRole("heading", { name: "Cadastro concluído" }),
  ).toBeVisible();
  expect(Object.keys(submitted ?? {})).toHaveLength(1);
});
test("move o cadastro acima da origem, mantém a posição salva e permite desconectar e religar", async ({
  page,
}) => {
  const fixture = makePersistedPathForm("draft");
  await page.addInitScript((f) => {
    if (!localStorage.getItem("editor-test-draft"))
      localStorage.setItem("editor-test-draft", JSON.stringify(f));
  }, fixture);
  await page.setViewportSize({ width: 1600, height: 980 });
  await page.goto("/tests/editor-harness/index.html");
  const surface = page.getByLabel("Mapa de perguntas"),
    lead = surface.locator('[data-flow-node="@contact"]');
  const rect = await surface.boundingBox(),
    handle = await lead
      .getByText("Cadastro do lead", { exact: true })
      .boundingBox();
  if (!rect || !handle) throw Error("Mapa não carregado");
  await page.mouse.move(handle.x + 3, handle.y + handle.height / 2);
  await page.mouse.down();
  await page.mouse.move(handle.x, rect.y + 5, { steps: 6 });
  await expect
    .poll(() => lead.evaluate((n) => parseFloat((n as HTMLElement).style.top)))
    .toBeLessThan(-55);
  await page.mouse.up();
  const top = await lead.evaluate((n) => (n as HTMLElement).style.top);
  await page
    .getByRole("button", { name: "Salvar rascunho", exact: true })
    .click();
  await expect(page.locator(".notice")).toContainText("salvo");
  await page.reload();
  expect(await lead.evaluate((n) => (n as HTMLElement).style.top)).toBe(top);
  const empty = await surface.evaluate(element => {
    const bounds = element.getBoundingClientRect();
    for (let y = bounds.bottom - 45; y > bounds.top + 20; y -= 20) {
      const x = bounds.left + bounds.width / 2;
      if (document.elementFromPoint(x, y) === element) return { x, y };
    }
    throw Error("Fundo do mapa indisponível");
  });
  const beforePan = (await lead.boundingBox())!.x;
  await page.mouse.move(empty.x, empty.y);
  await page.mouse.down();
  await page.mouse.move(empty.x + 60, empty.y, { steps: 5 });
  await page.mouse.up();
  expect((await lead.boundingBox())!.x - beforePan).toBeCloseTo(60, 0);
  expect(await lead.evaluate(node => (node as HTMLElement).style.top)).toBe(top);
  const phone = await page.locator(".phone-frame").evaluate(el => ({ width: el.clientWidth, height: el.clientHeight }));
  expect(phone.width / phone.height).toBeCloseTo(390 / 844, 2);
  const wire = surface.getByRole("button", { name: "Desconectar Manhã" });
  await wire.focus();
  await page.keyboard.press("Enter");
  await expect(
    surface.getByLabel("Conectar Manhã", { exact: true }),
  ).toHaveAttribute("data-missing", "true");
  await surface.getByRole("button", { name: "Enquadrar fluxo" }).click();
  const port = await surface
      .getByLabel("Conectar Manhã", { exact: true })
      .boundingBox(),
    end = await surface.locator('[data-flow-node="@end"]').boundingBox();
  if (!port || !end) throw Error("Saída indisponível");
  await page.mouse.move(port.x + port.width / 2, port.y + port.height / 2);
  await page.mouse.down();
  await page.mouse.move(end.x + 10, end.y + 15, { steps: 10 });
  await page.mouse.up();
  await expect(
    surface.getByLabel("Conectar Manhã", { exact: true }),
  ).toHaveAttribute("data-missing", "false");
});
