import { z } from "zod";
import { requestTextRevision } from "@/features/webhooks/text-revision-server";
import { sessionOrganizationContext } from "@/lib/supabase/organization-session";

export const maxDuration = 60;

const maxLength = 6000;
const input = z.object({ text: z.string().trim().min(1).max(maxLength) });

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await sessionOrganizationContext();
  if (auth.error) return auth.error;

  const id = z.uuid().safeParse((await params).id);
  const body = input.safeParse(await request.json().catch(() => null));
  if (!id.success || !body.success)
    return Response.json(
      {
        error:
          "Informe uma conversa válida e uma mensagem de até 6.000 caracteres.",
      },
      { status: 400 },
    );

  const { data: conversation, error } = await auth.supabase
    .from("atendhub_inbox_conversations")
    .select(
      "client_id,lead:atendhub_leads!atendhub_inbox_conversations_lead_scope_fkey!inner(id)",
    )
    .eq("organization_id", auth.organizationId)
    .eq("id", id.data)
    .eq("lead.owner_id", auth.userId)
    .is("lead.disqualified_at", null)
    .maybeSingle();
  if (error)
    return Response.json(
      { error: "Não foi possível consultar a conversa." },
      { status: 503 },
    );
  if (!conversation)
    return Response.json(
      { error: "Conversa indisponível para revisão." },
      { status: 404 },
    );

  return requestTextRevision(
    {
      eventType: "inbox.text_revision.requested",
      organizationId: auth.organizationId,
      clientId: conversation.client_id,
      conversationId: id.data,
      text: body.data.text,
    },
    maxLength,
  );
}
