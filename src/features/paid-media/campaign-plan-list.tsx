"use client";

import { useState, type FormEvent } from "react";
import useSWR from "swr";
import { Card } from "@/components/layout/shared";
import { Button } from "@/components/ui/button";
import { emptyPlan, type Client, type Plan } from "./model";
import { endpoint, requestMedia } from "./transport";

const statusLabel = {
  draft: "Rascunho",
  approved: "Aprovado",
} as const;

export function CampaignPlanList({
  client,
  canEdit,
  today,
  onOpen,
}: {
  client: Client;
  canEdit: boolean;
  today: string;
  onOpen: (plan: Plan) => void;
}) {
  const key = `${endpoint}?kind=plans&clientId=${client.id}`;
  const { data, error, isLoading, mutate } = useSWR<Plan[]>(key, requestMedia, {
    revalidateOnFocus: false,
  });
  const [name, setName] = useState("");
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState("");
  const plans = data?.filter((plan) => plan.status !== "archived") ?? [];

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !canEdit) return;
    setPending(true);
    setFailure("");
    try {
      const saved = await requestMedia<Plan>(endpoint, {
        action: "plan",
        plan: { ...emptyPlan(client.id, today), name: name.trim() },
      });
      await mutate(
        (rows) => [saved, ...(rows ?? []).filter((row) => row.id !== saved.id)],
        { revalidate: false },
      );
      setName("");
      onOpen(saved);
    } catch (cause) {
      setFailure(
        cause instanceof Error ? cause.message : "Não foi possível criar o planejamento.",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <Card title="Planejamentos do cliente">
      {canEdit && (
        <form onSubmit={create} className="paid-filter">
          <label>
            Nome do planejamento
            <input
              value={name}
              minLength={2}
              maxLength={150}
              required
              disabled={pending}
              onChange={(event) => setName(event.target.value)}
            />
          </label>
          <Button type="submit" disabled={pending || name.trim().length < 2}>
            {pending ? "Criando…" : "Criar e abrir mapa"}
          </Button>
        </form>
      )}
      {failure && <p role="alert">{failure}</p>}
      {isLoading && <p role="status">Carregando planejamentos…</p>}
      {error && <p role="alert">{error.message}</p>}
      {data && !plans.length && <p>Nenhum planejamento criado para este cliente.</p>}
      <ul>
        {plans.map((plan) => (
          <li key={plan.id} className="paid-row">
            <span>
              {plan.name} · {statusLabel[plan.status as keyof typeof statusLabel] ?? plan.status}
            </span>
            <Button type="button" variant="outline" onClick={() => onOpen(plan)}>
              Abrir mapa
            </Button>
          </li>
        ))}
      </ul>
    </Card>
  );
}
