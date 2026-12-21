import { test, expect, type Locator } from "@playwright/test";
import type { Entry } from "../../src/features/landing-pages/model";

async function chooseColor(editor: Locator, label: string, hex: string) {
  await editor.getByRole("button", { name: label, exact: true }).click();
  const picker = editor.getByRole("dialog", { name: label, exact: true });
  await picker.getByLabel("HEX", { exact: true }).fill(hex);
  await picker.getByLabel("HEX", { exact: true }).press("Enter");
  await picker.getByLabel("HEX", { exact: true }).press("Escape");
}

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
  await page.route("**/storage/v1/object/public/landing-fonts/**", (route) =>
    route.fulfill({
      path: "public/fonts/landing/lora.woff2",
      contentType: "font/woff2",
    }),
  );
  await page.route("**/landing-fonts", (route) => {
    const client = new URL(route.request().url()).pathname.split("/").at(-2);
    return route.fulfill({
      json:
        route.request().method() === "POST"
          ? { key: client + "/00000000-0000-4000-8000-000000000001_lora.woff2" }
          : [],
    });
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
  await editor.getByRole("button", { name: "Estilo", exact: true }).click();
  await editor.getByRole("button", { name: "Editar tipografia" }).click();
  const picker = editor.getByLabel("Fonte do elemento");
  await picker.selectOption("Playfair Display");
  const preview = editor.getByRole("complementary");
  await expect(preview.getByText("Quero contratar", { exact: true })).toHaveCSS(
    "font-family",
    /lp-Playfair Display/,
  );
  await expect(preview.getByRole("heading", { level: 1 })).not.toHaveCSS(
    "font-family",
    /Playfair/,
  );
  const letters = editor.getByRole("slider", {
    name: "Espaçamento entre letras",
  });
  const lines = editor.getByRole("slider", {
    name: "Espaçamento entre linhas",
  });
  await letters.fill("2");
  const caption = preview.getByText("Quero contratar", { exact: true });
  await expect(caption).toHaveCSS("letter-spacing", "2px");
  await lines.fill("1.8");
  await expect
    .poll(() =>
      caption.evaluate(
        (el) =>
          parseFloat(getComputedStyle(el).lineHeight) /
          parseFloat(getComputedStyle(el).fontSize),
      ),
    )
    .toBeCloseTo(1.8);
  if (process.env.TYPE_SHOT)
    await editor.screenshot({ path: process.env.TYPE_SHOT });
  await editor
    .getByRole("button", {
      name: "Restaurar padrão de espaçamento entre letras",
    })
    .click();
  await expect(caption).toHaveCSS("letter-spacing", "normal");
  await caption.click({ button: "right" });
  await editor.getByRole("menuitem", { name: "Copiar", exact: true }).click();
  const heading = preview.getByRole("heading", { level: 1 });
  await heading.click({ button: "right" });
  if (process.env.MENU_SHOT)
    await page.screenshot({ path: process.env.MENU_SHOT });
  await editor.getByRole("menuitem", { name: "Colar estilo" }).click();
  await expect(heading).toHaveText("Análise de atendimento para clínicas");
  await expect(heading).toHaveCSS("font-family", /lp-Playfair Display/);
  await editor.getByRole("button", { name: "Desfazer", exact: true }).click();
  await expect(heading).not.toHaveCSS("font-family", /lp-Playfair Display/);
  await preview
    .getByRole("button", { name: "Adicionar à seção 1, coluna 1" })
    .click({ button: "right" });
  await editor.getByRole("menuitem", { name: "Colar", exact: true }).click();
  await expect(caption).toHaveCount(2);
  await editor.getByRole("button", { name: "Desfazer", exact: true }).click();
  await expect(caption).toHaveCount(1);
  await page.evaluate(() => document.fonts.ready.then(() => true));
  expect(
    await page.evaluate(() =>
      document.fonts.check('16px "lp-Playfair Display"'),
    ),
  ).toBe(true);
  await editor.getByText("Adicionar fonte do cliente", { exact: true }).click();
  await editor
    .locator("input[type=file]")
    .setInputFiles("public/fonts/landing/lora.woff2");
  await expect(
    picker.getByRole("option", { name: "lora", exact: true }).last(),
  ).toHaveCount(1);
  await expect(
    editor.getByText("Fonte adicionada. Selecione-a em Fontes do cliente."),
  ).toBeVisible();
  const uploaded = await picker
    .locator('optgroup[label="Fontes do cliente"] option')
    .first()
    .getAttribute("value");
  await picker.selectOption(uploaded!);
  expect(
    await page.evaluate(
      async () =>
        (
          await document.fonts.load(
            '16px "lp-00000000-0000-4000-8000-000000000001"',
          )
        ).length,
    ),
  ).toBe(1);
  await picker.selectOption("Playfair Display");
  const cta = preview.getByText("Quero contratar", { exact: true });
  await editor.getByRole("button", { name: "Avançado", exact: true }).click();
  await editor
    .getByRole("spinbutton", { name: "Padding · Cima", exact: true })
    .fill("14");
  await expect(cta).toHaveCSS("padding", "14px");
  await editor
    .getByRole("button", { name: "Desvincular lados · Padding", exact: true })
    .click();
  await editor
    .getByRole("spinbutton", { name: "Padding · Direita", exact: true })
    .fill("32");
  await expect(cta).toHaveCSS("padding", "14px 32px 14px 14px");
  await editor
    .getByRole("spinbutton", { name: "Margem · Baixo", exact: true })
    .fill("8");
  await expect(cta).toHaveCSS("margin", "8px");
  await editor
    .getByRole("button", { name: "Desvincular lados · Margem", exact: true })
    .click();
  await editor
    .getByRole("spinbutton", { name: "Margem · Esquerda", exact: true })
    .fill("0");
  await expect(cta).toHaveCSS("margin", "8px 8px 8px 0px");
  await editor
    .getByRole("button", { name: "Vincular lados · Margem", exact: true })
    .click();
  await expect(cta).toHaveCSS("margin", "8px");
  await expect(cta).toHaveCSS("padding-right", "32px");
  await editor
    .getByRole("group", { name: "Posição do botão na coluna" })
    .getByRole("button", { name: "Centro", exact: true })
    .click();
  await editor
    .getByRole("spinbutton", { name: "Largura do botão (%)" })
    .fill("85");
  await editor.getByRole("button", { name: "Estilo", exact: true }).click();
  await editor
    .getByRole("group", { name: "Texto dentro do botão" })
    .getByRole("button", { name: "Direita", exact: true })
    .click();
  await expect(cta).toHaveCSS("text-align", "right");
  await expect(cta.locator("../..")).toHaveCSS("justify-self", "center");
  if (process.env.ALIGN_SHOT)
    await editor.screenshot({ path: process.env.ALIGN_SHOT });
  if (process.env.SPACING_SHOT)
    await editor.screenshot({ path: process.env.SPACING_SHOT });
  if (process.env.FONT_SHOT)
    await editor.screenshot({ path: process.env.FONT_SHOT });

  await editor.getByRole("button", { name: "Aparência", exact: true }).click();
  await editor
    .getByRole("spinbutton", { name: "Raio dos cantos (px)" })
    .fill("24");
  await expect(
    editor
      .getByRole("complementary")
      .getByText("Quero contratar", { exact: true }),
  ).toHaveCSS("border-radius", "24px");
  await editor.getByRole("button", { name: "Elementos", exact: true }).click();
  const column = editor.getByRole("button", {
    name: "Adicionar à seção 2, coluna 2",
  });
  await editor
    .getByRole("button", { name: "Texto", exact: true })
    .dragTo(column);
  await editor
    .getByRole("textbox", { name: "Conteúdo", exact: true })
    .fill("Atendimento individual.");
  await expect(
    editor
      .getByRole("complementary")
      .getByText("Atendimento individual.", { exact: true }),
  ).toBeVisible();
  await editor.getByRole("button", { name: "Excluir", exact: true }).click();
  await editor.getByRole("button", { name: "Desfazer", exact: true }).click();
  await expect(
    editor
      .getByRole("complementary")
      .getByText("Atendimento individual.", { exact: true }),
  ).toBeVisible();
  await editor.getByRole("button", { name: "Elementos", exact: true }).click();
  await editor.getByRole("button", { name: "Benefícios", exact: true }).click();
  await expect(
    editor.getByRole("heading", { name: "Plano de ação", exact: true }),
  ).toBeVisible();
  await editor.getByRole("button", { name: "Desfazer", exact: true }).click();
  const actions = (n: number) =>
    preview.getByRole("group", { name: "Ações da seção " + n, exact: true });
  await actions(2).getByRole("button", { name: "Duplicar seção 2" }).click();
  await expect(actions(3)).toBeVisible();
  await actions(3).getByRole("button", { name: "Editar seção 3" }).click();
  await expect(
    editor
      .locator('details[id^="lp-section-"][open]')
      .getByText("Excluir seção", { exact: true })
      .last(),
  ).toBeVisible();
  if (process.env.SECTION_SHOT)
    await preview.screenshot({ path: process.env.SECTION_SHOT });
  const remove = actions(3).getByRole("button", { name: "Excluir seção 3" });
  page.once("dialog", async (d) => {
    page.once("dialog", (next) => next.dismiss());
    await d.accept();
  });
  await remove.click();
  await expect(actions(3)).toBeVisible();
  page.once("dialog", async (d) => {
    page.once("dialog", (next) => next.accept());
    await d.accept();
  });
  await remove.click();
  await expect(actions(3)).toHaveCount(0);
  await editor.getByRole("button", { name: "Visualizar", exact: true }).click();
  await expect(actions(2)).toHaveCount(0);
  await editor
    .getByRole("button", { name: "Editar página", exact: true })
    .click();
  await editor.getByRole("button", { name: "Salvar rascunho" }).click();
  await expect(editor.getByRole("status")).toHaveText("Rascunho salvo.");
  await editor.getByRole("button", { name: "Publicar", exact: true }).click();
  await expect(editor.getByRole("status")).toHaveText("Página publicada.");
  await editor
    .locator("details[open]")
    .evaluateAll((nodes) => nodes.forEach((d) => d.removeAttribute("open")));
  if (process.env.LANDING_SHOTS) {
    await editor.screenshot({
      path: process.env.LANDING_SHOTS + "/landing-estudio-desktop.png",
    });
    await editor
      .getByRole("button", { name: "Visualizar", exact: true })
      .click();
    await editor.getByRole("button", { name: "Ver celular" }).click();
    await editor.getByRole("complementary").screenshot({
      path: process.env.LANDING_SHOTS + "/landing-estudio-celular.png",
    });
  }
  await editor.getByRole("button", { name: "← Páginas" }).click();
  await page.getByRole("button", { name: "Editar", exact: true }).click();
  await expect(
    editor.getByRole("heading", {
      name: "Análise de atendimento para clínicas",
    }),
  ).toBeVisible();
});

