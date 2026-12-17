import { clinicPortalContext } from "@/features/clinic-portal/context";
import { overview } from "@/features/clinic-portal/data";
import { OverviewScreen } from "@/features/clinic-portal/screens";
import { requireAtendhubMembership } from "@/lib/supabase/access";
import { createClient } from "@/lib/supabase/server";
import { integrationAdmin } from "@/features/whatsapp/server";
import { publicOrigin } from "@/features/client-domains/server";
export default async function Page() {
  const ctx = await clinicPortalContext();
  if (!ctx) {
    const { membership } = await requireAtendhubMembership();
    const db = await createClient();
    const visible = await db
      .from("atendhub_clients")
      .select("id,name")
      .eq("organization_id", membership.organization_id)
      .order("name");
    const clients = visible.data ?? [];
    const domains = clients.length
      ? await integrationAdmin()
          .from("atendhub_client_domains")
          .select("slug,active,client_id")
          .eq("organization_id", membership.organization_id)
          .eq("active", true)
          .in(
            "client_id",
            clients.map((c) => c.id),
          )
      : { data: [], error: null };
    const error = visible.error || domains.error;
    const data = domains.data ?? [];
    return (
      <section>
        <h2>Portais disponíveis</h2>
        {error ? (
          <p role="alert">Falha ao consultar os portais.</p>
        ) : data?.length ? (
          <ul>
            {data.map((d) => (
              <li key={d.slug}>
                <a href={publicOrigin(d) + "/portal"}>
                  {clients.find((c) => c.id === d.client_id)?.name}
                </a>
              </li>
            ))}
          </ul>
        ) : (
          <p>Acesse o subdomínio ativo da sua clínica.</p>
        )}
      </section>
    );
  }
  const data = await overview(ctx, new Date()).catch(() => null);
  if (data) return <OverviewScreen {...data} />;
  return (
    <p role="alert">
      Não foi possível carregar a visão geral da clínica. Atualize a página para
      tentar novamente.
    </p>
  );
}
