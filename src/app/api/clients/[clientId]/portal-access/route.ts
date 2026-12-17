import {
  authorizeClient,
  accessAdmin,
  noStore,
} from "@/features/clients/accesses/server";
import { z } from "zod";
async function route(
  request: Request,
  context: { params: Promise<{ clientId: string }> },
) {
  const { clientId } = await context.params;
  const auth = await authorizeClient(clientId, true);
  if (auth.error) return auth.error;
  const table = accessAdmin().from("atendhub_portal_access");
  const scope = { client_id: clientId, organization_id: auth.organizationId };
  if (request.method === "GET") {
    const result = await table.select("email").match(scope).order("email");
    if (!result.error)
      return Response.json(
        result.data.map((row) => row.email),
        { headers: noStore },
      );
  } else {
    const input = z
      .object({ email: z.string().trim().toLowerCase().email().max(320) })
      .safeParse(await request.json().catch(() => null));
    if (!input.success)
      return Response.json(
        { error: "Informe um e-mail válido." },
        { status: 400 },
      );
    const row = { ...scope, email: input.data.email };
    const result =
      request.method === "DELETE"
        ? await table.delete().match(row)
        : await table.upsert(row, {
            onConflict: "client_id,email",
            ignoreDuplicates: true,
          });
    if (!result.error) return Response.json({ ok: true });
  }
  return Response.json(
    {
      error: "Falha ao acessar as autorizações. Confira a migração do portal.",
    },
    { status: 503 },
  );
}
export { route as GET, route as POST, route as DELETE };