test("edita uma subseção com divisões independentes e preserva seus elementos", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1540, height: 1050 });
  await page.route("**/api/clients/*/landing-pages", (r) =>
    r.fulfill({ json: [] }),
  );
  await page.goto("/tests/editor-harness/index.html?client-profile");
  await page
    .getByRole("button", { name: "Landing pages", exact: true })
    .click();
  await page.getByLabel("Template", { exact: true }).selectOption("Em branco");
  await page.getByRole("button", { name: "Criar página" }).click();
  const editor = page.getByRole("region", { name: "Editor de landing page" });
  await editor.getByRole("button", { name: "Bloco", exact: true }).click();
  const settings = editor.locator('details[id^="lp-section-"][open]').last();
  await settings.getByLabel("Divisão").selectOption("1 1 1 1");
  await editor
    .getByRole("button", { name: "Adicionar ao bloco 1, coluna 4" })
    .click();
  await editor.getByRole("button", { name: "Título H2", exact: true }).click();
  await editor
    .getByRole("textbox", { name: "Conteúdo", exact: true })
    .fill("Conheça a equipe");
  const preview = editor.getByRole("complementary");
  await preview.getByRole("button", { name: "Bloco", exact: true }).click();
  await settings.getByLabel("Divisão").selectOption("2 3");
  await expect(
    preview.getByRole("heading", { name: "Conheça a equipe" }),
  ).toBeVisible();
  for (const handle of ["Bloco", "Seção 1"]) {
    await preview
      .getByRole("button", { name: handle, exact: true })
      .click({ button: "right" });
    await editor.getByRole("menuitem", { name: "Copiar", exact: true }).click();
    await preview
      .getByRole("button", { name: "Adicionar à seção 1, coluna 1" })
      .click({ button: "right" });
    await editor
      .getByRole("menuitem", {
        name: handle === "Bloco" ? "Colar" : "Colar seção abaixo",
        exact: true,
      })
      .click();
    await expect(
      preview.getByRole("heading", { name: "Conheça a equipe" }),
    ).toHaveCount(2);
    await editor.getByRole("button", { name: "Desfazer", exact: true }).click();
  }
  if (process.env.BLOCK_SHOT)
    await editor.screenshot({ path: process.env.BLOCK_SHOT });
  await editor.getByRole("button", { name: "Visualizar", exact: true }).click();
  await expect(
    preview.getByRole("heading", { name: "Conheça a equipe" }),
  ).toBeVisible();
  await expect(
    preview.getByRole("button", { name: "Bloco", exact: true }),
  ).toHaveCount(0);
});

