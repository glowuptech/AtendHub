import { NextResponse } from "next/server";
import { z } from "zod";
import { sessionOrganizationContext } from "@/lib/supabase/organization-session";

const transfer = z.object({
  ownerId: z.uuid().optional(),
  connectionId: z.uuid().optional(),
}).refine(input => input.ownerId || input.connectionId);

async function route(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await sessionOrganizationContext();
  if ("error" in auth) return auth.error;
  const id = z.uuid().safeParse((await context.params).id);
  if (!id.success) return NextResponse.json({ error: "Atendimento inválido." }, { status: 400 });
  const input = request.method === "POST"
    ? transfer.safeParse(await request.json().catch(() => null)) : null;
  if (input && !input.success) {
    return NextResponse.json({ error: "Selecione um responsável ou um número de WhatsApp." }, { status: 400 });
  }
  const { data, error } = await auth.supabase.rpc("atendhub_inbox_transfer", {
    p_org: auth.organizationId,
    p_id: id.data,
    ...(input?.data?.ownerId ? { p_owner: input.data.ownerId } : {}),
    ...(input?.data?.connectionId ? { p_connection: input.data.connectionId } : {}),
  });
  if (error) {
    const missing = ["42883", "PGRST202"].includes(error.code);
    const messages: Record<string, string> = {
      TRANSFER_CLOSED: "O atendimento foi encerrado ou transferido. Atualize o Inbox.",
      TRANSFER_OWNER_UNAVAILABLE: "O responsável escolhido não tem acesso a este cliente.",
      TRANSFER_PENDING_SEND: "Aguarde o envio da mensagem pendente antes de trocar o WhatsApp.",
      TRANSFER_CONNECTION_UNAVAILABLE: "O número escolhido não está disponível para este cliente.",
      TRANSFER_LEAD_CONFLICT: "Já existe uma conversa para esse contato vinculada a outro lead no número escolhido.",
    };
    const explanation = missing ? "A transferência ainda precisa ser ativada no banco."
      : error.code === "42501" ? "Você não tem acesso a este atendimento."
      : messages[error.message] ?? "Não foi possível transferir o atendimento.";
    return NextResponse.json({ error: explanation }, { status: missing ? 503 : error.code === "42501" ? 403 : 409 });
  }
  return NextResponse.json(data, { headers: { "Cache-Control": "private, no-store" } });
}

export { route as GET, route as POST };
