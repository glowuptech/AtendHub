import { useState } from "react";
import useSWR from "swr";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/layout/shared";
import { GenderChart, SegmentBars } from "./analytics-charts";
import { displayNumber, money, percent } from "./format";
import { cost, percentage } from "./metrics";
import type {
  MediaAnalytics,
  MediaReport,
  MetaAccountAnalytics,
  MetaDelivery,
  MetaSegment,
} from "./model";
import { endpoint, requestMedia } from "./transport";

const segmentMetrics = {
  impressions: "Impressões",
  linkClicks: "Cliques no link",
  formLeads: "Formulários Meta",
  spend: "Investimento",
} as const;
type SegmentMetric = keyof typeof segmentMetrics;
type ReportAccount = MediaReport["accounts"][number];
type DetailAccount = { account: ReportAccount; detail?: MetaAccountAnalytics };

const platformNames: Record<string, string> = {
  facebook: "Facebook",
  instagram: "Instagram",
  messenger: "Messenger",
  audience_network: "Audience Network",
  threads: "Threads",
  whatsapp: "WhatsApp",
};
const positionNames: Record<string, string> = {
  feed: "Feed",
  reels: "Reels",
  instagram_reels: "Reels",
  facebook_reels: "Reels",
  stories: "Stories",
  instagram_stories: "Stories",
  facebook_stories: "Stories",
  messenger_stories: "Stories",
  whatsapp_status: "Status",
  marketplace: "Marketplace",
  facebook_notification: "Notificações",
  instream_video: "Vídeo in-stream",
  search: "Busca",
  instagram_explore: "Explorar",
  right_hand_column: "Coluna direita",
};
function placementLabel(key: string) {
  if (key === "unknown") return "Sem informação";
  const [platform, position] = key.split(":");
  const platformLabel =
    platformNames[platform] ?? platform.replaceAll("_", " ");
  return position
    ? `${platformLabel} · ${positionNames[position] ?? position.replaceAll("_", " ")}`
    : platformLabel;
}
const ageLabel = (key: string) => (key === "unknown" ? "Sem informação" : key);
const genderLabel = (key: string) =>
  ({ female: "Feminino", male: "Masculino", unknown: "Sem informação" })[key] ??
  key;

function segmentData(
  accounts: DetailAccount[],
  key: "placements" | "ages" | "genders" | "regions",
  metric: SegmentMetric,
  labelFor: (key: string) => string,
) {
  const sums = new Map<string, number>();
  let covered = 0;
  for (const { detail } of accounts) {
    const segments: MetaSegment[] | null | undefined = detail?.[key];
    if (
      !segments ||
      (segments.length && segments.every((row) => row[metric] === null))
    )
      continue;
    covered++;
    for (const row of segments) {
      const value = row[metric];
      if (value === null) continue;
      const label = labelFor(row.key);
      sums.set(label, (sums.get(label) ?? 0) + value);
    }
  }
  return {
    covered,
    data: [...sums].map(([label, value]) => ({ label, value })),
  };
}

function deliveryTotal(accounts: DetailAccount[], field: keyof MetaDelivery) {
  let sum = 0;
  for (const { detail } of accounts) {
    const value = detail?.delivery?.[field];
    if (value == null) return null;
    sum += value;
  }
  return sum;
}

