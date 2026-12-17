import { clinicPortalContext } from "@/features/clinic-portal/context";
import { overview } from "@/features/clinic-portal/data";
import { OverviewScreen } from "@/features/clinic-portal/screens";
import { requireAtendhubMembership } from "@/lib/supabase/access";
import { createClient } from "@/lib/supabase/server";
import {
  PortalDirectory,
  StaffClinicNav,
} from "@/features/clinic-portal/directory";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ cliente?: string }>;
}) {
  const { cliente } = await searchParams;
  const ctx = await clinicPortalContext(cliente);
  if (!ctx) {
    const { membership } = await requireAtendhubMembership();
    const db = await createClient();
    const { data, error } = await db
      .from("atendhub_clients")
      .select("id,name")
      .eq("organization_id", membership.organization_id)
      .order("name");
    if (error)
      return <p role="alert">Não foi possível carregar as clínicas.</p>;
    return <PortalDirectory clients={data} />;
  }
  const data = await overview(ctx, new Date()).catch(() => null);
  const selected = ctx.internalSelection ? ctx.client.id : undefined;
  return (
    <>
      {selected && <StaffClinicNav client={ctx.client} current="overview" />}
      {data ? (
        <OverviewScreen {...data} clientId={selected} />
      ) : (
        <p role="alert">
          Não foi possível carregar a visão geral da clínica. Atualize a página
          para tentar novamente.
        </p>
      )}
    </>
  );
}
