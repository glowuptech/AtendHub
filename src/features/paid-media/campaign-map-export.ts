import "server-only";
import { z } from "zod";
import { MetaError, planningGeo, type MetaAccess } from "./meta";
import { createPausedMetaObject, MetaCreateError } from "./meta-create";
import { identifiers } from "./model";
import type { paidMediaAdmin } from "./server";

const objectives: Readonly<Record<string, string>> = {
  Reconhecimento: "OUTCOME_AWARENESS",
  Tráfego: "OUTCOME_TRAFFIC",
  Engajamento: "OUTCOME_ENGAGEMENT",
  Leads: "OUTCOME_LEADS",
  Cadastros: "OUTCOME_LEADS",
  "Promoção do app": "OUTCOME_APP_PROMOTION",
  Vendas: "OUTCOME_SALES",
};

export const campaignExportInput = z
  .object({
    revision: z.number().int().positive(),
    campaignNodeId: z.uuid(),
    accountId: identifiers.account,
    name: z.string().trim().min(1).max(250),
    category: z.enum([
      "NONE",
      "HOUSING",
      "EMPLOYMENT",
      "CREDIT",
      "FINANCIAL_PRODUCTS_SERVICES",
      "ISSUES_ELECTIONS_POLITICS",
    ]),
    categoryCountry: z
      .string()
      .regex(/^[A-Z]{2}$/)
      .optional(),
  })
  .refine((input) => input.category === "NONE" || !!input.categoryCountry);

type Input = z.infer<typeof campaignExportInput>;
type Node = {
  id: string;
  type: string;
  lane: number;
  adOrder?: number;
  values: Record<string, string | boolean>;
};
type MapDocument = {
  nodes: Node[];
  links: { a: string; b: string; orange?: boolean }[];
};
type Scope = { organization_id: string; client_id: string; plan_id: string };
type Admin = ReturnType<typeof paidMediaAdmin>;
type Publisher = (
  node: Node,
  edge: "campaigns" | "adsets" | "ads",
  fields: Record<string, string>,
) => Promise<string>;
const text = (node: Node, key: string) => {
  const value = node.values[key];
  return typeof value === "string" ? value.trim() : "";
};

function cents(value: string) {
  return /^\d{1,9}(?:[.,]\d{1,2})?$/.test(value)
    ? Math.round(Number(value.replace(",", ".")) * 100)
    : 0;
}

function budget(amount: number, lifetime: boolean): Record<string, string> {
  return { [lifetime ? "lifetime_budget" : "daily_budget"]: String(amount) };
}

function schedule(node: Node, dateField: string, timeField: string) {
  const date = text(node, dateField);
  const time = text(node, timeField) || "00:00";
  if (
    !z.iso.date().safeParse(date).success ||
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)
  )
    return;
  return `${date}T${time}:00-03:00`;
}

const trafficGoals: Readonly<Record<string, string>> = {
  "Maximizar o número de cliques no link": "LINK_CLICKS",
  "Maximizar o número de visualizações da página de destino":
    "LANDING_PAGE_VIEWS",
};
const awarenessGoals: Readonly<Record<string, string>> = {
  "Maximizar o alcance dos anúncios": "REACH",
  "Maximizar o número de impressões": "IMPRESSIONS",
};

