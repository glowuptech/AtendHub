import { afterEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ access: vi.fn(), settings: vi.fn() }));
vi.mock("@/features/onboarding/access", () => ({
  access: mocks.access,
  fail: (error: string, status: number) => Response.json({ error }, { status }),
}));
vi.mock("@/features/whatsapp/server", () => ({
  destinationUrl: (value?: string) => (value ? new URL(value) : null),
  integrationAdmin: () => ({
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: mocks.settings }) }),
    }),
  }),
}));
import { POST } from "@/app/api/clients/[clientId]/landing-text-revision/route";

const clientId = "00000000-0000-4000-8000-000000000001";
const context = { params: Promise.resolve({ clientId }) };
function submit(elementType: string) {
  return POST(
    new Request("https://painel.atendehub.app/revisar", {
      method: "POST",
      body: JSON.stringify({ elementType, text: "Conheça noso trabalho" }),
    }),
    context,
  );
}
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

it("envia o evento versionado ao endereço cadastrado e entrega o texto revisado", async () => {
  mocks.access.mockResolvedValue({ clientId, auth: { organizationId: "org" } });
  mocks.settings.mockResolvedValue({
    data: {
      config: {
        landingTextRevision: "https://n8n.example.test/webhook/revisar",
      },
    },
    error: null,
  });
  const send = vi
    .fn<typeof fetch>()
    .mockResolvedValue(Response.json({ text: "Conheça nosso trabalho" }));
  vi.stubGlobal("fetch", send);
  const response = await submit("h1");
  expect(await response.json()).toEqual({ text: "Conheça nosso trabalho" });
  const [url, options] = send.mock.calls[0];
  expect(String(url)).toBe("https://n8n.example.test/webhook/revisar");
  expect(JSON.parse(String(options?.body))).toMatchObject({
    eventType: "landing_page.text_revision.requested",
    schemaVersion: 1,
    organizationId: "org",
    clientId,
    elementType: "h1",
    language: "pt-BR",
    text: "Conheça noso trabalho",
  });
});

it("bloqueia acesso negado e tipos fora da revisão antes de consultar o destino", async () => {
  mocks.access
    .mockResolvedValueOnce({ denied: new Response(null, { status: 403 }) })
    .mockResolvedValueOnce({ clientId, auth: { organizationId: "org" } });
  expect((await submit("h1")).status).toBe(403);
  expect((await submit("image")).status).toBe(400);
  expect(mocks.settings).not.toHaveBeenCalled();
});
