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
  return (
    <>
      {error ? (
        <p role="alert">{error.message}</p>
      ) : !data ? (
        <p>Carregando metas…</p>
      ) : (
        <form onSubmit={save}>
          <div className="goal-fields">
            {(
              [
                ["daily_budget", "Investimento diário (R$)"],
                ["leads", "Cadastros mensais no CRM"],
                ["bookings", "Agendamentos mensais"],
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
                  disabled={!editable}
                  defaultValue={data[key]}
                />
              </label>
            ))}
          </div>
          {editable && (
            <button className="goal-primary" disabled={busy}>
              Salvar metas
            </button>
          )}
          <p role="status">{status}</p>
        </form>
      )}
    </>
  );
}
