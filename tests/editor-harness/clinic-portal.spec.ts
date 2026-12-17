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
