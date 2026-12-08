"use client";

import {
  useEffect,
  useRef,
  useCallback,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { endpoint, reportPath, requestMedia } from "./transport";
import { mountReport } from "./prototype-view";
import { GoalPanel, useGoals } from "./goals";
import { MediaAssistant } from "./assistant";
import { PixelPanel } from "./pixel-panel";
import { AnalyticsModules } from "./analytics-summary";

import { displayNumber, money, percent } from "./format";
import useSWR, { useSWRConfig } from "swr";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Badge, Card, Heading, NavButton } from "@/components/layout/shared";
import { daysBetween, localDay, RangeSchema, shiftDay } from "@/lib/date-range";
import {
  addMetrics,
  combinedMetaLeads,
  cost,
  cpm,
  stageResultCost,
  stageResultCostLabel,
  emptyMetrics,
  percentage,
  primaryResult,
} from "./metrics";
import {
  stagePrefixes,
  stageGuide,
  stageLabels,
  stageMetric,
  stages,
  type MediaReport,
  type CreativeAsset,
  type CreativePreview,
  type MetaCredentialStatus,
  type MetaAutoSyncStatus,
  type Stage,
  type Campaign,
  type Metrics,
} from "./model";

export { displayNumber, money } from "./format";
const readDate = (value: string) =>
  new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "America/Sao_Paulo",
  }).format(new Date(value));
const views = [
  "Resumo",
  "Diário",
  "Funil VIDA",
  "Campanhas",
  "Criativos",
  "Público",
  "Carteira",
  "Diagnóstico",
  "Configurações",
  "Metas",
] as const;
type View = (typeof views)[number];
type Run = (value: unknown, success: string) => Promise<void>;

