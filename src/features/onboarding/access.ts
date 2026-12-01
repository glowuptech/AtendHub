import "server-only";
import { NextResponse } from "next/server";
import { z } from "zod";
import { sessionOrganizationContext } from "@/lib/supabase/organization-session";

export type Context = { params: Promise<{ clientId: string }> };
export const table = "atendhub_client_onboarding_sections";
export const fail = (error: string, status: number) =>
  NextResponse.json({ error }, { status });

export async function access(context: Context) {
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
  return { db: auth.supabase, clientId, auth } as const;
}
