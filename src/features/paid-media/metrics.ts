import type { Insight, Metrics, Stage } from "./model";

export const emptyMetrics = (): Metrics => ({
  spend: 0,
  impressions: 0,
  form_leads: null,
  whatsapp_conversations: null,
  profile_visits: null,
  thruplays: null,
  crmLeads: 0,
  crmForms: 0,
  crmWhatsApp: 0,
  qualified: 0,
  appointments: 0,
});
const actionKeys = [
  "form_leads",
  "whatsapp_conversations",
  "profile_visits",
  "thruplays",
  "video_half",
  "link_clicks",
] as const;
export function addMetrics(
  target: Metrics,
  row: Omit<Insight, "day" | "ad_id"> & Partial<Metrics>,
) {
  target.spend += Number(row.spend);
  target.impressions += Number(row.impressions);
  for (const key of actionKeys)
    if (row[key] != null) target[key] = (target[key] ?? 0) + Number(row[key]);
  target.crmLeads += row.crmLeads ?? 0;
  target.crmForms += row.crmForms ?? 0;
  target.crmWhatsApp += row.crmWhatsApp ?? 0;
  target.qualified += row.qualified ?? 0;
  target.appointments += row.appointments ?? 0;
  target.confirmed = (target.confirmed ?? 0) + (row.confirmed ?? 0);
  target.attended = (target.attended ?? 0) + (row.attended ?? 0);
  return target;
}
export const cpm = (m: { spend: number | null; impressions: number | null }) =>
  m.spend != null && m.impressions != null && m.impressions > 0
    ? (m.spend / m.impressions) * 1000
    : null;
export function stageResultCostLabel(stage: Stage | null | undefined) {
  if (stage === "ATR") return "Custo por visita";
  if (stage === "INT") return "Custo por visualização de 50%";
  return "CPL";
}
export function stageResultCost(stage: Stage | null | undefined, metrics: Metrics) {
  return cost(metrics.spend,
    stage === "ATR" || stage === "INT" ? primaryResult(stage, metrics) : metrics.form_leads);
}
export const cost = (spend: number, count: number | null) =>
  count && count > 0 ? spend / count : null;
export function combinedMetaLeads(
  m: Pick<Metrics, "form_leads" | "whatsapp_conversations">,
) {
  if (m.form_leads == null && m.whatsapp_conversations == null) return null;
  return (m.form_leads ?? 0) + (m.whatsapp_conversations ?? 0);
}
export const percentage = (total: number | null, base: number | null) =>
  total !== null && base !== null && base > 0 ? (total / base) * 100 : null;
export type LeadRecord = {
  id: string;
  client_id: string;
  contact_id?: string | null;
  phone: string | null;
  email: string | null;
  created_at: string;
};
function personKeys(lead: LeadRecord) {
  const digits = (lead.phone ?? "").replace(/\D/g, "");
  const phone = /^55\d{10,11}$/.test(digits) ? digits.slice(2) : digits;
  const email = (lead.email ?? "").trim().toLowerCase();
  return [
    lead.contact_id && `contact|${lead.contact_id}`,
    phone.length >= 10 && `phone|${phone}`,
    email && `email|${email}`,
  ].filter(Boolean).map(key => `${lead.client_id}|${key}`);
}

export function groupPeople<T extends LeadRecord>(leads: T[]) {
  const parent = leads.map((_, i) => i);
  const root = (index: number) => {
    while (parent[index] !== index) {
      parent[index] = parent[parent[index]];
      index = parent[index];
    }
    return index;
  };
  const owners = new Map<string, number>();
  leads.forEach((lead, index) => {
    for (const key of personKeys(lead)) {
      const match = owners.get(key);
      if (match === undefined) owners.set(key, index);
      else parent[root(index)] = root(match);
    }
  });
  const groups = new Map<number, T[]>();
  leads.forEach((lead, index) => {
    const key = root(index);
    const group = groups.get(key);
    if (group) group.push(lead);
    else groups.set(key, [lead]);
  });
  return [...groups.values()];
}
export function primaryResult(stage: Stage | null, m: Metrics) {
  if (stage === "ATR") return m.profile_visits;
  if (stage === "INT") return m.video_half ?? null;
  if (stage === "ACA" || stage === "DES") return m.form_leads;
  // Preserve separate denominators for forms and conversations.
  return null;
}