test("envia imagem do elemento e fundo do bloco e guarda os dois no rascunho", async ({
  page,
}) => {
  const pixels = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aS1kAAAAASUVORK5CYII=",
    "base64",
  );
  let uploads = 0;
  const urls = [
    "https://storage.example.test/elemento.png",
    "https://storage.example.test/fundo.png",
  ];
  await page.route("https://storage.example.test/**", (route) =>
    route.fulfill({ body: pixels, contentType: "image/png" }),
  );
  await page.route("**/landing-images", (route) =>
    route.fulfill({ json: { url: urls[uploads++] } }),
  );
  await page.route("**/landing-pages", (route) => {
    if (route.request().method() === "GET") return route.fulfill({ json: [] });
    const record = route.request().postDataJSON();
    const group = record.draft.sections[0].columns[0][0];
    expect(group.inner.backdrop.photo).toBe(urls[1]);
    expect(group.inner.columns[0][0].url).toBe(urls[0]);
    return route.fulfill({ json: { ...record, revision: 1 } });
  });
  await page.goto("/tests/editor-harness/index.html?client-profile");
  await page
    .getByRole("button", { name: "Landing pages", exact: true })
    .click();
  await page.getByLabel("Template", { exact: true }).selectOption("Em branco");
  await page.getByRole("button", { name: "Criar página" }).click();
  const editor = page.getByRole("region", { name: "Editor de landing page" });
  await editor.getByRole("button", { name: "Bloco", exact: true }).click();
  await editor
    .getByRole("button", { name: "Adicionar ao bloco 1, coluna 1" })
    .click();
  await editor.getByRole("button", { name: "Imagem", exact: true }).click();
  const file = { name: "foto.png", mimeType: "image/png", buffer: pixels };
  await editor.getByLabel(/^Imagem do elemento/).setInputFiles(file);
  const preview = editor.getByRole("complementary");
  await expect(preview.locator("img")).toHaveAttribute("src", urls[0]);
  await editor.getByRole("button", { name: "Estilo", exact: true }).click();
  await editor
    .getByRole("combobox", { name: "Repetir", exact: true })
    .selectOption("repeat-x");
  await editor
    .getByRole("combobox", { name: "Posição", exact: true })
    .selectOption("custom");
  await editor
    .getByRole("spinbutton", { name: "Eixo horizontal (%)", exact: true })
    .fill("20");
  const fittedImage = preview.getByRole("img", { name: "Imagem", exact: true });
  await expect(fittedImage).toHaveCSS("background-repeat", "repeat-x");
  await expect(fittedImage).toHaveCSS("background-position", "20% 50%");
  if (process.env.IMAGE_UPLOAD_SHOT)
    await page.screenshot({ path: process.env.IMAGE_UPLOAD_SHOT });
  await preview.getByRole("button", { name: "Bloco", exact: true }).click();
  const panel = editor.locator('details[id^="lp-section-"][open]').last();
  await panel
    .getByRole("button", { name: "Fundo e cores", exact: true })
    .click();
  await panel.getByLabel(/^Imagem de fundo/).setInputFiles(file);
  await expect(preview.locator("section section")).toHaveCSS(
    "background-image",
    /fundo.png/,
  );
  await editor.getByRole("button", { name: "Salvar rascunho" }).click();
  await expect(editor.getByRole("status")).toHaveText("Rascunho salvo.");
});

test("rolar o painel até o fim mantém a seção na mesma posição", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1400, height: 800 });
  await page.route("**/api/clients/*/landing-pages", (r) =>
    r.fulfill({ json: [] }),
  );
  await page.goto("/tests/editor-harness/index.html?client-profile");
  await page
    .getByRole("button", { name: "Landing pages", exact: true })
    .click();
  await page.getByLabel("Template", { exact: true }).selectOption("Oferta");
  await page.getByRole("button", { name: "Criar página" }).click();
  const editor = page.getByRole("region", { name: "Editor de landing page" });
  const preview = editor.getByRole("complementary");
  await preview.getByText("Quero contratar", { exact: true }).click();
  await editor.getByRole("button", { name: "Estilo", exact: true }).click();
  await editor.getByRole("button", { name: "Editar tipografia" }).click();
  const panel = editor.locator("fieldset").first();
  const section = preview.locator("section").last();
  await panel.evaluate((el) => el.scrollIntoView({ block: "center" }));
  await panel.hover({ position: { x: 20, y: 100 } });
  const position = () =>
    section.evaluate((el) => el.getBoundingClientRect().top);
  const initial = await position();
  await page.mouse.wheel(0, 3000);
  await expect
    .poll(() =>
      panel.evaluate(
        (el) =>
          Math.ceil(el.scrollTop + el.clientHeight) >= el.scrollHeight &&
          el.scrollTop > 0,
      ),
    )
    .toBe(true);
  await page.mouse.wheel(0, 600);
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
  expect(await position()).toBe(initial);
  if (process.env.SCROLL_SHOT)
    await page.screenshot({ path: process.env.SCROLL_SHOT });
});

