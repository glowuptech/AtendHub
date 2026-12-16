import "server-only";
import { createClient } from "@supabase/supabase-js";
import { sessionOrganizationContext } from "@/lib/supabase/organization-session";
import {
  addMetrics,
  emptyMetrics,
  groupPeople,
  type LeadRecord,
} from "./metrics";
import type {
  Account,
  Ad,
  Campaign,
  Client,
  Insight,
  LeadTotals,
  MediaReport,
  MediaDay,
  Metrics,
  Plan,
} from "./model";

export type Auth = Extract<
  Awaited<ReturnType<typeof sessionOrganizationContext>>,
  { userId: string }
>;
export class MediaError extends Error {
  constructor(
    message: string,
    readonly status = 503,
  ) {
    super(message);
  }
}
export function requireAdmin(auth: Auth) {
  if (auth.role !== "super_admin")
    throw new MediaError(
      "Esta operação exige acesso de superadministrador.",
      403,
    );
}
export function paidMediaAdmin() {
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key)
    throw new MediaError(
      "Configure o acesso de servidor para carregar tráfego pago.",
    );
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
export async function allRows<T>(
  fetchPage: (
    from: number,
    to: number,
  ) => PromiseLike<{ data: unknown; error: unknown }>,
) {
  const result: T[] = [];
  const size = 500;
  for (let offset = 0; offset < 25000; offset += size) {
    const { data, error } = await fetchPage(offset, offset + size - 1);
    if (error) throw error;
    const rows = (data ?? []) as T[];
    result.push(...rows);
    if (rows.length < size) return result;
  }
  throw new MediaError(
    "Há muitos registros neste recorte. Selecione um cliente ou um período menor.",
    422,
  );
}
export async function clientScope(auth: Auth, clientId?: string) {
  const org = auth.organizationId;
  const access =
    auth.role === "super_admin"
      ? null
      : await allRows<{ client_id: string }>((from, to) =>
          auth.supabase
            .from("atendhub_team_client_access")
            .select("client_id")
            .eq("organization_id", org)
            .eq("team_member_id", auth.userId)
            .order("client_id")
            .range(from, to),
        );
  if (access && clientId && !access.some((c) => c.client_id === clientId))
    throw new MediaError("Você não tem acesso a este cliente.", 403);
  if (access && !access.length) return [];
  const rows = await allRows<{ id: string; name: string; metadata: { logo?: string | null; instagram?: string } | null }>((from, to) => {
    let query = auth.supabase
      .from("atendhub_clients")
      .select("id,name,metadata")
      .eq("organization_id", org)
      .order("id")
      .range(from, to);
    if (clientId) query = query.eq("id", clientId);
    return query;
  });
  const allowed = access ? new Set(access.map((c) => c.client_id)) : null;
  const visible = rows.filter((row) => !allowed || allowed.has(row.id));
  if (clientId && !visible.length)
    throw new MediaError("Você não tem acesso a este cliente.", 403);
  return visible
    .map((row) => ({
      id: row.id,
      name: row.name,
      logo: row.metadata?.logo ?? null,
      instagram: row.metadata?.instagram ?? "",
    }))
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
}
export function reportFailure(error: unknown) {
  if (error instanceof MediaError)
    return { error: error.message, status: error.status };
  const code = (error as { code?: string } | undefined)?.code;
  if (
    ["42P01", "42703", "PGRST204", "PGRST205", "PGRST202"].includes(code ?? "")
  )
    return {
      error:
        "A área aguarda a ativação das migrations de tráfego pago no Supabase.",
      status: 503,
    };
  if (code === "23505" || code === "23503")
    return {
      error:
        "O vínculo selecionado mudou. Recarregue os dados e tente novamente.",
      status: 409,
    };
  console.warn("[paid-media] operation failed", { code });
  return {
    error: "Não foi possível concluir a operação de tráfego pago.",
    status: 500,
  };
}
const chunks = <T>(array: T[]) =>
  Array.from({ length: Math.ceil(array.length / 100) }, (_, i) =>
    array.slice(i * 100, (i + 1) * 100),
  );
