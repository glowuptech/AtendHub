import { NextResponse } from "next/server";
import { z } from "zod";
import { tenantSlug } from "@/features/client-domains/model";
import { clientScope, MediaError, paidMediaAdmin, requireAdmin } from "@/features/paid-media/server";
import { sessionOrganizationContext } from "@/lib/supabase/organization-session";

import { getMetaAccess } from "@/features/paid-media/meta-credentials";
import { estimatePlanningAudience, MetaError, readPlanningAudiences } from "@/features/paid-media/meta";
import { identifiers } from "@/features/paid-media/model";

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
    if (request.method === "GET") {
      const { data, error } = await table.select("document,revision").match(scope).maybeSingle();
      if (error) throw error;
      return json(data ?? { document: null, revision: 0 });
    }
    requireAdmin(auth);
    const input = z.object({
      revision: z.number().int().nonnegative(),
      publish: z.boolean(),
      document: documentInput,
    }).safeParse(await request.json().catch(() => null));
    if (!input.success) return json({ error: "Mapa inválido." }, { status: 400 });
    const { revision, document, publish } = input.data;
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

export { route as GET, route as PUT };
