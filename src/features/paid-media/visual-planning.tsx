"use client";

import useSWR from "swr";
import type { Client, MediaReport, Plan } from "./model";
import { requestMedia } from "./transport";

type FormOption = {
  id: string;
  name: string;
  publishedSlug?: string | null;
};

export function VisualPlanning({ client, plan, report }: { client: Client; plan: Plan; report: MediaReport }) {
  const forms = useSWR<FormOption[]>(`/api/forms?clientId=${client.id}`, requestMedia, { revalidateOnFocus: false, revalidateOnReconnect: false });
  if (forms.isLoading) return <p role="status">Carregando formulários do cliente…</p>;
  const context = {
    client,
    plan: { id: plan.id, name: plan.name },
    canEdit: report.canManage,
    accounts: report.accounts.filter(account => account.clientIds.includes(client.id))
      .map(account => ({ id: account.account_id, name: account.name })),
    forms: forms.data?.filter(form => form.publishedSlug)
      .map(({ id, name }) => ({ id, name })) ?? [],
    formsUnavailable: Boolean(forms.error),
  };
  return (
    <iframe
      key={plan.id}
      title="Planejador visual de campanhas"
      src="/planejador-visual.html"
      style={{ display: "block", width: "100%", height: "min(900px, 85dvh)", border: 0 }}
      onLoad={event => event.currentTarget.contentWindow?.postMessage(context, window.location.origin)}
    />
  );
}