async function adSetFields(
  access: MetaAccess,
  document: MapDocument,
  node: Node,
  options: {
    objective: string;
    category: Input["category"];
    currency: string;
    campaignBudget: number;
    campaignLifetime: boolean;
    campaignId: string;
    signal: AbortSignal;
  },
): Promise<Record<string, string>> {
  const {
    objective,
    category,
    currency,
    campaignBudget,
    campaignLifetime,
    campaignId,
    signal,
  } = options;
  const destination = text(node, "Local da conversão");
  const goal = text(node, "Meta de desempenho");
  const optimization =
    objective === "OUTCOME_TRAFFIC" && destination === "Site"
      ? trafficGoals[goal]
      : objective === "OUTCOME_AWARENESS"
        ? awarenessGoals[goal]
        : undefined;
  if (typeof optimization !== "string" || category !== "NONE")
    throw new Error(
      "Configure este objetivo, local de conversão ou categoria especial na Meta.",
    );
  const extraTargeting = [
    "Usar um público salvo",
    "Exclusões",
    "Idiomas",
    "Público de remarketing",
    "Direcionamento detalhado",
    "Nome do conjunto de regras",
    "Posicionamento prioritário",
    "Ajuste de lance (%)",
  ];
  if (
    text(node, "Posicionamentos") === "Manuais" ||
    extraTargeting.some((field) => text(node, field)) ||
    document.links.some(
      (link) =>
        link.b === node.id &&
        document.nodes.some(
          (source) => source.id === link.a && source.type.endsWith("Audience"),
        ),
    )
  )
    throw new Error(
      "Complete na Meta os públicos, exclusões ou posicionamentos personalizados.",
    );
  const location = text(node, "Localização");
  if (location.length < 2 || location.length > 100)
    throw new Error("Informe Brasil ou uma cidade identificável no mapa.");
  const ageMin = Number(text(node, "Idade mínima") || 18);
  const ageMax = Number(text(node, "Idade máxima") || 65);
  if (
    ![ageMin, ageMax].every(
      (value) => Number.isInteger(value) && value >= 18 && value <= 65,
    ) ||
    ageMin > ageMax
  )
    throw new Error("Revise a faixa etária do conjunto.");
  const gender = text(node, "Gênero");
  const amount = cents(
    text(node, "Valor do orçamento (R$)") ||
      text(node, "Orçamento diário (R$)"),
  );
  const lifetime = text(node, "Estratégia de orçamento") === "Orçamento total";
  if (!campaignBudget && (!amount || currency !== "BRL"))
    throw new Error(
      "Defina o orçamento do conjunto na moeda da conta de anúncios.",
    );
  const start = schedule(node, "Início", "Hora de início");
  const end = node.values["Definir data de término"]
    ? schedule(node, "Fim", "Hora de término")
    : undefined;
  if (
    (text(node, "Início") && (!start || Date.parse(start) <= Date.now())) ||
    (node.values["Definir data de término"] &&
      (!end ||
        Date.parse(end) <=
          Math.max(Date.now(), start ? Date.parse(start) : 0))) ||
    ((campaignLifetime || (!campaignBudget && lifetime)) && !end)
  )
    throw new Error(
      "Revise as datas. Um orçamento total exige data de término futura.",
    );
  const geo = await planningGeo(access, location, signal);
  return {
    name: text(node, "Nome").slice(0, 250) || "Conjunto do planejamento",
    campaign_id: campaignId,
    optimization_goal: optimization,
    billing_event: "IMPRESSIONS",
    ...(destination === "Site" ? { destination_type: "WEBSITE" } : {}),
    ...(start ? { start_time: start } : {}),
    ...(end ? { end_time: end } : {}),
    ...(!campaignBudget
      ? { ...budget(amount, lifetime), bid_strategy: "LOWEST_COST_WITHOUT_CAP" }
      : {}),
    targeting: JSON.stringify({
      geo_locations: geo,
      age_min: ageMin,
      age_max: ageMax,
      ...(gender === "Homens" || gender === "Mulheres"
        ? { genders: [gender === "Homens" ? 1 : 2] }
        : {}),
    }),
  };
}

function savedPublisher(
  admin: Admin,
  scope: Scope,
  access: MetaAccess,
  account: string,
  signal: AbortSignal,
): Publisher {
  const exports = admin.from("atendhub_campaign_map_meta_exports");
  return async (node, edge, fields) => {
    if (signal.aborted)
      throw new MetaError(
        "Tempo de exportação atingido. Repita a operação para continuar.",
        503,
      );
    const row = { ...scope, node_id: node.id };
    const payloadKey = JSON.stringify([edge, fields]);
    const reserved = await exports.insert({
      ...row,
      account_id: account,
      payload_key: payloadKey,
    });
    if (reserved.error?.code === "23505") {
      const previous = await exports
        .select("meta_id,account_id,payload_key")
        .match(row)
        .maybeSingle();
      if (previous.error || !previous.data)
        throw new MetaError(
          "Não foi possível consultar a exportação anterior.",
        );
      if (!previous.data.meta_id)
        throw new MetaError(
          "Há uma criação em andamento ou sem confirmação. Confira o Gerenciador de Anúncios.",
          409,
        );
      if (
        previous.data.account_id !== account ||
        previous.data.payload_key !== payloadKey
      )
        throw new MetaError(
          "Este item já foi criado com outra configuração. Ajuste o item existente no Gerenciador de Anúncios.",
          409,
        );
      return previous.data.meta_id as string;
    }
    if (reserved.error)
      throw new MetaError(
        "Não foi possível registrar a exportação. Confira se a migração do banco foi aplicada.",
        503,
      );

    let id: string;
    try {
      id = await createPausedMetaObject(access, account, edge, fields, signal);
    } catch (error) {
      if (error instanceof MetaCreateError && error.rejected) {
        const deleted = await exports.delete().match(row).is("meta_id", null);
        if (deleted.error)
          throw new MetaError(
            "Não foi possível registrar a rejeição da Meta. Confira o Gerenciador de Anúncios.",
          );
      }
      throw error;
    }
    const recorded = await exports
      .update({ meta_id: id })
      .match(row)
      .is("meta_id", null)
      .select("meta_id")
      .maybeSingle();
    if (recorded.error || !recorded.data)
      throw new MetaError(
        `A Meta criou o item ${id}, mas faltou registrar o ID no AtendHub. Confira o Gerenciador de Anúncios.`,
      );
    return id;
  };
}