test("o celular herda estilos por propriedade e respeita a visibilidade após publicar", async ({
  page,
}) => {
  let saved: Entry | undefined;
  await page.setViewportSize({ width: 1400, height: 900 });
  await page.route("**/api/clients/*/landing-pages", (r) => {
    if (r.request().method() === "GET")
      return r.fulfill({ json: saved ? [saved] : [] });
    const { draft, id } = r.request().postDataJSON();
    saved = { draft, id, revision: 1, published_slug: draft.slug };
    return r.fulfill({ json: saved });
  });
  await page.goto("/tests/editor-harness/index.html?client-profile");
  await page
    .getByRole("button", { name: "Landing pages", exact: true })
    .click();
  await page.getByLabel("Template", { exact: true }).selectOption("Oferta");
  await page.getByRole("button", { name: "Criar página" }).click();
  const editor = page.getByRole("region", { name: "Editor de landing page" });
  const canvas = editor.getByRole("complementary");
  const heading = canvas.getByRole("heading", { level: 1 });
  await heading.click();
  await editor.getByRole("button", { name: "Estilo", exact: true }).click();
  await editor.getByRole("button", { name: "Editar tipografia" }).click();
  const size = editor.getByRole("spinbutton", {
    name: "Tamanho da fonte (px)",
    exact: true,
  });
  await size.fill("44");
  await editor.getByRole("button", { name: "Ver celular" }).click();
  await expect(heading).toHaveCSS("font-size", "44px");
  await size.fill("24");
  await expect(heading).toHaveCSS("font-size", "24px");
  if (process.env.RESPONSIVE_SHOT)
    await page.screenshot({ path: process.env.RESPONSIVE_SHOT });
  await editor
    .getByRole("button", { name: "Herdar do desktop: Tamanho", exact: true })
    .click();
  await expect(heading).toHaveCSS("font-size", "44px");
  await size.fill("26");
  await editor.getByRole("button", { name: "Ver desktop" }).click();
  await size.fill("52");
  await expect(heading).toHaveCSS("font-size", "52px");
  await canvas
    .getByRole("button", { name: "Editar seção 2", exact: true })
    .click();
  await editor
    .locator('details[id^="lp-section-"][open]')
    .last()
    .getByLabel("Ocultar no desktop")
    .check();
  await expect(canvas.getByText("Quero contratar")).toBeHidden();
  await editor.getByRole("button", { name: "Ver celular" }).click();
  await expect(canvas.getByText("Quero contratar")).toBeVisible();
  await expect(heading).toHaveCSS("font-size", "26px");
  await editor.getByRole("button", { name: "Publicar", exact: true }).click();
  await expect(editor.getByRole("status")).toHaveText("Página publicada.");
  await page.evaluate(
    (p) => sessionStorage.setItem("published-landing", JSON.stringify(p)),
    saved!.draft,
  );
  await page.goto("/tests/editor-harness/index.html?public-landing");
  const publicHeading = page.getByRole("heading", { level: 1 });
  await expect(publicHeading).toHaveCSS("font-size", "52px");
  await expect(page.getByText("Quero contratar")).toBeHidden();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(publicHeading).toHaveCSS("font-size", "26px");
  await expect(page.getByText("Quero contratar")).toBeVisible();
});

test("edita um depoimento e mantém tipografia independente por parte e dispositivo", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1420, height: 980 });
  await page.route("**/landing-pages", (r) => r.fulfill({ json: [] }));
  await page.goto("/tests/editor-harness/index.html?client-profile");
  await page
    .getByRole("button", { name: "Landing pages", exact: true })
    .click();
  await page.getByLabel("Template", { exact: true }).selectOption("Em branco");
  await page.getByRole("button", { name: "Criar página" }).click();
  const editor = page.getByRole("region", { name: "Editor de landing page" });
  const preview = editor.getByRole("complementary");
  await editor.getByRole("button", { name: "Depoimento", exact: true }).click();
  await editor
    .getByRole("textbox", { name: "Conteúdo", exact: true })
    .fill("A equipe me orientou com clareza e cuidado em todas as etapas.");
  await editor
    .getByRole("textbox", { name: "Nome", exact: true })
    .fill("Renata Almeida");
  await editor
    .getByRole("textbox", { name: "Título ou cargo", exact: true })
    .fill("Paciente");
  await editor.getByRole("combobox", { name: "Avaliação" }).selectOption("4");
  const name = preview.getByText("Renata Almeida");
  await expect(preview.getByLabel("4 de 5 estrelas")).toBeVisible();
  await editor.getByRole("button", { name: "Estilo", exact: true }).click();
  await editor.getByRole("button", { name: "Nome", exact: true }).click();
  await editor.getByRole("button", { name: "Editar tipografia" }).click();
  const size = editor.getByRole("spinbutton", {
    name: "Tamanho da fonte (px)",
    exact: true,
  });
  await size.fill("28");
  await expect(name).toHaveCSS("font-size", "28px");
  await editor.getByRole("button", { name: "Ver celular" }).click();
  await editor
    .getByRole("slider", { name: "Tamanho da fonte", exact: true })
    .fill("22");
  await expect(size).toHaveValue("22");
  await expect(name).toHaveCSS("font-size", "22px");
  if (process.env.REVIEW_SHOT)
    await page.screenshot({ path: process.env.REVIEW_SHOT });
  await editor.getByRole("button", { name: "Ver desktop" }).click();
  await expect(name).toHaveCSS("font-size", "28px");
  await editor.getByRole("button", { name: "Imagem", exact: true }).click();
  await expect(size).toHaveCount(0);
});

