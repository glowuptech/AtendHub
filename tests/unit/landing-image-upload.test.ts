import { beforeEach, expect, it, vi } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { POST } from "@/app/api/clients/[clientId]/landing-images/route";

const mocks = vi.hoisted(() => ({ admin: vi.fn(), access: vi.fn() }));
vi.mock("@/features/whatsapp/server", () => ({
  integrationAdmin: mocks.admin,
}));
vi.mock("@/features/onboarding/access", () => ({
  access: mocks.access,
  fail: (error: string, status: number) => Response.json({ error }, { status }),
}));
const clientId = "00000000-0000-4000-8000-000000000901";
const context = { params: Promise.resolve({ clientId }) };
const transport = vi.fn<typeof fetch>();
beforeEach(() => {
  transport.mockReset();
  mocks.access.mockResolvedValue({ clientId, auth: { organizationId: "org" } });
  mocks.admin.mockReturnValue(
    createClient("https://example.test", "test-key", {
      global: { fetch: transport },
    }),
  );
});

function upload(bytes: Uint8Array<ArrayBuffer>) {
  const form = new FormData();
  form.set("image", new Blob([bytes], { type: "image/png" }), "imagem.png");
  return POST(
    new Request("https://example.test/upload", { method: "POST", body: form }),
    context,
  );
}
it("rejeita arquivo com conteúdo incompatível antes de acessar o Storage", async () => {
  expect((await upload(new Uint8Array([1, 2, 3]))).status).toBe(400);
  expect(transport).not.toHaveBeenCalled();
});
it("inicializa o armazenamento e retorna o endereço público da imagem do cliente", async () => {
  transport
    .mockResolvedValueOnce(
      Response.json(
        { message: "Bucket not found", statusCode: "404" },
        { status: 400 },
      ),
    )
    .mockResolvedValueOnce(Response.json({ name: "landing-images" }))
    .mockResolvedValueOnce(Response.json({ Key: "ok", Id: "ok" }));
  const bytes = Uint8Array.from(
    Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aS1kAAAAASUVORK5CYII=",
      "base64",
    ),
  );
  const res = await upload(bytes);
  expect(res.status).toBe(201);
  expect((await res.json()).url).toContain(
    "/object/public/landing-images/org/" + clientId + "/",
  );
  const [, options] = transport.mock.calls[2];
  expect(new Uint8Array(options?.body as ArrayBuffer)).toEqual(bytes);
  expect(new Headers(options?.headers).get("content-type")).toBe("image/png");
});
