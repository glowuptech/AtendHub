import { access, fail, type Context } from "@/features/onboarding/access";
import { integrationAdmin } from "@/features/whatsapp/server";
import { imageExtension, imageUploadLimit } from "@/lib/image-upload";

const bucketName = "landing-images";

export async function POST(request: Request, context: Context) {
  const session = await access(context);
  if (session.denied) return session.denied;
  if (Number(request.headers.get("content-length")) > imageUploadLimit + 65536)
    return fail("A imagem deve ter até 4 MB.", 413);
  const image = (await request.formData().catch(() => null))?.get("image");
  if (!(image instanceof File) || !image.size || image.size > imageUploadLimit)
    return fail("Selecione uma imagem de até 4 MB.", 400);
  const extension = await imageExtension(image);
  if (!extension)
    return fail("Escolha uma imagem JPG, PNG ou WebP válida.", 400);

  const key = [
    session.auth.organizationId,
    session.clientId,
    crypto.randomUUID() + "." + extension,
  ].join("/");
  try {
    const storage = integrationAdmin().storage;
    const bucket = storage.from(bucketName);
    const bytes = await image.arrayBuffer();
    const upload = () =>
      bucket.upload(key, bytes, {
        contentType: image.type,
        cacheControl: "31536000",
      });
    let { error } = await upload();
    if (
      error &&
      (/bucket not found/i.test(error.message) ||
        ("code" in error && error.code === "NoSuchBucket"))
    ) {
      const created = await storage.createBucket(bucketName, {
        public: true,
        fileSizeLimit: imageUploadLimit,
        allowedMimeTypes: ["image/jpeg", "image/png", "image/webp"],
      });
      if (
        created.error &&
        !/already exists|duplicate/i.test(created.error.message)
      )
        throw created.error;
      ({ error } = await upload());
    }
    if (error) throw error;
    return Response.json(
      { url: bucket.getPublicUrl(key).data.publicUrl },
      { status: 201 },
    );
  } catch (error) {
    console.error(
      "landing-images upload",
      error instanceof Error ? error.message : "storage failure",
    );
    return fail(
      "Não foi possível guardar a imagem. Confira o Storage do projeto e tente novamente.",
      503,
    );
  }
}