function Delivery({
  accounts,
  currency,
}: {
  accounts: DetailAccount[];
  currency: string;
}) {
  const reach = accounts.length === 1 ? deliveryTotal(accounts, "reach") : null;
  const spend = deliveryTotal(accounts, "spend");
  const impressions = deliveryTotal(accounts, "impressions");
  const clicks = deliveryTotal(accounts, "linkClicks");
  const engagement = deliveryTotal(accounts, "engagement");
  const stats = [
    ["Alcance", displayNumber(reach)],
    ["Cliques no link", displayNumber(clicks)],
    ["CTR do link", percent(percentage(clicks, impressions))],
    [
      "CPC do link",
      money(spend === null ? null : cost(spend, clicks), currency),
    ],
    [
      "Frequência",
      displayNumber(
        impressions === null ? null : rounded(cost(impressions, reach)),
      ),
    ],
    ["Engajamentos", displayNumber(engagement)],
    ["Taxa de engajamento", percent(percentage(engagement, impressions))],
  ];
  return (
    <Card title="Entrega e engajamento">
      <dl className="paid-values">
        {stats.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {accounts.length > 1 && (
        <>
          <p className="muted">
            Alcance e frequência por conta. A mesma pessoa pode aparecer em
            várias contas.
          </p>
          <ul className="paid-account-reach">
            {accounts.map(({ account, detail }) => {
              const row = detail?.delivery;
              const frequency =
                row?.impressions != null
                  ? rounded(cost(row.impressions, row.reach))
                  : null;
              return (
                <li key={account.account_id}>
                  <strong>{account.name}</strong>
                  <span>
                    Alcance {displayNumber(row?.reach ?? null)} · Frequência{" "}
                    {displayNumber(frequency)}
                  </span>
                </li>
              );
            })}
          </ul>
        </>
      )}
      <p className="muted">
        Dados da Meta para o período. A taxa de engajamento usa engajamentos
        sobre impressões.
      </p>
    </Card>
  );
}
const rounded = (value: number | null) =>
  value === null ? null : Math.round(value * 100) / 100;

function Audience({
  accounts,
  currency,
}: {
  accounts: DetailAccount[];
  currency: string;
}) {
  const breakdowns=[["placements","Posicionamentos",placementLabel],["ages","Faixa etária",ageLabel],["genders","Gênero",genderLabel],["regions","Localização · região",(r:string)=>r]] as const;
  const audiences=accounts.flatMap(a=>a.detail?.remarketing??[]);
  return <><div className="grid">{breakdowns.map(([key,title,label])=>{const {data,covered}=segmentData(accounts,key,"impressions",label);const total=data.reduce((n,v)=>n+v.value,0);return <section className="box" key={key}><h2>{title}</h2>{covered?data.map(v=><div key={v.label}><div className="pair"><span>{v.label}</span><b>{displayNumber(v.value)}</b></div><div className="bar"><i style={{width:(total?100*v.value/total:0)+"%"}}/></div></div>):<small>Métrica indisponível neste recorte.</small>}</section>})}</div><section className="box"><h2>Públicos de remarketing</h2>{audiences.length?[...new Set(audiences)].map(n=><p key={n}>{n}</p>):<small>{accounts.some(a=>a.detail?.remarketing)?"Nenhum público personalizado informado nas campanhas consultadas.":"Segmentação indisponível nesta conta."}</small>}</section></>
}

function Billing({
  accounts,
  clients,
}: {
  accounts: DetailAccount[];
  clients: MediaReport["clients"];
}) {
  const names = new Map(clients.map((client) => [client.id, client.name]));
  return (
    <Card title="Saldo e limites das contas">
      <div className="paid-table">
        <table className="table">
          <thead>
            <tr>
              {[
                "Conta de anúncios",
                "Cliente",
                "Limite de gastos",
                "Limite restante",
              ].map((label) => (
                <th key={label} scope="col">
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {accounts.map(({ account, detail }) => {
              const billing = detail?.billing;
              return (
                <tr key={account.account_id}>
                  <td>
                    {account.name}
                    {account.shared && (
                      <div className="muted">
                        Compartilhada · total da conta
                      </div>
                    )}
                  </td>
                  <td>
                    {account.clientIds
                      .map((id) => names.get(id))
                      .filter(Boolean)
                      .join(", ") || "—"}
                  </td>
                  <td>
                    {billing && billing.spendLimit === null
                      ? "Sem limite informado"
                      : money(billing?.spendLimit ?? null, account.currency)}
                  </td>
                  <td>
                    {money(billing?.remainingLimit ?? null, account.currency)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="muted">
        O limite restante é o quanto ainda pode ser gasto dentro do teto da
        conta. O saldo pré-pago está indisponível nesta integração.
      </p>
    </Card>
  );
}

export function AnalyticsModules({
  section,
  report,
  range,
  clientId,
  portal,
}: {
  section: "Público" | "Carteira";
  report: MediaReport;
  range: { from: string; to: string };
  clientId: string;
  portal: boolean;
}) {
  const linked = report.accounts.filter(
    (account) => account.clientIds.length > 0,
  );
  const search = new URLSearchParams({ kind: "analytics", ...range });
  if (clientId) search.set("clientId", clientId);
  const { data, error, isLoading, mutate } = useSWR<MediaAnalytics>(
    linked.length ? `${endpoint}?${search}` : null,
    requestMedia,
    {
      revalidateOnFocus: false,
      shouldRetryOnError: false,
      dedupingInterval: 60_000,
    },
  );
  const byCurrency = new Map<string, DetailAccount[]>();
  const details = new Map(
    data?.accounts?.map((detail) => [detail.accountId, detail]),
  );
  const accounts = linked.map((account) => ({
    account,
    detail: details.get(account.account_id),
  }));
  for (const row of accounts) {
    const currency = row.account.currency;
    const list = byCurrency.get(currency) ?? [];
    list.push(row);
    byCurrency.set(currency, list);
  }
  if (!linked.length) return null;
  if (isLoading)
    return (
      <Card title="Indicadores da Meta">
        <p role="status">Consultando a Meta…</p>
      </Card>
    );
  if (error)
    return (
      <Card title="Indicadores da Meta">
        <p role="status">{error.message}</p>
        <Button variant="outline" onClick={() => mutate()}>
          Consultar novamente
        </Button>
      </Card>
    );
  return (
    <>
      {section === "Público" &&
        [...byCurrency].map(([currency, rows]) => (
          <div
            className="paid-live-modules"
            key={currency}
            aria-label={`Indicadores da Meta em ${currency}`}
          >
            {byCurrency.size > 1 && <h2>Indicadores da Meta em {currency}</h2>}

            <Audience accounts={rows} currency={currency} />
          </div>
        ))}
      {section === "Carteira" && report.canManage && !portal && (
        <Billing accounts={accounts} clients={report.clients} />
      )}
    </>
  );
}
