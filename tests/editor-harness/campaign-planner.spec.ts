import { test, expect } from "@playwright/test";

const client = {
  id: "00000000-0000-4000-8000-000000000901",
  name: "Clínica de teste",
  code: "C00",
};

test("planejador visual carrega o mapa, adiciona um nó e alterna para a estratégia", async ({ page }) => {
  await page.route("**/api/campaign-map**", route =>
    route.fulfill({ json: { document: null, revision: 0 } }),
  );
  await page.goto("/tests/editor-harness/index.html");
  await page.evaluate(
    ({ client }) => {
      const frame = document.createElement("iframe");
      frame.id = "planner-frame";
      frame.title = "Planejador visual de campanhas";
      frame.style.cssText = "width:1400px;height:900px;border:0";
      frame.src = "/planejador-visual.html";
      frame.onload = () =>
        frame.contentWindow?.postMessage(
          {
            client,
            plan: { id: "00000000-0000-4000-8000-000000000902" },
            canEdit: true,
            accounts: [{ id: "act_12", name: "Conta teste" }],
            forms: [],
            formsUnavailable: false,
          },
          location.origin,
        );
      document.body.replaceChildren(frame);
    },
    { client },
  );

  const planner = page.frameLocator("#planner-frame");
  await expect(planner.locator("#planner-client")).toHaveText(client.name);

  await planner.locator("#library [data-type]").first().click();
  await expect(planner.locator("[data-node]")).toHaveCount(1);
  await planner.getByRole("button", { name: "Fechar configurações" }).click();

  await planner.locator('#library [data-type="ad"]').click();
  await planner.getByRole("button", { name: /Texto$/ }).click();
  await expect(planner.getByRole("button", { name: "Gerar direcionamentos", exact: true })).toHaveCount(1);
  await expect(planner.getByRole("button", { name: "Gerar legenda", exact: true })).toHaveCount(1);
  await planner.getByRole("button", { name: "Fechar configurações" }).click();

  const surfaceBeforeZoom = await planner.locator("#surface").getAttribute("style");
  await planner.locator("#more").click();
  await expect(planner.locator("#surface")).not.toHaveAttribute("style", surfaceBeforeZoom ?? "");

  await planner.locator("#strategy-view").click();
  await expect(planner.locator("#strategy-panel")).toBeVisible();
  await expect(planner.locator("#map-panel")).toBeHidden();

  await page.locator("#planner-frame").screenshot({ path: "/tmp/agent-browser/planejador-estrategia.png" });
});
