import { NextResponse } from "next/server";
import { z } from "zod";
import { onboardingSections } from "@/features/onboarding/questions";
import { fail } from "@/features/onboarding/access";

import type { SupabaseClient } from "@supabase/supabase-js";
export const contributions = "atendhub_portal_onboarding_sections";
export async function readSections(
  db: SupabaseClient,
  clientId: string,
  table: string,
) {
  const { data, error } = await db
    .from(table)
    .select("section, answers, revision")
    .eq("client_id", clientId);
  return error
    ? fail("Não foi possível carregar a entrevista.", 500)
    : NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
}

export async function saveSection(
  request: Request,
  db: SupabaseClient,
  clientId: string,
  table: string,
) {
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
      ? db.from(table).insert({ client_id: clientId, section, ...payload })
      : db
          .from(table)
          .update(payload)
          .eq("client_id", clientId)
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
