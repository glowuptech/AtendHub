import { NextResponse } from "next/server";
import { sessionOrganizationContext } from "@/lib/supabase/organization-session";
import { integrationAdmin } from "@/features/whatsapp/server";

export async function GET(
  request: Request,
  context: { params: Promise<{ formId: string }> },
) {
  const auth = await sessionOrganizationContext();
  if ("error" in auth) return auth.error;
  const supabase = auth.supabase;
  const { formId } = await context.params;
  const { data: form, error } = await supabase
    .from("atendhub_forms")
    .select("id,client_id")
    .eq("organization_id", auth.organizationId)
    .eq("id", formId)
    .maybeSingle();
  if (error)
    return NextResponse.json(
      { error: "Não foi possível consultar o formulário." },
      { status: 503 },
    );
  if (!form)
    return NextResponse.json(
      { error: "Formulário indisponível." },
      { status: 404 },
    );
  const version = new URL(request.url).searchParams.get("version");
  let views = integrationAdmin()
    .from("atendhub_public_form_events")
    .select("id", { head: true, count: "exact" })
    .eq("form_id", form.id)
    .eq("event_type", "view");
  if (version) views = views.eq("form_version_id", version);
  function leads(status: string) {
    let query = supabase
      .from("atendhub_leads")
      .select("id", { head: true, count: "exact" })
      .eq("organization_id", auth.organizationId)
      .eq("client_id", form!.client_id)
      .eq("form_id", formId)
      .eq("capture_status", status);
    if (version) query = query.eq("form_version_id", version);
    return query;
  }
  const results = await Promise.all([
    views,
    leads("in_progress"),
    leads("incomplete"),
    leads("completed"),
  ]);
  if (results.some((r) => r.error))
    return NextResponse.json(
      { error: "Não foi possível carregar os indicadores." },
      { status: 503 },
    );
  const [qualifiedViews, inProgress, incomplete, completed] = results.map(
    (r) => r.count ?? 0,
  );
  return NextResponse.json(
    { qualifiedViews, inProgress, incomplete, completed },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
