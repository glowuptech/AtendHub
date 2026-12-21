import { afterEach, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { exportCampaignMap } from "@/features/paid-media/campaign-map-export";

type Admin = Parameters<typeof exportCampaignMap>[0];
type Row = {
  node_id: string;
  meta_id: string | null;
  account_id: string;
  payload_key: string;
};
function memoryExports() {
  const records = new Map<string, Row>();
  const from = vi.fn(() => ({
    insert: async (row: Row) => {
      if (records.has(row.node_id)) return { error: { code: "23505" } };
      records.set(row.node_id, { ...row, meta_id: null });
      return {};
    },
    select: () => ({
      match: ({ node_id }: Row) => ({
        maybeSingle: async () => ({ data: records.get(node_id) }),
      }),
    }),
    update: ({ meta_id }: Row) => ({
      match: ({ node_id }: Row) => ({
        is: () => ({
          select: () => ({
            maybeSingle: async () => {
              const row = records.get(node_id)!;
              row.meta_id = meta_id;
              return { data: { meta_id } };
            },
          }),
        }),
      }),
    }),
    delete: () => ({
      match: ({ node_id }: Row) => ({
        is: async () => {
          records.delete(node_id);
          return {};
        },
      }),
    }),
  }));
  return { from } as unknown as Admin;
}

const campaignNodeId = "00000000-0000-4000-8000-000000000001";
const setId = "00000000-0000-4000-8000-000000000002";
const document = {
  nodes: [
    {
      id: campaignNodeId,
      lane: 0,
      type: "campaign",
      values: { "Objetivo Meta": "Tráfego" },
    },
    {
      id: setId,
      lane: 0,
      type: "set",
      values: {
        Nome: "Brasil",
        "Local da conversão": "Site",
        "Meta de desempenho": "Maximizar o número de cliques no link",
        Localização: "Brasil",
        "Valor do orçamento (R$)": "25,50",
      },
    },
    {
      id: "ad",
      lane: 0,
      type: "ad",
      values: { "ID do criativo na Meta": "111" },
    },
    {
      id: "missing",
      lane: 0,
      type: "ad",
      values: { "Nome do criativo": "Criativo pendente" },
    },
  ] as Parameters<typeof exportCampaignMap>[4]["nodes"],
  links: [
    { a: campaignNodeId, b: setId },
    { a: setId, b: "ad" },
    { a: setId, b: "missing" },
  ],
};
const input = {
  name: "Visitas",
  accountId: "act_42",
  category: "NONE" as const,
  campaignNodeId,
  revision: 3,
};
const scope = { plan_id: "plan", organization_id: "org", client_id: "client" };
const access = { token: "fake", version: "v99.0" };
afterEach(() => vi.unstubAllGlobals());

it("cria campanha, conjunto e anúncio pausados, relata pendências e reaproveita os IDs", async () => {
  const send = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json({ id: "1" }))
    .mockResolvedValueOnce(Response.json({ id: "2" }))
    .mockResolvedValueOnce(Response.json({ id: "3" }));
  vi.stubGlobal("fetch", send);
  const admin = memoryExports();
  const result = await exportCampaignMap(
    admin,
    scope,
    access,
    "BRL",
    document,
    input,
  );
  expect(result.created.map(({ id }) => id)).toEqual(["1", "2", "3"]);
  expect(result.pending.map(({ name }) => name)).toEqual(["Criativo pendente"]);
  expect(result.url).toContain("selected_campaign_ids=1");
  const bodies = send.mock.calls.map(([url, init]) => [
    new URL(String(url)).pathname.split("/").at(-1),
    Object.fromEntries(init?.body as URLSearchParams),
  ]);
  expect(bodies).toMatchObject([
    [
      "campaigns",
      {
        name: "Visitas",
        status: "PAUSED",
        objective: "OUTCOME_TRAFFIC",
        special_ad_categories: "[]",
      },
    ],
    [
      "adsets",
      {
        campaign_id: "1",
        status: "PAUSED",
        optimization_goal: "LINK_CLICKS",
        daily_budget: "2550",
      },
    ],
    [
      "ads",
      { adset_id: "2", status: "PAUSED", creative: '{"creative_id":"111"}' },
    ],
  ]);
  expect(
    await exportCampaignMap(admin, scope, access, "BRL", document, input),
  ).toEqual(result);
  expect(send).toHaveBeenCalledTimes(3);
});

it("bloqueia uma segunda criação se a Meta não confirmou o primeiro envio", async () => {
  const admin = memoryExports();
  const send = vi.fn<typeof fetch>().mockRejectedValue(new Error("timeout"));
  vi.stubGlobal("fetch", send);
  const run = () =>
    exportCampaignMap(admin, scope, access, "BRL", document, input);
  await expect(run()).rejects.toThrow("A Meta não confirmou");
  await expect(run()).rejects.toThrow("em andamento ou sem confirmação");
  expect(send).toHaveBeenCalledTimes(1);
});

it("libera nova tentativa após rejeição confirmada de permissão", async () => {
  const admin = memoryExports();
  const send = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(
      Response.json({ error: { code: 200 } }, { status: 403 }),
    )
    .mockResolvedValueOnce(Response.json({ id: "8" }));
  vi.stubGlobal("fetch", send);
  const isolated = { nodes: document.nodes.slice(0, 1), links: [] };
  const run = () =>
    exportCampaignMap(admin, scope, access, "BRL", isolated, input);
  await expect(run()).rejects.toThrow("ads_management");
  await expect(run()).resolves.toMatchObject({ campaignId: "8" });
  expect(send).toHaveBeenCalledTimes(2);
});