test("revisa título com IA sem substituir o original e aplica sombra e hover", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1420, height: 980 });
  await page.route("**/landing-pages", (route) => route.fulfill({ json: [] }));
  await page.route("**/landing-text-revision", (route) => {
    expect(route.request().postDataJSON()).toEqual({
      elementType: "h1",
      text: "Conheça nosso atendimento",
    });
    return route.fulfill({ json: { text: "Conheça o nosso atendimento" } });
  });
  await page.goto("/tests/editor-harness/index.html?client-profile");
  await page
    .getByRole("button", { name: "Landing pages", exact: true })
    .click();
  await page.getByRole("button", { name: "Criar página" }).click();
  const editor = page.getByRole("region", { name: "Editor de landing page" });
  const canvas = editor.getByRole("complementary");
  const title = canvas.getByRole("heading", { level: 1 });
  await title.click();
  await editor.getByRole("button", { name: "Editar com IA" }).click();
  await expect(editor.getByText("Sugestão da IA")).toBeVisible();
  await expect(title).toHaveText("Conheça nosso atendimento");
  if (process.env.REVISION_SHOT)
    await page.screenshot({ path: process.env.REVISION_SHOT });
  await editor.getByRole("button", { name: "Aplicar sugestão" }).click();
  await expect(title).toHaveText("Conheça o nosso atendimento");
  await editor.getByRole("button", { name: "Estilo", exact: true }).click();
  await editor
    .getByRole("group", { name: "Alinhamento do texto" })
    .getByRole("button", { name: "Centro" })
    .click();
  await expect(title).toHaveCSS("text-align", "center");
  await editor.getByRole("button", { name: "Editar sombra do texto" }).click();
  await editor
    .getByRole("spinbutton", { name: "Desfoque da sombra (px)" })
    .fill("6");
  await expect(title).toHaveCSS("text-shadow", "rgb(0, 0, 0) 0px 1px 6px");
  await editor.getByRole("button", { name: "Ao passar o mouse" }).click();
  await chooseColor(editor, "Cor do texto ao passar o mouse", "#15803d");
  await title.hover();
  await expect(title).toHaveCSS("color", "rgb(21, 128, 61)");
  await canvas.getByText("Falar com a equipe", { exact: true }).click();
  await editor.getByRole("button", { name: "Estilo", exact: true }).click();
  await editor.getByRole("button", { name: "Ao passar o mouse" }).click();
  await chooseColor(editor, "Cor do texto ao passar o mouse", "#ffffff");
  await chooseColor(editor, "Cor do botão ao passar o mouse", "#a21caf");
  const button = canvas.getByText("Falar com a equipe", { exact: true });
  await button.hover();
  await expect(button).toHaveCSS("color", "rgb(255, 255, 255)");
  await expect(button).toHaveCSS("background-color", "rgb(162, 28, 175)");
});

test("abre o editor em tela cheia com os comandos no topo e retorna ao cliente", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.route("**/landing-pages", (r) => r.fulfill({ json: [] }));
  await page.goto("/tests/editor-harness/index.html?client-profile");
  await page
    .getByRole("button", { name: "Landing pages", exact: true })
    .click();
  await page.getByRole("button", { name: "Criar página" }).click();
  const modal = page.getByRole("dialog", { name: "Montador de landing pages" });
  await expect(modal).toBeVisible();
  expect(await modal.boundingBox()).toEqual({
    x: 0,
    y: 0,
    width: 1440,
    height: 900,
  });
  const bar = modal.locator("header").first();
  await expect(
    bar.getByRole("button", { name: "Salvar rascunho" }),
  ).toBeVisible();
  await expect(bar.getByRole("button", { name: "Publicar" })).toBeVisible();
  await bar.getByRole("button", { name: "Ver celular" }).click();
  await expect(
    bar.getByRole("button", { name: "Ver celular" }),
  ).toHaveAttribute("aria-pressed", "true");
  await bar.getByRole("button", { name: "Ver desktop" }).click();
  if (process.env.FULL_EDITOR_SHOT)
    await page.screenshot({ path: process.env.FULL_EDITOR_SHOT });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await modal.boundingBox()).toEqual({
    x: 0,
    y: 0,
    width: 390,
    height: 844,
  });
  await expect(bar.getByRole("button", { name: "Publicar" })).toBeInViewport();
  await expect(modal.getByRole("complementary")).toBeInViewport();
  page.once("dialog", (dialog) => dialog.dismiss());
  await page.keyboard.press("Escape");
  await expect(modal).toBeVisible();
  page.once("dialog", (dialog) => dialog.accept());
  await bar.getByRole("button", { name: "← Páginas" }).click();
  await expect(modal).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "Landing pages", exact: true }),
  ).toBeVisible();
});

