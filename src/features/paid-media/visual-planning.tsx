"use client";

import useSWR from "swr";
import { Button } from "@/components/ui/button";
import type { Client, MediaReport, Plan } from "./model";
import { requestMedia } from "./transport";

type FormOption = {
  id: string;
  name: string;
  publishedSlug?: string | null;
};

export function VisualPlanning({
  client,
  plan,
  report,
  onBack,
}: {
  client: Client;
  plan: Plan;
  report: MediaReport;
  onBack: () => void;
}) {
  const forms = useSWR<FormOption[]>(`/api/forms?clientId=${client.id}`, requestMedia, {
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
  });
  const clientCode = report.clients.find((item) => item.id === client.id)?.code ?? client.code ?? null;
  const context = {
    client: { ...client, code: clientCode },
    plan: { id: plan.id, name: plan.name },
    canEdit: report.canManage,
    accounts: report.accounts
      .filter((account) => account.clientIds.includes(client.id))
      .map((account) => ({ id: account.account_id, name: account.name })),
    forms:
      forms.data?.filter((form) => form.publishedSlug).map(({ id, name }) => ({ id, name })) ?? [],
    formsUnavailable: Boolean(forms.error),
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-background text-foreground">
      <header className="flex items-center justify-between gap-4 border-b border-border bg-card px-4 py-3">
        <div className="min-w-0">
          <p className="truncate text-sm text-muted-foreground">{client.name}</p>
          <h2 className="truncate text-base font-semibold">{plan.name}</h2>
        </div>
        <Button type="button" variant="outline" onClick={onBack}>
          Voltar às campanhas
        </Button>
      </header>
      <div className="min-h-0 flex-1">
        {forms.isLoading ? (
          <p role="status" className="p-6">
            Carregando formulários do cliente…
          </p>
        ) : (
          <iframe
            title="Mapa da campanha"
            src="/planejador-visual.html"
            className="block h-full w-full border-0"
            onLoad={(event) =>
              event.currentTarget.contentWindow?.postMessage(context, window.location.origin)
            }
          />
        )}
      </div>
    </div>
  );
}
