import { readFile } from "node:fs/promises";
import { beforeEach, expect, it, vi } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { POST } from "@/app/api/clients/[clientId]/landing-fonts/route";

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
  mocks.access.mockResolvedValue({ clientId });
  mocks.admin.mockReturnValue(
    createClient("https://example.test", "test-key", {
      global: { fetch: transport },
    }),
  );
});
async function upload() {
  const bytes = await readFile("public/fonts/landing/lora.woff2");
  const form = new FormData();
  form.set(
    "font",
    new Blob([Uint8Array.from(bytes)], { type: "application/octet-stream" }),
    "Lora.woff2",
  );
  return POST(
    new Request("https://example.test/upload", { method: "POST", body: form }),
    context,
  );
}
it("envia os bytes da fonte com o MIME verificado mesmo quando o navegador usa um tipo genérico", async () => {
  transport.mockResolvedValue(Response.json({ Key: "ok", Id: "ok" }));
  const result = await upload();
  expect(result.status).toBe(200);
  const [url, options] = transport.mock.calls[0];
  expect(String(url)).toContain("/landing-fonts/" + clientId + "/");
  expect(new Headers(options?.headers).get("content-type")).toBe("font/woff2");
  expect(options?.body).toBeInstanceOf(ArrayBuffer);
});
it("cria o bucket ausente com as restrições de fontes e repete o upload", async () => {
  transport
    .mockResolvedValueOnce(
      Response.json(
        {
          error: "Bucket not found",
          message: "Bucket not found",
          statusCode: "404",
        },
        { status: 400 },
      ),
    )
    .mockResolvedValueOnce(Response.json({ name: "landing-fonts" }))
    .mockResolvedValueOnce(Response.json({ Key: "ok", Id: "ok" }));
  expect((await upload()).status).toBe(200);
  expect(JSON.parse(String(transport.mock.calls[1][1]?.body))).toMatchObject({
    name: "landing-fonts",
    public: true,
    file_size_limit: 4194304,
    allowed_mime_types: ["font/woff2", "font/woff", "font/otf", "font/ttf"],
  });
  expect(transport.mock.calls[0][0]).toBe(transport.mock.calls[2][0]);
});
