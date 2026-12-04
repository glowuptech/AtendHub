import { useState, type FormEvent } from "react";
import useSWR from "swr";
import { Card } from "@/components/layout/shared";
import { Button } from "@/components/ui/button";
import { endpoint, requestMedia } from "./transport";
import { percent, money } from "./format";
import { percentage } from "./metrics";
import { localDay } from "@/lib/date-range";

type Goals = {
  daily_budget: number;
  leads: number;
  bookings: number;
  configured: number;
  series: Record<string, { leads: number; bookings: number }>;
};
export function useGoals(month: string, clientId: string) {
  return useSWR<Goals>(
    endpoint +
      "?" +
      new URLSearchParams({
        kind: "goals",
        month,
        ...(clientId ? { clientId } : {}),
      }),
    requestMedia,
    { revalidateOnFocus: false },
  );
}
export function GoalPanel({
  month,
  clientId,
  editable = false,
}: {
  month: string;
  clientId: string;
  editable?: boolean;
}) {
  const { data, error, mutate } = useGoals(month, clientId);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fields = new FormData(e.currentTarget);
    setBusy(true);
    try {
      await requestMedia(endpoint, {
        action: "goals",
        month,
        clientId,
        daily_budget: Number(fields.get("daily_budget")),
        leads: Number(fields.get("leads")),
        bookings: Number(fields.get("bookings")),
      });
      await mutate();
      setStatus("Metas salvas.");
    } catch (e) {
      setStatus(e instanceof Error ? e.message : "Falha ao salvar.");
    } finally {
      setBusy(false);
    }
  }
  const days = new Date(
    Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0),
  ).getUTCDate();
  const today = localDay(new Date().toISOString());
  let booked = 0,
    leads = 0;
  const points = [0];
  for (let d = 1; d <= days; d++) {
    const day = month.slice(0, 8) + String(d).padStart(2, "0");
    if (day > today) break;
    booked += data?.series?.[day]?.bookings ?? 0;
    leads += data?.series?.[day]?.leads ?? 0;
    points.push(booked);
  }
  const max = Math.max(1, data?.bookings ?? 0, booked);
  return (
    <Card title={"Metas · " + month.slice(0, 7).split("-").reverse().join("/")}>
      {error ? (
        <p role="alert">{error.message}</p>
      ) : !data ? (
        <p>Carregando metas…</p>
      ) : (
        <>
          {editable && (
            <form onSubmit={save} className="paid-filter">
              {(
                [
                  ["daily_budget", "Investimento diário (R$)"],
                  ["leads", "Cadastros no mês"],
                  ["bookings", "Agendamentos no mês"],
                ] as const
              ).map(([key, label]) => (
                <label key={key}>
                  {label}
                  <input
                    type="number"
                    name={key}
                    required
                    min="0"
                    step={key === "daily_budget" ? ".01" : "1"}
                    defaultValue={data[key]}
                  />
                </label>
              ))}
              <Button disabled={busy}>Salvar metas</Button>
            </form>
          )}
          {status && <p role="status">{status}</p>}
          {data.configured ? (
            <>
              <p>
                <strong>
                  {booked} de {data.bookings} agendamentos
                </strong>{" "}
                · {percent(percentage(booked, data.bookings))}
              </p>
              <svg
                viewBox="0 0 500 92"
                style={{ width: "100%", maxHeight: 112 }}
                role="img"
                aria-label="Agendamentos acumulados e meta mensal proporcional"
              >
                <line
                  x1="2"
                  y1="88"
                  x2="498"
                  y2={88 - (84 * data.bookings) / max}
                  stroke="#92889e"
                  strokeDasharray="5 4"
                />
                <polyline
                  points={points
                    .map(
                      (v, i) =>
                        2 + (496 * i) / days + "," + (88 - (84 * v) / max),
                    )
                    .join(" ")}
                  stroke="#29836a"
                  strokeWidth="3"
                  fill="none"
                />
              </svg>
              <small>Agendamentos acumulados · meta tracejada</small>
              <p>
                {leads} de {data.leads} cadastros ·{" "}
                {percent(percentage(leads, data.leads))} · Investimento diário
                previsto {money(data.daily_budget, "BRL")}
              </p>
            </>
          ) : (
            <p>Nenhuma meta definida para este mês.</p>
          )}
        </>
      )}
    </Card>
  );
}
