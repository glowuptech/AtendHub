import { test, expect } from "@playwright/test";
import { clients } from "../../src/lib/mocks/fixtures";
import { emptyMetrics } from "../../src/features/paid-media/metrics";
import type { MediaReport, Plan } from "../../src/features/paid-media/model";

const clientId = "00000000-0000-4000-8000-000000000901";
const empty = {
  canManage: true,
  attributionAvailable: true,
  clients: [{ id: clientId, name: "Clínica de teste", code: null }],
  accounts: [],
  campaigns: [],
  ads: [],
  totals: [],
  daily: [],
  pending: [],
  sources: [],
  services: [],
  leadTotals: { total: 0, withCampaign: 0, withoutCampaign: 0, duplicatesRemoved: 0, daily: [] },
} satisfies MediaReport;
const metrics = {
  ...emptyMetrics(),
  spend: 100,
  impressions: 2000,
  profile_visits: 10,
};
const report: MediaReport = {
  ...empty,
  clients: [{ id: clientId, name: "Clínica de teste", code: "C00" }],
  accounts: [
    {
      account_id: "act_12",
      name: "Conta teste",
      currency: "BRL",
      timezone: "America/Sao_Paulo",
      shared: true,
      latestSync: "2026-11-23T10:00Z",
      coveredDays: 1,
      clientIds: [clientId],
    },
  ],
  campaigns: [
    {
      account_id: "act_12",
      campaign_id: "100",
      name: "Campanha de teste",
      client_id: clientId,
      stage: "ATR",
      manual: false,
      currency: "BRL",
      metrics,
    },
  ],
  totals: [{ currency: "BRL", ...metrics }],
  campaignDays:[{day:"2026-12-03",campaign_id:"100",metrics}],
};