type Link = { account_id: string; client_id: string };
type Attribution = {
  campaign_id: string;
  ad_id: string | null;
  lead_id: string;
  channel: string;
  evidence: string;
  occurred_at: string;
  client_id: string;
};
const fromDate = (day: string) =>
  new Date(day + "T00:00:00-03:00").toISOString();
const beforeNextDate = (day: string) =>
  new Date(Date.parse(fromDate(day)) + 86400000).toISOString();

export async function readGoals(auth: Auth, month: string, clientId?: string) {
  const clients = await clientScope(auth, clientId);
  const admin = paidMediaAdmin();
  const totals = { daily_budget: 0, leads: 0, bookings: 0, configured: 0 };
  const cutoff = new Date(month + "T00:00:00Z");
  cutoff.setUTCMonth(cutoff.getUTCMonth() + 1);
  const series = new Map<string, { leads: number; bookings: number }>();
  for (const ids of chunks(clients.map((c) => c.id))) {
    const goals = await allRows<{
      client_id: string;
      daily_budget: number;
      leads: number;
      bookings: number;
    }>((a, b) =>
      admin
        .from("atendhub_paid_media_goals")
        .select("client_id,daily_budget,leads,bookings")
        .eq("organization_id", auth.organizationId)
        .in("client_id", ids)
        .eq("month", month)
        .order("client_id")
        .range(a, b),
    );
    for (const goal of goals) {
      totals.daily_budget += Number(goal.daily_budget);
      totals.leads += goal.leads;
      totals.bookings += goal.bookings;
      totals.configured++;
    }

    for (const metric of ["leads", "bookings"] as const) {
      const rows = await allRows<{ created_at: string }>((a, b) => {
        let query = auth.supabase
          .from(metric === "leads" ? "atendhub_leads" : "atendhub_appointments")
          .select("created_at")
          .eq("organization_id", auth.organizationId)
          .in(
            "client_id",
            ids,
          )
          .gte("created_at", fromDate(month))
          .lt("created_at", fromDate(cutoff.toISOString().slice(0, 10)))
          .order("id")
          .range(a, b);
        if (metric === "bookings") query = query.neq("status", "cancelled");
        return query;
      });
      for (const row of rows) {
        const day = new Date(Date.parse(row.created_at) - 10800000)
          .toISOString()
          .slice(0, 10);
        const value = series.get(day) ?? { leads: 0, bookings: 0 };
        value[metric]++;
        series.set(day, value);
      }
    }
  }
  return { ...totals, series: Object.fromEntries(series) };
}

export async function readReportScope(auth: Auth, clientId?: string) {
  const org = auth.organizationId;
  const admin = paidMediaAdmin();
  const clients = await clientScope(auth, clientId);
  const allowed = new Set(clients.map((c) => c.id));
  const canManage = auth.role === "super_admin";
  // The admin view can see reconciliation across accounts. Other sessions see
  // only metrics mapped to one of the authorized clients.
  const [accountRows, links, codes] = await Promise.all([
    allRows<Account>((a, b) =>
      admin
        .from("atendhub_meta_accounts")
        .select("account_id,name,currency,timezone,shared")
        .eq("organization_id", org)
        .order("account_id")
        .range(a, b),
    ),
    allRows<Link>((a, b) =>
      admin
        .from("atendhub_meta_account_clients")
        .select("account_id,client_id")
        .eq("organization_id", org)
        .order("account_id")
        .order("client_id")
        .range(a, b),
    ),
    allRows<{ client_id: string; code: string }>((a, b) =>
      admin
        .from("atendhub_meta_client_codes")
        .select("client_id,code")
        .eq("organization_id", org)
        .order("client_id")
        .range(a, b),
    ),
  ]);
  const clientCodes = new Map(codes.map((c) => [c.client_id, c.code]));
  const visibleLinks = links.filter((l) => allowed.has(l.client_id));
  const accountIds = new Set(visibleLinks.map((l) => l.account_id));
  const accounts = accountRows.filter(
    (a) => accountIds.has(a.account_id) || (canManage && !clientId),
  );
  const accountById = new Map(accounts.map((a) => [a.account_id, a]));
  const allCampaigns = await allRows<Campaign>((a, b) => {
    let q = admin
      .from("atendhub_meta_campaigns")
      .select("campaign_id,account_id,name,client_id,stage,manual")
      .eq("organization_id", org)
      .order("campaign_id")
      .range(a, b);
    if (clientId) q = q.eq("client_id", clientId);
    return q;
  });
  const campaigns = allCampaigns.filter(
    (c) =>
      accountById.has(c.account_id) &&
      (c.client_id ? allowed.has(c.client_id) : canManage && !clientId),
  );
  return {
    admin,
    org,
    canManage,
    clients,
    clientCodes,
    accounts,
    campaigns,
    visibleLinks,
  };
}