test("publica botão com âncora renomeada, ícone e acesso a formulário", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1420, height: 980 });
  const form = {
    id: "00000000-0000-4000-8000-000000000090",
    kind: "form",
    label: "Ficha de cadastro",
    href: "/f/ficha",
  };
  let draft: Entry["draft"] | undefined;
  await page.route("**/landing-destinations", (route) =>
    route.fulfill({ json: [form] }),
  );
  await page.route("**/landing-pages", (route) => {
    if (route.request().method() === "GET") return route.fulfill({ json: [] });
    const request = route.request().postDataJSON();
    draft = request.draft;
    return route.fulfill({
      json: { ...request, revision: 1, published_slug: request.draft.slug },
    });
  });
  await page.goto("/tests/editor-harness/index.html?client-profile");
  await page
    .getByRole("button", { name: "Landing pages", exact: true })
    .click();
  await page.getByRole("button", { name: "Criar página" }).click();
  const editor = page.getByRole("region", { name: "Editor de landing page" });
  const preview = editor.getByRole("complementary");
  await preview
    .getByRole("button", { name: "Adicionar à seção 2, coluna 1" })
    .click();
  await editor.getByRole("button", { name: "Âncora", exact: true }).click();
  await editor.getByLabel("Nome da âncora").fill("contato");
  await preview.getByText("Falar com a equipe", { exact: true }).click();
  await editor
    .getByRole("button", { name: "Configurar destino do botão" })
    .click();
  await editor.getByLabel("Tipo de destino").selectOption("anchor");
  await editor
    .getByRole("combobox", { name: "Destino", exact: true })
    .selectOption({ label: "#contato" });
  await editor
    .getByRole("button", { name: "Selecionar ícone", exact: true })
    .click();
  const library = page.getByRole("dialog", {
    name: "Biblioteca de ícones",
    exact: true,
  });
  await expect(library).toBeVisible();
  await expect(
    library.getByRole("button", { name: "Inserir ícone" }),
  ).toBeDisabled();
  if (process.env.ICON_LIBRARY_SHOT)
    await page.screenshot({ path: process.env.ICON_LIBRARY_SHOT });
  const search = library.getByRole("searchbox", { name: "Buscar ícones" });
  await library
    .getByRole("button", { name: "Contato e redes", exact: true })
    .click();
  await search.fill("whats");
  await expect(
    library.getByRole("button", { name: "Telefone", exact: true }),
  ).toHaveCount(0);
  await library.getByRole("button", { name: "WhatsApp", exact: true }).click();
  await library.getByRole("button", { name: "Inserir ícone" }).click();
  await expect(
    editor.getByRole("button", { name: "WhatsApp", exact: true }),
  ).toBeVisible();
  await editor.getByRole("button", { name: "WhatsApp", exact: true }).click();
  await library.getByRole("button", { name: "Instagram", exact: true }).click();
  await page.keyboard.press("Escape");
  await expect(library).toHaveCount(0);
  await expect(
    editor.getByRole("button", { name: "WhatsApp", exact: true }),
  ).toBeVisible();
  await editor.getByRole("button", { name: "Remover ícone" }).click();
  await expect(editor.getByLabel("Posição do ícone")).toHaveCount(0);
  await editor
    .getByRole("button", { name: "Selecionar ícone", exact: true })
    .click();
  await library.getByRole("button", { name: "WhatsApp", exact: true }).click();
  await library.getByRole("button", { name: "Inserir ícone" }).click();
  await editor.getByLabel("Posição do ícone").selectOption("right");
  if (process.env.BUTTON_SHOT)
    await page.screenshot({ path: process.env.BUTTON_SHOT });
  await preview.getByText("Âncora · #contato").click();
  await editor.getByLabel("Nome da âncora").fill("agendamento");
  await preview
    .getByRole("button", { name: "Adicionar à seção 2, coluna 1" })
    .click();
  await editor.getByRole("button", { name: "Botão", exact: true }).click();
  await editor.getByLabel("Texto do botão").fill("Preencher ficha");
  await editor
    .getByRole("button", { name: "Configurar destino do botão" })
    .click();
  await editor.getByLabel("Tipo de destino").selectOption("form");
  await editor
    .getByRole("combobox", { name: "Destino", exact: true })
    .selectOption({ label: "Ficha de cadastro" });
  await editor.getByLabel("Abrir em nova aba").check();
  await editor.getByRole("button", { name: "Publicar", exact: true }).click();
  await expect(editor.getByRole("status")).toHaveText("Página publicada.");
  await page.evaluate(
    ({ draft, form }) => {
      sessionStorage.setItem("published-landing", JSON.stringify(draft));
      sessionStorage.setItem(
        "landing-test-destinations",
        JSON.stringify([form]),
      );
    },
    { draft, form },
  );
  await page.goto("/tests/editor-harness/index.html?public-landing");
  const anchorButton = page.getByRole("link", { name: "Falar com a equipe" });
  await expect(anchorButton).toHaveAttribute("href", "#agendamento");
  await expect(anchorButton.locator("[data-icon-side=right] svg")).toHaveCount(
    1,
  );
  await anchorButton.click();
  await expect(page).toHaveURL(/#agendamento$/);
  await expect(page.locator("#agendamento")).toHaveAttribute(
    "aria-hidden",
    "true",
  );
  const formButton = page.getByRole("link", { name: "Preencher ficha" });
  await expect(formButton).toHaveAttribute("href", "/f/ficha");
  await expect(formButton).toHaveAttribute("target", "_blank");
  await expect(formButton).toHaveAttribute("rel", "noopener noreferrer");
});

test("a cor aceita HEX com opacidade e restaura a cor herdada", async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 1420, height: 980 });
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.route("**/landing-pages", (route) => route.fulfill({ json: [] }));
  await page.goto("/tests/editor-harness/index.html?client-profile");
  await page
    .getByRole("button", { name: "Landing pages", exact: true })
    .click();
  await page.getByRole("button", { name: "Criar página" }).click();
  const editor = page.getByRole("region", { name: "Editor de landing page" });
  const title = editor
    .getByRole("complementary")
    .getByRole("heading", { level: 1 });
  const inherited = await title.evaluate((el) => getComputedStyle(el).color);
  await title.click();
  await editor.getByRole("button", { name: "Estilo", exact: true }).click();
  await editor
    .getByRole("button", { name: "Cor do texto", exact: true })
    .click();
  const picker = editor.getByRole("dialog", {
    name: "Cor do texto",
    exact: true,
  });
  const hex = picker.getByLabel("HEX", { exact: true });
  await hex.fill("#E12060");
  await hex.press("Enter");
  await picker
    .getByRole("slider", { name: "Opacidade", exact: true })
    .fill("50");
  await expect(hex).toHaveValue("#E1206080");
  await expect(title).toHaveCSS("color", "rgba(225, 32, 96, 0.5)");
  await picker.getByRole("button", { name: "Copiar HEX" }).click();
  await expect(picker.getByRole("status")).toHaveText("Código copiado.");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    "#E1206080",
  );
  if (process.env.COLOR_SHOT)
    await page.screenshot({ path: process.env.COLOR_SHOT });
  await picker.getByRole("button", { name: "Restaurar cor original" }).click();
  await expect(title).toHaveCSS("color", inherited);
  await hex.press("Escape");
  await expect(picker).toBeHidden();
  await expect(editor).toBeVisible();
});