test("vincula uma conta, sincroniza e exibe o indicador de Visibilidade", async ({
  page,
}) => {
  let linked = false,
    synced = false,
    credentialSaved = false;
  const credentialStatus = () => ({
    configured: credentialSaved,
    updatedAt: credentialSaved ? "2026-11-23T13:00:00Z" : null,
    setupMessage: null,
  });
  await page.route("**/api/paid-media**", async (route) => {
    const url = new URL(route.request().url());
    if (route.request().method() === "POST") {
      const cmd = route.request().postDataJSON();
      if (cmd.action === "saveMetaCredential") {
        expect(cmd.version).toBeUndefined();
        if (cmd.token === "test-token-invalid")
          return route.fulfill({
            status: 422,
            json: { error: "Token recusado pela Meta." },
          });
        expect(cmd.token).toBe("test-token-valid");
        credentialSaved = true;
        return route.fulfill({ json: credentialStatus() });
      }
      if (cmd.action === "link") {
        expect(cmd).toMatchObject({
          clientId,
          accountId: "act_12",
          mode: "shared",
        });
        linked = true;
      }
      if (cmd.action === "sync") {
        expect(cmd.accountId).toBe("act_12");
        synced = true;
      }
      return route.fulfill({ json: { ok: true } });
    }
    if (url.searchParams.get("kind") === "accountFunds")
      return route.fulfill({
        json: {
          prepaid: true,
          available: "R$ 50,00",
          currency: "BRL",
          amountDue: null,
          checkedAt: "2026-12-04T10:00:00Z",
        },
      });
    if(url.searchParams.get("kind")==="phrases")return route.fulfill({json:{rules:[],connections:[]}});
    if (url.searchParams.get("kind") === "metaAccounts")
      return route.fulfill({
        json: [
          {
            id: "act_12",
            name: "Conta teste",
            currency: "BRL",
            timezone_name: "America/Sao_Paulo",
          },
        ],
      });
    if (url.searchParams.get("kind") === "metaCredential")
      return route.fulfill({ json: credentialStatus() });
    if (url.searchParams.get("kind") === "syncStatus")
      return route.fulfill({
        json: {
          configured: true,
          accounts: [
            {
              accountId: "act_12",
              state: "failed",
              lastAttemptAt: "2026-11-23T08:00Z",
              error: "Confira a credencial Meta.",
            },
          ],
        },
      });
    return route.fulfill({
      json: synced
        ? report
        : linked
          ? {
              ...empty,
              accounts: report.accounts.map((a) => ({ ...a, coveredDays: 0 })),
            }
          : empty,
    });
  });
  await page.setViewportSize({ width: 390, height: 900 });
  await page.goto("/tests/editor-harness/index.html?paid-media");
  await expect(
    page.getByRole("heading",{name:"Evolução diária"}),
  ).toBeVisible();
  await page.getByRole("button", { name: "Configurações" }).click();
  await page.getByText("Gerenciar contas vinculadas",{exact:true}).click();
  const tokenField = page.getByLabel("Token de acesso");
  await expect(tokenField).toHaveAttribute("type", "password");
  await expect(page.getByLabel("Versão da Graph API")).toHaveCount(0);
  await tokenField.fill("test-token-invalid");
  await page.getByRole("button", { name: "Salvar token" }).click();
  await expect(page.getByRole("alert")).toHaveText("Token recusado pela Meta.");
  await tokenField.fill("test-token-valid");
  await page.getByRole("button", { name: "Salvar token" }).click();
  await expect(tokenField).toHaveValue("");
  await expect(
    page.getByRole("button", { name: "Atualizar token" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Buscar contas na Meta" }).click();
  await page
    .getByRole("combobox", { name: "Conta", exact: true })
    .selectOption("act_12");
  await page
    .getByRole("combobox", { name: "Uso da conta" })
    .selectOption("shared");
  await page.getByRole("button", { name: "Vincular conta" }).click();
  await expect(
    page.getByText(/Falha na sincronização.*Confira a credencial Meta/),
  ).toBeVisible();
  await page.getByRole("button", { name: "Sincronizar período" }).click();
  await expect(
    page.getByText("Sincronização concluída.", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Funil VIDA" }).click();
  const attraction=page.getByRole("button",{name:/Visibilidade.*Visitas ao perfil/});
  await expect(attraction).toContainText("10");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});

test("salva um plano VIDA, mantém vínculos e mostra realizado", async ({
  page,
}) => {
  const plans: Plan[] = [];
  await page.route("**/api/paid-media**", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith("assistant"))
      return route.fulfill({ json: { configured: false, items: [] } });
    if (route.request().method() === "POST") {
      const { plan } = route.request().postDataJSON();
      expect(plan.stages.ATR).toMatchObject({
        hypothesis: "Um vídeo melhora a descoberta.",
        campaignIds: ["100"],
      });
      const saved = {
        ...plan,
        id: "00000000-0000-4000-8000-000000000902",
        revision: 1,
      };
      plans.splice(0, plans.length, saved);
      return route.fulfill({ json: saved });
    }
    if (url.searchParams.get("kind") === "plans")
      return route.fulfill({ json: plans });
    return route.fulfill({ json: report });
  });
  await page.goto("/tests/editor-harness/index.html?campaign-planning");
  await page
    .getByRole("textbox", { name: "Nome do plano" })
    .fill("Plano de novembro");
  await page
    .getByRole("textbox", { name: "Hipótese", exact: true })
    .first()
    .fill("Um vídeo melhora a descoberta.");
  await page
    .getByRole("listbox", { name: "Campanhas vinculadas" })
    .first()
    .selectOption("100");
  await page.getByRole("button", { name: "Salvar plano" }).click();
  await expect(
    page.getByRole("heading", { name: "Plano de novembro", exact: true }),
  ).toBeVisible();
  await expect(page.getByText("Realizado · período salvo")).toBeVisible();
  await page.reload();
  await page
    .getByRole("combobox", { name: "Plano", exact: true })
    .selectOption({ label: "Plano de novembro · Rascunho" });
  await expect(
    page.getByRole("textbox", { name: "Hipótese", exact: true }).first(),
  ).toHaveValue("Um vídeo melhora a descoberta.");
});

test("mostra os resultados, os recortes da Meta e o limite por conta no resumo", async ({
  page,
}) => {
  await page.route("**/api/paid-media?**", async (route) => {
    const params = new URL(route.request().url()).searchParams;
    if (params.get("kind") === "analytics")
      return route.fulfill({
        json: {
          accounts: [
            {
              accountId: "act_12",
              delivery: {
                spend: 270,
                impressions: 4000,
                reach: 2000,
                linkClicks: 200,
                engagement: 400,
              },
              billing: { spendLimit: 1000, remainingLimit: 750 },
              genders: [
                { key: "female", impressions: 3000, linkClicks: 150 },
                { key: "male", impressions: 1000, linkClicks: 50 },
              ],
              ages: [{ key: "25-34", impressions: 4000, linkClicks: 200 }],
              placements: [
                { key: "instagram:feed", impressions: 4000, linkClicks: 200 },
              ],
            },
          ],
        },
      });
    const results = {
      ...metrics,
      spend: 270,
      impressions: 4000,
      form_leads: 5,
      whatsapp_conversations: 1,
      crmLeads: 2,
      crmForms: 1,
      crmWhatsApp: 1,
      qualified: 1,
      appointments: 1,
    };
    const day = params.get("to");
    return route.fulfill({
      json: {
        ...report,
        totals: [{ currency: "BRL", ...results }],
        leadTotals: { total: 1, withCampaign: 1, withoutCampaign: 0, duplicatesRemoved: 0, daily: [{ day, total: 1 }] },
        daily: [
          {
            currency: "BRL",
            day,
            spend: 270,
            form_leads: 5,
            cadastros: 1,
            whatsapp_conversations: 1,
          },
        ],
        campaigns: [{ ...report.campaigns[0], metrics: results }],
      },
    });
  });
  await page.setViewportSize({ width: 390, height: 900 });
  await page.goto("/tests/editor-harness/index.html?paid-media");
  await expect(page.getByRole("heading",{name:"Funil de conversão"})).toBeVisible();
  await expect(page.locator("#chart")).toBeVisible();
  await expect(page.locator("#financeChart")).toBeVisible();
  await expect(page.locator("#goalChart")).toBeVisible();
  await page.getByLabel("Métrica do gráfico").selectOption("appointments");
  await page.locator("#chart").focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.locator("#hover")).toBeVisible();
  await page.getByRole("button",{name:"Público",exact:true}).click();
  await expect(page.getByText("Instagram · Feed")).toBeVisible();
  await expect(page.getByText("Feminino")).toBeVisible();
  await page.getByRole("button",{name:"Carteira",exact:true}).click();
  await expect(page.getByRole("heading",{name:"Planejamento do orçamento"})).toBeVisible();
  await page.getByRole("button",{name:"Diário",exact:true}).click();
  await expect(page.getByRole("heading",{name:"Resultados por dia"})).toBeVisible();
  const daily = page.locator("section.box").filter({ has: page.getByRole("heading", { name: "Resultados por dia" }) });
  await expect(daily.getByRole("cell").nth(6)).toHaveText("1");
  await expect(daily.getByRole("cell").nth(7)).toContainText("270,00");
  await page.getByLabel("Período",{exact:true}).selectOption("30");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});

test("perfil do cliente usa a mesma faixa de datas na Visão geral e no dashboard", async ({
  page,
}) => {
  const profileId = clients[0].id;
  await page.route(`**/api/clients/${profileId}/overview?**`, async (route) => {
    const search = new URL(route.request().url()).searchParams;
    const day = search.get("to")!;
    return route.fulfill({
      json: {
        leadCount: 7,
        appointmentCount: 0,
        converted: 2,
        responded: 5,
        responseAverage: 8,
        handlingCount: 1,
        handlingAverage: 10,
        views: 12,
        submitted: 3,
        attendance: { present: 0, known: 0 },
        daily: [{ day, leads: 7, appointments: 0 }],
        stages: { new: 7 },
        forms: [
          { id: "form", name: "Captação da clínica", views: 12, submitted: 3 },
        ],
        awaitingResponse: [],
        recentAppointments: [],
      },
    });
  });
  await page.route("**/api/paid-media?**", async (route) => {
    const search = new URL(route.request().url()).searchParams;
    if (search.get("kind") === "accountFunds")
      return route.fulfill({
        json: {
          prepaid: null,
          available: null,
          currency: "BRL",
          amountDue: null,
          checkedAt: new Date().toISOString(),
        },
      });
    expect(search.get("clientId")).toBe(profileId);
    if (search.get("kind") === "analytics")
      return route.fulfill({ json: { accounts: [] } });
    const value = { ...metrics, spend: 180 };
    return route.fulfill({
      json: {
        ...report,
        clients: [{ id: profileId, name: clients[0].name, code: "C00" }],
        accounts: report.accounts.map((a) => ({
          ...a,
          clientIds: [profileId],
        })),
        campaigns: report.campaigns.map((c) => ({
          ...c,
          client_id: profileId,
          metrics: value,
        })),
        totals: [{ currency: "BRL", ...value }],
        daily: [
          {
            currency: "BRL",
            day: search.get("to"),
            spend: 180,
            form_leads: 4,
            whatsapp_conversations: 2,
          },
        ],
      },
    });
  });
  await page.setViewportSize({ width: 390, height: 900 });
  await page.goto("/tests/editor-harness/index.html?client-profile");
  await expect(page.getByText("Captação da clínica")).toBeVisible();
  await expect(page.getByText("R$ 180,00", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Últimos 7 dias" }).click();
  const from = await page.getByLabel("De", { exact: true }).inputValue();
  await page
    .getByRole("button", { name: "Ver dashboard de tráfego pago" })
    .click();
  const dashboard = page.getByRole("region", {
    name: "Dashboard de tráfego pago do cliente",
  });
  await expect(
    dashboard.getByRole("heading", { name: "Evolução diária" }),
  ).toBeVisible();
  await expect(dashboard.getByLabel("De", { exact: true })).toHaveValue(from);
  await expect(
    dashboard.locator("#chart"),
  ).toBeVisible();
  await expect(
    dashboard.getByRole("combobox", { name: "Cliente", exact: true }),
  ).toHaveCount(0);
  await dashboard.getByLabel("Período",{exact:true}).selectOption("30");
  await dashboard.getByLabel("Período",{exact:true}).selectOption("custom");
  const updatedFrom = await dashboard
    .getByLabel("De", { exact: true })
    .inputValue();
  await page.getByRole("button", { name: "Visão geral" }).click();
  await expect(page.getByLabel("De", { exact: true })).toHaveValue(updatedFrom);
  await expect(page.getByText("R$ 180,00", { exact: true })).toBeVisible();
});

test("preserva as dez abas, os gráficos e os pares de módulos do protótipo v14", async ({page})=>{
  const errors:string[]=[];
  page.on("pageerror", e=>errors.push(e.message));
  const metrics={...report.campaigns[0].metrics,form_leads:12,crmLeads:10,appointments:6,confirmed:4,attended:3,video_half:25,profile_visits:20};
  const sample={...report,campaigns:[{...report.campaigns[0],metrics}],totals:[{...metrics,currency:"BRL"}],
    campaignDays:[{day:"2026-12-03",campaign_id:"100",metrics}],daily:[{day:"2026-12-03",currency:"BRL",spend:100,form_leads:12,bookings:6,attributed:10}],
    sources:[{source:"WhatsApp direto",campaign:"Sem campanha",bookings:2,leads:4}],
    services:[{day:"2026-12-03",stage:"ATR",service:"Consulta inicial",count:3,cents:60000,scheduledCents:90000}]};
  await page.route("**/api/paid-media**",route=>{
    const url=new URL(route.request().url()),kind=url.searchParams.get("kind");
    const json=kind==="accountFunds"?{prepaid:true,available:"R$ 128,40",average:42,currency:"BRL",remaining:350,daysLeft:3.1,checkedAt:"2026-12-03T12:00:00Z"}
      :kind==="goals"?{configured:1,daily_budget:45,leads:105,bookings:28,series:{"2026-12-03":{leads:10,bookings:6}}}
      :kind==="analytics"||kind==="syncStatus"?{accounts:[]}:kind==="assets"?{assets:[],warnings:[]}:kind==="phrases"?{connections:[],rules:[]}:kind?{}:sample;
    return route.fulfill({json});
  });
  await page.setViewportSize({width:1582,height:900});
  await page.goto("/tests/editor-harness/index.html?paid-media");
  const tabs=page.locator("#tabs button");
  await expect(tabs).toHaveText(["Resumo","Diário","Funil VIDA","Campanhas","Criativos","Público","Carteira","Diagnóstico","Configurações","Metas"]);
  const headingOrder=page.locator(".paid-v14 h2");
  await expect(headingOrder).toHaveText(["Evolução diária","Funil de conversão","Eficiência e entrega","Desempenho por cliente","Acompanhamento de metas","Fontes dos leads no CRM","Financeiro","Faturamento diário","Faturamento por serviço"]);
  for(const pair of [["Evolução diária","Funil de conversão"],["Acompanhamento de metas","Fontes dos leads no CRM"],["Faturamento diário","Faturamento por serviço"]]){
    const a=await page.getByRole("heading",{name:pair[0],exact:true}).locator("..").boundingBox();
    const b=await page.getByRole("heading",{name:pair[1],exact:true}).boundingBox();
    expect(a!.x).toBeLessThan(b!.x);expect(Math.abs(a!.y-b!.y)).toBeLessThan(50);
  }
  await expect(page.locator(".source-ranking")).toBeVisible();
  await page.locator("#goalMetric").selectOption("crm");
  await page.locator("#financeChart").focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.locator(".finance-hover")).toBeVisible();
  if(process.env.PAID_MEDIA_CAPTURE){
    await page.locator("#goalMetric").selectOption("appointments");
    await page.locator(".paid-v14 h1").click();
    await page.evaluate(()=>window.scrollTo(0,0));
    await page.screenshot({path:process.env.PAID_MEDIA_CAPTURE,fullPage:true});
  }
  await tabs.getByText("Diário",{exact:true}).click();await expect(page.locator("#chart")).toBeVisible();
  await tabs.getByText("Funil VIDA",{exact:true}).click();
  const cards = page.locator(".vida-card");
  await expect(cards).toHaveCount(4);
  await expect(cards.nth(0).locator(".vida-result > span")).toHaveText([
    "Visitas ao perfil20", /Custo por visitaR\$\s*5,00/, /InvestimentoR\$\s*100,00/, /CPMR\$\s*50,00/,
  ]);
  await expect(cards.nth(1).locator(".vida-result > span")).toHaveText([
    "Visualizações de 50% do vídeo ou mais—", "Custo por visualização de 50%—", "Investimento—", "CPM—",
  ]);
  for (const card of [cards.nth(2), cards.nth(3)]) {
    await expect(card.locator(".vida-result small")).toHaveText(["Cadastros", "CPL", "Investimento", "CPM"]);
  }
  await cards.nth(1).click();
  await expect(page.locator("#vidaChart")).toBeVisible();await expect(page.getByRole("heading",{name:"Faturamento atribuído"})).toBeVisible();
  await page.getByText("Ver campanhas da etapa →").click();await expect(page.getByLabel("Etapa",{exact:true})).toHaveValue("INT");
  await page.getByLabel("Etapa",{exact:true}).selectOption("all");await page.getByRole("button",{name:"Campanha de teste",exact:true}).click();
  await expect(page.getByRole("dialog")).toBeVisible();await page.keyboard.press("Escape");
  for(const [tab,heading] of [["Criativos","Buscar por nome"],["Público","Posicionamentos"],["Carteira","Planejamento do orçamento"],["Diagnóstico","Pixel e API de Conversões"],["Configurações","Atribuição do WhatsApp"],["Metas","Metas por cliente"]]){
    await tabs.getByText(tab,{exact:true}).click();
    if(tab==="Criativos")await expect(page.getByRole("searchbox")).toBeVisible();
    else await expect(page.getByRole("heading",{name:heading,exact:true})).toBeVisible();
  }
  await tabs.getByText("Resumo",{exact:true}).click();await page.setViewportSize({width:390,height:844});
  await expect(page.locator("#chart")).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});

test("compara semanas parciais pelos mesmos dias e recalcula as taxas", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-08T15:00:00Z"));
  await page.route("**/api/paid-media?**", route => {
    const params = new URL(route.request().url()).searchParams;
    if (params.get("kind")) return route.fulfill({ json: {} });
    const from = params.get("from") ?? "";
    const to = params.get("to") ?? "";
    const daily = ([
      ["2026-11-30", 120, 1000, 100],
      ["2026-12-01", 80, 1000, 100],
      ["2026-12-02", 100, 1000, 100],
      ["2026-12-03", 100, 1000, 100],
      ["2026-12-04", 100, 1000, 100],
      ["2026-12-05", 100, 1000, 100],
      ["2026-12-06", 100, 1000, 100],
      ["2026-12-07", 50, 1000, 100],
      ["2026-12-08", 100, 3000, 600],
    ] as const).filter(([day]) => day >= from && day <= to)
      .map(([day, spend, impressions, clicks]) => ({ day, currency: "BRL", spend, impressions, clicks }));
    return route.fulfill({ json: { ...report, daily } });
  });
  await page.goto("/tests/editor-harness/index.html?paid-media");
  await page.getByRole("button", { name: "Diário", exact: true }).click();
  const weekly = page.locator("section.box").filter({
    has: page.getByRole("heading", { name: "Resultados por semana" }),
  });
  await expect(weekly.getByRole("columnheader")).toHaveCount(13);
  const latest = weekly.getByRole("row").filter({ hasText: "07/12/2026 a 08/12/2026" });
  await expect(latest).toContainText("Parcial");
  await expect(latest.getByRole("cell").nth(1)).toContainText(/150,00.*↓/);
  await expect(latest.getByRole("cell").nth(1).locator(".better")).toHaveCount(1);
  await expect(latest.getByRole("cell").nth(3)).toContainText("37,50");
  await expect(latest.getByRole("cell").nth(5)).toContainText(/17,50%.*↑/);
  await expect(page.getByRole("heading", { name: "Resultados por dia" })).toBeVisible();
});
