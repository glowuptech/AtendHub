"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { emptyPlan, type Client, type Plan } from "./model";
import { endpoint, requestMedia } from "./transport";

type Props = {
  clients: Client[];
  defaultClientId: string;
  today: string;
  onClose: () => void;
  onCreated: (plan: Plan) => void;
};

export function CampaignCreateDialog({ clients, defaultClientId, today, onClose, onCreated }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [clientId, setClientId] = useState(defaultClientId);
  const [name, setName] = useState("");
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState("");

  useEffect(() => {
    const opener = document.activeElement;
    const dialog = ref.current;
    dialog?.showModal();
    return () => {
      dialog?.close();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setFailure("");
    try {
      const saved = await requestMedia<Plan>(endpoint, {
        action: "plan",
        plan: { ...emptyPlan(clientId, today), name: name.trim() },
      });
      onCreated(saved);
    } catch (cause) {
      setFailure(cause instanceof Error ? cause.message : "Não foi possível criar a campanha.");
      setPending(false);
    }
  }

  return (
    <dialog
      ref={ref}
      className="schedule-dialog"
      aria-label="Criar campanha"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <div className="section-caption">
        <div>
          <p className="eyebrow">NOVA CAMPANHA</p>
          <h2>Criar campanha</h2>
        </div>
        <Button type="button" size="icon" variant="ghost" aria-label="Fechar janela" onClick={onClose}>
          <X size={18} />
        </Button>
      </div>
      <form onSubmit={submit} className="form-stack">
        <label>
          Cliente
          <select required value={clientId} onChange={(event) => setClientId(event.target.value)}>
            {clients.map((client) => (
              <option key={client.id} value={client.id}>
                {client.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Nome da campanha
          <input
            required
            minLength={2}
            maxLength={150}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        {failure && <p role="alert" className="error-text">{failure}</p>}
        <div className="dialog-actions">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" disabled={pending || !clientId || name.trim().length < 2}>
            {pending ? "Criando…" : "Criar e abrir mapa"}
          </Button>
        </div>
      </form>
    </dialog>
  );
}
