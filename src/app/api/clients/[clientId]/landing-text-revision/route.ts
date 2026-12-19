import { z } from "zod";
import { access, fail, type Context } from "@/features/onboarding/access";
import { destinationUrl, integrationAdmin } from "@/features/whatsapp/server";

const input = z.object({
  elementType: z.enum(["h1", "h2", "h3", "text"]),
  text: z.string().trim().min(1).max(5000),
});
const output = z.object({ text: z.string().trim().min(1).max(5000) });

export async function POST(request: Request, context: Context) {
  const session = await access(context);
  if (session.denied) return session.denied;
  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return fail("Informe um título ou texto de até 5.000 caracteres.", 400);

  const organizationId = session.auth.organizationId;
  try {
    const { data, error } = await integrationAdmin()
      .from("atendhub_webhook_settings")
      .select("config")
      .eq("organization_id", organizationId)
      .maybeSingle();
    if (error)
      return fail(
        "Não foi possível consultar os webhooks da organização.",
        503,
      );
    const webhook = destinationUrl(data?.config?.landingTextRevision);
    if (!webhook)
      return fail(
        "Cadastre Revisão de texto de landing pages em Configurações → Webhooks.",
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
        eventType: "landing_page.text_revision.requested",
        schemaVersion: 1,
        eventId: crypto.randomUUID(),
        organizationId,
        clientId: session.clientId,
        language: "pt-BR",
        ...parsed.data,
      }),
    });
    if (!response.ok) return fail("O n8n não conseguiu revisar o texto.", 502);
    const result = output.safeParse(await response.json().catch(() => null));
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
