import { afterEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  catalog: [{ pixel: "123456", name: "Form", form_id: "f" }],
  native: [{ event: "PageView", day: "2026-11-29", count: 2 }],
}));
vi.mock("@/lib/supabase/organization-session", () => ({
  sessionOrganizationContext: async () => ({
    role: "super_admin",
    organizationId: "org",
  }),
}));
vi.mock("@/features/paid-media/server", () => ({
  requireAdmin: vi.fn(),
  paidMediaAdmin: () => ({}),
  allRows: vi.fn(),
  reportFailure: () => ({ status: 500, error: "Erro" }),
}));
vi.mock("@/features/paid-media/meta-credentials", () => ({
  getMetaAccess: async () => ({ version: "v27.0", token: "mock" }),
}));
import { allRows } from "@/features/paid-media/server";
import { GET } from "@/app/api/paid-media/pixels/route";
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});
const req = (id: string) =>
  new Request(
    "https://painel.atendehub.app/api/paid-media/pixels?from=2026-11-29&to=2026-11-30&pixel=" +
      id,
  );
it("valida o vínculo do pixel antes de consultar a Meta", async () => {
  vi.mocked(allRows).mockResolvedValueOnce(mocks.catalog);
  const transport = vi.fn();
  vi.stubGlobal("fetch", transport);
  expect((await GET(req("99999"))).status).toBe(404);
  expect(transport).not.toHaveBeenCalled();
});
it("mantém eventos nativos quando a Meta recusa a leitura", async () => {
  vi.mocked(allRows)
    .mockResolvedValueOnce(mocks.catalog)
    .mockResolvedValueOnce(mocks.native)
    .mockResolvedValueOnce([{event:"PageView",registered:2,accepted:1,pending:1,expired:0}]);
  vi.stubGlobal("fetch", async () => new Response(null, { status: 403 }));
  expect(await (await GET(req("123456"))).json()).toMatchObject({
    native: mocks.native,
    meta: null,
    delivery:[{event:"PageView",registered:2,accepted:1,pending:1,expired:0}],
  });
});
it("agrupa pelo dia de Brasília e mantém a nota oficial quando disponível", async () => {
  vi.mocked(allRows)
    .mockResolvedValueOnce(mocks.catalog)
    .mockResolvedValueOnce(mocks.native)
    .mockResolvedValueOnce([{event:"PageView",registered:2,accepted:1,pending:1,expired:0}]);
  vi.stubGlobal("fetch", async (url: URL) =>
    Response.json(
      url.pathname.endsWith("/stats")
        ? {
            data: [
              {
                start_time: "2026-11-30T01:00:00Z",
                data: [{ value: "PageView", count: 4 }],
              },
            ],
          }
        : {
            data: [
              {
                web: {
                  event_match_quality: [
                    { event_name: "PageView", match_quality_score: 6.5 },
                  ],
                },
              },
            ],
          },
    ),
  );
  expect(await (await GET(req("123456"))).json()).toMatchObject({
    meta: [{ day: "2026-11-29", event: "PageView", count: 4 }],
    quality: { PageView: 6.5 },
  });
});
