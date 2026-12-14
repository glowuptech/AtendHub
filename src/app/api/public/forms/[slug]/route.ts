import { formMaterialBucket, materialBelongsTo } from "@/features/forms/services/material";
import { sendFormConversion } from "@/features/forms/services/conversions-api";
import { loadPublicForm } from "@/features/forms/services/public-form-server";
import { integrationAdmin } from "@/features/whatsapp/server";
import { NextResponse } from "next/server";
import { z } from "zod";
import type { FieldValue } from "@/domain/schemas";
import { walkFlow } from "@/features/forms/services/visual-flow";
import { eligibleSteps } from "@/features/forms/services/routing";
import { settingsOf } from "@/features/forms/services/settings";
import { normalizeFormPhone, phoneHint, validateFormAnswer } from "@/features/forms/services/phone";

const payloadSchema = z.object({
  sessionId: z.string().min(1).max(100),
  idempotencyKey: z.string().uuid(),
  contacts: z.object({ name: z.string().max(200), phone: z.string().max(200), email: z.string().max(200) }),
  answers: z.record(z.string(), z.unknown()),
  complete: z.boolean(),
  versionId: z.string().uuid().optional(),
  campaign: z.unknown().optional(),
  ad: z.unknown().optional(),
  nextIndex: z.number().int().min(0).optional(),
});
const eventSchema = z.object({
  eventType: z.enum(["view", "action"]),
  sessionId: z.string().min(1).max(100),
  actionId: z.string().max(120).optional(),
});

