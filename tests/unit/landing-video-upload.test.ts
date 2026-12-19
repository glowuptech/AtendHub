import { beforeEach, expect, it, vi } from "vitest";
import { POST } from "@/app/api/clients/[clientId]/landing-video-upload/route";

const mocks = vi.hoisted(() => ({
  access: vi.fn(),
  bucket: vi.fn(),
  createBucket: vi.fn(),
  sign: vi.fn(),
}));
vi.mock("@/features/onboarding/access", () => ({
  access: mocks.access,
  fail: (error: string, status: number) => Response.json({ error }, { status }),
}));
vi.mock("@/features/whatsapp/server", () => ({
  integrationAdmin: () => ({
    storage: { from: mocks.bucket, createBucket: mocks.createBucket },
  }),
}));

const clientId = "00000000-0000-4000-8000-000000000901";
const context = { params: Promise.resolve({ clientId }) };
function request(type: string, size = 100) {
  return POST(
    new Request("https://example.test", {
      method: "POST",
      body: JSON.stringify({ type, size }),
    }),
    context,
  );
}
beforeEach(() => {
  vi.resetAllMocks();
  mocks.access.mockResolvedValue({ clientId, auth: { organizationId: "org" } });
  mocks.bucket.mockReturnValue({
    createSignedUploadUrl: mocks.sign,
    getPublicUrl: (path: string) => ({
      data: { publicUrl: "https://storage.example.test/" + path },
    }),
  });
});
it("bloqueia extensão e tamanho inválidos antes de solicitar assinatura", async () => {
  expect((await request("text/html")).status).toBe(400);
  expect((await request("video/webm", 51 * 1024 * 1024)).status).toBe(400);
  expect(mocks.sign).not.toHaveBeenCalled();
});
it("inicializa o bucket ausente com tipos permitidos e assina o caminho do cliente", async () => {
  mocks.sign
    .mockResolvedValueOnce({
      error: { code: "NoSuchBucket", message: "Bucket not found" },
    })
    .mockResolvedValueOnce({ data: { token: "upload-token" } });
  mocks.createBucket.mockResolvedValue({});
  const response = await request("video/mp4");
  expect(response.ok).toBe(true);
  const body = await response.json();
  expect(body.path).toMatch(
    new RegExp("^org/" + clientId + "/[0-9a-f-]+\\.mp4$"),
  );
  expect(body.token).toBe("upload-token");
  expect(body.url).toBe("https://storage.example.test/" + body.path);
  expect(mocks.createBucket).toHaveBeenCalledWith("landing-videos", {
    public: true,
    fileSizeLimit: 50 * 1024 * 1024,
    allowedMimeTypes: ["video/mp4", "video/webm"],
  });
  expect(mocks.sign.mock.calls).toEqual([[body.path], [body.path]]);
});
