import { NextResponse } from "next/server";
import { z } from "zod";
import { onboardingSections } from "@/features/onboarding/questions";
import { sessionOrganizationContext } from "@/lib/supabase/organization-session";

type Context = { params: Promise<{ clientId: string }> };
const table = "atendhub_client_onboarding_sections";
const fail = (error: string, status: number) =>
  NextResponse.json({ error }, { status });

async function access(context: Context) {
  const auth = await sessionOrganizationContext();
  if (auth.error) return { denied: auth.error } as const;
  if (!["manager", "super_admin"].includes(auth.role))
    return {
      denied: fail("Acesso reservado à gestão do cliente.", 403),
    } as const;
  const { clientId } = await context.params;
  if (!z.uuid().safeParse(clientId).success)
    return { denied: fail("Cliente inválido.", 400) } as const;
  const { data, error } = await auth.supabase
    .from("atendhub_clients")
    .select("id")
    .eq("id", clientId)
    .eq("organization_id", auth.organizationId)
    .maybeSingle();
  if (error || !data)
    return {
      denied: fail("Não foi possível acessar o cliente.", error ? 500 : 404),
    } as const;
  return { db: auth.supabase, clientId } as const;
}

export async function GET(_: Request, context: Context) {
  const a = await access(context);
  if (a.denied) return a.denied;
  const { data, error } = await a.db
    .from(table)
    .select("section, answers, revision")
    .eq("client_id", a.clientId);
  return error
    ? fail("Não foi possível carregar a entrevista.", 500)
    : NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
}

export async function PUT(request: Request, context: Context) {
  const a = await access(context);
  if (a.denied) return a.denied;
  const parsed = z
    .object({
      section: z.string(),
      answers: z.array(z.string().trim().max(4000)).max(7),
      revision: z.number().int().nonnegative(),
    })
    .safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail("Respostas inválidas.", 400);
  const { section, answers, revision } = parsed.data;
  const block = onboardingSections.find((item) => item.id === section);
  if (!block || answers.length !== block.questions.length)
    return fail("Bloco inválido.", 400);
  const payload = { answers, revision: revision + 1 };
  const query =
    revision === 0
      ? a.db.from(table).insert({ client_id: a.clientId, section, ...payload })
      : a.db
          .from(table)
          .update(payload)
          .eq("client_id", a.clientId)
          .eq("section", section)
          .eq("revision", revision);
  const { data, error } = await query.select("revision").maybeSingle();
  if (error && error.code !== "23505")
    return fail("Falha ao salvar a entrevista.", 500);
  if (!data)
    return fail(
      "Outra pessoa salvou este bloco. Copie suas alterações e recarregue para revisar a versão atual.",
      409,
    );
  return NextResponse.json(data);
}