export function PaidMediaWorkspace({
  clientId,
  initialGoals = false,
  portal = false,
  embedded = false,
  period,
  onPeriodChange,
}: {
  clientId?: string;
  initialGoals?: boolean;
  portal?: boolean;
  embedded?: boolean;
  period?: { from: string; to: string };
  onPeriodChange?: (period: { from: string; to: string }) => void;
}) {
  const [today] = useState(() => localDay(new Date().toISOString()));
  const [localRange, setLocalRange] = useState(() => ({
    from: shiftDay(today, -6),
    to: today,
  }));
  const range = period ?? localRange;
  const setRange = onPeriodChange ?? setLocalRange;
  const [draft, setDraft] = useState(range);
  const filter = clientId ?? "";
  const [view, setView] = useState<View>(initialGoals ? "Metas" : "Resumo");
  const [comparison, setComparison] = useState(true);
  const [preset, setPreset] = useState(period ? "custom" : "7");
  const [stage, setStage] = useState<Stage | "">("");
  const [goalMonth, setGoalMonth] = useState("");
  const [assistant, setAssistant] = useState(false);
  const [budget, setBudget] = useState("");
  const openCampaigns = useCallback((value: Stage) => {
    setStage(value);
    setView("Campanhas");
  }, []);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState("");
  const [problem, setProblem] = useState("");
  const { data, error, isLoading, mutate } = useSWR<MediaReport>(
    reportPath(range, filter),
    requestMedia,
    { keepPreviousData: false, revalidateOnFocus: false },
  );
  const { mutate: refreshCache } = useSWRConfig();
  const canManage = !!data?.canManage && !portal;

  async function run(value: unknown, success: string) {
    if (pending) return;
    setPending(true);
    setNotice("");
    setProblem("");
    try {
      await requestMedia(endpoint, value);
      await mutate();
      setNotice(success);
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "Falha ao salvar.");
    } finally {
      setPending(false);
    }
  }
  async function refresh() {
    if (!data || pending) return;
    setPending(true);
    setProblem("");
    setNotice("");
    const failures: string[] = [];
    try {
      for (const account of data.accounts.filter((a) => a.clientIds.length)) {
        try {
          await requestMedia(endpoint, {
            action: "sync",
            accountId: account.account_id,
            ...range,
          });
        } catch {
          failures.push(account.name);
        }
      }
      await mutate();
      await refreshCache(
        (key) =>
          typeof key === "string" &&
          key.startsWith(endpoint + "?") &&
          key !== reportPath(range, filter),
      );
      if (failures.length)
        setProblem("Falha na sincronização de " + failures.join(", "));
      else setNotice("Dados atualizados.");
    } catch (error) {
      setProblem(
        error instanceof Error ? error.message : "Falha ao atualizar.",
      );
    } finally {
      setPending(false);
    }
  }
  function apply(event: FormEvent) {
    event.preventDefault();
    const result = RangeSchema.safeParse(draft);
    if (!result.success) {
      setProblem(result.error.issues[0]?.message ?? "Confira as datas.");
      return;
    }
    setProblem("");
    setRange(draft);
  }
  const activeView = view;
  const selectedMonth = (goalMonth || range.to.slice(0, 7)) + "-01";
  const shortDate = (date: string) => date.split("-").reverse().join("/");
  return (
    <div className="paid-v14">
      <header>
        <div>
          <small>Gestão de mídia</small>
          <h1>
            {clientId
              ? (data?.clients.find((c) => c.id === clientId)?.name ??
                  "Cliente") + " · "
              : ""}
            Tráfego pago
          </h1>
          {clientId && !portal && (
            <Link id="back" href="/app/trafego-pago">
              Voltar à visão geral
            </Link>
          )}
        </div>
        {canManage && (
          <div className="sync-actions">
            <button
              type="button"
              disabled={
                pending ||
                !data?.accounts.some((a) => a.clientIds.length) ||
                daysBetween(range.from, range.to) >= 31
              }
              aria-busy={pending}
              onClick={refresh}
            >
              <span>↻</span> {pending ? "Atualizando…" : "Atualizar dados"}
            </button>
            <small>
              {notice ||
                (data?.accounts.some((a) => a.latestSync)
                  ? "Última sincronização · " +
                    readDate(
                      data.accounts
                        .map((a) => a.latestSync ?? "")
                        .sort()
                        .at(-1)!,
                    )
                  : "Sem sincronização no período")}
            </small>
          </div>
        )}
      </header>
      {canManage && (
        <section id="fixedWallet" aria-label="Carteira de mídia">
          {data?.accounts
            .filter((a) => a.clientIds.length)
            .map((a) => (
              <article key={a.account_id} title={a.name}>
                <strong>
                  {data.clients
                    .filter((c) => a.clientIds.includes(c.id))
                    .map((c) => c.name)
                    .join(" · ") || a.name}
                </strong>
                <AccountFunds
                  accountId={a.account_id}
                  name={a.name}
                  configured
                  compact
                />
              </article>
            ))}
        </section>
      )}
      <div className="filters">
        <select
          aria-label="Período"
          value={preset}
          onChange={(e) => {
            const value = e.target.value;
            setPreset(value);
            if (value !== "custom") {
              const r = {
                from: shiftDay(today, value === "1" ? -1 : 1 - Number(value)),
                to: value === "1" ? shiftDay(today, -1) : today,
              };
              setDraft(r);
              setRange(r);
            }
          }}
        >
          <option value="7">Últimos 7 dias</option>
          <option value="30">Últimos 30 dias</option>
          <option value="1">Ontem</option>
          <option value="custom">Personalizado</option>
        </select>
        {preset === "custom" && (
          <form className="period-custom" onSubmit={apply}>
            <input
              aria-label="De"
              type="date"
              value={draft.from}
              required
              onChange={(e) => setDraft({ ...draft, from: e.target.value })}
            />
            <input
              aria-label="Até"
              type="date"
              value={draft.to}
              required
              onChange={(e) => setDraft({ ...draft, to: e.target.value })}
            />
            <button>Aplicar</button>
          </form>
        )}
        <label>
          <input
            type="checkbox"
            checked={comparison}
            onChange={(e) => setComparison(e.target.checked)}
          />{" "}
          Comparar período anterior
        </label>
        <small className="right">
          {shortDate(range.from)} a {shortDate(range.to)} · corte em{" "}
          {shortDate(range.to).slice(0, 5)}
        </small>
      </div>
      {problem && (
        <p role="alert" className="field-error">
          {problem}
        </p>
      )}

      {isLoading && <p role="status">Carregando tráfego pago…</p>}
      {error && (
        <Card>
          <p role="alert">{error.message}</p>
          <Button variant="outline" onClick={() => mutate()}>
            Tentar novamente
          </Button>
        </Card>
      )}
      {data && !error && (
        <>
          <nav className="tabs" id="tabs" aria-label="Tráfego pago">
            {views
              .filter(
                (t) =>
                  canManage ||
                  !["Diagnóstico", "Carteira", "Configurações"].includes(t),
              )
              .map((t) => (
                <button
                  key={t}
                  aria-pressed={view === t}
                  className={view === t ? "active" : ""}
                  onClick={() => setView(t)}
                >
                  {t}
                </button>
              ))}
          </nav>
          {["Resumo", "Diário", "Funil VIDA"].includes(view) && (
            <PrototypeReport
              data={data}
              filter={filter}
              range={range}
              tab={view}
              comparison={comparison}
              portal={portal}
              onCampaigns={openCampaigns}
            />
          )}
          {view === "Diagnóstico" && (
            <>
              <Card title="Cobertura e origem das métricas">
                <Table
                  headers={[
                    "Conta",
                    "Fonte",
                    "Dias sincronizados",
                    "Última sincronização",
                  ]}
                >
                  {data.accounts.map((a) => (
                    <tr key={a.account_id}>
                      <td>{a.name}</td>
                      <td>Meta Ads</td>
                      <td>
                        {a.coveredDays} de{" "}
                        {daysBetween(range.from, range.to) + 1}
                      </td>
                      <td>{a.latestSync ? readDate(a.latestSync) : "—"}</td>
                    </tr>
                  ))}
                </Table>
              </Card>
              <PixelPanel range={range} client={filter} />
            </>
          )}
          {view === "Metas" && (
            <section className="box">
              <h2>
                {filter
                  ? "Metas de " +
                    (data.clients.find((c) => c.id === filter)?.name ??
                      "cliente")
                  : "Metas por cliente"}
              </h2>
              <label>
                Mês{" "}
                <input
                  aria-label="Mês das metas"
                  type="month"
                  value={selectedMonth.slice(0, 7)}
                  onChange={(e) => setGoalMonth(e.target.value)}
                />
              </label>
              {filter ? (
                <GoalPanel
                  key={filter + selectedMonth}
                  month={selectedMonth}
                  clientId={filter}
                  editable={canManage}
                />
              ) : (
                <Table
                  headers={[
                    "Cliente",
                    "Investimento/dia",
                    "Cadastros/mês",
                    "Agendamentos/mês",
                  ]}
                >
                  {data.clients.map((c) => (
                    <ClientGoalRow
                      key={c.id}
                      client={c}
                      month={selectedMonth}
                    />
                  ))}
                </Table>
              )}
            </section>
          )}

          {view === "Público" && (
            <AnalyticsModules
              section="Público"
              report={data}
              range={range}
              clientId={filter}
              portal={portal}
            />
          )}
          {view === "Carteira" && (
            <>
              <div className="grid">
                <section className="box wallet">
                  <h2>Contas de anúncio</h2>
                  {data.accounts
                    .filter((a) => a.clientIds.length)
                    .map((a) => (
                      <article key={a.account_id}>
                        <strong>{a.name}</strong>
                        <AccountFunds
                          accountId={a.account_id}
                          name={a.name}
                          configured
                          compact
                        />
                      </article>
                    ))}
                </section>
                <Card title="Planejamento do orçamento">
                  <label>
                    Orçamento do período{" "}
                    <input
                      type="number"
                      min="0"
                      value={budget}
                      onChange={(e) => setBudget(e.target.value)}
                    />
                  </label>
                  {data.totals.map((t) => (
                    <p key={t.currency}>
                      Investimento no recorte ·{" "}
                      <b>{money(t.spend, t.currency)}</b>
                      {budget && (
                        <>
                          {" "}
                          · Orçamento restante{" "}
                          {money(Number(budget) - t.spend, t.currency)}
                        </>
                      )}
                    </p>
                  ))}
                </Card>
              </div>
              <AnalyticsModules
                section="Carteira"
                report={data}
                range={range}
                clientId={filter}
                portal={portal}
              />
            </>
          )}
          {activeView === "Campanhas" && (
            <Campaigns
              initialStage={stage}
              path={reportPath(range, filter)}
              key={filter}
              data={data}
              canManage={canManage}
              run={run}
              pending={pending}
            />
          )}
          {activeView === "Criativos" && (
            <Creatives
              key={reportPath(range, filter)}
              path={reportPath(range, filter)}
              data={data}
            />
          )}
          {activeView === "Configurações" && (
            <section className="box">
              <h2>Contas vinculadas</h2>
              <Table
                headers={["Cliente", "Conta de anúncios", "Sincronização"]}
              >
                {data.accounts.flatMap((a) =>
                  a.clientIds.map((id) => (
                    <tr key={a.account_id + id}>
                      <td>{data.clients.find((c) => c.id === id)?.name}</td>
                      <td>{a.name}</td>
                      <td>
                        {a.latestSync
                          ? readDate(a.latestSync)
                          : "Sem sincronização"}
                      </td>
                    </tr>
                  )),
                )}
              </Table>
              <details>
                <summary>Gerenciar contas vinculadas</summary>
                <Accounts
                  key={filter}
                  data={data}
                  filter={filter}
                  range={range}
                  run={run}
                  pending={pending}
                />
                <NavButton
                  href={`/app/planejamento-campanhas${filter ? "?clientId=" + filter : ""}`}
                >
                  Planejamento de campanhas
                </NavButton>
              </details>
            </section>
          )}
          {canManage && (
            <>
              <button
                id="assistant"
                aria-label="Assistente de IA"
                onClick={() => setAssistant(true)}
              >
                ✦
              </button>
              {assistant && (
                <ReportDialog
                  title="Assistente de IA"
                  close={() => setAssistant(false)}
                >
                  {filter ? (
                    <MediaAssistant clientId={filter} period={range} />
                  ) : (
                    <p>
                      Abra o perfil de um cliente para analisar suas campanhas.
                    </p>
                  )}
                </ReportDialog>
              )}
            </>
          )}
          {activeView === "Configurações" && (
            <section className="box spacer">
              <h2>Atribuição do WhatsApp</h2>
              <p>Conversas reportadas pela Meta e leads atribuídos no CRM.</p>
              <Table headers={["Origem", "Resultado no período"]}>
                <tr>
                  <td>Conversas WhatsApp Meta</td>
                  <td>
                    {displayNumber(
                      data.totals.some((t) => t.whatsapp_conversations != null)
                        ? data.totals.reduce(
                            (n, t) => n + (t.whatsapp_conversations ?? 0),
                            0,
                          )
                        : null,
                    )}
                  </td>
                </tr>
                <tr>
                  <td>Atribuição WhatsApp no CRM</td>
                  <td>
                    {displayNumber(
                      data.attributionAvailable
                        ? data.totals.reduce((n, t) => n + t.crmWhatsApp, 0)
                        : null,
                    )}
                  </td>
                </tr>
              </Table>
              <details>
                <summary>Gerenciar regras de atribuição</summary>
                <WhatsAppRules
                  key={filter}
                  data={data}
                  filter={filter}
                  run={run}
                  pending={pending}
                />
              </details>
            </section>
          )}
          <footer>
            <small>
              {[...new Set(data.accounts.map((a) => a.currency))].join(" · ") ||
                "BRL"}{" "}
              · Horário de Brasília
            </small>
          </footer>
        </>
      )}
    </div>
  );
}

