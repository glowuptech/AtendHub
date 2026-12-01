"use client";
import { useState } from "react";
import useSWR from "swr";
import { Button } from "@/components/ui/button";
import { PublishedDiagnosis } from "./PublishedDiagnosis";
import type { PublicItem, Publication } from "./publication";

async function read(url: string): Promise<{ publication: Publication | null }> {
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error("Falha ao carregar a versão atual.");
  return res.json();
}
export function PublishDiagnosis({
  clientId,
  choices,
}: {
  clientId: string;
  choices: PublicItem[];
}) {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const url = `/api/clients/${clientId}/diagnosis-publication`;
  const { data, error, mutate } = useSWR(open ? url : null, read, {
    revalidateOnFocus: false,
  });
  return (
    <section>
      <Button
        variant="outline"
        onClick={() => {
          setMessage("");
          setOpen(!open);
          if (!open) void mutate();
        }}
      >
        {open ? "Fechar revisão" : "Revisar diagnóstico para o portal"}
      </Button>
      {open &&
        (error ? (
          <p role="alert">{error.message}</p>
        ) : !data ? (
          <p role="status">Carregando versão…</p>
        ) : (
          <Review
            key={data.publication?.revision ?? 0}
            choices={choices}
            previous={data.publication}
            save={async (items) => {
              const res = await fetch(url, {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  revision: data.publication?.revision ?? 0,
                  items,
                }),
              });
              const body = await res.json();
              if (!res.ok) {
                if (res.status === 409) await mutate();
                throw new Error(body.error);
              }
              await mutate(body, false);
              setOpen(false);
              setMessage(
                items.length
                  ? "Diagnóstico publicado no portal."
                  : "Diagnóstico retirado do portal.",
              );
            }}
          />
        ))}
      <p role="status">{message}</p>
    </section>
  );
}
function Review({
  choices,
  previous,
  save,
}: {
  choices: PublicItem[];
  previous: Publication | null;
  save: (items: PublicItem[]) => Promise<void>;
}) {
  const [items, setItems] = useState(previous?.items ?? []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [preview, setPreview] = useState(false);
  const [pick, setPick] = useState("");
  const available = choices.filter(
    (c) =>
      !items.some((i) => i.question === c.question && i.section === c.section),
  );
  async function submit() {
    setBusy(true);
    try {
      await save(items);
    } catch {
      setError(
        "Não foi possível publicar. Confira a versão atual e tente novamente.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <fieldset disabled={busy}>
      <legend>Conteúdo visível ao cliente</legend>
      {!preview && (
        <>
          <label>
            Resposta da entrevista
            <select value={pick} onChange={(e) => setPick(e.target.value)}>
              <option value="">Selecione uma resposta</option>
              {available.map((item) => (
                <option key={item.question} value={item.question}>
                  {item.section} · {item.question}
                </option>
              ))}
            </select>
          </label>
          <Button
            variant="outline"
            disabled={!pick}
            onClick={() => {
              const item = available.find((i) => i.question === pick);
              if (item) setItems([...items, item]);
              setPick("");
            }}
          >
            Incluir na versão
          </Button>
          {items.map((item, i) => (
            <div key={item.question}>
              <label>
                {item.question}
                <textarea
                  rows={3}
                  maxLength={4000}
                  value={item.answer}
                  onChange={(e) =>
                    setItems(
                      items.map((v, j) =>
                        j === i ? { ...v, answer: e.target.value } : v,
                      ),
                    )
                  }
                />
              </label>
              <Button
                variant="ghost"
                onClick={() => setItems(items.filter((_, j) => j !== i))}
              >
                Remover da versão
              </Button>
            </div>
          ))}
        </>
      )}
      {preview &&
        (items.length ? (
          <PublishedDiagnosis items={items} />
        ) : (
          <p>O diagnóstico será retirado do portal.</p>
        ))}
      <Button
        variant="outline"
        disabled={
          (!items.length && !previous?.items.length) ||
          items.some((i) => !i.answer.trim())
        }
        onClick={() => setPreview(!preview)}
      >
        {preview ? "Voltar à edição" : "Visualizar versão"}
      </Button>
      {preview && (
        <Button onClick={submit}>
          {items.length ? "Publicar versão" : "Confirmar retirada"}
        </Button>
      )}
      {error && <p role="alert">{error}</p>}
    </fieldset>
  );
}