export async function GET(request: Request, context: { params: Promise<{ slug: string }> }) {
  const form = await loadPublicForm((await context.params).slug, request.headers.get("host"));
  if (!form) return NextResponse.json({ error: "Formulário não encontrado." }, { status: 404 });
  return NextResponse.json(form, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request, context: { params: Promise<{ slug: string }> }) {
  const body = await request.json().catch(() => null);
  const form = await loadPublicForm((await context.params).slug, request.headers.get("host"));
  if (!form) return NextResponse.json({ error: "Formulário não encontrado." }, { status: 404 });
  const version = form.versions.find((item) => item.id === form.activeVersionId);
  if (!version) return NextResponse.json({ error: "Versão publicada indisponível." }, { status: 409 });
  const tracking = settingsOf(version.settings).tracking;
  if (body?.eventType === "contactCheckpoint") {
    const settings = settingsOf(version.settings);
    const parsed = z.object({ versionId: z.literal(version.id), idempotencyKey: z.uuid(),
      name: z.string().trim().min(1).max(200), phone: z.string().max(40),
      sequence: z.number().int().positive().max(2147483647) }).safeParse(body);
    const phone = parsed.success && normalizeFormPhone(parsed.data.phone);
    if (!parsed.success || !phone || settings.contactPosition !== "start" ||
        !settings.contacts.name.enabled || !settings.contacts.phone.enabled)
      return NextResponse.json({ ok: false }, { status: 422 });
    const { error } = await integrationAdmin().rpc("atendhub_checkpoint_form_contact", {
      p_form: form.id, p_version: version.id, p_key: parsed.data.idempotencyKey,
      p_name: parsed.data.name, p_phone: phone, p_sequence: parsed.data.sequence,
    });
    return NextResponse.json({ ok: !error }, { status: error ? 503 : 200 });
  }
  if (body?.eventType === "buttonConversion") {
    const button = z.object({ action: z.string().min(1).max(120), versionId: z.literal(version.id), eventId: z.uuid() }).safeParse(body);
    if (!button.success) return NextResponse.json({ ok: false }, { status: 400 });
    const { action, eventId } = button.data;
    const step = version.steps.find(s => action === `avancar-pergunta-${s.trackingId ?? s.id}`);
    const configured = step && version.visualFlow?.exits[step.trackingId ?? step.id];
    const edgeEvent = configured && Object.values(configured).some(edge => edge.event && edge.event === body.eventName) ? String(body.eventName) : undefined;
    const name = edgeEvent || step?.metaEvent || tracking.buttonEvents?.[action];
    if (tracking.pixelId && name && !["Lead","PageView"].includes(name)) {
      const result = await integrationAdmin().from("atendhub_public_form_events").upsert({
        form_id:form.id,form_version_id:version.id,session_id:eventId,event_type:"action",action_id:"pixel:"+name
      }, {onConflict:"form_id,session_id,event_type,action_id",ignoreDuplicates:true});
      if(result.error) console.warn("[pixel-panel] failed to record button", {code:result.error.code});
    }
    if (tracking.pixelId && (name === "AddToCart" || name === "AddToWishlist")) {
      await sendFormConversion(request, form.id, form.slug, tracking.pixelId, name, eventId,{client:form.clientId,click:body.click});
    }
    return NextResponse.json({ ok: true });
  }
  const event = eventSchema.safeParse(body);
  if (event.success) {
    if (event.data.actionId?.startsWith("pixel:")) return NextResponse.json({ok:false},{status:400});
    const { error } = await integrationAdmin().from("atendhub_public_form_events").upsert({
      form_id: form.id,
      form_version_id: version.id,
      session_id: event.data.sessionId,
      event_type: event.data.eventType,
      action_id: event.data.actionId ?? "",
    }, { onConflict: "form_id,session_id,event_type,action_id" });
    if (error) return NextResponse.json({ error: "Não foi possível registrar o evento." }, { status: 500 });
    if (event.data.eventType === "view" && tracking.pageView && tracking.pixelId && body.versionId === version.id && z.uuid().safeParse(body.eventId).success) {
      await sendFormConversion(request, form.id, form.slug, tracking.pixelId, "PageView", body.eventId,{client:form.clientId,click:body.click});
    }
    return NextResponse.json({ ok: true });
  }
  const parsed = payloadSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Dados do formulário inválidos." }, { status: 400 });
  if (parsed.data.versionId && parsed.data.versionId !== version.id) return NextResponse.json({ error: "O formulário foi atualizado. Reabra o link para preencher a versão atual." }, { status: 409 });
  const settings = settingsOf(version.settings);
  const contacts = parsed.data.contacts;
  for (const key of ["name", "phone", "email"] as const) {
    const config = settings.contacts[key];
    const value = config.enabled ? contacts[key].trim() : "";
    contacts[key] = value;
    if (config.enabled && config.required && !value) return NextResponse.json({ error: `Preencha ${config.label}` }, { status: 422 });
    if (config.enabled && key === "email" && value && !/^\S+@\S+\.\S+$/.test(value)) return NextResponse.json({ error: "Informe um e-mail válido." }, { status: 422 });
    if (key === "phone" && value) {
      const phone = normalizeFormPhone(value);
      if (!phone) return NextResponse.json({ error: phoneHint }, { status: 422 });
      contacts.phone = phone;
    }
  }
  const fields = form.fields ?? [];
  const submittedAnswers = parsed.data.answers as Record<string, FieldValue>;
  const steps = eligibleSteps(version, fields, submittedAnswers);
  if(parsed.data.complete && version.visualFlow && !walkFlow(version, fields, submittedAnswers).complete) return NextResponse.json({ error:"Conclua as perguntas do caminho selecionado." },{status:422});
  const allowed = new Set(steps.map((step) => step.question.id));
  const answers = Object.fromEntries(Object.entries(submittedAnswers).filter(([id]) => allowed.has(id))) as Record<string, FieldValue>;
  for (const step of steps) {
      if (!parsed.data.complete && answers[step.question.id] === undefined) continue;
      const field = fields.find((item) => item.id === step.question.fieldDefinitionId);
      if (!field) return NextResponse.json({ error: "Campo publicado indisponível." }, { status: 409 });
      try {
        const answer = validateFormAnswer(field, step.question.required, answers[step.question.id]);
        if (answer !== undefined) answers[step.question.id] = answer;
      } catch {
        return NextResponse.json({ error: field.type === "phone" ? phoneHint : "Confira as respostas antes de continuar." }, { status: 422 });
      }
  }
  const supabase = integrationAdmin();
  const responses = steps.filter((step) => answers[step.question.id] !== undefined).map((step) => ({
    question_id: step.question.id, question_snapshot: { ...step.question, options: fields.find(field => field.id === step.question.fieldDefinitionId)?.options.map(({ id, label }) => ({ id, label })) ?? [] }, value: answers[step.question.id],
  }));
  const { data: leadId, error } = await supabase.rpc("atendhub_capture_form_answers", {
    p_form: form.id, p_version: version.id, p_key: parsed.data.idempotencyKey,
    p_contacts: contacts, p_responses: responses, p_complete: parsed.data.complete,
  });
  if (error || !leadId) return NextResponse.json({ error: "Não foi possível registrar as respostas. Tente novamente." }, { status: 409 });
  if (request.headers.get("sec-gpc") === "1") {
    const declined = await supabase.from("atendhub_leads").update({meta_tracking_declined:true})
      .eq("id",leadId).eq("client_id",form.clientId).eq("form_id",form.id);
    if (declined.error) console.warn("[form-capi] falha ao registrar preferência");
  }
  let conversionKey: string | null | undefined;
  if (parsed.data.complete && settings.tracking.lead && settings.tracking.pixelId) {
    const result = await supabase.from("atendhub_leads").select("idempotency_key")
      .eq("id",leadId).eq("client_id",form.clientId).eq("form_id",form.id).maybeSingle();
    const key = z.uuid().safeParse(result.data?.idempotency_key);
    conversionKey = null;
    if (key.success) {
      conversionKey = key.data;
      await sendFormConversion(request, form.id, form.slug, settings.tracking.pixelId, "Lead", conversionKey,
        {client:form.clientId,click:body.click,leadId,contacts});
    }
  }
  const campaignId = z.string().regex(/^\d{1,30}$/).safeParse(parsed.data.campaign);
  const adId = z.string().regex(/^\d{1,30}$/).safeParse(parsed.data.ad);
  if (campaignId.success) {
    const { error: attributionError } = await supabase.rpc("atendhub_attribute_form_campaign", {
      p_org: form.organizationId, p_client: form.clientId, p_lead: leadId,
      p_campaign: campaignId.data, p_ad: adId.success ? adId.data : null,
    });
    if (attributionError && attributionError.code !== "PGRST202") {
      console.warn("[form-capture] campaign attribution failed", { code: attributionError.code });
    }
  }
  const material = version.completionDownload;
  let downloadUrl: string | undefined;
  if (parsed.data.complete && material && materialBelongsTo(material.path, form.organizationId, form.clientId)) {
    const { data } = await supabase.storage.from(formMaterialBucket).createSignedUrl(
      material.path, 3600, { download: material.name },
    );
    downloadUrl = data?.signedUrl;
  }
  return NextResponse.json({ ok: true, leadId, complete: parsed.data.complete, downloadUrl, conversionKey }, { status: parsed.data.complete ? 201 : 200 });
}