function ReportDialog({
  title,
  children,
  close,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    el?.showModal();
    return () => el?.close();
  }, []);
  return (
    <dialog ref={ref} onCancel={close}>
      <div className="row">
        <h2>{title}</h2>
        <button className="right" onClick={close}>
          Fechar
        </button>
      </div>
      {children}
    </dialog>
  );
}
function ClientGoalRow({
  client,
  month,
}: {
  client: MediaReport["clients"][number];
  month: string;
}) {
  const { data } = useGoals(month, client.id);
  return (
    <tr>
      <td>
        <Link href={`/app/clientes/${client.id}?aba=trafego-pago&painel=metas`}>
          {client.name}
        </Link>
      </td>
      <td>{money(data?.configured ? data.daily_budget : null, "BRL")}</td>
      <td>{displayNumber(data?.configured ? data.leads : null)}</td>
      <td>{displayNumber(data?.configured ? data.bookings : null)}</td>
    </tr>
  );
}
function PrototypeReport({
  data,
  filter,
  range,
  tab,
  comparison,
  portal,
  onCampaigns,
}: {
  data: MediaReport;
  filter: string;
  range: { from: string; to: string };
  tab: string;
  comparison: boolean;
  portal: boolean;
  onCampaigns: (s: Stage) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [choice, setChoice] = useState("");
  const currencies = [...new Set(data.accounts.map((a) => a.currency))],
    currency = currencies.includes(choice) ? choice : (currencies[0] ?? "BRL");
  const {data:reach}=useSWR(tab==="Funil VIDA"?[reportPath(range,filter),currency,"vidaReach"]:null,async()=>{
    return Object.fromEntries(await Promise.all(stages.map(async stage=>{
      const accounts=[...new Set(data.campaigns.filter(c=>c.stage===stage && c.currency===currency && c.client_id).map(c=>c.account_id))];
      if(accounts.length!==1)return [stage,null];
      const result=await requestMedia<{reach:number|null}>(reportPath(range,filter)+"&kind=reach&level=stage&stage="+stage+"&account="+encodeURIComponent(accounts[0])).catch(()=>null);
      return [stage,result?.reach??null];
    })));
  },{revalidateOnFocus:false});
  const prior = useSWR<MediaReport>(
    comparison || tab === "Diário"
      ? reportPath(
          {
            from: shiftDay(range.from, -1 - daysBetween(range.from, range.to)),
            to: shiftDay(range.from, -1),
          },
          filter,
        )
      : null,
    requestMedia,
    { revalidateOnFocus: false },
  );
  const { data: goals } = useGoals(range.to.slice(0, 7) + "-01", filter);
  useEffect(() => {
    if (ref.current)
      return mountReport(ref.current, {
        report: data,reach,
        previous: prior.data,
        range,
        currency,
        goalData: goals,
        clientId: filter,
        tab,
        comparison,
        portal,
        onCampaigns,
      });
  }, [
    data,
    prior.data,reach,
    range,
    currency,
    goals,
    filter,
    tab,
    comparison,
    portal,
    onCampaigns,
  ]);
  return (
    <>
      {currencies.length > 1 && (
        <select
          aria-label="Moeda"
          value={currency}
          onChange={(e) => setChoice(e.target.value)}
        >
          {currencies.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      )}
      <div ref={ref} />
    </>
  );
}
function Value({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <dt>{title}</dt>
      <dd>{children}</dd>
    </div>
  );
}
function Table({
  headers,
  children,
}: {
  headers: string[];
  children: ReactNode;
}) {
  return (
    <div className="paid-table">
      <table className="table">
        <thead>
          <tr>
            {headers.map((h) => (
              <th scope="col" key={h}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
function usePeriodReach(
  data: MediaReport,
  path: string,
  level: "campaign" | "ad",
) {
  const accounts = [...new Set(data.campaigns.map((c) => c.account_id))];
  return useSWR(
    accounts.length ? [path, level, accounts] : null,
    async () => {
      const rows = await Promise.allSettled(
        accounts.map((account) =>
          requestMedia<Record<string, number | null>>(
            path +
              "&kind=reach&level=" +
              level +
              "&account=" +
              encodeURIComponent(account),
          ),
        ),
      );
      return Object.assign(
        {} as Record<string, number | null>,
        ...rows.flatMap((r) => (r.status === "fulfilled" ? [r.value] : [])),
      );
    },
    { revalidateOnFocus: false },
  );
}
function Campaigns({
  initialStage,
  path,
  data,
  canManage,
  run,
  pending,
}: {
  initialStage: string;
  path: string;
  data: MediaReport;
  canManage: boolean;
  run: Run;
  pending: boolean;
}) {
  const reach = usePeriodReach(data, path, "campaign");
  const [show, setShow] = useState<string>(initialStage || "all");
  const [copy, setCopy] = useState("");
  const [search, setSearch] = useState(""),
    [order, setOrder] = useState("spend"),
    [opened, setOpened] = useState("");
  const selected = data.campaigns.find((c) => c.campaign_id === opened);
  const filtered = data.campaigns
    .filter(
      (c) =>
        (show === "all" || c.stage === show) &&
        c.name.toLocaleLowerCase().includes(search.toLocaleLowerCase()),
    )
    .sort((a, b) => rank(b.metrics, order) - rank(a.metrics, order));
  return (
    <>
      <MediaFilters
        search={search}
        setSearch={setSearch}
        stage={show}
        setStage={setShow}
        order={order}
        setOrder={setOrder}
      />
      <Card title="Campanhas">
        <Table
          headers={[
            "Campanha",
            "Cliente",
            "VIDA",
            "Gasto",
            "Impressões",
            "CPM",
            "Alcance",
            "Cliques no link",
            "CTR",
            "Cadastros Meta",
            "CRM atribuído",
            "Qualificados",
            "Custo por resultado",
            "Custo/qualificado",
          ]}
        >
          {filtered.map((c) => {
            const m = c.metrics;
            return (
              <tr key={c.campaign_id}>
                <td>
                  <button
                    className="link"
                    onClick={() => setOpened(c.campaign_id)}
                  >
                    {c.name}
                  </button>
                </td>
                <td>
                  {data.clients.find((cl) => cl.id === c.client_id)?.name ??
                    "—"}
                </td>
                <td>{c.stage ? stageLabels[c.stage] : "—"}</td>
                <td>{money(m.spend, c.currency)}</td>
                <td>{displayNumber(m.impressions)}</td>
                <td>{money(cpm(m), c.currency)}</td>
                <td>{displayNumber(reach.data?.[c.campaign_id] ?? null)}</td>
                <td>{displayNumber(m.link_clicks ?? null)}</td>
                <td>
                  {percent(percentage(m.link_clicks ?? null, m.impressions))}
                </td>
                <td>{displayNumber(m.form_leads)}</td>
                <td>{displayNumber(data.attributionAvailable ? m.crmLeads : null)}</td>
                <td>
                  {displayNumber(
                    data.attributionAvailable ? m.appointments : null,
                  )}
                </td>
                <td title={stageResultCostLabel(c.stage)}>{money(stageResultCost(c.stage, m), c.currency)}</td>
                <td>
                  {money(
                    data.attributionAvailable
                      ? cost(m.spend, m.appointments)
                      : null,
                    c.currency,
                  )}
                </td>
              </tr>
            );
          })}
        </Table>
        {!filtered.length && <p>Sem resultados neste recorte.</p>}
      </Card>
      {selected && (
        <ReportDialog title={selected.name} close={() => setOpened("")}>
          <MetricDetails
            metrics={selected.metrics}
            stage={selected.stage}
            currency={selected.currency}
            available={data.attributionAvailable}
          />
          {canManage && (
            <>
              <Classification
                campaign={selected}
                data={data}
                run={run}
                pending={pending}
              />
              <button
                onClick={async () => {
                  const v = "meta_campaign_id=" + selected.campaign_id;
                  try {
                    await navigator.clipboard.writeText(v);
                    setCopy("Parâmetro copiado.");
                  } catch {
                    setCopy(v);
                  }
                }}
              >
                Copiar parâmetro
              </button>
              <p role="status">{copy}</p>
            </>
          )}
        </ReportDialog>
      )}
    </>
  );
}
function rank(m: Metrics | undefined, order: string) {
  if (!m) return -Infinity;
  switch (order) {
    case "qualified":
      return m.appointments;
    case "cpq":
      return -(cost(m.spend, m.appointments) ?? Infinity);
    case "disqualified":
      return m.lost ?? 0;
    case "followup":
      return m.followUp ?? 0;
    default:
      return m.spend;
  }
}
function MediaFilters({
  search,
  setSearch,
  stage,
  setStage,
  order,
  setOrder,
}: {
  search: string;
  setSearch: (v: string) => void;
  stage: string;
  setStage: (v: string) => void;
  order: string;
  setOrder: (v: string) => void;
}) {
  return (
    <div className="row filters">
      <input
        type="search"
        placeholder="Buscar por nome"
        aria-label="Buscar por nome"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      <select
        aria-label="Etapa"
        value={stage || "all"}
        onChange={(e) => setStage(e.target.value)}
      >
        <option value="all">Todas as etapas</option>
        {stages.map((s) => (
          <option value={s} key={s}>
            {stageLabels[s]}
          </option>
        ))}
      </select>
      <select
        aria-label="Ordenar"
        value={order}
        onChange={(e) => setOrder(e.target.value)}
      >
        {[
          ["spend", "Maior investimento"],
          ["qualified", "Mais qualificados"],
          ["cpq", "Menor custo por qualificado"],
          ["disqualified", "Mais desqualificados"],
          ["followup", "Mais em follow-up"],
        ].map(([k, v]) => (
          <option value={k} key={k}>
            {v}
          </option>
        ))}
      </select>
    </div>
  );
}
function creativeResultCost(
  stage: Stage | null | undefined,
  asset: { type: string; metrics: { spend: number | null; leads: number | null } | null },
  adMetrics?: Metrics,
) {
  if (stage === "ATR" || stage === "INT") {
    return asset.type === "ad" && adMetrics ? stageResultCost(stage, adMetrics) : null;
  }
  return asset.metrics?.spend != null ? cost(asset.metrics.spend, asset.metrics.leads) : null;
}
function MetricDetails({
  metrics: m,
  currency,
  available,
  stage,
  asset,
}: {
  metrics: Metrics;
  currency: string;
  available: boolean;
  stage?: Stage | null;
  asset?: Pick<CreativeAsset, "metrics"> & { type: string };
}) {
  return (
    <Table headers={["Indicador", "Valor"]}>
      {[
        ["Investimento", money(m.spend, currency)],
        ["CPM", money(asset ? (asset.metrics ? cpm(asset.metrics) : null) : cpm(m), currency)],
        [stageResultCostLabel(stage), money(asset ? creativeResultCost(stage, asset, m) : stageResultCost(stage, m), currency)],
        ["Cadastros Meta", displayNumber(m.form_leads)],
        ["Leads atribuídos CRM", displayNumber(available ? m.crmLeads : null)],
        ["Agendamentos CRM", displayNumber(available ? m.appointments : null)],
        [
          "Custo por qualificado",
          money(available ? cost(m.spend, m.appointments) : null, currency),
        ],
        ["Desqualificados", displayNumber(available ? (m.lost ?? 0) : null)],
        ["Em follow-up", displayNumber(available ? (m.followUp ?? 0) : null)],
      ].map(([k, v]) => (
        <tr key={k}>
          <td>{k}</td>
          <td>{v}</td>
        </tr>
      ))}
    </Table>
  );
}
function Classification({
  campaign: c,
  data,
  run,
  pending,
}: {
  campaign: Campaign;
  data: MediaReport;
  run: Run;
  pending: boolean;
}) {
  const account = data.accounts.find((a) => a.account_id === c.account_id);
  const [client, setClient] = useState(c.client_id ?? "");
  const [stage, setStage] = useState<Stage | "">(c.stage ?? "");
  return (
    <details>
      <summary>Classificar</summary>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void run(
            {
              action: "classify",
              campaignId: c.campaign_id,
              clientId: client || null,
              stage: stage || null,
            },
            "Classificação salva.",
          );
        }}
      >
        <label>
          Cliente
          <select value={client} onChange={(e) => setClient(e.target.value)}>
            <option value="">Pendente</option>
            {data.clients
              .filter((client) => account?.clientIds.includes(client.id))
              .map((client) => (
                <option key={client.id} value={client.id}>
                  {client.name}
                </option>
              ))}
          </select>
        </label>
        <label>
          Etapa
          <select
            value={stage}
            onChange={(e) => setStage(e.target.value as Stage | "")}
          >
            <option value="">Sem etapa</option>
            {stages.map((s) => (
              <option key={s} value={s}>
                {stageLabels[s]}
              </option>
            ))}
          </select>
        </label>
        <Button type="submit" size="sm" disabled={pending}>
          Salvar classificação
        </Button>
      </form>
    </details>
  );
}
function CreativePlayer({
  media,
  name,
}: {
  media: CreativePreview;
  name: string;
}) {
  const [failedSource, setFailedSource] = useState("");
  if (media.source && failedSource !== media.source)
    return (
      <video
        className="paid-creative"
        controls
        playsInline
        preload="none"
        poster={media.preview ?? undefined}
        src={media.source}
        aria-label={name}
        onError={() => setFailedSource(media.source!)}
        style={{ aspectRatio: media.ratio }}
      />
    );
  if (media.videoId) {
    const url = new URL("https://www.facebook.com/plugins/video.php");
    url.searchParams.set(
      "href",
      "https://www.facebook.com/watch/?v=" + media.videoId,
    );
    url.searchParams.set("show_text", "false");
    return (
      <iframe
        className="paid-creative paid-video-embed"
        title={name}
        src={url.href}
        loading="lazy"
        allow="fullscreen; encrypted-media; picture-in-picture"
        allowFullScreen
        style={{ aspectRatio: media.ratio ?? 9 / 16 }}
      />
    );
  }
  return media.preview ? (
    <img
      className="paid-creative"
      src={media.preview}
      alt={name}
      loading="lazy"
      referrerPolicy="no-referrer"
    />
  ) : null;
}

function Creatives({ data, path }: { data: MediaReport; path: string }) {
  const reach = usePeriodReach(data, path, "ad");
  const [stage, setStage] = useState("");
  const [search, setSearch] = useState("");
  const [opened, setOpened] = useState("");
  const [order, setOrder] = useState("spend");
  const [count, setCount] = useState(24);
  const accounts = [...new Set(data.campaigns.map((c) => c.account_id))];
  const detail = useSWR(
    [path, "assets", accounts],
    async () => {
      const results = await Promise.all(
        accounts.map(async (account) => {
          try {
            return await requestMedia<{
              assets: CreativeAsset[];
              adPreviews?: Record<string, CreativePreview>;
              warnings: string[];
            }>(path + "&kind=assets&account=" + encodeURIComponent(account));
          } catch (error) {
            return {
              adPreviews: {},
              assets: [],
              warnings: [
                error instanceof Error
                  ? error.message
                  : "Detalhamento indisponível.",
              ],
            };
          }
        }),
      );
      return {
        adPreviews: Object.assign(
          {} as Record<string, CreativePreview>,
          ...results.map((r) => r.adPreviews),
        ),
        assets: results.flatMap((r) => r.assets),
        warnings: [...new Set(results.flatMap((r) => r.warnings))],
      };
    },
    { revalidateOnFocus: false },
  );
  const campaigns = new Map(data.campaigns.map((c) => [c.campaign_id, c]));
  const adsById = new Map(data.ads.map((ad) => [ad.ad_id, ad]));
  const pieces = detail.data?.assets ?? [];
  const detailed = new Set(pieces.filter((a) => a.metrics).map((a) => a.adId));
  const cards = [
    ...pieces.map((asset) => ({
      ...asset,
      copy: adsById.get(asset.adId)?.copy,
    })),
    ...data.ads
      .filter((ad) => !detailed.has(ad.ad_id))
      .map((ad) => ({
        key: ad.ad_id,
        adId: ad.ad_id,
        campaignId: ad.campaign_id,
        name: ad.name,
        copy: ad.copy,
        ...(detail.data?.adPreviews[ad.ad_id] as CreativePreview | undefined),
        preview: detail.data?.adPreviews[ad.ad_id]?.preview || ad.thumbnail,
        type: "ad",
        metrics: {
          spend: ad.metrics.spend,
          impressions: ad.metrics.impressions,
          clicks: ad.metrics.link_clicks ?? null,
          reach: reach.data?.[ad.ad_id] ?? null,
          leads: ad.metrics.form_leads,
          conversations: ad.metrics.whatsapp_conversations,
        },
      })),
  ]
    .filter((card) => {
      const campaign = campaigns.get(card.campaignId);
      return (
        (!stage || stage === "all" || campaign?.stage === stage) &&
        [card.name, campaign?.name, card.key]
          .join(" ")
          .toLocaleLowerCase()
          .includes(search.trim().toLocaleLowerCase())
      );
    })
    .sort((a, b) =>
      order === "spend"
        ? (b.metrics?.spend ?? -1) - (a.metrics?.spend ?? -1)
        : rank(adsById.get(b.adId)?.metrics, order) -
          rank(adsById.get(a.adId)?.metrics, order),
    );
  const selected = cards.find((c) => c.key === opened);
  return (
    <>
      <MediaFilters
        search={search}
        setSearch={setSearch}
        stage={stage}
        setStage={setStage}
        order={order}
        setOrder={setOrder}
      />
      {detail.isLoading && <p role="status">Buscando peças na Meta…</p>}
      {detail.data?.warnings.map((w) => (
        <small key={w}>{w}</small>
      ))}
      <div className="media">
        {cards.slice(0, count).map((c) => {
          const campaign = campaigns.get(c.campaignId),
            ad = adsById.get(c.adId),
            m = ad?.metrics,
            crm = data.attributionAvailable && m ? m : null,
            currency = campaign?.currency ?? "BRL",
            clientRecord = data.clients.find((cl) => cl.id === campaign?.client_id),
            clientName = clientRecord?.name ?? "Cliente";
          return (
            <section className="box" key={c.key}>
              <h2>{c.name}</h2>
              <div className="creative-post-head">
                <span className="creative-post-avatar" aria-hidden="true">
                  {clientRecord?.logo ? (
                    <img src={clientRecord.logo} alt="" />
                  ) : (
                    clientName.slice(0, 2).toUpperCase()
                  )}
                </span>
                <div>
                  <b>{clientName}</b>
                  <small>
                    {clientRecord?.instagram
                      ? `@${clientRecord.instagram} · Patrocinado`
                      : "Patrocinado"}
                  </small>
                </div>
              </div>
              <div
                className={
                  "creative-art " +
                  (c.source || c.videoId ? "video-art" : "still-art")
                }
              >
                <CreativePlayer media={c} name={c.name} />
              </div>
              <p className="muted">
                {data.clients.find((cl) => cl.id === campaign?.client_id)?.name}{" "}
                · {campaign?.stage ? stageLabels[campaign.stage] : "Sem etapa"}
              </p>
              <div className="pair">
                <span>{money(c.metrics?.spend ?? null, currency)}</span>
                <b>{displayNumber(crm?.appointments ?? null)} qualificados</b>
              </div>
              <div className="creative-quality">
                {[
                  ["Desqualificados", crm?.lost],
                  ["Em follow-up", crm?.followUp],
                ].map(([label, v]) => (
                  <div key={String(label)}>
                    <small>{label}</small>
                    <b>{displayNumber(crm ? Number(v ?? 0) : null)}</b>
                    <small>
                      {percent(
                        crm ? percentage(Number(v ?? 0), crm.crmLeads) : null,
                      )}{" "}
                      dos atribuídos
                    </small>
                  </div>
                ))}
              </div>
              <Table headers={["Indicador", "Valor"]}>
                {[
                  ["Impressões", displayNumber(c.metrics?.impressions ?? null)],
                  ["CPM", money(c.metrics ? cpm(c.metrics) : null, currency)],
                  [
                    stageResultCostLabel(campaign?.stage),
                    money(
                      creativeResultCost(campaign?.stage, c, m),
                      currency,
                    ),
                  ],
                  ["Alcance", displayNumber(c.metrics?.reach ?? null)],
                  ["Cliques no link", displayNumber(c.metrics?.clicks ?? null)],
                  [
                    "CTR",
                    percent(
                      percentage(
                        c.metrics?.clicks ?? null,
                        c.metrics?.impressions ?? null,
                      ),
                    ),
                  ],
                  ["Cadastros Meta", displayNumber(c.metrics?.leads ?? null)],
                  ["CRM atribuído", displayNumber(crm?.crmLeads ?? null)],
                  ["Agendamentos", displayNumber(crm?.appointments ?? null)],
                  [
                    "Custo por qualificado",
                    money(
                      crm ? cost(crm.spend, crm.appointments) : null,
                      currency,
                    ),
                  ],
                ].map(([k, v]) => (
                  <tr key={k}>
                    <td>{k}</td>
                    <td>{v}</td>
                  </tr>
                ))}
              </Table>
              <button className="link" onClick={() => setOpened(c.key)}>
                Detalhes do anúncio
              </button>
            </section>
          );
        })}
      </div>
      {!detail.isLoading && !cards.length && (
        <p>Sem resultados neste recorte.</p>
      )}
      {selected && (
        <ReportDialog title={selected.name} close={() => setOpened("")}>
          {selected.copy && <p>{selected.copy}</p>}
          {adsById.has(selected.adId) && (
            <MetricDetails
              metrics={adsById.get(selected.adId)!.metrics}
              asset={selected}
              stage={campaigns.get(selected.campaignId)?.stage}
              currency={campaigns.get(selected.campaignId)?.currency ?? "BRL"}
              available={data.attributionAvailable}
            />
          )}
          <small>Parâmetro do anúncio · meta_ad_id={selected.adId}</small>
        </ReportDialog>
      )}
      {cards.length > count && (
        <Button variant="outline" onClick={() => setCount(count + 24)}>
          Carregar mais criativos
        </Button>
      )}
    </>
  );
}
type Inventory = {
  id: string;
  name: string;
  currency: string;
  timezone_name: string;
}[];
const autoSyncLabel = {
  pending: "Aguardando primeira execução",
  syncing: "Sincronização em andamento",
  interrupted: "Execução interrompida",
  succeeded: "Sincronização concluída",
  failed: "Falha na sincronização",
} satisfies Record<MetaAutoSyncStatus["accounts"][number]["state"], string>;

function AccountFunds({
  accountId,
  configured,
  compact = false,
  name,
}: {
  accountId: string;
  configured: boolean;
  compact?: boolean;
  name?: string;
}) {
  const { data, error, isValidating, mutate } = useSWR<{
    prepaid: boolean | null;
    available: string | null;
    average?: number | null;
    remaining?: number | null;
    daysLeft?: number | null;
    currency: string;
    amountDue: number | null;
    checkedAt: string;
  }>(
    configured
      ? endpoint +
          "?kind=accountFunds&accountId=" +
          encodeURIComponent(accountId)
      : null,
    requestMedia,
    { shouldRetryOnError: false, revalidateOnFocus: false },
  );
  if (compact)
    return (
      <>
        <b>
          {data?.prepaid === false
            ? "Cobrança em aberto · " + money(data.amountDue, data.currency)
            : (data?.available ??
              name ??
              (isValidating ? "Consultando saldo…" : "Conta de anúncios"))}
        </b>
        <small>
          Limite restante{" "}
          {data ? money(data.remaining ?? null, data.currency) : "—"} ·{" "}
          {data ? money(data.average ?? null, data.currency) : "—"}/dia
        </small>
        <small
          className={data?.daysLeft != null && data.daysLeft < 4 ? "low" : ""}
        >
          Estimativa:{" "}
          {data?.daysLeft != null
            ? data.daysLeft.toLocaleString("pt-BR", {
                maximumFractionDigits: 1,
              }) + " dias de saldo"
            : "indisponível"}
        </small>
      </>
    );
  const billingUrl =
    "https://business.facebook.com/billing_hub/payment_settings?asset_id=" +
    encodeURIComponent(accountId.replace(/^act_/, ""));
  return (
    <div>
      {data && (
        <p>
          {data.prepaid === false
            ? "Cobrança em aberto"
            : data.prepaid === true
              ? "Saldo pré-pago disponível"
              : "Saldo da conta"}{" "}
          ·{" "}
          <strong>
            {data.prepaid === false && data.amountDue !== null
              ? money(data.amountDue, data.currency)
              : (data.available ?? "Não informado pela Meta")}
          </strong>
          <small className="muted">
            {" "}
            · Consultado em {readDate(data.checkedAt)}
          </small>
        </p>
      )}
      {error && <p role="alert">{error.message}</p>}
      {isValidating && <p role="status">Consultando cobrança…</p>}
      <div className="paid-filter">
        <a href={billingUrl} target="_blank" rel="noopener noreferrer">
          {data?.prepaid === true
            ? "Adicionar saldo na Meta"
            : "Abrir cobrança na Meta"}{" "}
          ↗
        </a>
        <Button
          size="sm"
          variant="outline"
          disabled={!configured || isValidating}
          onClick={() => void mutate()}
        >
          Atualizar saldo
        </Button>
      </div>
      {data?.prepaid === true && (
        <small className="muted">
          Escolha Pix na Meta se disponível para esta conta.
        </small>
      )}
    </div>
  );
}

function Accounts({
  data,
  filter,
  range,
  run,
  pending,
}: {
  data: MediaReport;
  filter: string;
  range: { from: string; to: string };
  run: Run;
  pending: boolean;
}) {
  const [discover, setDiscover] = useState(false);
  const credential = useSWR<MetaCredentialStatus>(
    `${endpoint}?kind=metaCredential`,
    requestMedia,
    { shouldRetryOnError: false },
  );
  const inventory = useSWR<Inventory>(
    discover ? `${endpoint}?kind=metaAccounts` : null,
    requestMedia,
    { revalidateOnFocus: false, shouldRetryOnError: false },
  );
  const {
    data: autoSync,
    error: autoSyncError,
    mutate: refreshAutoSync,
  } = useSWR<MetaAutoSyncStatus>(`${endpoint}?kind=syncStatus`, requestMedia, {
    shouldRetryOnError: false,
  });
  const [client, setClient] = useState(filter || data.clients[0]?.id || "");
  const [account, setAccount] = useState("");
  const [mode, setMode] = useState("exclusive");
  const [stage, setStage] = useState<Stage>("ATR");
  const [copied, setCopied] = useState("");
  const [token, setToken] = useState("");
  const [savingCredential, setSavingCredential] = useState(false);
  const [credentialFeedback, setCredentialFeedback] = useState<{
    type: "status" | "alert";
    message: string;
  } | null>(null);
  const metaConfigured = credential.data?.configured ?? false;
  const code = data.clients.find((c) => c.id === client)?.code;
  const prefix = code ? `[${code}][${stagePrefixes[stage]}]` : "";
  const rangeFits = daysBetween(range.from, range.to) < 31;
  const attempts = new Map(
    autoSync?.accounts.map((item) => [item.accountId, item]),
  );
  async function saveCredential(event: FormEvent) {
    event.preventDefault();
    if (savingCredential || !credential.data || credential.data.setupMessage)
      return;
    setSavingCredential(true);
    setCredentialFeedback(null);
    try {
      const saved = await requestMedia<MetaCredentialStatus>(endpoint, {
        action: "saveMetaCredential",
        token,
      });
      setToken("");
      setAccount("");
      setDiscover(false);
      void inventory.mutate(undefined, { revalidate: false });
      void credential.mutate(saved, { revalidate: false });
      void refreshAutoSync().catch(() => undefined);
      setCredentialFeedback({
        type: "status",
        message: "Token validado e salvo.",
      });
    } catch (error) {
      setCredentialFeedback({
        type: "alert",
        message:
          error instanceof Error
            ? error.message
            : "Não foi possível salvar o token.",
      });
    } finally {
      setSavingCredential(false);
    }
  }
  return (
    <>
      <Card title="Credencial da Meta">
        {credential.isLoading && <p>Carregando credencial…</p>}
        {credential.error && <p role="alert">{credential.error.message}</p>}
        {credential.data?.updatedAt && (
          <p>Última atualização em {readDate(credential.data.updatedAt)}.</p>
        )}
        {credential.data?.setupMessage && <p>{credential.data.setupMessage}</p>}
        {credential.data && !credential.data.setupMessage && (
          <form className="paid-filter" onSubmit={saveCredential}>
            <label>
              Token de acesso
              <input
                type="password"
                value={token}
                onChange={(event) => setToken(event.target.value)}
                autoComplete="new-password"
                required
                maxLength={4096}
                disabled={savingCredential}
              />
            </label>
            <Button type="submit" disabled={savingCredential || pending}>
              {savingCredential
                ? "Validando…"
                : metaConfigured
                  ? "Atualizar token"
                  : "Salvar token"}
            </Button>
          </form>
        )}
        {credentialFeedback && (
          <p role={credentialFeedback.type}>{credentialFeedback.message}</p>
        )}
      </Card>
      <Card title="Vincular conta de anúncios">
        {!metaConfigured ? (
          <p>Cadastre o token da Meta para consultar as contas.</p>
        ) : (
          <>
            <Button
              variant="outline"
              disabled={savingCredential}
              onClick={() => {
                if (discover) void inventory.mutate();
                else setDiscover(true);
              }}
            >
              Buscar contas na Meta
            </Button>
            {inventory.isLoading && <p role="status">Consultando contas…</p>}
            {inventory.error && <p role="alert">{inventory.error.message}</p>}
            {inventory.data?.length === 0 && (
              <p>A credencial não retornou contas de anúncios.</p>
            )}
            {!!inventory.data?.length && (
              <form
                className="paid-filter"
                onSubmit={(e) => {
                  e.preventDefault();
                  void run(
                    {
                      action: "link",
                      clientId: client,
                      accountId: account,
                      mode,
                    },
                    "Vínculo salvo.",
                  );
                }}
              >
                <label>
                  Cliente
                  <select
                    value={client}
                    onChange={(e) => setClient(e.target.value)}
                  >
                    {data.clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Conta
                  <select
                    required
                    value={account}
                    onChange={(e) => setAccount(e.target.value)}
                  >
                    <option value="">Selecione</option>
                    {inventory.data.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} · {a.id} · {a.currency}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Uso da conta
                  <select
                    value={mode}
                    onChange={(e) => setMode(e.target.value)}
                  >
                    <option value="exclusive">Exclusiva do cliente</option>
                    <option value="shared">Compartilhada da agência</option>
                  </select>
                </label>
                <Button type="submit" disabled={pending || !client || !account}>
                  Vincular conta
                </Button>
              </form>
            )}
          </>
        )}
        {code && (
          <div className="paid-filter">
            <label>
              Cliente para o código
              <select
                value={client}
                onChange={(e) => setClient(e.target.value)}
              >
                {data.clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Etapa
              <select
                value={stage}
                onChange={(e) => setStage(e.target.value as Stage)}
              >
                {stages.map((s) => (
                  <option key={s} value={s}>
                    {stageLabels[s]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Prefixo da campanha
              <input
                value={prefix}
                readOnly
                onFocus={(e) => e.currentTarget.select()}
              />
            </label>
            <Button
              variant="outline"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(prefix);
                  setCopied("Prefixo copiado.");
                } catch {
                  setCopied(prefix);
                }
              }}
            >
              Copiar prefixo
            </Button>
          </div>
        )}
        {copied && <p role="status">{copied}</p>}
      </Card>
      <Card title="Contas cadastradas">
        {autoSync && (
          <p>
            {autoSync.configured
              ? "Sincronização automática diária. Atualiza os últimos 7 dias fechados e a parcial de hoje."
              : "Sincronização automática aguarda configuração no servidor."}
          </p>
        )}
        {autoSyncError && <p>{autoSyncError.message}</p>}
        {!rangeFits && (
          <p>Para sincronizar, selecione um período de até 31 dias.</p>
        )}
        {!data.accounts.length && <p>Nenhuma conta vinculada.</p>}
        {data.accounts.map((a) => {
          const attempt = attempts.get(a.account_id);
          return (
            <div key={a.account_id} className="paid-row">
              <div>
                <strong>{a.name}</strong> ·{" "}
                <Badge>{a.shared ? "Compartilhada" : "Exclusiva"}</Badge>
                <p className="muted">
                  {a.account_id} · {a.currency} · {a.timezone}
                </p>
                {a.clientIds.length > 0 &&
                  attempt &&
                  (autoSync?.configured || attempt.lastAttemptAt) && (
                    <p className="muted">
                      {autoSyncLabel[attempt.state]}
                      {attempt.lastAttemptAt &&
                        ` · ${readDate(attempt.lastAttemptAt)}`}
                      {attempt.error && ` · ${attempt.error}`}
                    </p>
                  )}
                {a.clientIds.length > 0 && (
                  <AccountFunds
                    accountId={a.account_id}
                    configured={metaConfigured}
                  />
                )}
                {a.clientIds.map((id) => (
                  <span key={id} className="paid-link">
                    {data.clients.find((c) => c.id === id)?.name}
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={pending}
                      onClick={() => {
                        if (
                          window.confirm(
                            "Remover o vínculo com este cliente? Campanhas atribuídas voltarão à revisão.",
                          )
                        )
                          void run(
                            {
                              action: "link",
                              clientId: id,
                              accountId: a.account_id,
                              mode: "remove",
                            },
                            "Vínculo removido.",
                          );
                      }}
                    >
                      Remover vínculo
                    </Button>
                  </span>
                ))}
              </div>
              <Button
                size="sm"
                disabled={
                  pending ||
                  !rangeFits ||
                  !a.clientIds.length ||
                  !metaConfigured ||
                  savingCredential
                }
                onClick={() =>
                  run(
                    { action: "sync", accountId: a.account_id, ...range },
                    "Sincronização concluída.",
                  )
                }
              >
                Sincronizar período
              </Button>
            </div>
          );
        })}
      </Card>
    </>
  );
}
type RuleData = {
  connections: { id: string; name: string; instance_name: string }[];
  rules: {
    id: string;
    connection_id: string;
    campaign_id: string;
    phrase: string;
  }[];
};
function WhatsAppRules({
  data,
  filter,
  run,
  pending,
}: {
  data: MediaReport;
  filter: string;
  run: Run;
  pending: boolean;
}) {
  const [client, setClient] = useState(filter || data.clients[0]?.id || "");
  const [connection, setConnection] = useState("");
  const [campaign, setCampaign] = useState("");
  const [phrase, setPhrase] = useState("");
  const {
    data: rules,
    error,
    mutate,
    isLoading,
  } = useSWR<RuleData>(
    client ? `${endpoint}?kind=phrases&clientId=${client}` : null,
    requestMedia,
    { revalidateOnFocus: false },
  );
  const campaigns = data.campaigns.filter((c) => c.client_id === client);
  return (
    <Card title="Mensagem inicial do WhatsApp">
      <label>
        Cliente
        <select
          value={client}
          onChange={(e) => {
            setClient(e.target.value);
            setConnection("");
            setCampaign("");
          }}
        >
          {data.clients.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      <p>
        Cadastre uma frase exclusiva por campanha e linha. O Atend&Hub compara
        somente a primeira mensagem recebida da oportunidade.
      </p>
      {error && <p role="alert">{error.message}</p>}
      {isLoading && <p role="status">Carregando regras…</p>}
      {rules && (
        <>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await run(
                {
                  action: "phrase",
                  clientId: client,
                  connectionId: connection,
                  campaignId: campaign,
                  phrase,
                },
                "Regra salva.",
              );
              await mutate();
            }}
            className="paid-filter"
          >
            <label>
              Conexão
              <select
                required
                value={connection}
                onChange={(e) => setConnection(e.target.value)}
              >
                <option value="">Selecione</option>
                {rules.connections.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Campanha
              <select
                required
                value={campaign}
                onChange={(e) => setCampaign(e.target.value)}
              >
                <option value="">Selecione</option>
                {campaigns.map((c) => (
                  <option key={c.campaign_id} value={c.campaign_id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Mensagem inicial
              <input
                required
                minLength={5}
                maxLength={300}
                value={phrase}
                onChange={(e) => setPhrase(e.target.value)}
              />
            </label>
            <Button
              disabled={pending || !campaign || !connection}
              type="submit"
            >
              Salvar regra
            </Button>
          </form>
          {rules.rules.map((r) => (
            <div className="paid-row" key={r.id}>
              <div>
                <strong>{r.phrase}</strong>
                <p>
                  {
                    rules.connections.find((c) => c.id === r.connection_id)
                      ?.name
                  }{" "}
                  ·{" "}
                  {campaigns.find((c) => c.campaign_id === r.campaign_id)
                    ?.name ?? r.campaign_id}
                </p>
              </div>
              <Button
                size="sm"
                variant="outline"
                disabled={pending}
                onClick={async () => {
                  await run(
                    { action: "removePhrase", clientId: client, ruleId: r.id },
                    "Regra removida.",
                  );
                  await mutate();
                }}
              >
                Remover
              </Button>
            </div>
          ))}
        </>
      )}
    </Card>
  );
}