export async function exportCampaignMap(
  admin: Admin,
  scope: Scope,
  access: MetaAccess,
  currency: string,
  document: MapDocument,
  input: Input,
) {
  const node = document.nodes.find(
    (item) => item.id === input.campaignNodeId && item.type === "campaign",
  );
  if (!node)
    throw new MetaError("Selecione uma campanha existente no mapa salvo.", 404);
  const objective = objectives[text(node, "Objetivo Meta")];
  if (typeof objective !== "string")
    throw new MetaError("Escolha o objetivo da campanha no mapa.", 422);

  const signal = AbortSignal.timeout(85_000);
  const publish = savedPublisher(admin, scope, access, input.accountId, signal);
  const lifetime = text(node, "Período do orçamento") === "Total";
  const usesCampaignBudget = text(node, "Tipo de orçamento") === "Campanha";
  const amount =
    usesCampaignBudget && currency === "BRL"
      ? cents(text(node, "Valor do orçamento"))
      : 0;
  const pending: { name: string; reason: string }[] = [];
  if (usesCampaignBudget && !amount)
    pending.push({
      name: input.name,
      reason: "Complete o orçamento da campanha na moeda da conta.",
    });

  const campaignId = await publish(node, "campaigns", {
    name: input.name,
    objective,
    buying_type: "AUCTION",
    special_ad_categories: JSON.stringify(
      input.category === "NONE" ? [] : [input.category],
    ),
    ...(input.categoryCountry && input.category !== "NONE"
      ? { special_ad_category_country: JSON.stringify([input.categoryCountry]) }
      : {}),
    ...(amount
      ? { ...budget(amount, lifetime), bid_strategy: "LOWEST_COST_WITHOUT_CAP" }
      : { is_adset_budget_sharing_enabled: "false" }),
  });

  const created = [{ name: input.name, id: campaignId, type: "Campanha" }];
  const byId = new Map(document.nodes.map((item) => [item.id, item]));
  const edges = document.links.filter((link) => !link.orange);
  const children = (parent: Node, type: string) =>
    [
      ...new Set(edges.filter(({ a }) => a === parent.id).map(({ b }) => b)),
    ].flatMap((id) => {
      const child = byId.get(id);
      return child?.type === type ? [child] : [];
    });
  const uniqueParent = (child: Node, type: string) =>
    new Set(
      edges
        .filter(({ a, b }) => b === child.id && byId.get(a)?.type === type)
        .map(({ a }) => a),
    ).size === 1;
  const settle = async (
    name: string,
    type: string,
    run: () => Promise<string>,
  ) => {
    try {
      const id = await run();
      created.push({ name, id, type });
      return id;
    } catch (error) {
      pending.push({
        name,
        reason:
          error instanceof Error
            ? error.message
            : "Complete este item na Meta.",
      });
      return null;
    }
  };

  for (const set of children(node, "set")) {
    const name = text(set, "Nome") || "Conjunto do planejamento";
    const setId = await settle(name, "Conjunto", async () => {
      if (!uniqueParent(set, "campaign"))
        throw new Error("Vincule o conjunto a uma única campanha.");
      if (usesCampaignBudget && !amount)
        throw new Error("Complete o orçamento da campanha na Meta.");
      const fields = await adSetFields(access, document, set, {
        objective,
        category: input.category,
        currency,
        campaignBudget: amount,
        campaignLifetime: Boolean(amount && lifetime),
        campaignId,
        signal,
      });
      return publish(set, "adsets", fields);
    });
    for (const ad of children(set, "ad")) {
      const adName =
        text(ad, "Nome do criativo") || `Anúncio ${ad.adOrder ?? ""}`.trim();
      await settle(adName, "Anúncio", async () => {
        if (!uniqueParent(ad, "set"))
          throw new Error("Vincule o anúncio a um único conjunto.");
        if (!setId)
          throw new Error("Complete o conjunto deste anúncio na Meta.");
        const creative = identifiers.entity.safeParse(
          text(ad, "ID do criativo na Meta"),
        );
        if (!creative.success)
          throw new Error(
            "Adicione um criativo no Gerenciador de Anúncios ou indique no mapa o ID de um criativo já existente na Meta.",
          );
        return publish(ad, "ads", {
          name: adName.slice(0, 250),
          adset_id: setId,
          creative: JSON.stringify({ creative_id: creative.data }),
        });
      });
    }
  }
  const query = new URLSearchParams({
    act: input.accountId.slice(4),
    selected_campaign_ids: campaignId,
  });
  return {
    campaignId,
    created,
    pending,
    url: `https://adsmanager.facebook.com/adsmanager/manage/campaigns?${query}`,
  };
}
