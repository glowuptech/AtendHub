import "server-only";
import { z } from "zod";
import { cache } from "react";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { integrationAdmin } from "@/features/whatsapp/server";
import { tenantAtHost } from "@/features/client-domains/server";
import { tenantSlug } from "@/features/client-domains/model";

export const clinicPortalContext = cache(async (selectedClient?: string) => {
  const host = (await headers()).get("host");
  const branded = !!tenantSlug(host);
  if (!branded && !selectedClient) return null;
  if (!branded && !z.uuid().safeParse(selectedClient).success) notFound();
  const clientId = branded ? await tenantAtHost(host) : selectedClient;
  if (!clientId) notFound();
  const session = await createClient();
  const {
    data: { user },
  } = await session.auth.getUser();
  if (!user) redirect("/login?next=/portal");
  const staff = await session
    .from("atendhub_team_members")
    .select("organization_id")
    .eq("id", user.id)
    .eq("status", "active")
    .maybeSingle();
  if (staff.data) {
    const { data } = await session
      .from("atendhub_clients")
      .select("id,name,organization_id")
      .eq("id", clientId)
      .eq("organization_id", staff.data.organization_id)
      .maybeSingle();
    if (data)
      return {
        client: data,
        db: session,
        session,
        external: false,
        internalSelection: !branded,
      };
  }
  if (!branded) notFound();
  if (!user.email_confirmed_at || !user.email) notFound();
  const db = integrationAdmin();
  const grant = await db
    .from("atendhub_portal_access")
    .select("organization_id")
    .eq("client_id", clientId)
    .eq("email", user.email.toLowerCase())
    .maybeSingle();
  if (grant.error)
    throw Error("Não foi possível verificar o acesso ao portal.");
  if (!grant.data) notFound();
  const { data: client } = await db
    .from("atendhub_clients")
    .select("id,name,organization_id")
    .eq("id", clientId)
    .eq("organization_id", grant.data.organization_id)
    .single();
  if (!client) notFound();
  return { client, db, session, external: true, internalSelection: false };
});
