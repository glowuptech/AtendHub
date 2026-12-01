import { scopedPortalAccess } from "@/features/client-domains/portal-access";
import { PlanPresentation } from "@/features/paid-media/PlanPresentation";
import { allRows } from "@/features/paid-media/server";
import type { PortalPlan } from "@/features/paid-media/PlanPresentation";

export default async function Page() {
  const { client, admin } = await scopedPortalAccess();
  const plans = await allRows<PortalPlan>((from, to) =>
    admin
      .from("atendhub_campaign_plans")
      .select(
        "id,name,starts_on,ends_on,objective,service,audience,stages,revision",
      )
      .eq("organization_id", client.organization_id)
      .eq("client_id", client.id)
      .eq("status", "approved")
      .order("starts_on", { ascending: false })
      .order("id")
      .range(from, to),
  );
  return (
    <section>
      <h2>Planejamento VIDA</h2>
      {plans.length ? (
        plans.map((plan, i) => (
          <details key={plan.id} open={i === 0} className="card">
            <summary>
              <strong>{plan.name}</strong> · Versão {plan.revision}
            </summary>
            <PlanPresentation plan={plan} />
          </details>
        ))
      ) : (
        <p>
          A agência ainda não disponibilizou planos aprovados para esta clínica.
        </p>
      )}
    </section>
  );
}
