"use client";

import { useState } from "react";
import useSWR from "swr";
import { Card, Heading, NavButton } from "@/components/layout/shared";
import { Button } from "@/components/ui/button";
import { localDay } from "@/lib/date-range";
import type { MediaReport, Plan } from "./model";
import { endpoint, requestMedia } from "./transport";
import { CampaignPlanList } from "./campaign-plan-list";
import { VisualPlanning } from "./visual-planning";

export function CampaignPlanning({
  initialClient,
}: {
  initialClient?: string;
}) {
  const [today] = useState(() => localDay(new Date().toISOString()));
  const { data, error, isLoading } = useSWR<MediaReport>(
    `${endpoint}?from=${today}&to=${today}`,
    requestMedia,
    { revalidateOnFocus: false },
  );
  const [selected, setSelected] = useState(initialClient ?? "");
  const [openPlan, setOpenPlan] = useState<Plan | null>(null);
  const client =
    data?.clients.find((c) => c.id === selected) ?? data?.clients[0];

  return (
    <div className="paid-workspace">
      <Heading
        eyebrow="SISTEMA"
        title="Planejamento de campanhas"
        description="Crie um planejamento para o cliente e monte o mapa completo da campanha."
        action={
          <NavButton href="/app/trafego-pago">Ver tráfego pago</NavButton>
        }
      />
      {isLoading && <p role="status">Carregando clientes…</p>}
      {error && (
        <Card>
          <p role="alert">{error.message}</p>
        </Card>
      )}
      {data &&
        !error &&
        (client ? (
          openPlan ? (
            <>
              <Button type="button" variant="outline" onClick={() => setOpenPlan(null)}>
                Voltar aos planejamentos
              </Button>
              <VisualPlanning
                key={openPlan.id}
                client={client}
                plan={openPlan}
                report={data}
              />
            </>
          ) : (
            <>
              <Card>
                <label>
                  Cliente
                  <select
                    value={client.id}
                    onChange={(e) => setSelected(e.target.value)}
                  >
                    {data.clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>
              </Card>
              <CampaignPlanList
                key={client.id}
                client={client}
                canEdit={data.canManage}
                today={today}
                onOpen={setOpenPlan}
              />
            </>
          )
        ) : (
          <Card>
            <p>Nenhum cliente autorizado disponível.</p>
          </Card>
        ))}
    </div>
  );
}
