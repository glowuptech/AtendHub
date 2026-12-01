"use client";
import { useState } from "react";
import useSWR from "swr";
import { Button } from "@/components/ui/button";
import { loadOnboarding } from "@/features/onboarding/records";
import { stageLabels, stages, type Plan } from "./model";
import {
  allocateBudget,
  applyVidaTemplate,
  vidaTemplates,
  type TemplateId,
} from "./vida-templates";

export function VidaStarter({
  plan,
  onApply,
}: {
  plan: Plan;
  onApply: (next: Plan) => void;
}) {
  const [id, setId] = useState<TemplateId>("local");
  const [unit, setUnit] = useState("");
  const [amount, setAmount] = useState("");
  const [useInterview, setUseInterview] = useState(false);
  const { data, error } = useSWR(
    useInterview ? `/api/clients/${plan.clientId}/onboarding` : null,
    loadOnboarding,
  );
  const cents = Math.round(Number(amount) * 100);
  const hasBudget = stages.some((s) => plan.stages[s].budgetCents > 0);
  const valid =
    hasBudget ||
    (Number.isSafeInteger(cents) && cents >= 0 && cents <= 100000000000);
  const budgets = allocateBudget(
    valid && !hasBudget ? cents : 0,
    vidaTemplates[id].weights,
  );
  return (
    <details>
      <summary>Começar com um template VIDA</summary>
      <div className="paid-filter">
        <label>
          Estratégia
          <select
            value={id}
            onChange={(e) => setId(e.target.value as TemplateId)}
          >
            {(Object.keys(vidaTemplates) as TemplateId[]).map((k) => (
              <option key={k} value={k}>
                {vidaTemplates[k].label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Unidade de atendimento
          <input
            maxLength={100}
            value={unit}
            onChange={(e) => setUnit(e.target.value)}
          />
        </label>
        {!hasBudget && (
          <label>
            Verba para o período (R$)
            <input
              type="number"
              min="0"
              step="0.01"
              max="1000000000"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </label>
        )}
      </div>
      <label className="paid-checkbox">
        <input
          type="checkbox"
          checked={useInterview}
          onChange={(e) => setUseInterview(e.target.checked)}
        />
        Usar serviço prioritário, objetivo e região registrados no onboarding
      </label>
      {useInterview &&
        (error ? (
          <p role="alert">{error.message}</p>
        ) : !data ? (
          <p role="status">Consultando entrevista…</p>
        ) : !data.length ? (
          <p>Entrevista em branco. Você pode preencher os campos no plano.</p>
        ) : null)}
      <div className="paid-filter">
        {stages.map((s, i) => (
          <div key={s}>
            <strong>{stageLabels[s]}</strong>
            <p>
              {hasBudget ? "Verba atual" : vidaTemplates[id].weights[i] + "%"} ·{" "}
              {(
                (hasBudget ? plan.stages[s].budgetCents : budgets[i]) / 100
              ).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}
            </p>
          </div>
        ))}
      </div>
      <Button
        type="button"
        variant="outline"
        disabled={!valid || (useInterview && (!data || !!error))}
        onClick={() =>
          onApply(
            applyVidaTemplate(
              plan,
              id,
              useInterview ? (data ?? []) : [],
              unit,
              hasBudget ? 0 : cents,
            ),
          )
        }
      >
        Preencher campos vazios do rascunho
      </Button>
    </details>
  );
}
