import { z } from "zod";
import { access, fail, type Context } from "@/features/onboarding/access";
import { requestTextRevision } from "@/features/webhooks/text-revision-server";

const input = z.object({
  elementType: z.enum(["h1", "h2", "h3", "text"]),
  text: z.string().trim().min(1).max(5000),
});

export async function POST(request: Request, context: Context) {
  const session = await access(context);
  if (session.denied) return session.denied;
  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return fail("Informe um título ou texto de até 5.000 caracteres.", 400);

  return requestTextRevision(
    {
      eventType: "landing_page.text_revision.requested",
      organizationId: session.auth.organizationId,
      clientId: session.clientId,
      ...parsed.data,
    },
    5000,
  );
}
