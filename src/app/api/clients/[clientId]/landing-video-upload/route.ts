import { z } from "zod";
import { access, fail, type Context } from "@/features/onboarding/access";
import { integrationAdmin } from "@/features/whatsapp/server";
import {
  landingVideoBucket,
  landingVideoLimit,
} from "@/features/landing-pages/video-upload";

const input = z.object({
  type: z.enum(["video/mp4", "video/webm"]),
  size: z.number().int().positive().max(landingVideoLimit),
});
export async function POST(request: Request, context: Context) {
  const session = await access(context);
  if (session.denied) return session.denied;
  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return fail("Selecione um vídeo MP4 ou WebM de até 50 MB.", 400);
  const extension = parsed.data.type === "video/mp4" ? "mp4" : "webm";
  const path = [
    session.auth.organizationId,
    session.clientId,
    crypto.randomUUID() + "." + extension,
  ].join("/");
  try {
    const storage = integrationAdmin().storage;
    const bucket = storage.from(landingVideoBucket);
    let result = await bucket.createSignedUploadUrl(path);
    if (
      result.error &&
      (/bucket not found/i.test(result.error.message) ||
        ("code" in result.error && result.error.code === "NoSuchBucket"))
    ) {
      const created = await storage.createBucket(landingVideoBucket, {
        public: true,
        fileSizeLimit: landingVideoLimit,
        allowedMimeTypes: ["video/mp4", "video/webm"],
      });
      if (
        created.error &&
        !/already exists|duplicate/i.test(created.error.message)
      )
        throw created.error;
      result = await bucket.createSignedUploadUrl(path);
    }
    if (result.error) throw result.error;
    return Response.json(
      {
        path,
        token: result.data.token,
        url: bucket.getPublicUrl(path).data.publicUrl,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return fail("Não foi possível preparar o envio do vídeo no Storage.", 503);
  }
}
