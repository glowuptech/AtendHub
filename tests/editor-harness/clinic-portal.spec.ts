import { expect, test } from "@playwright/test";
test("mostra os indicadores, os dias do mês e os compromissos do dia", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1320, height: 900 });
  await page.goto("/tests/editor-harness/index.html?clinic-portal");
  await expect(page.getByText("Recebidos com resposta")).toBeVisible();
  if (process.env.PORTAL_SHOTS)
    await page.screenshot({
      path: process.env.PORTAL_SHOTS + "/portal-visao-geral.png",
    });
  await page.getByRole("link", { name: "Agenda", exact: true }).click();
  await expect(page.getByText("Joana Souza")).toBeVisible();
  await expect(
    page.getByRole("link", { name: "2026-12-17 · 1 compromissos" }),
  ).toHaveAttribute("href", "/portal/agendamentos?dia=2026-12-17");
  if (process.env.PORTAL_SHOTS)
    await page.screenshot({
      path: process.env.PORTAL_SHOTS + "/portal-agenda.png",
    });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
});

test("abre a clínica no mesmo domínio e mantém a seleção ao navegar pela agenda", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1320, height: 900 });
  await page.route(/\/portal(?:\/agendamentos)?(?:\?|$)/, async (route) => {
    await route.fulfill({
      response: await route.fetch({
        url: new URL("/tests/editor-harness/index.html", route.request().url())
          .href,
      }),
    });
  });
  await page.goto("/portal");
  const origin = new URL(page.url()).origin;
  await expect(
    page.getByRole("heading", { name: "Portais das clínicas" }),
  ).toBeVisible();
  if (process.env.PORTAL_SHOTS)
    await page.screenshot({
      path: process.env.PORTAL_SHOTS + "/portal-seletor-clinicas.png",
    });
  await page.getByRole("link", { name: /Dra\. Ana Luiza/ }).click();
  await expect(page).toHaveURL(
    origin + "/portal?cliente=00000000-0000-4000-8000-000000000001",
  );
  await expect(page.getByText("Recebidos com resposta")).toBeVisible();
  await page
    .getByRole("navigation", { name: "Navegação da clínica" })
    .getByRole("link", { name: "Agenda", exact: true })
    .click();
  await page.getByRole("link", { name: /2026-12-17/ }).click();
  await expect(page).toHaveURL(
    /agenda.*cliente=00000000-0000-4000-8000-000000000001&dia=2026-12-17$/,
  );
  await expect(page.getByText("Ana Costa")).toBeVisible();
  await page.getByRole("link", { name: "Trocar clínica" }).click();
  await expect(page).toHaveURL(origin + "/portal");
});
