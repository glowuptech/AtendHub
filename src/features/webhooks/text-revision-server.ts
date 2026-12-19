import { z } from "zod";
import { destinationUrl, integrationAdmin } from "@/features/whatsapp/server";

type Revision = {
  organizationId: string;
  clientId: string;
  text: string;
} & (
  | { eventType: "landing_page.text_revision.requested"; elementType: string }
  | { eventType: "inbox.text_revision.requested"; conversationId: string }
);

export async function requestTextRevision(event: Revision, maxLength: number) {
  const fail = (error: string, status: number) =>
    Response.json({ error }, { status });
  try {
    const { data, error } = await integrationAdmin()
      .from("atendhub_webhook_settings")
      .select("config")
      .eq("organization_id", event.organizationId)
      .maybeSingle();
    if (error)
      return fail(
        "Não foi possível consultar os webhooks da organização.",
        503,
      );
    const webhook = destinationUrl(data?.config?.landingTextRevision);
    if (!webhook)
      return fail(
        "Cadastre Revisão de texto com IA em Configurações → Webhooks.",
        503,
      );

    const response = await fetch(webhook, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      redirect: "error",
      signal: AbortSignal.timeout(45_000),
      body: JSON.stringify({
        ...event,
        schemaVersion: 1,
        eventId: crypto.randomUUID(),
        language: "pt-BR",
      }),
    });
    if (!response.ok) return fail("O n8n não conseguiu revisar o texto.", 502);
    const result = z
      .object({ text: z.string().trim().min(1).max(maxLength) })
      .safeParse(await response.json().catch(() => null));
    if (!result.success)
      return fail(
        "Resposta inválida do n8n. Retorne um JSON com o campo text.",
        502,
      );
    return Response.json(result.data, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    return fail(
      "Não foi possível concluir a revisão. Confira o webhook e tente novamente.",
      502,
    );
  }
}
