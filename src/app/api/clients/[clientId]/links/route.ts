import { z } from "zod";
import { access, fail, type Context } from "@/features/onboarding/access";
import { integrationAdmin } from "@/features/whatsapp/server";
import { emptyLinkPage, linkPageSchema, publicationError } from "@/features/client-links/model";
import { linkPageBucket, linkPageTable, signLinkPageMedia } from "@/features/client-links/server";

const noStore = { "Cache-Control": "private, no-store" };
const saveSchema = z.object({
  action: z.enum(["save", "publish", "unpublish"]),
  revision: z.number().int().nonnegative(),
  draft: linkPageSchema,
});
const maxBytes = 4 * 1024 * 1024;

async function imageExtension(file: File) {
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const at = (offset: number, expected: number[]) => expected.every((value, i) => bytes[offset + i] === value);
  if (file.type === "image/png" && at(0, [137, 80, 78, 71, 13, 10, 26, 10])) return "png";
  if (file.type === "image/jpeg" && at(0, [255, 216, 255])) return "jpg";
  if (file.type === "image/webp" && at(0, [82, 73, 70, 70]) && at(8, [87, 69, 66, 80])) return "webp";
  return null;
}

async function route(request: Request, context: Context) {
  const session = await access(context);
  if (session.denied) return session.denied;
  const { auth, clientId } = session;
  const scope = { organization_id: auth.organizationId, client_id: clientId };
  const folder = `${auth.organizationId}/${clientId}/`;

  try {
    const admin = integrationAdmin();
    if (request.method === "POST") {
      if (Number(request.headers.get("content-length")) > maxBytes + 65536) {
        return fail("A imagem deve ter até 4 MB.", 413);
      }
      const file = (await request.formData().catch(() => null))?.get("image");
      if (!(file instanceof File) || !file.size || file.size > maxBytes) {
        return fail("Selecione uma imagem de até 4 MB.", 400);
      }
      const extension = await imageExtension(file);
      if (!extension) return fail("Envie uma imagem JPG, PNG ou WebP válida.", 400);
      const id = `${crypto.randomUUID()}.${extension}`;
      const bucket = admin.storage.from(linkPageBucket);
      const { error } = await bucket.upload(folder + id, file, { contentType: file.type });
      if (error) throw error;
      const signed = await bucket.createSignedUrl(folder + id, 3600);
      if (signed.error) throw signed.error;
      return Response.json({ id, url: signed.data.signedUrl }, { headers: noStore });
    }

    const table = admin.from(linkPageTable);
    const columns = "draft,revision,published_slug";
    if (request.method === "GET") {
      const record = await table.select(columns).match(scope).maybeSingle();
      if (record.error) throw record.error;
      const client = await auth.supabase.from("atendhub_clients").select("name").eq("id",clientId).eq("organization_id",auth.organizationId).single();
      if (client.error) throw client.error;
      const draft = record.data ? linkPageSchema.parse(record.data.draft) : emptyLinkPage(client.data.name, clientId);
      return Response.json({
        draft,
        revision: record.data?.revision ?? 0,
        publishedSlug: record.data?.published_slug ?? null,
        media: await signLinkPageMedia(admin, folder, draft),
      }, { headers: noStore });
    }

    const input = saveSchema.safeParse(await request.json().catch(() => null));
    if (!input.success) return fail("Revise o endereço e os campos da página.", 400);
    const { action, draft, revision } = input.data;
    if (action === "publish") {
      const error = publicationError(draft);
      if (error) return fail(error, 400);
    }
    const values = {
      draft, revision: revision + 1, updated_at: new Date().toISOString(),
      ...(action === "publish" ? { published: draft, published_slug: draft.slug } : {}),
      ...(action === "unpublish" ? { published: null, published_slug: null } : {}),
    };
    const result = revision
      ? await table.update(values).match({ ...scope, revision }).select(columns).maybeSingle()
      : await table.insert({ ...scope, ...values }).select(columns).single();
    if (result.error?.code === "23505") {
      const message = result.error.message.includes("published_slug")
        ? "Esse endereço já está em uso. Escolha outro."
        : "A página foi editada em outra aba. Recarregue antes de salvar.";
      return fail(message, 409);
    }
    if (result.error) throw result.error;
    if (!result.data) return fail("A página foi editada em outra aba. Recarregue antes de salvar.", 409);
    return Response.json({
      draft,
      revision: result.data.revision,
      publishedSlug: result.data.published_slug,
      media: await signLinkPageMedia(admin, folder, draft),
    }, { headers: noStore });
  } catch {
    return fail("Não foi possível acessar a página de links. Confira a configuração no Supabase.", 503);
  }
}

export { route as GET, route as POST, route as PUT };
