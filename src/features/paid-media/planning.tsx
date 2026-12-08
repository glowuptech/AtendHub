"use client";

import { useState } from "react";
import useSWR from "swr";
import { Card, Heading, NavButton } from "@/components/layout/shared";
import { localDay } from "@/lib/date-range";
import type { MediaReport, Plan } from "./model";
import { endpoint, requestMedia } from "./transport";
import { CampaignCreateDialog } from "./campaign-create-dialog";
import { CampaignPlanList } from "./campaign-plan-list";
import { VisualPlanning } from "./visual-planning";

const plansKey = `${endpoint}?kind=plans`;

export function CampaignPlanning({ initialClient }: { initialClient?: string }) {
  const [today] = useState(() => localDay(new Date().toISOString()));
  const report = useSWR<MediaReport>(`${endpoint}?from=${today}&to=${today}`, requestMedia, {
    revalidateOnFocus: false,
  });
  const plans = useSWR<Plan[]>(plansKey, requestMedia, { revalidateOnFocus: false });
  const [creating, setCreating] = useState(false);
  const [openPlan, setOpenPlan] = useState<Plan | null>(null);

  const data = report.data;
  const clients = data?.clients ?? [];
  const openClient = openPlan ? clients.find((client) => client.id === openPlan.clientId) : undefined;

  if (openPlan && data && openClient)
    return (
      <VisualPlanning
        key={openPlan.id}
        client={openClient}
        plan={openPlan}
        report={data}
        onBack={() => setOpenPlan(null)}
      />
    );

  const defaultClientId =
    (initialClient && clients.some((client) => client.id === initialClient) ? initialClient : clients[0]?.id) ?? "";

  return (
    <div className="paid-workspace">
      <Heading
        eyebrow="SISTEMA"
        title="Planejamento de campanhas"
        description="Crie uma campanha, escolha o cliente e monte o mapa completo."
        action={<NavButton href="/app/trafego-pago">Ver tráfego pago</NavButton>}
      />
      {report.isLoading && <p role="status">Carregando clientes…</p>}
      {report.error && (
        <Card>
          <p role="alert">{report.error.message}</p>
        </Card>
      )}
      {data && (
        <CampaignPlanList
          plans={plans.data ?? []}
          clients={clients}
          canEdit={data.canManage}
          isLoading={plans.isLoading}
          error={plans.error}
          onCreate={() => setCreating(true)}
          onOpen={setOpenPlan}
        />
      )}
      {creating && data && (
        <CampaignCreateDialog
          clients={clients}
          defaultClientId={defaultClientId}
          today={today}
          onClose={() => setCreating(false)}
          onCreated={(saved) => {
            void plans.mutate(
              (rows) => [saved, ...(rows ?? []).filter((row) => row.id !== saved.id)],
              { revalidate: false },
            );
            setCreating(false);
            setOpenPlan(saved);
          }}
        />
      )}
    </div>
  );
}