async function readLeadTotals(
  auth: Auth,
  clientIds: string[],
  range: { from: string; to: string },
): Promise<LeadTotals> {
  const leads: LeadRecord[] = [];
  for (const ids of chunks(clientIds)) {
    leads.push(
      ...(await allRows<LeadRecord>((a, b) =>
        auth.supabase
          .from("atendhub_leads")
          .select("id,client_id,contact_id,phone,email,created_at")
          .eq("organization_id", auth.organizationId)
          .in("client_id", ids)
          .gte("created_at", fromDate(range.from))
          .lt("created_at", beforeNextDate(range.to))
          .order("id")
          .range(a, b),
      )),
    );
  }
  const admin = paidMediaAdmin();
  const withCampaign = new Set<string>();
  try {
    for (const ids of chunks(leads.map((lead) => lead.id))) {
      const rows = await allRows<{ lead_id: string }>((a, b) =>
        admin
          .from("atendhub_paid_attributions")
          .select("lead_id")
          .eq("organization_id", auth.organizationId)
          .in("lead_id", ids)
          .order("lead_id")
          .range(a, b),
      );
      for (const row of rows) withCampaign.add(row.lead_id);
    }
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code !== "42P01" && code !== "PGRST205" && code !== "42703") throw error;
  }
  const people = groupPeople(leads);
  const campaignPeople = people.filter((group) =>
    group.some((lead) => withCampaign.has(lead.id)),
  ).length;
  const dailyCounts = new Map<string, number>();
  for (const group of people) {
    const first = group.reduce((a, b) => (a.created_at <= b.created_at ? a : b));
    const day = new Date(Date.parse(first.created_at) - 10800000)
      .toISOString()
      .slice(0, 10);
    dailyCounts.set(day, (dailyCounts.get(day) ?? 0) + 1);
  }
  return {
    total: people.length,
    withCampaign: campaignPeople,
    withoutCampaign: people.length - campaignPeople,
    duplicatesRemoved: leads.length - people.length,
    daily: [...dailyCounts]
      .map(([day, total]) => ({ day, total }))
      .sort((a, b) => a.day.localeCompare(b.day)),
  };
}

