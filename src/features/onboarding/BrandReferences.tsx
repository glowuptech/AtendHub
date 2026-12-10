"use client";

import { useState } from "react";
import useSWR from "swr";
import { Card } from "@/components/layout/shared";
import { Button } from "@/components/ui/button";

type Reference = { id: string; url: string };

export function BrandReferences({ clientId }: { clientId: string }) {
  const url = `/api/clients/${encodeURIComponent(clientId)}/onboarding/brand-references`;
  const { data, error, isLoading, mutate } = useSWR<Reference[]>(url, async (path: string) => {
    const response = await fetch(path);
    const body = await response.json();
    if (!response.ok) throw new Error(body.error);
    return body;
  });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function update(path: string, options: RequestInit) {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(path, options);
      if (!response.ok) throw new Error((await response.json()).error);
      await mutate();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Não foi possível alterar as referências.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card title="Referências de identidade visual">
      <p>Adicione artes aprovadas, logos e fotos autorizadas para orientar os criativos deste cliente.</p>
      <label>
        Anexar referência (JPG, PNG ou WebP, até 4 MB)
        <input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy || isLoading || Boolean(error) || (data?.length ?? 0) >= 12}
          onChange={event => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (!file) return;
            const body = new FormData();
            body.set("image", file);
            void update(url, { method: "POST", body });
          }} />
      </label>
      {isLoading && <p role="status">Carregando referências…</p>}
      {busy && <p role="status">Atualizando referências…</p>}
      {(message || error) && <p role="alert">{message || error.message}</p>}
      {error && <Button type="button" variant="outline" onClick={() => void mutate()}>Tentar novamente</Button>}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {data?.map((reference, index) => (
          <div key={reference.id}>
            {/* Private Storage URLs expire and are not persisted in the browser. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={reference.url} alt={`Referência de identidade visual ${index + 1}`}
              loading="lazy" className="aspect-square w-full rounded object-contain" />
            <Button type="button" variant="outline" disabled={busy}
              aria-label={`Remover referência ${index + 1}`}
              onClick={() => {
                if (!window.confirm("Remover esta referência da identidade visual?")) return;
                void update(`${url}?id=${encodeURIComponent(reference.id)}`, { method: "DELETE" });
              }}>Remover</Button>
          </div>
        ))}
      </div>
    </Card>
  );
}
