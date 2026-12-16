import { z } from "zod";
import { access, fail, type Context } from "@/features/onboarding/access";
import { integrationAdmin } from "@/features/whatsapp/server";
import { schema } from "@/features/landing-pages/model";

const input = z.object({
  id: z.uuid(),
  revision: z.number().int().nonnegative(),
  action: z.enum(["save", "publish", "unpublish"]),
  draft: schema,
});
async function handler(request: Request, context: Context) {
  const session = await access(context);
  if (session.denied) return session.denied;
  const scope = {
    organization_id: session.auth.organizationId,
    client_id: session.clientId,
  };
  const table = integrationAdmin().from("atendhub_client_landing_pages");
  const fields = "id,revision,published_slug,draft";
  if (request.method === "GET") {
    const result = await table
      .select(fields)
      .match(scope)
      .order("updated_at", { ascending: false });
    return result.error
      ? fail("Não foi possível carregar as páginas.", 503)
      : Response.json(result.data, {
          headers: { "Cache-Control": "private, no-store" },
        });
  }
  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return fail("Revise o nome, endereço, Pixel e links HTTPS.", 400);
  const { id, revision, draft, action } = parsed.data;
  if (
    draft.sections.some((s) =>
      s.columns
        .flat()
        .some(
          (b) =>
            b.design?.font?.includes("/") &&
            !b.design.font.startsWith(session.clientId + "/"),
        ),
    )
  )
    return fail("Selecione uma fonte deste cliente.", 400);
  if (action === "publish") {
    const blocks = draft.sections.flatMap((s) => s.columns.flat());
    if (!blocks.some((b) => b.type === "h1" && b.text.trim()))
      return fail("Inclua um título H1 para publicar.", 400);
    if (
      blocks.some(
        (b) => ["button", "image", "video"].includes(b.type) && !b.url,
      )
    )
      return fail(
        "Informe os links de todos os botões, imagens e vídeos.",
        400,
      );
  }
  const values = {
    draft,
    revision: revision + 1,
    updated_at: new Date().toISOString(),
    ...(action === "publish"
      ? { published: draft, published_slug: draft.slug }
      : action === "unpublish"
        ? { published: null, published_slug: null }
        : {}),
  };
  const result = revision
    ? await table
        .update(values)
        .match({ ...scope, id, revision })
        .select(fields)
        .maybeSingle()
    : await table
        .insert({ ...scope, id, ...values })
        .select(fields)
        .single();
  if (result.error?.code === "23505" || (!result.data && !result.error))
    return fail(
      "Endereço em uso ou versão desatualizada. Confira o endereço e a versão salva.",
      409,
    );
  return result.error
    ? fail("Falha ao salvar a página.", 503)
    : Response.json(result.data);
}
export { handler as GET, handler as PUT };
