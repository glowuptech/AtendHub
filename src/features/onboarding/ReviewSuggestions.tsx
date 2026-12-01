"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { Destination, Suggestion } from "./suggestions";

export function ReviewSuggestions({
  clientId,
  destination,
  onUse,
  current,
}: {
  clientId: string;
  destination: Destination;
  onUse: (item: Suggestion) => void;
  current?: (item: Suggestion) => string;
}) {
  const [items, setItems] = useState<Suggestion[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  async function generate() {
    setBusy(true);
    setNotice("");
    setItems([]);
    try {
      const response = await fetch(
        `/api/clients/${clientId}/onboarding/suggestions`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ destination }),
        },
      );
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      setItems(result.items);
      if (!result.items.length)
        setNotice("Nenhuma sugestão com evidência suficiente.");
    } catch (err) {
      setNotice(
        err instanceof Error ? err.message : "Falha ao gerar sugestões.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section aria-label="Sugestões do onboarding">
      <Button
        variant="outline"
        type="button"
        disabled={busy}
        onClick={generate}
      >
        {busy ? "Gerando sugestões…" : "Gerar sugestões do onboarding com IA"}
      </Button>
      {items.map((item) => (
        <article className="card" key={item.key}>
          <h3>{item.label}</h3>
          {current && <p>Atual: {current(item) || "Em branco"}</p>}
          <p>{item.value}</p>
          <small>{item.source}</small>
          <blockquote>{item.evidence}</blockquote>
          <Button
            type="button"
            onClick={() => {
              onUse(item);
              setItems((old) => old.filter((v) => v.key !== item.key));
            }}
          >
            Usar no rascunho
          </Button>
        </article>
      ))}
      <p role="status">{notice}</p>
    </section>
  );
}
