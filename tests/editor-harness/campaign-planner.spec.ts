import { test, expect } from "@playwright/test";

const client = {
  id: "00000000-0000-4000-8000-000000000901",
  name: "Clínica de teste",
  code: "C00",
};

test("planejador visual carrega o mapa, revisa direcionamentos e alterna para a estratégia", async ({ page }) => {
  await page.setViewportSize({ width: 1450, height: 950 });
  await page.route("**/api/campaign-map**", route => {
    if (new URL(route.request().url()).searchParams.get("kind") === "generate-brief") {
      return route.fulfill({ json: { suggestions: [
        ["Agenda vazia sem aviso", "Consultas sumindo do calendário sem explicação", "Cancelamentos de última hora"],
        ["Pacientes não aparecem", "Tentando confirmar consultas que ninguém atende?", "Falta de confirmação"],
        ["Confusão na recepção", "Confusão na agenda causa perda de pacientes. Como evitar isso?", "Desorganização interna"],
        ["Atrasos na confirmação", "Quanto tempo leva para confirmar uma consulta?", "Conferência da agenda"],
        ["Horários esquecidos", "Como os pacientes lembram da próxima consulta?", "Lembretes"],
      ].map(([title, copy, angle]) => ({
        title,
        text: `Ângulo: ${angle}\nTexto na peça: “${copy}”\nCTA: Visite o perfil`,
      })) } });
    }
    return route.fulfill({ json: { document: null, revision: 0 } });
  });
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
  await planner.getByLabel("Direcionamento do criativo", { exact: true }).fill("Melhorar a confirmação de consultas.");
  await planner.getByRole("button", { name: "Gerar direcionamentos", exact: true }).click();
  const review = planner.getByRole("dialog", { name: "Escolher direcionamento" });
  await expect(review).toBeVisible();
  const cards = review.getByRole("article");
  await expect(cards).toHaveCount(3);

  const frame = page.locator("#planner-frame");
  const columns = () => cards.first().evaluate(card => getComputedStyle(card.parentElement!).gridTemplateColumns.split(" ").length);
  await frame.evaluate(element => { element.style.width = "763px"; });
  await expect.poll(columns).toBe(3);
  expect((await review.boundingBox())?.width).toBeGreaterThan(700);
  if (process.env.ATENDHUB_BRIEF_SCREENSHOT) await frame.screenshot({ path: process.env.ATENDHUB_BRIEF_SCREENSHOT });

  await frame.evaluate(element => { element.style.width = "390px"; });
  await expect.poll(columns).toBe(1);
  await cards.first().getByRole("button", { name: "Selecionar opção" }).click();
  await review.getByRole("button", { name: "Usar direcionamento" }).click();
  await expect(planner.getByLabel("Direcionamento do criativo", { exact: true })).toHaveValue(/Consultas sumindo/);
  await frame.evaluate(element => { element.style.width = "1400px"; });
  await planner.getByRole("button", { name: "Fechar configurações" }).click();

  const surfaceBeforeZoom = await planner.locator("#surface").getAttribute("style");
  await planner.locator("#more").click();
  await expect(planner.locator("#surface")).not.toHaveAttribute("style", surfaceBeforeZoom ?? "");

  await planner.locator("#strategy-view").click();
  await expect(planner.locator("#strategy-panel")).toBeVisible();
  await expect(planner.locator("#map-panel")).toBeHidden();

  await page.locator("#planner-frame").screenshot({ path: "/tmp/agent-browser/planejador-estrategia.png" });
});

test("salva a versão do mapa e cria uma campanha pausada com pendências", async ({ page }) => {
  const nodeId = "00000000-0000-4000-8000-000000000903";
  const mapDocument = {
    nodes: [{
      id: nodeId, type: "campaign", lane: 0, x: 28, y: 110,
      values: { "Conta de anúncios": "act_12", "Objetivo Meta": "Tráfego", Estratégia: "Visitas ao site" },
    }],
    links: [], adSequence: 0,
  };
  const requests: string[] = [];
  await page.route("**/api/campaign-map**", async (route) => {
    const request = route.request();
    if (request.method() === "PUT") {
      requests.push("save");
      expect(request.postDataJSON()).toMatchObject({ publish: false, revision: 1, document: mapDocument });
      return route.fulfill({ json: { revision: 2 } });
    }
    if (request.method() === "POST") {
      requests.push("create");
      expect(new URL(request.url()).searchParams.get("kind")).toBe("meta-create");
      expect(request.postDataJSON()).toMatchObject({
        revision: 2, campaignNodeId: nodeId, accountId: "act_12", category: "NONE",
        name: "[C00][VIS][Clínica de teste][Visitas ao site][Tráfego]",
      });
      return route.fulfill({ json: {
        campaignId: "123",
        created: [{ id: "123", name: "Tráfego para o site", type: "Campanha" }],
        pending: [{ name: "Conjunto local", reason: "Defina o orçamento." }],
        url: "https://adsmanager.facebook.com/adsmanager/manage/campaigns?act=12&selected_campaign_ids=123",
      }});
    }
    return route.fulfill({ json: { document: mapDocument, revision: 1 } });
  });
  await page.goto("/tests/editor-harness/index.html");
  await page.evaluate((client) => {
    const frame = document.createElement("iframe");
    frame.id = "planner-frame";
    frame.style.cssText = "width:100%;height:820px;border:0";
    frame.src = "/planejador-visual.html";
    frame.onload = () => frame.contentWindow?.postMessage({
      client,
      plan: { id: "00000000-0000-4000-8000-000000000902" },
      canEdit: true,
      accounts: [{ id: "act_12", name: "Conta teste" }],
      forms: [],
    }, location.origin);
    document.body.replaceChildren(frame);
  }, client);
  const planner = page.frameLocator("#planner-frame");
  await planner.getByRole("button", { name: "Criar campanha na Meta" }).click();
  const dialog = planner.getByRole("dialog", { name: "Criar campanha pausada na Meta" });
  await expect(dialog.getByLabel("Conta de anúncios")).toHaveValue("act_12");
  await dialog.getByLabel("Categoria especial").selectOption("NONE");
  await dialog.getByRole("button", { name: "Criar pausada" }).click();
  await expect(dialog.getByText("Conjunto local · Defina o orçamento.")).toBeVisible();
  await expect(dialog.getByRole("link", { name: "Abrir no Gerenciador de Anúncios" }))
    .toHaveAttribute("href", /selected_campaign_ids=123$/);
  expect(requests).toEqual(["save", "create"]);
});
