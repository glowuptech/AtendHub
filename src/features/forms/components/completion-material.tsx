"use client";

import { useState } from "react";
import type { FormVersion } from "@/domain/schemas";
import { formMaterialLimit } from "../services/material";

export function CompletionMaterial({ version, change, disabled }: {
  version: FormVersion;
  change: (patch: Partial<FormVersion>) => void;
  disabled?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const material = version.completionDownload;

  async function upload(file: File) {
    setError("");
    if (file.size > formMaterialLimit) {
      setError("O PDF deve ter até 4 MB.");
      return;
    }
    setBusy(true);
    try {
      const body = new FormData();
      body.set("clientId", version.clientId);
      body.set("file", file);
      const response = await fetch("/api/forms/material", { method: "POST", body });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      change({ completionDownload: { path: result.path, name: result.name, label: material?.label ?? "Baixar material" } });
    } catch (error) {
      setError(error instanceof Error ? error.message : "Não foi possível anexar o PDF.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <fieldset disabled={disabled || busy}>
      <legend>Tipo e material de conclusão</legend>
      <label>
        Tipo de formulário
        <select value={version.purpose ?? "registration"} onChange={event => change({
          purpose: event.target.value === "playbook" ? "playbook" : "registration",
        })}>
          <option value="registration">Cadastro</option>
          <option value="playbook">Playbook / material gratuito</option>
        </select>
      </label>
      <label>
        Anexar PDF (até 4 MB)
        <input type="file" accept=".pdf,application/pdf" onChange={event => {
          const file = event.target.files?.[0];
          if (file) void upload(file);
          event.target.value = "";
        }} />
      </label>
      {busy && <p role="status">Anexando PDF…</p>}
      {error && <p role="alert">{error}</p>}
      {material && <>
        <p>{material.name}</p>
        <label>
          Texto do botão de download
          <input maxLength={80} value={material.label} onChange={event => change({
            completionDownload: { ...material, label: event.target.value },
          })} />
        </label>
        <button type="button" onClick={() => change({ completionDownload: undefined })}>Remover PDF</button>
      </>}
    </fieldset>
  );
}
