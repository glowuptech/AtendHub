import useSWR from "swr";

export type PersistedLead = {
  disqualified_at?: string | null;
  disqualification_reason?: string | null;
  id: string;
  organization_id: string;
  client_id: string;
  professional_id: string | null;
  contact_id: string | null;
  name: string;
  phone: string;
  email: string;
  source: string;
  capture_status: "in_progress" | "incomplete" | "completed";
  stage:
    | "new"
    | "in_progress"
    | "waiting"
    | "scheduled"
    | "awaiting_scheduling"
    | "confirmed"
    | "rescheduling"
    | "recovery"
    | "lost";
  owner_id: string | null;
  owner_name?: string | null;
  form_id: string | null;
  form_purpose?: "registration" | "playbook" | null;
  form_campaign_id?: string | null;
  form_version_id: string | null;
  origin_submission_id: string | null;
  field_values: unknown[];
  notes: string;
  original_captured_at: string | null;
  queue_entered_at: string;
  stage_entered_at?: string | null;
  created_by_id: string | null;
  next_action: string;
  created_at: string;
  updated_at: string;
  assigned_at: string | null;
  qualified_at?: string | null;
  claimed_at: string | null;
  first_response_at: string | null;
  client?: { id: string; name: string; operation_id: string };
  professional?: { id: string; name: string } | null;
};

const fetcher = async <T>(url: string): Promise<T> => {
  const response = await fetch(url);
  const body = await response.json();
  if (!response.ok)
    throw new Error(body.error ?? "Não foi possível carregar os leads.");
  return body;
};

export function useLead(leadId: string) {
  return useSWR<
    PersistedLead & {
      warnings?: string[];
      conversations?: Array<{ id: string }>;
      events?: Array<{
        id: string;
        event_type: string;
        from_stage: string | null;
        to_stage: string | null;
        created_at: string;
      }>;
      responses?: Array<{
        id: string;
        question_id: string;
        question_snapshot: {
          label?: string;
          options?: Array<{ id: string; label: string }>;
        };
        value: unknown;
        captured_at: string;
      }>;
    }
  >(`/api/leads/${leadId}`, fetcher, { revalidateOnFocus: false });
}

type LeadFilters = { queue?: boolean; clientId?: string | null; search?: string; stage?: string; formId?: string; purpose?: string; campaign?: string };
export function leadQuery(params: LeadFilters) {
  const query = new URLSearchParams();
  if (params.queue) query.set("scope", "queue");
  for (const key of ["clientId", "search", "stage", "formId", "purpose", "campaign"] as const) {
    const value = params[key];
    if (value && value !== "all") query.set(key, value);
  }
  return query;
}
export function useLeads(params: LeadFilters = {}, refreshInterval = 45000) {
  const query = leadQuery(params);
  const key =
    params.clientId === null
      ? null
      : `/api/leads${query.size ? `?${query}` : ""}`;
  return useSWR<PersistedLead[]>(key, fetcher, {
    revalidateOnFocus: true,
    refreshInterval,
  });
}

type QueueLead = Pick<PersistedLead, "id" | "stage" | "stage_entered_at" | "queue_entered_at">;

export function useQueueSummary(enabled: boolean) {
  return useSWR<QueueLead[]>(enabled ? "/api/leads?stage=new&format=queue-summary" : null, fetcher, {
    revalidateOnFocus: true,
  });
}