export async function readReport(
  auth: Auth,
  range: { from: string; to: string },
  clientId?: string,
): Promise<MediaReport> {
  const {
    admin,
    org,
    canManage,
    clients,
    clientCodes,
    accounts,
    campaigns,
    visibleLinks,
  } = await readReportScope(auth, clientId);
  const accountById = new Map(accounts.map((a) => [a.account_id, a]));
  const coverage = await allRows<{
    account_id: string;
    day: string;
    imported_at: string;
  }>((a, b) =>
    admin
      .from("atendhub_meta_sync_days")
      .select("account_id,day,imported_at")
      .eq("organization_id", org)
      .gte("day", range.from)
      .lte("day", range.to)
      .order("account_id")
      .order("day")
      .range(a, b),
  );
  // Import and report are grouped by Meta account day and currency.
  const ads = (
    await Promise.all(
      chunks(campaigns.map((c) => c.campaign_id)).map((ids) =>
        allRows<Ad>((a, b) =>
          admin
            .from("atendhub_meta_ads")
            .select("ad_id,campaign_id,name,creative_id,thumbnail,copy")
            .eq("organization_id", org)
            .in("campaign_id", ids)
            .order("ad_id")
            .range(a, b),
        ),
      ),
    )
  ).flat();
  const byCampaign = new Map(campaigns.map((c) => [c.campaign_id, c]));
  const byAd = new Map(
    ads.map((ad) => [ad.ad_id, byCampaign.get(ad.campaign_id)!]),
  );
  const campaignDays = new Map<string,{day:string;campaign_id:string;metrics:Metrics}>();
  function campaignDay(day:string,campaign_id:string) {
    const key = day + ":" + campaign_id;
    const entry = campaignDays.get(key) ?? {day,campaign_id,metrics:emptyMetrics()};
    campaignDays.set(key,entry);
    return entry.metrics;
  }
  const daily = new Map<string, MediaDay>();
  for (const row of coverage) {
    const currency = accountById.get(row.account_id)?.currency;
    if (!currency) continue;
    const key = currency + row.day;
    if (!daily.has(key))
      daily.set(key, {
        currency,
        day: row.day,
        spend: 0,
        form_leads: null,
        whatsapp_conversations: null,
      });
  }
  const insightChunks = chunks(ads.map((a) => a.ad_id));
  const adMetrics = new Map<string, Metrics>();
  for (const ids of insightChunks) {
    const insights = await allRows<Insight>((a, b) =>
      admin
        .from("atendhub_meta_ad_insights")
        .select(
          "ad_id,day,spend,impressions,form_leads,whatsapp_conversations,profile_visits,thruplays,video_half,link_clicks",
        )
        .eq("organization_id", org)
        .in("ad_id", ids)
        .gte("day", range.from)
        .lte("day", range.to)
        .order("ad_id")
        .order("day")
        .range(a, b),
    );
    for (const row of insights) {
      const m = adMetrics.get(row.ad_id) ?? emptyMetrics();
      adMetrics.set(row.ad_id, addMetrics(m, row));
      addMetrics(campaignDay(row.day,byAd.get(row.ad_id)!.campaign_id),row);
      const currency = accountById.get(
        byAd.get(row.ad_id)!.account_id,
      )!.currency;
      const day = daily.get(currency + row.day);
      if (!day) continue;
      day.spend += Number(row.spend);
      day.impressions = (day.impressions ?? 0) + Number(row.impressions);
      if (row.link_clicks != null)
        day.clicks = (day.clicks ?? 0) + Number(row.link_clicks);
      if (row.form_leads != null)
        day.form_leads = (day.form_leads ?? 0) + Number(row.form_leads);
      if (row.whatsapp_conversations != null)
        day.whatsapp_conversations =
          (day.whatsapp_conversations ?? 0) +
          Number(row.whatsapp_conversations);
    }
  }
  const campaignMetrics = new Map<string, Metrics>();
  const resultAds = ads.flatMap((ad) => {
    const metrics = adMetrics.get(ad.ad_id);
    const campaign = byCampaign.get(ad.campaign_id)!;
    if (!metrics) return [];
    const aggregated =
      campaignMetrics.get(campaign.campaign_id) ?? emptyMetrics();
    campaignMetrics.set(campaign.campaign_id, addMetrics(aggregated, metrics));
    return campaign.client_id || canManage
      ? [
          {
            ...ad,
            metrics,
            stage: campaign.stage,
            currency: accountById.get(campaign.account_id)!.currency,
          },
        ]
      : [];
  });
  const services = new Map<string, MediaReport["services"][number]>();
  const sources = new Map<string, MediaReport["sources"][number]>();
  let attributionAvailable = true;
  try {
    const attributed = new Map<string, Attribution>();
    for (const ids of chunks(
      campaigns.filter((c) => c.client_id).map((c) => c.campaign_id),
    )) {
      const rows = await allRows<Attribution>((a, b) =>
        admin
          .from("atendhub_paid_attributions")
          .select(
            "lead_id,campaign_id,ad_id,channel,evidence,client_id,occurred_at",
          )
          .eq("organization_id", org)
          .in("campaign_id", ids)
          .gte("occurred_at", fromDate(range.from))
          .lt("occurred_at", beforeNextDate(range.to))
          .order("lead_id")
          .order("channel")
          .range(a, b),
      );
      for (const row of rows) {
        if (byCampaign.get(row.campaign_id)?.client_id !== row.client_id)
          continue;
        // One opportunity counted once, even if a form and WhatsApp both attributed it.
        if (!attributed.has(row.lead_id) || row.channel === "form")
          attributed.set(row.lead_id, row);
      }
    }
    for (const clientIds of chunks(clients.map((c) => c.id))) {
      const direct = await allRows<{ id: string }>((a, b) =>
        auth.supabase
          .from("atendhub_leads")
          .select("id")
          .eq("organization_id", org)
          .in("client_id", clientIds)
          .eq("source", "whatsapp")
          .gte("created_at", fromDate(range.from))
          .lt("created_at", beforeNextDate(range.to))
          .order("id")
          .range(a, b),
      );
      for (const ids of chunks(direct.map((l) => l.id))) {
        const links = await allRows<{ lead_id: string }>((a, b) =>
          admin
            .from("atendhub_paid_attributions")
            .select("lead_id")
            .eq("organization_id", org)
            .in("lead_id", ids)
            .order("lead_id")
            .order("channel")
            .range(a, b),
        );
        const linked = new Set(links.map((l) => l.lead_id));
        const directIds = ids.filter((id) => !linked.has(id));
        if (!directIds.length) continue;
        const bookings = await allRows<{ lead_id: string }>((a, b) =>
          auth.supabase
            .from("atendhub_appointments")
            .select("lead_id")
            .eq("organization_id", org)
            .in("lead_id", directIds)
            .neq("status", "cancelled")
            .order("id")
            .range(a, b),
        );
        const source = "WhatsApp direto";
        const row = sources.get(source) ?? {
          source,
          campaign: "Sem campanha identificada",
          leads: 0,
          bookings: 0,
        };
        row.leads += directIds.length;
        row.bookings += new Set(bookings.map((b) => b.lead_id)).size;
        sources.set(source, row);
      }
    }
    const originForms = new Map<string, string>();
    const leadStatuses = new Map<string, string | null>();
    const followUp = new Set<string>();
    const lost = new Set<string>();
    const confirmed = new Set<string>();
    const attended = new Set<string>();
    const appointmentLeads = new Set<string>();
    for (const ids of chunks([...attributed.keys()])) {
      const [leads, bookings] = await Promise.all([
        allRows<{
          id: string;
          qualified_at: string | null;
          stage: string;
          form_id: string | null;
        }>((a, b) =>
          auth.supabase
            .from("atendhub_leads")
            .select("id,qualified_at,stage,form_id")
            .eq("organization_id", org)
            .in("id", ids)
            .order("id")
            .range(a, b),
        ),
        allRows<{
          id: string;
          starts_at: string;
          lead_id: string;
          status: string;
          attendance: string;
        }>((a, b) =>
          auth.supabase
            .from("atendhub_appointments")
            .select("id,starts_at,lead_id,status,attendance")
            .eq("organization_id", org)
            .in("lead_id", ids)
            .neq("status", "cancelled")
            .order("id")
            .range(a, b),
        ),
      ]);
      const formIds = [
        ...new Set(leads.flatMap((l) => (l.form_id ? [l.form_id] : []))),
      ];
      if (formIds.length) {
        const forms = await allRows<{ id: string; name: string }>((a, b) =>
          auth.supabase
            .from("atendhub_forms")
            .select("id,name")
            .eq("organization_id", org)
            .in("id", formIds)
            .order("id")
            .range(a, b),
        );
        const names = new Map(forms.map((f) => [f.id, f.name]));
        for (const lead of leads)
          if (lead.form_id && names.has(lead.form_id))
            originForms.set(lead.id, names.get(lead.form_id)!);
      }
      leads.forEach((l) => {
        leadStatuses.set(l.id, l.qualified_at);
        if (l.stage === "recovery") followUp.add(l.id);
        if (l.stage === "lost") lost.add(l.id);
      });
      const appointments = new Map(
        bookings
          .filter(
            (b) =>
              leadStatuses.has(b.lead_id) &&

              Date.parse(b.starts_at) >= Date.parse(fromDate(range.from)) &&
              Date.parse(b.starts_at) < Date.parse(beforeNextDate(range.to)),
          )
          .map((b) => [b.id, b]),
      );
      for (const appointmentIds of chunks([...appointments.keys()])) {
        const values = await allRows<{
          appointment_id: string;
          description: string;
          amount_cents: number;
        }>((a, b) =>
          auth.supabase
            .from("atendhub_service_values")
            .select("appointment_id,description,amount_cents")
            .eq("organization_id", org)
            .in("appointment_id", appointmentIds)
            .not("amount_cents", "is", null)
            .order("id")
            .range(a, b),
        );
        for (const row of values) {
          const booking = appointments.get(row.appointment_id)!;
          const day = new Date(Date.parse(booking.starts_at) - 10800000)
            .toISOString()
            .slice(0, 10);
          const stage =
            byCampaign.get(attributed.get(booking.lead_id)!.campaign_id)
              ?.stage ?? null;
          const key = JSON.stringify([day, row.description, stage]);
          const result = services.get(key) ?? {
            day,
            service: row.description,
            stage,
            count: 0,
            cents: 0, scheduledCents:0,
          };
          result.scheduledCents = (result.scheduledCents ?? 0) + Number(row.amount_cents);
          if(booking.attendance==="present"){result.cents+=Number(row.amount_cents);result.count++;}
          services.set(key, result);
        }
      }
      bookings.forEach((a) => {
        appointmentLeads.add(a.lead_id);
        if (a.status === "confirmed" || a.attendance === "present")
          confirmed.add(a.lead_id);
        if (a.attendance === "present") attended.add(a.lead_id);
      });
    }
    for (const row of attributed.values()) {
      if (!leadStatuses.has(row.lead_id)) continue;
      const campaign = campaignMetrics.get(row.campaign_id) ?? emptyMetrics();
      const source =
        row.channel === "form"
          ? "Formulário · Meta Ads"
          : row.evidence === "whatsapp_ad"
            ? "WhatsApp · anúncio"
            : "WhatsApp · palavra-chave";
      const form =
        row.channel === "form" ? originForms.get(row.lead_id) : undefined;
      const sourceKey = JSON.stringify([row.campaign_id, source, form]);
      const currency = accountById.get(
        byCampaign.get(row.campaign_id)!.account_id,
      )!.currency;
      const day = new Date(Date.parse(row.occurred_at) - 10800000)
        .toISOString()
        .slice(0, 10);
      const observation = campaignDay(day,row.campaign_id);
      observation.crmLeads++;
      observation.qualified += Number(!!leadStatuses.get(row.lead_id));
      observation.appointments += Number(appointmentLeads.has(row.lead_id));
      observation.confirmed = (observation.confirmed ?? 0) + Number(confirmed.has(row.lead_id));
      observation.attended = (observation.attended ?? 0) + Number(attended.has(row.lead_id));
      observation.followUp = (observation.followUp ?? 0) + Number(followUp.has(row.lead_id));
      observation.lost = (observation.lost ?? 0) + Number(lost.has(row.lead_id));
      const dailyRow = daily.get(currency + day);
      if (dailyRow) {
        dailyRow.attributed = (dailyRow.attributed ?? 0) + 1;
        dailyRow.bookings =
          (dailyRow.bookings ?? 0) + Number(appointmentLeads.has(row.lead_id));
      }
      const detail = sources.get(sourceKey) ?? {
        source,
        form,
        campaign: byCampaign.get(row.campaign_id)!.name,
        leads: 0,
        bookings: 0,
      };
      detail.leads++;
      if (appointmentLeads.has(row.lead_id)) detail.bookings++;
      sources.set(sourceKey, detail);
      campaign.crmLeads++;
      campaign.followUp=(campaign.followUp??0)+Number(followUp.has(row.lead_id));
      campaign.lost=(campaign.lost??0)+Number(lost.has(row.lead_id));
      campaign.confirmed =
        (campaign.confirmed ?? 0) + Number(confirmed.has(row.lead_id));
      campaign.attended =
        (campaign.attended ?? 0) + Number(attended.has(row.lead_id));
      if (row.channel === "form") campaign.crmForms++;
      else campaign.crmWhatsApp++;
      if (leadStatuses.get(row.lead_id)) campaign.qualified++;
      if (appointmentLeads.has(row.lead_id)) campaign.appointments++;
      campaignMetrics.set(row.campaign_id, campaign);
      const ad = row.ad_id ? adMetrics.get(row.ad_id) : undefined;
      if (ad) {
        ad.crmLeads++;
        ad.followUp = (ad.followUp ?? 0) + Number(followUp.has(row.lead_id));
        ad.lost = (ad.lost ?? 0) + Number(lost.has(row.lead_id));
        if (row.channel === "form") ad.crmForms++;
        else ad.crmWhatsApp++;
        if (leadStatuses.get(row.lead_id)) ad.qualified++;
        if (appointmentLeads.has(row.lead_id)) ad.appointments++;
      }
    }
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code === "42P01" || code === "PGRST205" || code === "42703")
      attributionAvailable = false;
    else throw error;
  }
  const totals = new Map<string, Metrics>();
  const pending = new Map<
    string,
    { currency: string; spend: number; campaigns: number }
  >();
  const resultCampaigns = campaigns
    .map((c) => {
      const currency = accountById.get(c.account_id)!.currency;
      const metrics = campaignMetrics.get(c.campaign_id) ?? emptyMetrics();
      totals.set(
        currency,
        addMetrics(totals.get(currency) ?? emptyMetrics(), metrics),
      );
      if (!c.client_id) {
        const item = pending.get(currency) ?? {
          currency,
          spend: 0,
          campaigns: 0,
        };
        item.spend += metrics.spend;
        item.campaigns++;
        pending.set(currency, item);
      }
      return { ...c, metrics, currency };
    })
    .sort((a, b) => b.metrics.spend - a.metrics.spend);
  const synced = new Map<string, { coveredDays: number; latestSync: string }>();
  for (const row of coverage) {
    const previous = synced.get(row.account_id);
    synced.set(row.account_id, {
      coveredDays: (previous?.coveredDays ?? 0) + 1,
      latestSync:
        !previous || row.imported_at > previous.latestSync
          ? row.imported_at
          : previous.latestSync,
    });
  }
  const leadTotals = await readLeadTotals(
    auth,
    clients.map((c) => c.id),
    range,
  );
  const currencies = [...new Set(accounts.map((a) => a.currency))];
  for (const { day, total } of leadTotals.daily)
    for (const currency of currencies) {
      const key = currency + day;
      const row: MediaDay = daily.get(key) ?? {
        currency,
        day,
        spend: 0,
        form_leads: null,
        whatsapp_conversations: null,
      };
      row.cadastros = total;
      daily.set(key, row);
    }
  return {
    canManage,
    attributionAvailable,
    leadTotals,
    campaignDays:[...campaignDays.values()].sort((a,b)=>a.day.localeCompare(b.day)),
    services: attributionAvailable ? [...services.values()] : [],
    sources: attributionAvailable ? [...sources.values()] : [],
    clients: clients.map((c) => ({
      ...c,
      code: clientCodes.get(c.id) ?? null,
    })),
    accounts: accounts.map((a) => ({
      ...a,
      clientIds: visibleLinks
        .filter((l) => l.account_id === a.account_id)
        .map((l) => l.client_id),
      latestSync: synced.get(a.account_id)?.latestSync ?? null,
      coveredDays: synced.get(a.account_id)?.coveredDays ?? 0,
    })),
    campaigns: resultCampaigns,
    ads: resultAds.sort((a, b) => b.metrics.spend - a.metrics.spend),
    totals: [...totals].map(([currency, metrics]) => ({
      currency,
      ...metrics,
    })),
    daily: [...daily.values()].sort((a, b) => a.day.localeCompare(b.day)),
    pending: [...pending.values()],
  };
}

