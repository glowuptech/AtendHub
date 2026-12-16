"use client";
import { useState } from "react";
import useSWR from "swr";
import { builtinFonts, fontInfo } from "./fonts";
async function list(url: string): Promise<string[]> {
  const response = await fetch(url);
  if (!response.ok)
    throw new Error("Não foi possível carregar as fontes do cliente.");
  return response.json();
}
export function FontPicker({
  mark,
  clientId,
  value,
  onChange,
}: {
  mark?: React.ReactNode;
  clientId: string;
  value?: string;
  onChange: (value?: string) => void;
}) {
  const url = "/api/clients/" + clientId + "/landing-fonts";
  const { data = [], mutate, error } = useSWR(url, list);
  const [loading, setLoading] = useState(false),
    [message, setMessage] = useState("");
  const keys =
    value && !builtinFonts.includes(value) && !data.includes(value)
      ? [value, ...data]
      : data;
  async function upload(file: File) {
    setMessage("");
    setLoading(true);
    try {
      if (file.size > 4 * 1024 * 1024)
        throw new Error("Escolha um arquivo de até 4 MB.");
      const face = new FontFace("VerificarFonte", await file.arrayBuffer());
      await face.load().catch(() => {
        throw new Error("O navegador não conseguiu ler esta fonte.");
      });
      const form = new FormData();
      form.set("font", file);
      const res = await fetch(url, { method: "POST", body: form });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "Falha ao enviar a fonte.");
      await mutate((rows) => [...new Set([...(rows ?? []), body.key])], {
        revalidate: false,
      });
      setMessage("Fonte adicionada. Selecione-a em Fontes do cliente.");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Falha ao enviar a fonte.");
    } finally {
      setLoading(false);
    }
  }
  return (
    <>
      <label>
        <span>Fonte do elemento{mark}</span>
        <select
          value={value ?? ""}
          onChange={(e) => onChange(e.target.value || undefined)}
        >
          <option value="">Herdar fonte da página</option>
          {keys.length > 0 && (
            <optgroup label="Fontes do cliente">
              {keys.map((k) => (
                <option key={k} value={k}>
                  {fontInfo(k)?.label}
                </option>
              ))}
            </optgroup>
          )}
          <optgroup label="Biblioteca">
            {builtinFonts.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </optgroup>
        </select>
      </label>
      <details>
        <summary>Adicionar fonte do cliente</summary>
        <label>
          Arquivo WOFF2, WOFF, TTF ou OTF · até 4 MB
          <input
            type="file"
            accept=".woff2,.woff,.ttf,.otf"
            disabled={loading}
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) void upload(f);
            }}
          />
        </label>
        {(message || loading || error) && (
          <p aria-live="polite">
            {loading ? "Enviando fonte…" : message || error.message}
          </p>
        )}
      </details>
    </>
  );
}
