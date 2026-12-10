import { NextResponse } from "next/server";
import { z } from "zod";
import { apiError } from "@/lib/supabase/organization-admin";
import { sessionOrganizationContext } from "@/lib/supabase/organization-session";

export async function GET(request: Request) {
  const auth = await sessionOrganizationContext();
  if ("error" in auth) return auth.error;
  const clientId = new URL(request.url).searchParams.get("clientId");
  if (!z.uuid().safeParse(clientId).success)
    return NextResponse.json({ error: "Selecione um cliente." }, { status: 400 });
  const { data, error } = await auth.supabase
    .from("atendhub_meta_campaigns")
    .select("campaign_id, name")
    .eq("organization_id", auth.organizationId)
    .eq("client_id", clientId)
    .order("name");
  if (error) return apiError(error, 500);
  return NextResponse.json(data ?? []);
}
