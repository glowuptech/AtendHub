import { NextResponse } from "next/server";
import { z } from "zod";
import { sessionOrganizationContext } from "@/lib/supabase/organization-session";

const command = z.discriminatedUnion("action", [
  z.object({ action: z.literal("discard"), reason: z.string().trim().max(500).optional() }),
  z.object({ action: z.literal("disqualify"), reason: z.string().trim().min(1).max(500) }),
]);

export async function POST(request: Request, context: { params: Promise<{ leadId: string }> }) {
  const auth = await sessionOrganizationContext();
  if ("error" in auth) return auth.error;
  const lead = z.uuid().safeParse((await context.params).leadId);
  const input = command.safeParse(await request.json().catch(() => null));
  if (!lead.success || !input.success) {
    return NextResponse.json({ error: "Confira o lead e informe o motivo da desqualificação." }, { status: 400 });
  }
  const { data, error } = await auth.supabase.rpc("atendhub_disqualify_lead", {
    p_org: auth.organizationId, p_lead: lead.data,
    p_action: input.data.action, p_reason: input.data.reason ?? null,
  });
  if (!error) return NextResponse.json({ id: data });
  if (["PGRST202", "42883"].includes(error.code)) {
    return NextResponse.json({ error: "A desqualificação ainda precisa ser ativada no banco." }, { status: 503 });
  }
  if (error.code === "42501") {
    return NextResponse.json({ error: "Você não tem acesso para desqualificar este lead." }, { status: 403 });
  }
  const message = error.message.includes("LEAD_ALREADY_ASSIGNED")
    ? "Este lead já foi assumido. Use Desqualificar lead após abrir o atendimento."
    : "Não foi possível remover o lead da fila. Atualize a lista e tente novamente.";
  return NextResponse.json({ error: message }, { status: 409 });
}