type PlanRow = {
  id: string;
  client_id: string;
  name: string;
  starts_on: string;
  ends_on: string;
  objective: string;
  service: string;
  audience: string;
  stages: Plan["stages"];
  status: Plan["status"];
  revision: number;
};
export function mapPlan(row: PlanRow): Plan {
  return {
    id: row.id,
    clientId: row.client_id,
    name: row.name,
    from: row.starts_on,
    to: row.ends_on,
    objective: row.objective,
    service: row.service,
    audience: row.audience,
    stages: row.stages,
    status: row.status,
    revision: row.revision,
  };
}
export async function readPlans(auth: Auth, clientId?: string) {
  const clientIds = (await clientScope(auth, clientId)).map((c) => c.id);
  if (!clientIds.length) return [];
  const admin = paidMediaAdmin();
  const rows = await allRows<PlanRow>((a, b) =>
    admin
      .from("atendhub_campaign_plans")
      .select(
        "id,client_id,name,starts_on,ends_on,objective,service,audience,stages,status,revision",
      )
      .eq("organization_id", auth.organizationId)
      .in("client_id", clientIds)
      .order("updated_at", { ascending: false })
      .order("id")
      .range(a, b),
  );
  return rows.map(mapPlan);
}
export async function writePlan(auth: Auth, plan: Plan) {
  requireAdmin(auth);
  await clientScope(auth, plan.clientId);
  const admin = paidMediaAdmin();
  const org = auth.organizationId;
  const ids = [
    ...new Set(Object.values(plan.stages).flatMap((s) => s.campaignIds)),
  ];
  if (ids.length) {
    const { data, error } = await admin
      .from("atendhub_meta_campaigns")
      .select("campaign_id")
      .eq("organization_id", org)
      .eq("client_id", plan.clientId)
      .in("campaign_id", ids);
    if (error) throw error;
    if (data?.length !== ids.length)
      throw new MediaError(
        "Um dos vínculos deixou de pertencer a este cliente.",
        409,
      );
  }
  const values = {
    name: plan.name,
    starts_on: plan.from,
    ends_on: plan.to,
    objective: plan.objective,
    service: plan.service,
    audience: plan.audience,
    stages: plan.stages,
    status: plan.status,
    updated_at: new Date().toISOString(),
  };
  const table = admin.from("atendhub_campaign_plans");
  const result = plan.id
    ? await table
        .update({ ...values, revision: plan.revision! + 1 })
        .eq("organization_id", org)
        .eq("client_id", plan.clientId)
        .eq("id", plan.id)
        .eq("revision", plan.revision)
        .select()
        .maybeSingle()
    : await table
        .insert({ ...values, organization_id: org, client_id: plan.clientId })
        .select()
        .single();
  if (result.error) throw result.error;
  if (!result.data)
    throw new MediaError(
      "O plano mudou desde que você abriu. Recarregue e confira as alterações.",
      409,
    );
  return mapPlan(result.data as PlanRow);
}
