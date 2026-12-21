import { afterEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  access: vi.fn(),
  settings: vi.fn(),
  session: vi.fn(),
}));
vi.mock("@/lib/supabase/organization-session", () => ({
  sessionOrganizationContext: mocks.session,
}));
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
import { POST as reviseInbox } from "@/app/api/inbox/conversations/[id]/text-revision/route";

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

it("revisa somente o rascunho de uma conversa do atendente no mesmo webhook da landing page", async () => {
  const id = "00000000-0000-4000-8000-000000000603";
  const query = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    is: vi.fn().mockReturnThis(),
    maybeSingle: vi
      .fn()
      .mockResolvedValueOnce({ data: null })
      .mockResolvedValueOnce({ data: { client_id: clientId } }),
  };
  mocks.session.mockResolvedValue({
    organizationId: "org",
    userId: "attendant",
    supabase: { from: () => query },
  });
  const url = "https://n8n.example.test/webhook/revisar";
  mocks.settings.mockResolvedValue({
    data: { config: { landingTextRevision: url } },
  });
  const send = vi
    .fn<typeof fetch>()
    .mockResolvedValue(Response.json({ text: "Olá! Como posso ajudar?" }));
  vi.stubGlobal("fetch", send);
  const submitInbox = () =>
    reviseInbox(
      new Request("https://painel.example.test/revisar", {
        method: "POST",
        body: JSON.stringify({
          text: "Olá! Como poso ajudar?",
          phone: "ignorado",
        }),
      }),
      { params: Promise.resolve({ id }) },
    );

  expect((await submitInbox()).status).toBe(404);
  expect(mocks.settings).not.toHaveBeenCalled();
  expect(send).not.toHaveBeenCalled();
  expect(await (await submitInbox()).json()).toEqual({
    text: "Olá! Como posso ajudar?",
  });
  expect(query.eq).toHaveBeenCalledWith("organization_id", "org");
  expect(query.eq).toHaveBeenCalledWith("lead.owner_id", "attendant");
  const [target, options] = send.mock.calls[0];
  expect(String(target)).toBe(url);
  expect(JSON.parse(String(options?.body))).toEqual({
    eventType: "inbox.text_revision.requested",
    schemaVersion: 1,
    eventId: expect.any(String),
    organizationId: "org",
    clientId,
    conversationId: id,
    language: "pt-BR",
    text: "Olá! Como poso ajudar?",
  });
});
