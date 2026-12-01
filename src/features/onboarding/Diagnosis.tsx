"use client";
import useSWR from "swr";
import { Card, NavButton } from "@/components/layout/shared";
import { Button } from "@/components/ui/button";
import { PublishDiagnosis } from "./PublishDiagnosis";
import { loadOnboarding } from "./records";
import { summarizeInterview } from "./diagnosis";
import styles from "./diagnosis.module.css";

const priorities = [
  {
    id: "services",
    index: 4,
    title: "Confirmar vagas por turno",
    reason:
      "Dimensionar o investimento pela capacidade de receber novos pacientes.",
  },
  {
    id: "goals",
    index: 1,
    title: "Definir orçamento aprovado",
    reason: "Distribuir a verba entre mídia e produção.",
  },
  {
    id: "measurement",
    index: 1,
    title: "Levantar o histórico do funil",
    reason: "Comparar contatos, agendamentos e comparecimentos por origem.",
  },
  {
    id: "audience",
    index: 0,
    title: "Identificar a região de quem agenda",
    reason: "Escolher a área de cobertura da campanha.",
  },
];

export function Diagnosis({
  clientId,
  onEdit,
}: {
  clientId: string;
  onEdit: (section: string) => void;
}) {
  const { data, error, mutate } = useSWR(
    `/api/clients/${clientId}/onboarding`,
    loadOnboarding,
  );
  if (error)
    return (
      <Card>
        <p role="alert">{error.message}</p>
        <Button onClick={() => mutate()}>Tentar novamente</Button>
      </Card>
    );
  if (!data)
    return (
      <Card>
        <p role="status">Carregando diagnóstico…</p>
      </Card>
    );
  const sections = summarizeInterview(data);
  const total = sections.reduce((n, s) => n + s.entries.length, 0);
  const documented = sections.reduce((n, s) => n + s.documented, 0);
  const swot = sections.find((s) => s.id === "swot")!;
  return (
    <div className="profile-information">
      <Card title="Diagnóstico da clínica">
        <p>
          {documented} de {total} perguntas com resposta registrada ·{" "}
          {total - documented} em aberto ou a confirmar
        </p>
        <progress
          aria-label="Cobertura das respostas ao onboarding"
          max={total}
          value={documented}
          className={styles.progress}
        />
      </Card>
      <PublishDiagnosis clientId={clientId} choices={sections.flatMap(s => s.entries.filter(e => e.answer && !e.pending).map(e => ({section:s.title,question:e.question,answer:e.answer})))} />
      <Card title="Decisões para o planejamento">
        <NavButton href={`/app/planejamento-campanhas?clientId=${clientId}`}>Abrir planejamento VIDA</NavButton>
        <div className={styles.grid}>
          {priorities.map((p) => {
            const s = sections.find((row) => row.id === p.id)!;
            const entry = s.entries[p.index];
            return (
              <article className={styles.tile} key={s.id}>
                <small>
                  {entry.answer && !entry.pending
                    ? "Informado pela clínica"
                    : "A confirmar"}
                </small>
                <h3>{p.title}</h3>
                <p>{p.reason}</p>
                {entry.answer && <blockquote>{entry.answer}</blockquote>}
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => onEdit(s.id)}
                >
                  {s.title} · pergunta {p.index + 1}
                </Button>
              </article>
            );
          })}
        </div>
      </Card>
      <Card title="Matriz SWOT">
        <div className={styles.grid}>
          {["Forças", "Fraquezas", "Oportunidades", "Ameaças"].map(
            (label, i) => (
              <article key={label} className={styles.swot}>
                <h3>{label}</h3>
                <p>{swot.entries[i].answer || "A preencher"}</p>
              </article>
            ),
          )}
        </div>
        {swot.entries[4].answer && (
          <p>
            <strong>Prioridade indicada pela clínica</strong>
            <br />
            {swot.entries[4].answer}
          </p>
        )}
        <Button variant="ghost" onClick={() => onEdit("swot")}>
          Revisar análise SWOT
        </Button>
      </Card>
      <Card title="Respostas e lacunas por seção">
        {sections.map((s) => (
          <details className={styles.detail} key={s.id}>
            <summary>
              {s.title} · {s.documented}/{s.entries.length}
            </summary>
            {s.revision && <small>Onboarding · revisão {s.revision}</small>}
            <dl>
              {s.entries.map((e) => (
                <div key={e.question}>
                  <dt>{e.question}</dt>
                  <dd>{e.answer || "A preencher"}</dd>
                </div>
              ))}
            </dl>
            <Button variant="outline" size="sm" onClick={() => onEdit(s.id)}>
              Abrir seção na entrevista
            </Button>
          </details>
        ))}
      </Card>
    </div>
  );
}
