import { z } from "zod";
import { clientScope, MediaError, paidMediaAdmin } from "@/features/paid-media/server";
import { access, fail, type Context } from "@/features/onboarding/access";
import {
  brandBucket, brandFolder, brandImageLimit, brandReferenceLimit, listBrandReferences,
} from "@/features/onboarding/brand-references";

const extensions = new Map([
  ["image/jpeg", "jpg"], ["image/png", "png"], ["image/webp", "webp"],
]);

async function route(request: Request, context: Context) {
  const session = await access(context);
  if (session.denied) return session.denied;
  const { auth, clientId } = session;
  try {
    await clientScope(auth, clientId);
    const admin = paidMediaAdmin();
    const folder = brandFolder(auth.organizationId, clientId);
    const bucket = admin.storage.from(brandBucket);
    if (request.method === "GET") {
      return Response.json(await listBrandReferences(admin, auth.organizationId, clientId),
        { headers: { "Cache-Control": "private, no-store" } });
    }
    if (request.method === "DELETE") {
      const id = z.string().regex(/^[0-9a-f-]{36}\.(jpg|png|webp)$/)
        .safeParse(new URL(request.url).searchParams.get("id"));
      if (!id.success) return fail("Referência inválida.", 400);
      const { error } = await bucket.remove([`${folder}/${id.data}`]);
      if (error) throw error;
      return new Response(null, { status: 204 });
    }
    if (Number(request.headers.get("content-length")) > brandImageLimit + 65536) {
      return fail("A imagem deve ter até 4 MB.", 413);
    }
    const form = await request.formData().catch(() => null);
    const image = form?.get("image");
    if (!(image instanceof File) || !image.size || image.size > brandImageLimit) {
      return fail("Envie uma imagem de até 4 MB.", 400);
    }
    const extension = extensions.get(image.type);
    if (!extension) return fail("Use JPG, PNG ou WebP.", 400);
    const { data, error } = await bucket.list(folder, { limit: brandReferenceLimit });
    if (error) throw error;
    if (data.length >= brandReferenceLimit) return fail("Limite de 12 referências atingido.", 409);
    const uploaded = await bucket.upload(`${folder}/${crypto.randomUUID()}.${extension}`, image, {
      contentType: image.type,
    });
    if (uploaded.error) throw uploaded.error;
    return new Response(null, { status: 201 });
  } catch (error) {
    if (error instanceof MediaError) return fail(error.message, error.status);
    return fail("Não foi possível acessar as referências. Confira o armazenamento do Onboarding.", 503);
  }
}

export { route as GET, route as POST, route as DELETE };