test("configura fundos clássicos, gradiente no hover, vídeo e apresentação", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1420, height: 980 });
  await page.route("**/landing-pages", (route) => route.fulfill({ json: [] }));
  const jpg = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aS1kAAAAASUVORK5CYII=",
    "base64",
  );
  const urls = [
    "https://storage.example.test/primeiro.png",
    "https://storage.example.test/segundo.png",
  ];
  let uploads = 0;
  await page.route("https://storage.example.test/**", (route) =>
    route.fulfill({ body: jpg, contentType: "image/png" }),
  );
  await page.route("**/landing-images", (route) =>
    route.fulfill({ json: { url: urls[uploads++] } }),
  );
  await page.route("https://www.youtube-nocookie.com/**", (route) =>
    route.fulfill({
      body: "<title>Vídeo de teste</title>",
      contentType: "text/html",
    }),
  );
  await page.goto("/tests/editor-harness/index.html?client-profile");
  await page
    .getByRole("button", { name: "Landing pages", exact: true })
    .click();
  await page.getByRole("button", { name: "Criar página" }).click();
  const editor = page.getByRole("region", { name: "Editor de landing page" });
  const preview = editor.getByRole("complementary");
  const firstSection = preview.locator("section[data-lp-section]").first();
  await preview
    .getByRole("button", { name: "Editar seção 1", exact: true })
    .click();
  await editor
    .getByRole("button", { name: "Fundo e cores", exact: true })
    .click();
  await editor
    .getByRole("button", { name: "Ao passar o mouse", exact: true })
    .click();
  await editor.getByRole("button", { name: "Gradiente", exact: true }).click();
  await chooseColor(editor, "Segunda cor", "#E12060");
  await firstSection.hover();
  await expect(firstSection.locator('[class*="backgroundHover"]')).toHaveCSS(
    "background-image",
    /linear-gradient.*225, 32, 96/,
  );
  if (process.env.BACKDROP_SHOT)
    await page.screenshot({ path: process.env.BACKDROP_SHOT });
  await editor.getByRole("button", { name: "Normal", exact: true }).click();
  await editor.getByRole("button", { name: "Vídeo", exact: true }).click();
  await editor
    .getByLabel("Link do vídeo")
    .fill("https://www.youtube.com/watch?v=dQw4w9WgXcQ");
  await editor.getByLabel("Início (segundos)").fill("10");
  await editor.getByLabel("Término (segundos)").fill("25");
  const frame = firstSection.locator('iframe[title="Vídeo de fundo"]');
  await expect(frame).toHaveAttribute(
    "src",
    /youtube-nocookie.*start=10.*end=25/,
  );
  await editor
    .getByRole("button", { name: "Ver celular", exact: true })
    .click();
  await expect(frame).toHaveCount(0);
  await editor
    .getByRole("button", { name: "Ver desktop", exact: true })
    .click();
  await editor
    .getByRole("button", { name: "Apresentação", exact: true })
    .click();
  const file = { name: "slide.png", mimeType: "image/png", buffer: jpg };
  await editor.getByLabel(/Adicionar slide/).setInputFiles(file);
  await expect(editor.getByLabel(/^Slide 1/)).toBeVisible();
  await editor.getByLabel(/Adicionar slide/).setInputFiles(file);
  await expect(editor.getByLabel(/^Slide 2/)).toBeVisible();
  await editor
    .getByRole("spinbutton", { name: "Duração do slide (ms)", exact: true })
    .fill("1000");
  await editor
    .getByRole("combobox", { name: "Transição", exact: true })
    .selectOption("right");
  await expect(firstSection.locator('[data-transition="right"]')).toBeVisible();
});

test("duplica no menu, confirma Delete e compacta a página sem reservar espaço aos controles", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1420, height: 980 });
  await page.route("**/landing-pages", (route) => route.fulfill({ json: [] }));
  await page.goto("/tests/editor-harness/index.html?client-profile");
  await page
    .getByRole("button", { name: "Landing pages", exact: true })
    .click();
  await page.getByRole("button", { name: "Criar página" }).click();
  const editor = page.getByRole("region", { name: "Editor de landing page" });
  const canvas = editor.getByRole("complementary");
  const title = canvas.getByRole("heading", {
    name: "Conheça nosso atendimento",
  });
  await title.click({ button: "right" });
  const menu = editor.getByRole("menu", { name: "Ações de edição" });
  await expect(
    menu.getByRole("menuitem", { name: "Excluir", exact: true }),
  ).toBeVisible();
  if (process.env.COMPACT_SHOT)
    await page.screenshot({ path: process.env.COMPACT_SHOT });
  await menu.getByRole("menuitem", { name: "Duplicar", exact: true }).click();
  await expect(title).toHaveCount(2);
  await title.last().click();
  page.once("dialog", (dialog) => dialog.dismiss());
  await page.keyboard.press("Delete");
  await expect(title).toHaveCount(2);
  page.once("dialog", (dialog) => dialog.accept());
  await page.keyboard.press("Delete");
  await expect(title).toHaveCount(1);
  await title.click();
  await editor.getByRole("button", { name: "Avançado", exact: true }).click();
  await editor
    .getByRole("spinbutton", { name: "Padding · Cima", exact: true })
    .fill("-12");
  await expect(title).toHaveCSS("padding-top", "0px");
  await expect(title).toHaveCSS("margin-top", "-12px");
  await canvas
    .getByRole("button", { name: "Editar seção 1", exact: true })
    .click();
  const layout = editor.locator('details[id^="lp-section-"][open]').last();
  await layout
    .getByRole("spinbutton", { name: "Espaçamento vertical (px)" })
    .fill("0");
  await layout
    .getByRole("spinbutton", { name: "Espaço entre elementos (px)" })
    .fill("0");
  const section = canvas.locator("section").first();
  await expect(section).toHaveCSS("padding-top", "0px");
  const height = await section.evaluate(
    (e) => e.getBoundingClientRect().height,
  );
  await editor.getByRole("button", { name: "Visualizar", exact: true }).click();
  expect(
    await section.evaluate((e) => e.getBoundingClientRect().height),
  ).toBeCloseTo(height, 0);
  await editor
    .getByRole("button", { name: "Editar página", exact: true })
    .click();
  await canvas.getByText("Falar com a equipe", { exact: true }).click();
  const url = await editor
    .getByLabel("URL HTTPS", { exact: true })
    .boundingBox();
  const gear = await editor
    .getByRole("button", { name: "Configurar destino do botão" })
    .boundingBox();
  expect(gear!.y).toBeCloseTo(url!.y, 0);
  expect(gear!.height).toBeCloseTo(url!.height, 0);
});

