import "server-only";
import { notFound } from "next/navigation";
import { brandedPortalContext } from "@/features/client-domains/portal";
import { requireAtendhubMembership } from "@/lib/supabase/access";
import { paidMediaAdmin } from "@/features/paid-media/server";

export async function scopedPortalAccess() {
  const { membership, user } = await requireAtendhubMembership();
  const portal = await brandedPortalContext();
  if (!portal || portal.client.organization_id !== membership.organization_id)
    notFound();
  const admin = paidMediaAdmin();
  if (
    membership.role !== "super_admin" &&
    membership.client_access_mode !== "all"
  ) {
    const link = await admin
      .from("atendhub_team_client_access")
      .select("client_id")
      .eq("organization_id", membership.organization_id)
      .eq("team_member_id", user.id)
      .eq("client_id", portal.client.id)
      .maybeSingle();
    if (link.error || !link.data) notFound();
  }
  return { admin, client: portal.client, user };
}

