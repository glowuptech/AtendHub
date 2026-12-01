import { NextResponse } from "next/server";
import { access, fail, type Context } from "@/features/onboarding/access";
import { publicationInput } from "@/features/onboarding/publication";
const table = "atendhub_diagnosis_publications";
export async function GET(_: Request, context: Context) {
  const a = await access(context);
  if (a.denied) return a.denied;
  const { data, error } = await a.db
    .from(table)
    .select("revision,items,published_at")
    .eq("client_id", a.clientId)
    .maybeSingle();
  return error
    ? fail("Falha ao consultar publicação.", 500)
    : NextResponse.json(
        { publication: data },
        { headers: { "Cache-Control": "no-store" } },
      );
}
export async function PUT(request: Request, context: Context) {
  const a = await access(context);
  if (a.denied) return a.denied;
  const input = publicationInput.safeParse(
    await request.json().catch(() => null),
  );
  if (!input.success) return fail("Revise o conteúdo selecionado.", 400);
  const { items, revision } = input.data;
  if (!revision && !items.length)
    return fail("Selecione ao menos uma resposta.", 400);
  const next = {
    items,
    revision: revision + 1,
    published_at: new Date().toISOString(),
  };
  const query = revision
    ? a.db
        .from(table)
        .update(next)
        .eq("client_id", a.clientId)
        .eq("revision", revision)
    : a.db.from(table).insert({ ...next, client_id: a.clientId });
  const { data, error } = await query
    .select("items,revision,published_at")
    .maybeSingle();
  if (error && error.code !== "23505")
    return fail("Publicação indisponível.", 500);
  return data
    ? NextResponse.json({ publication: data })
    : fail("A versão mudou. Feche a revisão e abra novamente.", 409);
}