test("quebra o texto dentro da caixa quando o padding lateral é negativo", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1420, height: 980 });
  let draft: Entry["draft"] | undefined;
  await page.route("**/landing-pages", (route) => {
    if (route.request().method() === "GET") return route.fulfill({ json: [] });
    const request = route.request().postDataJSON();
    draft = request.draft;
    return route.fulfill({
      json: { ...request, revision: 1, published_slug: request.draft.slug },
    });
  });
  await page.goto("/tests/editor-harness/index.html?client-profile");
  await page.getByRole("button", { name: "Landing pages", exact: true }).click();
  await page.getByRole("button", { name: "Criar página" }).click();
  const editor = page.getByRole("region", { name: "Editor de landing page" });
  const copy =
    "Veja como funciona o atendimento e entre em contato com nossa equipe.";
  const paragraph = editor
    .getByRole("complementary")
    .getByText(copy, { exact: true });
  const original = (await paragraph.boundingBox())!;
  await paragraph.click();
  await editor.getByRole("button", { name: "Avançado", exact: true }).click();
  await editor
    .getByRole("button", { name: "Desvincular lados · Padding" })
    .click();
  await editor
    .getByRole("spinbutton", { name: "Padding · Direita", exact: true })
    .fill("-150");

  const wrapped = (node: HTMLElement) => {
    const box = node.getBoundingClientRect();
    const range = document.createRange();
    range.selectNodeContents(node);
    const lines = Array.from(range.getClientRects());
    return (
      lines.length > 1 &&
      lines.every(
        (line) => line.left >= box.left - 1 && line.right <= box.right + 1,
      )
    );
  };
  await expect.poll(() => paragraph.evaluate(wrapped)).toBe(true);
  const narrower = (await paragraph.boundingBox())!;
  expect(original.width - narrower.width).toBeCloseTo(150, 0);
  await expect(paragraph).toHaveCSS("outline-style", "solid");
  await editor.getByRole("button", { name: "Publicar", exact: true }).click();
  await expect(editor.getByRole("status")).toHaveText("Página publicada.");
  await page.evaluate(
    (p) => sessionStorage.setItem("published-landing", JSON.stringify(p)),
    draft,
  );
  await page.goto("/tests/editor-harness/index.html?public-landing");
  const published = page.getByText(copy, { exact: true });
  await expect.poll(() => published.evaluate(wrapped)).toBe(true);
  expect((await published.boundingBox())!.width).toBeCloseTo(narrower.width, 0);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(() => published.evaluate(wrapped)).toBe(true);
});

test("configura cabeçalho com logotipo, navegação móvel, âncora e CTA fixo", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1420, height: 980 });
  const logo = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aS1kAAAAASUVORK5CYII=",
    "base64",
  );
  const logoUrl = "https://storage.example.test/logo.png";
  let saved: Entry["draft"] | undefined;
  await page.route("https://storage.example.test/logo.png", (route) =>
    route.fulfill({
      path: "public/logos/horizonte-demo.svg",
      contentType: "image/svg+xml",
    }),
  );
  await page.route("**/landing-images", (route) =>
    route.fulfill({ json: { url: logoUrl } }),
  );
  await page.route("**/landing-pages", (route) => {
    if (route.request().method() === "GET") return route.fulfill({ json: [] });
    const request = route.request().postDataJSON();
    saved = request.draft;
    return route.fulfill({
      json: { ...request, revision: 1, published_slug: request.draft.slug },
    });
  });
  await page.goto("/tests/editor-harness/index.html?client-profile");
  await page
    .getByRole("button", { name: "Landing pages", exact: true })
    .click();
  await page.getByRole("button", { name: "Criar página" }).click();
  const editor = page.getByRole("region", { name: "Editor de landing page" });
  const preview = editor.getByRole("complementary");
  await preview
    .getByRole("button", { name: "Adicionar à seção 2, coluna 1" })
    .click();
  await editor.getByRole("button", { name: "Âncora", exact: true }).click();
  await editor.getByLabel("Nome da âncora").fill("atendimento");
  await editor.getByRole("button", { name: "Cabeçalho", exact: true }).click();
  await editor.getByRole("button", { name: "Adicionar cabeçalho" }).click();
  await editor.getByLabel("Nome da marca").fill("Clínica Aurora");
  await editor
    .getByLabel(/^Logotipo/)
    .setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: logo });
  await expect(
    preview.getByRole("img", { name: "Clínica Aurora" }),
  ).toHaveAttribute("src", logoUrl);
  await editor.getByRole("button", { name: "Adicionar link" }).click();
  const item = editor
    .locator('details:has(> summary:text-is("Links do menu")) > details')
    .first();
  await item.locator("summary").click();
  await item.getByLabel("Texto do link").fill("Atendimento");
  await item
    .getByRole("button", { name: "Configurar destino do link" })
    .click();
  await item
    .getByRole("combobox", { name: "Tipo de destino", exact: true })
    .selectOption("anchor");
  await item
    .getByRole("combobox", { name: "Destino", exact: true })
    .selectOption({ label: "#atendimento" });
  await editor.getByText("Botão de ação (CTA)", { exact: true }).click();
  await editor.getByRole("button", { name: "Adicionar CTA" }).click();
  const cta = editor.locator(
    'details:has(> summary:text-is("Botão de ação (CTA)"))',
  );
  await cta.getByLabel("Texto do link").fill("Agendar consulta");
  await cta.getByLabel("URL HTTPS").fill("https://example.com/agendar");
  await editor.getByText("Aparência e celular", { exact: true }).click();
  await editor.getByLabel("Fixar no topo ao rolar").check();
  await editor
    .getByRole("combobox", { name: "Menu no celular" })
    .selectOption("both");
  await editor.getByRole("button", { name: "Ver celular" }).click();
  await expect(
    preview.getByText("Agendar consulta", { exact: true }),
  ).toBeVisible();
  const toggle = preview.getByRole("button", { name: "Abrir menu" });
  await toggle.click();
  await expect(
    preview
      .getByRole("navigation", { name: "Menu principal" })
      .getByText("Atendimento", { exact: true }),
  ).toBeVisible();
  if (process.env.HEADER_SHOT)
    await page.screenshot({ path: process.env.HEADER_SHOT });
  await editor.getByRole("button", { name: "Publicar", exact: true }).click();
  await expect(editor.getByRole("status")).toHaveText("Página publicada.");
  expect(saved?.header?.sticky).toBe(true);
  await page.evaluate(
    (p) => sessionStorage.setItem("published-landing", JSON.stringify(p)),
    saved,
  );
  await page.goto("/tests/editor-harness/index.html?public-landing");
  const publicMenu = page.getByRole("navigation", { name: "Menu principal" });
  await expect(
    publicMenu.getByRole("link", { name: "Atendimento" }),
  ).toHaveAttribute("href", "#atendimento");
  await expect(
    page.getByRole("link", { name: "Agendar consulta" }),
  ).toHaveAttribute("href", "https://example.com/agendar");
  await page.setViewportSize({ width: 390, height: 320 });
  await page.getByRole("button", { name: "Abrir menu" }).click();
  await publicMenu.getByRole("link", { name: "Atendimento" }).click();
  await expect(page).toHaveURL(/#atendimento$/);
  await expect(publicMenu).toBeHidden();
  await expect(
    page.getByRole("button", { name: "Abrir menu" }),
  ).toBeInViewport();
  expect(
    await page
      .getByRole("banner")
      .evaluate((el) => getComputedStyle(el).position),
  ).toBe("sticky");
});
