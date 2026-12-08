"use client";

import { Card } from "@/components/layout/shared";
import { Button } from "@/components/ui/button";
import type { Client, Plan } from "./model";

const statusLabel: Record<Plan["status"], string> = {
  draft: "Rascunho",
  approved: "Aprovado",
  archived: "Arquivado",
};

export function CampaignPlanList({
  plans,
  clients,
  canEdit,
  isLoading,
  error,
  onCreate,
  onOpen,
}: {
  plans: Plan[];
  clients: Client[];
  canEdit: boolean;
  isLoading: boolean;
  error?: Error;
  onCreate: () => void;
  onOpen: (plan: Plan) => void;
}) {
  const clientNames = new Map(clients.map((client) => [client.id, client.name]));
  const visiblePlans = plans.filter((plan) => plan.status !== "archived");

  return (
    <Card>
      <div className="flex items-center justify-between gap-4">
        <h2 className="text-lg font-semibold">Campanhas</h2>
        {canEdit && <Button type="button" onClick={onCreate}>Criar campanha</Button>}
      </div>
      {isLoading && <p role="status">Carregando campanhas…</p>}
      {error && <p role="alert">{error.message}</p>}
      {!isLoading && !error && !visiblePlans.length && <p>Nenhuma campanha criada ainda.</p>}
      <ul className="flex flex-col divide-y">
        {visiblePlans.map((plan) => (
          <li key={plan.id} className="flex items-center justify-between gap-4 py-3">
            <span className="min-w-0">
              <span className="block truncate font-medium">{plan.name}</span>
              <span className="block text-sm text-muted-foreground">
                {clientNames.get(plan.clientId) ?? "Cliente sem acesso"} · {statusLabel[plan.status]}
              </span>
            </span>
            <Button type="button" variant="outline" onClick={() => onOpen(plan)}>
              Abrir mapa
            </Button>
          </li>
        ))}
      </ul>
    </Card>
  );
}
