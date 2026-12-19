import { access, fail, type Context } from "@/features/onboarding/access";
import { landingDestinations } from "@/features/landing-pages/destinations-server";
export async function GET(_: Request, context: Context) {
  const session = await access(context);
  if (session.denied) return session.denied;
  try {
    return Response.json(
      await landingDestinations(session.auth.organizationId, session.clientId),
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch {
    return fail("Não foi possível carregar os destinos do cliente.", 503);
  }
}
