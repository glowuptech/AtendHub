"use client";
import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { UserRoundX } from "lucide-react";
import { mutate } from "swr";
import { Button } from "@/components/ui/button";
import { ScheduleDialog } from "@/features/appointments/components/weekly";

export function DisqualifyLead({ leadId, name, action, onOpen, onDone }: {
  leadId: string;
  name: string;
  action: "discard" | "disqualify";
  onOpen?: () => void;
  onDone: () => Promise<void> | void;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const locked = useRef(false);
  const discard = action === "discard";
  const label = discard ? "Descartar lead" : "Desqualificar lead";

  function close() {
    if (locked.current) return;
    setOpen(false);
    setReason("");
    setError("");
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (locked.current || (!discard && !reason.trim())) return;
    locked.current = true;
    setSaving(true);
    setError("");
    try {
      const response = await fetch(`/api/leads/${leadId}/disqualify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, reason: reason.trim() }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error ?? "Não foi possível desqualificar o lead.");
      setOpen(false);
      setReason("");
      await Promise.allSettled([
        mutate("/api/leads?stage=new&format=queue-summary"),
        Promise.resolve().then(onDone),
      ]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível concluir a ação.");
    } finally {
      locked.current = false;
      setSaving(false);
    }
  }

  const launch = () => { onOpen?.(); setOpen(true); };
  return (
    <>
      {!onOpen ? (
        <Button size="sm" variant="outline" onClick={launch}><UserRoundX size={15} />{label}</Button>
      ) : (
        <button type="button" onClick={launch}><UserRoundX size={15} />{label}</button>
      )}
      {open && createPortal(
        <ScheduleDialog title={label} onClose={close}>
          <form onSubmit={submit} className="space-y-3">
            <p><strong>{name}</strong> sairá da Fila e do Inbox. O cadastro e o histórico ficam no CRM.</p>
            <label className="grid gap-1">
              {discard ? "Motivo (opcional)" : "Motivo da desqualificação"}
              <textarea value={reason} onChange={event => setReason(event.target.value)}
                maxLength={500} required={!discard} rows={3} disabled={saving} />
            </label>
            {error && <p role="alert">{error}</p>}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" disabled={saving} onClick={close}>Cancelar</Button>
              <Button type="submit" variant="destructive" disabled={saving || (!discard && !reason.trim())}>
                {saving ? "Salvando…" : label}
              </Button>
            </div>
          </form>
        </ScheduleDialog>, document.body,
      )}
    </>
  );
}
