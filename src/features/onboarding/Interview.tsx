"use client";
import { useEffect, useState } from "react";
import useSWR from "swr";
import { Card } from "@/components/layout/shared";
import { Button } from "@/components/ui/button";
import { onboardingSections } from "./questions";

import { loadOnboarding, type Saved } from "./records";
export function Interview({
  clientId,
  initialSection,
  portal = false,
}: {
  clientId: string;
  portal?: boolean;
  initialSection?: string;
}) {
  const url = portal
    ? "/portal-data/onboarding"
    : `/api/clients/${clientId}/onboarding`;
  const { data, error, mutate } = useSWR(url, loadOnboarding, {
    revalidateOnFocus: false,
  });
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
        <p role="status">Carregando entrevista…</p>
      </Card>
    );
  return (
    <Editor
      portal={portal}
      initial={data}
      initialSection={initialSection}
      url={url}
      onSaved={(items) => void mutate(items, false)}
    />
  );
}

function Editor({
  initial,
  initialSection,
  url,
  onSaved,
  portal,
}: {
  initial: Saved[];
  portal: boolean;
  initialSection?: string;
  url: string;
  onSaved: (items: Saved[]) => void;
}) {
  const [records, setRecords] = useState(initial);
  const [index, setIndex] = useState(() => {
    const requested = onboardingSections.findIndex(
      (s) => s.id === initialSection,
    );
    if (requested >= 0) return requested;
    const first = onboardingSections.findIndex(
      (s) =>
        !s.questions.every((_, i) =>
          initial.find((r) => r.section === s.id)?.answers[i]?.trim(),
        ),
    );
    return Math.max(0, first);
  });
  const section = onboardingSections[index];
  const current = records.find((record) => record.section === section.id);
  const [draft, setDraft] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const received = useSWR(
    portal ? null : url + "/contributions",
    loadOnboarding,
  );
  const contribution = received.data?.find((r) => r.section === section.id);
  const answers = draft ?? current?.answers ?? section.questions.map(() => "");
  useEffect(() => {
    if (!draft) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [draft]);
  async function save(next = index) {
    setMessage("");
    if (draft) {
      setBusy(true);
      try {
        const response = await fetch(url, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            section: section.id,
            answers,
            revision: current?.revision ?? 0,
          }),
        });
        const body = await response.json();
        if (!response.ok) throw new Error(body.error);
        const record = {
          section: section.id,
          answers: answers.map((v) => v.trim()),
          revision: body.revision,
        };
        const updated = [
          ...records.filter((r) => r.section !== section.id),
          record,
        ];
        setRecords(updated);
        onSaved(updated);
        setDraft(null);
        setMessage(
          portal
            ? "Respostas salvas e disponíveis para a gestão revisar."
            : "Rascunho salvo.",
        );
      } catch (err) {
        setMessage(
          err instanceof Error
            ? err.message
            : "Falha ao salvar. Tente novamente.",
        );
        return;
      } finally {
        setBusy(false);
      }
    }
    setIndex(next);
  }
  return (
    <Card title="Onboarding da clínica">
      <label>
        Seção da entrevista
        <select
          disabled={busy}
          value={index}
          onChange={(e) => void save(Number(e.target.value))}
        >
          {onboardingSections.map((s, i) => (
            <option key={s.id} value={i}>
              {i + 1}. {s.title} ·{" "}
              {records.find((r) => r.section === s.id)?.answers.filter(Boolean)
                .length ?? 0}
              /{s.questions.length}
            </option>
          ))}
        </select>
      </label>
      <h3>{section.title}</h3>
      <p className="muted">{section.hint}</p>
      {portal && (
        <p>
          As respostas salvas são compartilhadas com a gestão da clínica por
          seção.
        </p>
      )}
      {!portal && received.error && (
        <p role="alert">
          Falha ao consultar respostas do portal.{" "}
          <Button variant="ghost" onClick={() => received.mutate()}>
            Tentar novamente
          </Button>
        </p>
      )}
      {contribution && (
        <details>
          <summary>
            Revisar respostas da clínica · versão {contribution.revision}
          </summary>
          {section.questions.map(
            (q, i) =>
              contribution.answers[i] && (
                <article key={q}>
                  <strong>{q}</strong>
                  <p style={{ whiteSpace: "pre-wrap" }}>
                    {contribution.answers[i]}
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={busy || answers[i] === contribution.answers[i]}
                    onClick={() =>
                      setDraft(
                        answers.map((v, j) =>
                          j === i ? contribution.answers[i] : v,
                        ),
                      )
                    }
                  >
                    Usar na entrevista
                  </Button>
                </article>
              ),
          )}
        </details>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <fieldset disabled={busy} className="grid gap-4 border-0 p-0">
          {section.questions.map((q, i) => (
            <label key={q}>
              {q}
              <textarea
                rows={3}
                maxLength={4000}
                value={answers[i]}
                onChange={(e) =>
                  setDraft(
                    answers.map((v, j) => (j === i ? e.target.value : v)),
                  )
                }
              />
            </label>
          ))}
        </fieldset>
        <div className="tabs">
          <Button type="submit" disabled={busy || !draft}>
            {busy ? "Salvando…" : "Salvar rascunho"}
          </Button>
          {index + 1 < onboardingSections.length && (
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => void save(index + 1)}
            >
              Continuar
            </Button>
          )}
        </div>
        <p role="status">
          {message || (draft ? "Alterações pendentes de salvamento." : "")}
        </p>
      </form>
    </Card>
  );
}
