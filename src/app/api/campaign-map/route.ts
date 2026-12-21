import { listBrandReferences } from "@/features/onboarding/brand-references";
import { destinationUrl } from "@/features/whatsapp/server";
import { NextResponse } from "next/server";
import { z } from "zod";
import { tenantSlug } from "@/features/client-domains/model";
import { clientScope, MediaError, paidMediaAdmin, requireAdmin } from "@/features/paid-media/server";
import { sessionOrganizationContext } from "@/lib/supabase/organization-session";

import { getMetaAccess } from "@/features/paid-media/meta-credentials";
import { estimatePlanningAudience, MetaError, readPlanningAudiences } from "@/features/paid-media/meta";
import { identifiers } from "@/features/paid-media/model";
import { campaignExportInput, exportCampaignMap } from "@/features/paid-media/campaign-map-export";

export const maxDuration = 120;
const json = NextResponse.json;
const nodeTypes = ["campaign", "set", "ad", "instagram", "landing", "meta", "atend", "profileAudience", "videoAudience", "pixelAudience", "listAudience", "savedAudience"] as const;
const documentInput = z.object({
  nodes: z.array(z.object({
    id: z.uuid(),
    type: z.enum(nodeTypes),
    lane: z.number().int().min(0).max(3),
    x: z.number().min(0).max(100000),
    y: z.number().min(0).max(100000),
    adOrder: z.number().int().positive().optional(),
    values: z.record(z.string().max(100), z.union([z.string().max(16000), z.boolean()])),
  })).max(300),
  links: z.array(z.object({
    a: z.uuid(), b: z.uuid(), orange: z.boolean().optional(),
    sourceSide: z.enum(["left","right","top","bottom"]).optional(),
    targetSide: z.enum(["left","right","top","bottom"]).optional(),
  })).max(1500),
  adSequence: z.number().int().nonnegative(),
}).refine(({ nodes, links }) => {
  const ids = new Set(nodes.map(node => node.id));
  return ids.size === nodes.length && links.every(link => link.a !== link.b && ids.has(link.a) && ids.has(link.b));
});

const imagesPerGeneration = 4;
const creativeBucket = "campaign-map-creatives";
const creativeExtensions = {
  "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp",
  "video/mp4": "mp4", "video/webm": "webm",
} as const;
const creativeUpload = z.object({
  mime: z.enum(Object.keys(creativeExtensions) as [keyof typeof creativeExtensions]),
  size: z.number().int().positive().max(50 * 1024 * 1024),
});
const creativeKeys = ["creativeImage", "creativeImage2", "creativeImage3", "creativeImage4", "creativeVideo"] as const;
const creativePath = /^(generated\/)?[0-9a-f-]{36}\.(jpg|png|webp|mp4|webm)$/;

function attachedPaths(value: unknown) {
  const paths = new Set<string>();
  const document = documentInput.safeParse(value);
  if (document.success) for (const node of document.data.nodes) {
    if (node.type !== "ad") continue;
    for (const key of creativeKeys) {
      const path = node.values[key];
      if (typeof path === "string") paths.add(path);
    }
  }
  return paths;
}

const adStages = [
  { code: "ATR", name: "Visibilidade" },
  { code: "INT", name: "Interesse" },
  { code: "DES", name: "Desejo" },
  { code: "ACA", name: "Agendamento" },
] as const;
const briefSuggestions = z.object({
  suggestions: z.array(z.object({
    title: z.string().trim().min(1).max(160),
    text: z.string().trim().min(1).max(1200),
  })).length(5),
}).refine(({ suggestions }) =>
  new Set(suggestions.map(item => item.title.toLowerCase())).size === 5 &&
  new Set(suggestions.map(item => item.text.toLowerCase())).size === 5,
"As sugestões devem ser distintas.");
const captionSuggestion = z.object({ caption: z.string().trim().min(1).max(4000) });
type DocumentNode = z.infer<typeof documentInput>["nodes"][number];

function valueText(value: string | boolean | undefined) {
  return typeof value === "string" ? value : "";
}

