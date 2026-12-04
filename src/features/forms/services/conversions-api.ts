import "server-only";
import { formCapiSecret } from "./form-capi-secret";
import { integrationAdmin } from "@/features/whatsapp/server";
import { isIP } from "node:net";
import { matchCookies, matchContacts } from "./meta-match";

const table = "atendhub_form_conversion_delivery";
type Job = {
  id: string;
  form_id: string;
  pixel_id: string;
  attempts: number;
  payload: object;
  test_code: string | null;
  next_attempt: string;
};
async function deliver(job: Job) {
  const db = integrationAdmin();
  const attempt = job.attempts + 1;
  const lease = await db
    .from(table)
    .update({
      attempts: attempt,
      next_attempt: new Date(Date.now() + 120000).toISOString(),
    })
    .eq("id", job.id)
    .eq("attempts", job.attempts)
    .lte("next_attempt", new Date().toISOString())
    .is("accepted_at", null)
    .select("id")
    .maybeSingle();
  if (!lease.data) return;
  const credential = await formCapiSecret(job.form_id, job.pixel_id);
  let accepted = false;
  if (credential) {
    const res = await fetch(
      `https://graph.facebook.com/v23.0/${job.pixel_id}/events`,
      {
        method: "POST",
        headers: {
          Authorization: "Bearer " + credential.token,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          data: [job.payload],
          test_event_code: job.test_code || undefined,
        }),
        signal: AbortSignal.timeout(4000),
      },
    ).catch(() => null);
    accepted =
      !!res?.ok && (await res.json().catch(() => null))?.events_received === 1;
  }
  const state = accepted
    ? { accepted_at: new Date().toISOString(), payload: null }
    : {
        next_attempt: new Date(
          Date.now() + Math.min(3600000, 30000 * 2 ** Math.min(attempt, 7)),
        ).toISOString(),
      };
  const ack = await db
    .from(table)
    .update(state)
    .eq("id", job.id)
    .eq("attempts", attempt);
  if (ack.error) throw new Error("Falha ao registrar entrega");
}

export async function retryFormConversions() {
  const db = integrationAdmin();
  const cutoff = new Date(Date.now() - 7 * 86400000).toISOString();
  await db
    .from(table)
    .update({ payload: null })
    .lt("occurred_at", cutoff)
    .not("payload", "is", null);
  await db
    .from("atendhub_form_match_origin")
    .delete()
    .lt("created_at", new Date(Date.now() - 90 * 86400000).toISOString());
  const due = await db
    .from(table)
    .select("*")
    .is("accepted_at", null)
    .gt("occurred_at", cutoff)
    .lte("next_attempt", new Date().toISOString())
    .order("next_attempt")
    .limit(40);
  if (due.error) throw new Error("Falha ao consultar entregas");
  for (let i = 0; i < due.data.length; i += 8)
    await Promise.all(due.data.slice(i, i + 8).map(deliver));
}

function qualificationPayload(
  id: string,
  occurredAt: string,
  userData: object,
) {
  return {
    event_name: "Schedule",
    event_id: id,
    event_time: Math.floor(Date.parse(occurredAt) / 1000),
    action_source: "system_generated",
    custom_data: { event_source: "crm", lead_event_source: "AtendHub" },
    user_data: userData,
  };
}

export async function testCrmQualification(formId: string, pixel: string) {
  const credential = await formCapiSecret(formId, pixel);
  if (!credential?.testCode)
    return "Salve o código de teste da Meta antes de enviar.";
  const event = qualificationPayload(
    crypto.randomUUID(),
    new Date().toISOString(),
    matchContacts(formId, { email: "atendhub-test@example.com" }),
  );
  const response = await fetch(
    `https://graph.facebook.com/v23.0/${pixel}/events`,
    {
      method: "POST",
      headers: {
        Authorization: "Bearer " + credential.token,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        data: [event],
        test_event_code: credential.testCode,
      }),
      signal: AbortSignal.timeout(5000),
    },
  ).catch(() => null);
  if (!response) return "Sem resposta da Meta. Tente novamente.";
  const result = await response.json().catch(() => null);
  if (response.ok && result?.events_received === 1) return null;
  const code = result?.error?.code;
  return (
    "A Meta recusou o teste (HTTP " +
    response.status +
    (typeof code === "number" ? ", código " + code : "") +
    "). Confira o código de teste e o conjunto de dados."
  );
}

