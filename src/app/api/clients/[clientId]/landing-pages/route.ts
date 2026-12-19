import { videoSource } from "@/features/landing-pages/background-model";
import { z } from "zod";
import { access, fail, type Context } from "@/features/onboarding/access";
import { integrationAdmin } from "@/features/whatsapp/server";
import {
  allSections,
  validateButtonTargets,
  designFonts,
  draftSchema,
  schema,
} from "@/features/landing-pages/model";

import { landingDestinations } from "@/features/landing-pages/destinations-server";

const input = z.object({
  id: z.uuid(),
  revision: z.number().int().nonnegative(),
  action: z.enum(["save", "publish", "unpublish"]),
  draft: draftSchema,
});
function databaseError(code: string, message: string) {
  if (code === "42P01" || code === "PGRST205")
    return fail(
      "A tabela de landing pages está indisponível. Confira a migração de landing pages no Supabase deste ambiente.",
      503,
    );
  return fail(message, 503);
}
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
      ? databaseError(
          result.error.code,
          "Não foi possível carregar as páginas.",
        )
      : Response.json(result.data, {
          headers: { "Cache-Control": "private, no-store" },
        });
  }
  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return fail("Revise o nome, endereço, Pixel e links HTTPS.", 400);
  const { id, revision, draft, action } = parsed.data;
  if (
    allSections(draft).some((s) =>
      s.columns
        .flat()
        .some((b) =>
          [...designFonts(b.design), ...designFonts(b.mobileDesign)].some(
            (font) =>
              font?.includes("/") && !font.startsWith(session.clientId + "/"),
          ),
        ),
    )
  )
    return fail("Selecione uma fonte deste cliente.", 400);
  let published = draft;
  if (action === "publish") {
    const ready = schema.safeParse(draft);
    if (!ready.success)
      return fail(
        "Para publicar, confira o campo " +
          ready.error.issues[0].path.join(".") +
          ". O rascunho pode ser salvo antes de completar a página.",
        400,
      );
    published = ready.data;
    const backgrounds = allSections(published).flatMap((s) => [
      s.backdrop,
      s.hoverBackdrop,
      s.mobileStyle?.backdrop,
      s.mobileStyle?.hoverBackdrop,
    ]);
    for (const bg of backgrounds) {
      if (bg?.type !== "video" || !bg.video) continue;
      if (!videoSource(bg.video))
        return fail("Revise o link do vídeo de fundo.", 400);
      if (bg.end !== undefined && bg.end <= (bg.start ?? 0))
        return fail("O término do vídeo deve ser depois do início.", 400);
    }
    const blocks = allSections(draft).flatMap((s) => s.columns.flat());
    if (!blocks.some((b) => b.type === "h1" && b.text.trim()))
      return fail("Inclua um título H1 para publicar.", 400);
    if (blocks.some((b) => ["image", "video"].includes(b.type) && !b.url))
      return fail("Envie as imagens e informe os links dos vídeos.", 400);
    try {
      const linked = blocks.some(
        (b) =>
          b.type === "button" &&
          b.buttonTarget &&
          b.buttonTarget.kind !== "anchor",
      );
      const destinations = linked
        ? await landingDestinations(scope.organization_id, scope.client_id)
        : [];
      const invalid = validateButtonTargets(published, destinations);
      if (invalid) return fail(invalid, 400);
    } catch {
      return fail("Não foi possível verificar os destinos dos botões.", 503);
    }
  }
  const values = {
    draft,
    revision: revision + 1,
    updated_at: new Date().toISOString(),
    ...(action === "publish"
      ? { published, published_slug: published.slug }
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
    ? databaseError(result.error.code, "Falha ao salvar a página.")
    : Response.json(result.data);
}
export { handler as GET, handler as PUT };