function adContext(mapDocument: z.infer<typeof documentInput>, adId: string) {
  const byId = new Map(mapDocument.nodes.map(node => [node.id, node]));
  const solidLinks = mapDocument.links.filter(link => !link.orange);
  const neighbors = (id: string, type: DocumentNode["type"]) => solidLinks.flatMap(link => {
    const other = link.a === id ? link.b : link.b === id ? link.a : null;
    const node = other ? byId.get(other) : undefined;
    return node?.type === type ? [node] : [];
  });
  const ad = byId.get(adId);
  if (ad?.type !== "ad") return null;
  const sets = neighbors(ad.id, "set");
  if (sets.length !== 1) return null;
  const campaigns = neighbors(sets[0].id, "campaign");
  if (campaigns.length !== 1) return null;
  return { ad, set: sets[0], campaign: campaigns[0] };
}

async function route(request: Request) {
  if (tenantSlug(request.headers.get("host"))) return json({ error: "Use o painel administrativo." }, { status: 403 });
  const auth = await sessionOrganizationContext();
  if ("error" in auth) return auth.error;
  const client = z.uuid().safeParse(new URL(request.url).searchParams.get("clientId"));
  if (!client.success) return json({ error: "Cliente inválido." }, { status: 400 });
  try {
    await clientScope(auth, client.data);
    const admin = paidMediaAdmin();
    const query = new URL(request.url).searchParams;
    const kind = query.get("kind");
    if (request.method === "GET" && (kind === "audiences" || kind === "estimate")) {
      const account = identifiers.account.safeParse(query.get("account"));
      if (!account.success) return json({ error: "Selecione uma conta de anúncios." }, { status: 400 });
      const link = await admin.from("atendhub_meta_account_clients").select("account_id").match({
        organization_id: auth.organizationId, client_id: client.data, account_id: account.data,
      }).maybeSingle();
      if (link.error) throw link.error;
      if (!link.data) return json({ error: "Conta indisponível para este cliente." }, { status: 403 });
      const access = await getMetaAccess(admin, auth.organizationId);
      if (kind === "audiences") return json(await readPlanningAudiences(access, account.data));
      const estimate = z.object({
        location: z.string().trim().min(2).max(100),
        min: z.coerce.number().int().min(18).max(65),
        max: z.coerce.number().int().min(18).max(65),
        gender: z.coerce.number().int().min(0).max(2),
      }).refine(value => value.min <= value.max).safeParse(Object.fromEntries(query));
      if (!estimate.success) return json({ error: "Revise a localização e a faixa etária." }, { status: 400 });
      return json(await estimatePlanningAudience(access, account.data, estimate.data));
    }
    const planId = z.uuid().safeParse(query.get("planId"));
    if (!planId.success) return json({ error: "Planejamento inválido." }, { status: 400 });
    const plan = await admin.from("atendhub_campaign_plans").select("id").match({
      id: planId.data, organization_id: auth.organizationId, client_id: client.data,
    }).maybeSingle();
    if (plan.error) throw plan.error;
    if (!plan.data) return json({ error: "Planejamento indisponível para este cliente." }, { status: 404 });
    const table = admin.from("atendhub_campaign_maps");
    const scope = { plan_id: planId.data, organization_id: auth.organizationId, client_id: client.data };
    if (request.method === "POST" && kind === "meta-create") {
      requireAdmin(auth);
      const input = campaignExportInput.safeParse(await request.json().catch(() => null));
      if (!input.success) return json({ error: "Confira a conta, a campanha e a categoria especial." }, { status: 400 });
      const { accountId } = input.data;
      const [map, accountLink] = await Promise.all([
        table.select("document,revision").match(scope).maybeSingle(),
        admin.from("atendhub_meta_account_clients").select("account_id").match({
          organization_id: auth.organizationId, client_id: client.data, account_id: accountId,
        }).maybeSingle(),
      ]);
      if (map.error || accountLink.error) throw map.error ?? accountLink.error;
      if (!accountLink.data) return json({ error: "Conta indisponível para este cliente." }, { status: 403 });
      if (map.data?.revision !== input.data.revision)
        return json({ error: "O mapa foi alterado. Reabra o planejamento e confira a versão atual." }, { status: 409 });
      const document = documentInput.safeParse(map.data.document);
      if (!document.success) return json({ error: "Salve um mapa válido antes de criar na Meta." }, { status: 400 });
      const account = await admin.from("atendhub_meta_accounts").select("currency").match({
        organization_id: auth.organizationId, account_id: accountId,
      }).single();
      if (account.error || !account.data) throw account.error;
      const access = await getMetaAccess(admin, auth.organizationId);
      const result = await exportCampaignMap(admin, scope, access, account.data.currency, document.data, input.data);
      return json(result, { headers: { "Cache-Control": "no-store" } });
    }
    const prefix = `${auth.organizationId}/${client.data}/${planId.data}/`;
    const storage = admin.storage.from(creativeBucket);
    const validPath = (path: string) => path.startsWith(prefix) && creativePath.test(path.slice(prefix.length));
    if (request.method === "POST" && (kind === "generate-brief" || kind === "generate-caption")) {
      requireAdmin(auth);
      const isBrief = kind === "generate-brief";
      const input = z.object({
        adId: z.uuid(),
        text: z.string().trim().min(1).max(4000),
      }).safeParse(await request.json().catch(() => null));
      if (!input.success) return json({ error: "Preencha o direcionamento com até 4.000 caracteres." }, { status: 400 });

      const [map, settings] = await Promise.all([
        table.select("document,revision").match(scope).maybeSingle(),
        admin.from("atendhub_webhook_settings").select("config").eq("organization_id", auth.organizationId).maybeSingle(),
      ]);
      if (map.error || settings.error) return json({ error: "Não foi possível consultar o mapa ou os Webhooks." }, { status: 503 });
      const document = documentInput.safeParse(map.data?.document);
      const ad = document.success && document.data.nodes.find(node => node.id === input.data.adId && node.type === "ad");
      if (!document.success || !ad) return json({ error: "Salve o anúncio no rascunho antes de gerar o texto." }, { status: 409 });

      const parents = (nodeId: string, type: "set" | "campaign") => {
        const origins = new Set(document.data.links.filter(link => !link.orange && link.b === nodeId).map(link => link.a));
        return document.data.nodes.filter(node => node.type === type && origins.has(node.id));
      };
      const sets = parents(ad.id, "set");
      const campaigns = sets.length === 1 ? parents(sets[0].id, "campaign") : [];
      if (campaigns.length !== 1) {
        return json({ error: "Conecte o anúncio a um conjunto com uma única campanha antes de gerar o texto." }, { status: 409 });
      }
      const campaign = campaigns[0];
      const stages = [
        { code: "ATR", name: "Visibilidade" },
        { code: "INT", name: "Interesse" },
        { code: "DES", name: "Desejo" },
        { code: "ACA", name: "Agendamento" },
      ];
      const webhook = destinationUrl(settings.data?.config?.[isBrief ? "creativeBriefGeneration" : "creativeCaptionGeneration"]);
      if (!webhook) {
        const name = isBrief ? "Geração de direcionamento de criativos" : "Geração de legenda de anúncios";
        return json({ error: `Cadastre ${name} em Configurações → Webhooks.` }, { status: 503 });
      }
      const requestId = crypto.randomUUID();
      try {
        const response = await fetch(webhook, {
          method: "POST",
          headers: { "Content-Type": "application/json", "Idempotency-Key": requestId },
          body: JSON.stringify({
            requestId, schemaVersion: 1,
            eventType: isBrief ? "creative.brief_generation.requested" : "creative.caption_generation.requested",
            organizationId: auth.organizationId, clientId: client.data, planId: planId.data, adId: ad.id,
            revision: map.data?.revision, campaignId: campaign.id, adSetId: sets[0].id,
            stage: stages[campaign.lane],
            strategy: campaign.values["Estratégia"] || "",
            metaObjective: campaign.values["Objetivo Meta"] || "",
            format: ad.values.Formato || "",
            cta: ad.values["Botão de chamada para ação"] || ad.values.Botão || "",
            ...(isBrief ? { idea: input.data.text, count: 5 } : { brief: input.data.text }),
          }),
          redirect: "error",
          signal: AbortSignal.timeout(45_000),
        });
        if (!response.ok) return json({ error: `O n8n respondeu HTTP ${response.status} ao gerar o texto.` }, { status: 502 });
        const result = await response.json().catch(() => null);
        const schema = isBrief
          ? z.object({ suggestions: z.array(z.object({
              title: z.string().trim().min(1).max(120),
              text: z.string().trim().min(1).max(4000),
            })).length(5).refine(items => new Set(items.map(item => item.text.toLowerCase().replace(/\s+/g, " "))).size === 5) })
          : z.object({ caption: z.string().trim().min(1).max(4000) });
        const parsed = schema.safeParse(result);
        if (!parsed.success) return json({ error: "O n8n não devolveu o texto no formato esperado." }, { status: 502 });
        return json(parsed.data, { headers: { "Cache-Control": "private, no-store" } });
      } catch {
        return json({ error: "Não foi possível receber o texto do n8n. Confira a execução do workflow." }, { status: 502 });
      }
    }
    if (request.method === "POST" && kind === "generate-images") {
      requireAdmin(auth);
      const input = z.object({
        adId: z.uuid(),
        brief: z.string().trim().min(1).max(4000),
        headline: z.string().trim().max(200).default(""),
        caption: z.string().trim().max(4000).default(""),
        cta: z.string().trim().max(80).default(""),
        aspectRatio: z.enum(["4:5", "1:1", "9:16"]).default("4:5"),
        variations: z.array(z.string().max(220)).max(4).default([]),
      }).safeParse(await request.json().catch(() => null));
      if (!input.success || input.data.variations.some(path => !validPath(path) || !/\.(jpg|png|webp)$/.test(path))) {
        return json({ error: "Revise o direcionamento e as imagens selecionadas." }, { status: 400 });
      }
      const { data: settings, error: settingsError } = await admin
        .from("atendhub_webhook_settings").select("config")
        .eq("organization_id", auth.organizationId).maybeSingle();
      if (settingsError) return json({ error: "Não foi possível ler a configuração de Webhooks. Nenhum evento foi enviado ao n8n." }, { status: 503 });
      const webhook = destinationUrl(settings?.config?.creativeImageGeneration);
      if (!webhook) return json({ error: "Cadastre Geração de imagens de criativos em Configurações → Webhooks." }, { status: 503 });
      const { variations, ...brief } = input.data;
      const brandReferences = await listBrandReferences(admin, auth.organizationId, client.data, 300).catch(() => null);
      if (!brandReferences) return json({ error: "Não foi possível carregar as referências do Onboarding no Storage. Confira o bucket client-brand-references. Nenhum evento foi enviado ao n8n." }, { status: 503 });
      const variationReferences = await Promise.all(variations.map(async (path) => {
        const signed = await storage.createSignedUrl(path, 300);
        if (signed.error) throw signed.error;
        return { url: signed.data.signedUrl };
      })).catch(() => null);
      if (!variationReferences) return json({ error: "Não foi possível abrir as imagens selecionadas para variação. Nenhum evento foi enviado ao n8n." }, { status: 503 });
      const outputs = await Promise.all(Array.from({ length: imagesPerGeneration }, async (_, index) => {
        const path = `${prefix}generated/${crypto.randomUUID()}.png`;
        const upload = await storage.createSignedUploadUrl(path);
        if (upload.error) throw upload.error;
        return { index, path, uploadUrl: upload.data.signedUrl };
      })).catch(() => null);
      if (!outputs) return json({ error: "Não foi possível preparar os uploads no Storage. Confira o bucket campaign-map-creatives. Nenhum evento foi enviado ao n8n." }, { status: 503 });
      const requestId = crypto.randomUUID();
      try {
        const response = await fetch(webhook, {
          method: "POST",
          headers: { "Content-Type": "application/json", "Idempotency-Key": requestId },
          body: JSON.stringify({
            ...brief, count: imagesPerGeneration, requestId, eventType: "creative.image_generation.requested", schemaVersion: 1,
            organizationId: auth.organizationId, clientId: client.data, planId: planId.data,
            brandReferences, variationReferences,
            outputs: outputs.map(({ index, uploadUrl }) => ({ index, uploadUrl })),
          }),
          redirect: "error",
          signal: AbortSignal.timeout(105_000),
        });
        if (!response.ok) {
          return json({ error: `O n8n respondeu HTTP ${response.status}. Confira a URL de produção e o workflow publicado.` }, { status: 502 });
        }
        if ((await response.json().catch(() => null))?.ok !== true) {
          return json({ error: 'O n8n recebeu o pedido, mas a resposta final deve ser {"ok":true} após os quatro uploads.' }, { status: 502 });
        }
      } catch {
        return json({ error: "Não foi possível receber uma resposta do n8n. Confira a conectividade e as execuções do workflow." }, { status: 502 });
      }
      const images = await Promise.all(outputs.map(async ({ path }) => {
        const signed = await storage.createSignedUrl(path, 3600);
        if (signed.error) throw signed.error;
        return { path, url: signed.data.signedUrl };
      })).catch(() => null);
      if (!images) return json({ error: "O n8n confirmou a execução, mas os quatro arquivos ainda não estão disponíveis no Storage. Confira os uploads do workflow." }, { status: 502 });
      return json({ images }, { headers: { "Cache-Control": "private, no-store" } });
    }
    if (request.method === "POST" && kind === "promote") {
      requireAdmin(auth);
      const input = z.object({ paths: z.array(z.string().max(220)).min(1).max(imagesPerGeneration) }).safeParse(await request.json().catch(() => null));
      const temporary = `${prefix}generated/`;
      if (!input.success || input.data.paths.some(path => !path.startsWith(temporary) || !validPath(path) || !/\.(jpg|png|webp)$/.test(path))) {
        return json({ error: "Selecione artes geradas neste planejamento." }, { status: 400 });
      }
      const images = await Promise.all(input.data.paths.map(async (from) => {
        const path = `${prefix}${from.slice(temporary.length)}`;
        const moved = await storage.move(from, path);
        if (moved.error) throw moved.error;
        const signed = await storage.createSignedUrl(path, 3600);
        if (signed.error) throw signed.error;
        return { from, path, url: signed.data.signedUrl };
      })).catch(() => null);
      if (!images) return json({ error: "Não foi possível guardar as artes escolhidas. Tente novamente." }, { status: 503 });
      return json({ images }, { headers: { "Cache-Control": "private, no-store" } });
    }
    if (request.method === "POST" && kind === "discard") {
      requireAdmin(auth);
      const input = z.object({ paths: z.array(z.string().max(220)).min(1).max(imagesPerGeneration) }).safeParse(await request.json().catch(() => null));
      if (!input.success) return json({ error: "Selecione artes temporárias deste planejamento." }, { status: 400 });
      const temporary = `${prefix}generated/`;
      const candidates = input.data.paths.filter(path => path.startsWith(temporary) && validPath(path));
      if (!candidates.length) return json({ deleted: 0 });
      const saved = await table.select("document,published_document").match(scope).maybeSingle();
      if (saved.error) throw saved.error;
      const referenced = new Set([...attachedPaths(saved.data?.document), ...attachedPaths(saved.data?.published_document)]);
      const removable = candidates.filter(path => !referenced.has(path));
      if (removable.length) {
        const removed = await storage.remove(removable);
        if (removed.error) throw removed.error;
      }
      return json({ deleted: removable.length });
    }
    if (request.method === "POST" && (kind === "brief" || kind === "caption")) {
      requireAdmin(auth);
      const input = z.object({
        adId: z.uuid(),
        idea: z.string().trim().max(1000).default(""),
        brief: z.string().trim().max(4000).default(""),
      }).safeParse(await request.json().catch(() => null));
      if (!input.success) return json({ error: "Revise o texto antes de gerar a sugestão." }, { status: 400 });
      const source = kind === "brief" ? input.data.idea : input.data.brief;
      if (!source) return json({ error: "Escreva uma ideia ou um direcionamento antes de gerar a sugestão." }, { status: 400 });
      const saved = await table.select("document").match(scope).maybeSingle();
      if (saved.error) throw saved.error;
      const mapDocument = documentInput.safeParse(saved.data?.document);
      if (!mapDocument.success) return json({ error: "Salve o rascunho antes de gerar a sugestão." }, { status: 409 });
      const found = adContext(mapDocument.data, input.data.adId);
      if (!found) {
        return json({ error: "Não foi possível identificar uma única campanha e um único conjunto para este anúncio. Revise os vínculos no mapa e salve o rascunho." }, { status: 422 });
      }
      const { data: settings, error: settingsError } = await admin
        .from("atendhub_webhook_settings").select("config")
        .eq("organization_id", auth.organizationId).maybeSingle();
      if (settingsError) return json({ error: "Não foi possível ler a configuração de Webhooks. Nenhum evento foi enviado ao n8n." }, { status: 503 });
      const destination = kind === "brief" ? "creativeBriefGeneration" : "creativeCaptionGeneration";
      const webhook = destinationUrl(settings?.config?.[destination]);
      if (!webhook) {
        const label = kind === "brief" ? "Geração de direcionamento de criativos" : "Geração de legenda de anúncios";
        return json({ error: `Cadastre ${label} em Configurações → Webhooks.` }, { status: 503 });
      }
      const { ad, set, campaign } = found;
      const requestId = crypto.randomUUID();
      const shared = {
        requestId, schemaVersion: 1, organizationId: auth.organizationId, clientId: client.data, planId: planId.data,
        adId: ad.id, campaignId: campaign.id, adSetId: set.id, stage: adStages[campaign.lane],
        strategy: valueText(campaign.values.Estratégia), metaObjective: valueText(campaign.values["Objetivo Meta"]),
        format: valueText(ad.values.Formato), cta: valueText(ad.values["Botão de chamada para ação"]),
      };
      const payload = kind === "brief"
        ? { ...shared, eventType: "creative.brief_generation.requested", idea: input.data.idea, count: 5 }
        : { ...shared, eventType: "creative.caption_generation.requested", brief: input.data.brief };
      let response: Response;
      try {
        response = await fetch(webhook, {
          method: "POST",
          headers: { "Content-Type": "application/json", "Idempotency-Key": requestId },
          body: JSON.stringify(payload),
          redirect: "error",
          signal: AbortSignal.timeout(60_000),
        });
      } catch {
        return json({ error: "Não foi possível receber uma resposta do n8n. Confira a conectividade e as execuções do workflow." }, { status: 502 });
      }
      if (!response.ok) {
        return json({ error: `O n8n respondeu HTTP ${response.status}. Confira a URL de produção e o workflow publicado.` }, { status: 502 });
      }
      const body = await response.json().catch(() => null);
      const result = kind === "brief" ? briefSuggestions.safeParse(body) : captionSuggestion.safeParse(body);
      if (!result.success) {
        const expected = kind === "brief"
          ? 'O n8n deve responder {"suggestions":[...]} com cinco direcionamentos distintos, cada um com título e texto.'
          : 'O n8n deve responder {"caption":"..."} com a legenda.';
        return json({ error: expected }, { status: 502 });
      }
      return json(result.data, { headers: { "Cache-Control": "private, no-store" } });
    }
    if (request.method === "POST" && kind === "animate") {
      requireAdmin(auth);
      const input = z.object({
        path: z.string().max(220),
        headline: z.string().trim().max(140).default(""),
      }).safeParse(await request.json().catch(() => null));
      if (!input.success || !validPath(input.data.path) || !/\.(jpg|png|webp)$/.test(input.data.path)) {
        return json({ error: "Selecione uma imagem deste planejamento." }, { status: 400 });
      }
      const { data: settings, error: settingsError } = await admin
        .from("atendhub_webhook_settings").select("config")
        .eq("organization_id", auth.organizationId).maybeSingle();
      if (settingsError) throw settingsError;
      const webhook = destinationUrl(settings?.config?.creativeAnimation);
      if (!webhook) return json({ error: "Cadastre Animação de criativos em Configurações → Webhooks." }, { status: 503 });
      const source = await storage.createSignedUrl(input.data.path, 300);
      if (source.error) return json({ error: "Não foi possível abrir a imagem original." }, { status: 404 });
      const brandReferences = await listBrandReferences(admin, auth.organizationId, client.data, 300);
      const outputs = await Promise.all(["text-reveal", "subtle-zoom"].map(async (effect) => {
        const path = `${prefix}${crypto.randomUUID()}.mp4`;
        const upload = await storage.createSignedUploadUrl(path);
        if (upload.error) throw upload.error;
        return { effect, path, uploadUrl: upload.data.signedUrl };
      }));
      const requestId = crypto.randomUUID();
      try {
        const response = await fetch(webhook, {
          method: "POST",
          headers: { "Content-Type": "application/json", "Idempotency-Key": requestId },
          body: JSON.stringify({
            requestId, eventType: "creative.animation.requested", schemaVersion: 1, durationSeconds: 3,
            organizationId: auth.organizationId, clientId: client.data, planId: planId.data,
            sourceUrl: source.data.signedUrl, headline: input.data.headline, brandReferences,
            outputs: outputs.map(({ effect, uploadUrl }) => ({ effect, uploadUrl })),
          }),
          redirect: "error",
          signal: AbortSignal.timeout(45_000),
        });
        if (!response.ok || (await response.json())?.ok !== true) throw new Error("render failed");
      } catch {
        return json({ error: "O n8n não confirmou a renderização das duas opções." }, { status: 502 });
      }
      const variants = await Promise.all(outputs.map(async ({ effect, path }) => {
        const signed = await storage.createSignedUrl(path, 3600);
        if (signed.error) throw signed.error;
        return { effect, path, url: signed.data.signedUrl };
      }));
      return json({ variants }, { headers: { "Cache-Control": "private, no-store" } });
    }
    if (request.method === "POST" && kind === "creative") {
      requireAdmin(auth);
      const input = creativeUpload.safeParse(await request.json().catch(() => null));
      if (!input.success) return json({ error: "Use JPG, PNG, WebP, MP4 ou WebM de até 50 MB." }, { status: 400 });
      const path = `${prefix}${crypto.randomUUID()}.${creativeExtensions[input.data.mime]}`;
      const { data, error } = await storage.createSignedUploadUrl(path);
      if (error) throw error;
      return json({ path, uploadUrl: data.signedUrl }, { headers: { "Cache-Control": "private, no-store" } });
    }
    if (request.method === "GET" && kind === "download") {
      const path = query.get("path") ?? "";
      if (!validPath(path) || !/\.(jpg|png|webp)$/.test(path)) return json({ error: "Arte indisponível neste planejamento." }, { status: 404 });
      const { data, error } = await storage.createSignedUrl(path, 300, { download: path.split("/").pop() });
      if (error) throw error;
      return json({ url: data.signedUrl }, { headers: { "Cache-Control": "private, no-store" } });
    }
    if (request.method === "GET" && kind === "creative") {
      const path = query.get("path") ?? "";
      if (!validPath(path)) return json({ error: "Anexo indisponível neste planejamento." }, { status: 404 });
      const { data, error } = await storage.createSignedUrl(path, 3600);
      if (error) throw error;
      return json({ url: data.signedUrl }, { headers: { "Cache-Control": "private, no-store" } });
    }
    if (request.method === "GET") {
      const { data, error } = await table.select("document,revision").match(scope).maybeSingle();
      if (error) throw error;
      const paths = new Set([...attachedPaths(data?.document)].filter(validPath));
      const media: Record<string, string> = {};
      if (paths.size) {
        const signed = await storage.createSignedUrls([...paths], 3600);
        for (const item of signed.data ?? []) if (item.path && item.signedUrl) media[item.path] = item.signedUrl;
      }
      return json({ ...(data ?? { document: null, revision: 0 }), media }, { headers: { "Cache-Control": "private, no-store" } });
    }
    if (request.method !== "PUT") return json({ error: "Operação inválida." }, { status: 405 });
    requireAdmin(auth);
    const input = z.object({
      revision: z.number().int().nonnegative(),
      publish: z.boolean(),
      document: documentInput,
    }).safeParse(await request.json().catch(() => null));
    if (!input.success) return json({ error: "Mapa inválido." }, { status: 400 });
    const { revision, document, publish } = input.data;
    for (const node of document.nodes) for (const key of creativeKeys) {
      const path = node.values[key];
      if (path !== undefined && (node.type !== "ad" || typeof path !== "string" || !validPath(path) || path.startsWith(`${prefix}generated/`) ||
          (key === "creativeVideo") !== /\.(mp4|webm)$/.test(path))) {
        return json({ error: "O anexo não pertence a este planejamento ou tem formato inválido." }, { status: 400 });
      }
    }
    const values = {
      document, revision: revision + 1, updated_at: new Date().toISOString(),
      ...(publish ? { published_document: document, published_by: auth.userId } : {}),
    };
    const result = revision
      ? await table.update(values).match({ ...scope, revision }).select("revision").maybeSingle()
      : await table.insert({ ...scope, ...values }).select("revision").single();
    if (result.error?.code === "23505" || (!result.error && !result.data)) {
      return json({ error: "O mapa foi salvo em outra sessão. Reabra o planejamento para atualizar." }, { status: 409 });
    }
    if (result.error) throw result.error;
    return json(result.data);
  } catch (error) {
    if (error instanceof MediaError || error instanceof MetaError) return json({ error: error.message }, { status: error.status });
    return json({ error: "Não foi possível acessar o mapa de campanhas." }, { status: 500 });
  }
}

export { route as GET, route as PUT, route as POST };