export async function queueCrmQualifications() {
  const db = integrationAdmin();
  const outbox = "atendhub_form_crm_qualification";
  const { data: entries, error } = await db
    .from(outbox)
    .select("*")
    .is("queued_at", null)
    .gt("occurred_at", new Date(Date.now() - 7 * 86400000).toISOString())
    .order("occurred_at")
    .limit(40);
  if (error) throw error;

  for (const entry of entries) {
    const [lead, origin, config] = await Promise.all([
      db
        .from("atendhub_leads")
        .select("client_id,email,phone,meta_tracking_declined")
        .eq("id", entry.lead_id)
        .eq("form_id", entry.form_id)
        .maybeSingle(),
      db
        .from("atendhub_form_match_origin")
        .select("fbc,fbp")
        .eq("lead_id", entry.lead_id)
        .eq("form_id", entry.form_id)
        .eq("pixel_id", entry.pixel_id)
        .maybeSingle(),
      db
        .from("atendhub_form_capi")
        .select("crm_qualification_enabled,test_code")
        .eq("form_id", entry.form_id)
        .eq("pixel_id", entry.pixel_id)
        .maybeSingle(),
    ]);
    if (lead.error || origin.error || config.error)
      throw Error("Falha ao carregar qualificação");
    if (
      lead.data &&
      !lead.data.meta_tracking_declined &&
      origin.data &&
      config.data?.crm_qualification_enabled
    ) {
      const userData = {
        ...matchContacts(lead.data.client_id, lead.data),
        ...(origin.data.fbc && { fbc: origin.data.fbc }),
        ...(origin.data.fbp && { fbp: origin.data.fbp }),
      };
      if (Object.keys(userData).length) {
        const delivery = await db.from(table).upsert(
          {
            form_id: entry.form_id,
            pixel_id: entry.pixel_id,
            event_name: "Schedule",
            event_id: entry.lead_id,
            occurred_at: entry.occurred_at,
            payload: qualificationPayload(
              entry.lead_id,
              entry.occurred_at,
              userData,
            ),
            test_code: entry.test_code || config.data.test_code || null,
          },
          {
            onConflict: "form_id,pixel_id,event_name,event_id",
            ignoreDuplicates: true,
          },
        );
        if (delivery.error) throw delivery.error;
      }
    }
    const marked = await db
      .from(outbox)
      .update({ queued_at: new Date().toISOString() })
      .eq("lead_id", entry.lead_id);
    if (marked.error) throw marked.error;
  }
}

export async function sendFormConversion(
  request: Request,
  formId: string,
  slug: string,
  pixel: string,
  eventName: string,
  eventId: string,
  context: {
    client: string;
    click?: unknown;
    leadId?: string;
    contacts?: { email: string; phone: string };
  },
) {
  try {
    const origin = new URL(request.url);
    if (origin.protocol !== "https:" || request.headers.get("sec-gpc") === "1")
      return;
    const credential = await formCapiSecret(formId, pixel);
    if (!credential) return;
    const db = integrationAdmin();
    const cookies = matchCookies(request, context.click);
    if (context.leadId)
      await db.from("atendhub_form_match_origin").upsert(
        {
          lead_id: context.leadId,
          form_id: formId,
          pixel_id: pixel,
          ...cookies,
        },
        { onConflict: "lead_id", ignoreDuplicates: true },
      );
    const ip = request.headers
      .get("x-vercel-forwarded-for")
      ?.split(",")[0]
      .trim();
    const payload = {
      event_name: eventName,
      event_time: Math.floor(Date.now() / 1000),
      event_id: eventId,
      action_source: "website",
      event_source_url: new URL("/f/" + encodeURIComponent(slug), origin.origin)
        .href,
      user_data: {
        ...cookies,
        ...matchContacts(context.client, context.contacts ?? {}),
        client_ip_address: ip && isIP(ip) ? ip : undefined,
        client_user_agent: request.headers.get("user-agent") || undefined,
      },
    };
    const queued = await db
      .from(table)
      .upsert(
        {
          form_id: formId,
          pixel_id: pixel,
          event_name: eventName,
          event_id: eventId,
          payload,
          test_code: credential.testCode || null,
        },
        {
          onConflict: "form_id,pixel_id,event_name,event_id",
          ignoreDuplicates: true,
        },
      )
      .select("*")
      .maybeSingle();
    if (queued.error) throw queued.error;
    if (queued.data) await deliver(queued.data);
  } catch {
    console.warn("[form-capi] erro ao registrar ou entregar evento");
  }
}
