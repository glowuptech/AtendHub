"use client";

import { useRef, useState } from "react";
import { ImagePlus, Trash2, X, ZoomIn } from "lucide-react";
import useSWR from "swr";
import { Card } from "@/components/layout/shared";
import { Button } from "@/components/ui/button";

type Reference = { id: string; url: string };
const limit = 12;
const maxBytes = 4 * 1024 * 1024;
const imageTypes = ["image/jpeg", "image/png", "image/webp"];

async function requireSuccess(response: Response) {
  if (response.ok) return;
  const body = await response.json().catch(() => null);
  throw new Error(body?.error ?? "Não foi possível alterar as referências.");
}

export function BrandReferences({ clientId }: { clientId: string }) {
  const url = `/api/clients/${encodeURIComponent(clientId)}/onboarding/brand-references`;
  const { data, error, isLoading, mutate } = useSWR<Reference[]>(url, async (path: string) => {
    const response = await fetch(path);
    await requireSuccess(response);
    return response.json();
  });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [preview, setPreview] = useState<{ reference: Reference; index: number } | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const count = data?.length ?? 0;

  async function upload(files: File[]) {
    if (!files.length || busy) return;
    if (files.length > limit - count) {
      setMessage(`Você pode adicionar mais ${limit - count} imagem(ns).`);
      return;
    }
    if (files.some(file => !imageTypes.includes(file.type) || !file.size || file.size > maxBytes)) {
      setMessage("Escolha imagens JPG, PNG ou WebP de até 4 MB cada.");
      return;
    }
    setBusy(true);
    setMessage("");
    let uploaded = 0;
    try {
      for (const file of files) {
        const body = new FormData();
        body.set("image", file);
        await requireSuccess(await fetch(url, { method: "POST", body }));
        uploaded++;
      }
    } catch (error) {
      const detail = error instanceof Error ? error.message : "O envio falhou.";
      setMessage(uploaded ? `${uploaded} de ${files.length} imagens foram adicionadas. ${detail}` : detail);
    } finally {
      try { await mutate(); } finally { setBusy(false); }
    }
  }

  async function remove(reference: Reference) {
    if (!window.confirm("Remover esta referência da identidade visual?")) return;
    setBusy(true);
    setMessage("");
    try {
      await requireSuccess(await fetch(`${url}?id=${encodeURIComponent(reference.id)}`, { method: "DELETE" }));
      await mutate();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Não foi possível remover a referência.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title="Referências de identidade visual">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p>Adicione artes aprovadas, logos e fotos autorizadas deste cliente.</p>
          <p className="muted">JPG, PNG ou WebP, até 4 MB por imagem · {count} de {limit} referências</p>
        </div>
        <Button type="button" variant="outline" disabled={busy || isLoading || Boolean(error) || count >= limit}
          onClick={() => picker.current?.click()}>
          <ImagePlus size={17} aria-hidden="true" /> Adicionar imagens
        </Button>
        <input ref={picker} type="file" accept={imageTypes.join(",")} multiple hidden
          aria-label="Anexar referências de identidade visual"
          onChange={event => {
            const files = Array.from(event.target.files ?? []);
            event.target.value = "";
            void upload(files);
          }} />
      </div>
      {isLoading && <p role="status">Carregando referências…</p>}
      {busy && <p role="status">Atualizando referências…</p>}
      {(message || error) && <p role="alert">{message || error.message}</p>}
      {error && <Button type="button" variant="outline" onClick={() => void mutate()}>Tentar novamente</Button>}
      <div className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(min(100%,11rem),1fr))]">
        {data?.map((reference, index) => (
          <article key={reference.id} className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <button type="button" className="relative block aspect-[4/5] w-full cursor-zoom-in bg-slate-50"
              aria-label={`Ampliar referência ${index + 1}`}
              onClick={() => {
                setPreview({ reference, index });
                dialog.current?.showModal();
              }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={reference.url} alt="" loading="lazy" className="h-full w-full object-contain" />
              <span className="absolute right-2 top-2 rounded-full bg-white p-2 text-slate-700 shadow-sm">
                <ZoomIn size={17} aria-hidden="true" />
              </span>
            </button>
            <div className="flex justify-center border-t border-slate-100 p-2">
              <Button type="button" variant="ghost" size="sm" disabled={busy}
                aria-label={`Remover referência ${index + 1}`}
                onClick={() => void remove(reference)}>
                <Trash2 size={14} aria-hidden="true" /> Remover
              </Button>
            </div>
          </article>
        ))}
      </div>
      <dialog ref={dialog} onClose={() => setPreview(null)} aria-labelledby="brand-reference-preview"
        className="m-auto w-[min(92vw,56rem)] max-w-none rounded-2xl bg-white p-4 shadow-xl backdrop:bg-slate-950/55">
        {preview && <>
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 id="brand-reference-preview">Referência de identidade visual {preview.index + 1}</h3>
            <Button type="button" variant="ghost" size="icon" aria-label="Fechar prévia" onClick={() => dialog.current?.close()}>
              <X size={18} aria-hidden="true" />
            </Button>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={preview.reference.url} alt={`Referência de identidade visual ${preview.index + 1}`}
            className="mx-auto max-h-[72dvh] max-w-full object-contain" />
        </>}
      </dialog>
    </Card>
  );
}
