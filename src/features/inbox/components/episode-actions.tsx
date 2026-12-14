"use client";
import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowRight, ArrowRightLeft, CircleCheck, RotateCcw } from "lucide-react";
import { ScheduleDialog } from "@/features/appointments/components/weekly";
import useSWR from "swr";
import { DisqualifyLead } from "@/features/leads/components/disqualify-lead";
import { Button } from "@/components/ui/button";
import { stageLabels } from "@/components/layout/shared";
import type { InboxConversation } from "../model";

const url = "/api/inbox/episodes";
async function post(value: object): Promise<string> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(value),
  });
  const data = await response.json();
  if (!response.ok || !data.id)
    throw new Error(data.error || "Falha ao atualizar o atendimento.");
  return data.id;
}

export function EpisodeActions({
  conversation,
  onDone,
  placement,
  onOpenDialog,
}: {
  conversation: InboxConversation;
  onDone: (id: string, action?: "close" | "resume" | "transfer") => Promise<void>;
  placement: "primary" | "menu";
  onOpenDialog?: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const request = useRef("");
  async function change(action: "resume" | "close") {
    setBusy(true);
    setError("");
    request.current ||= crypto.randomUUID();
    try {
      const id = await post({
        action,
        id: conversation.id,
        request: request.current,
      });
      await onDone(id, action);
      request.current = "";
    } catch (e) {
      setError(e instanceof Error ? e.message : "Falha na atualização.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      {placement === "primary" ? (
        conversation.transferredToId ? (
          <Button className="inbox-chat-primary" size="sm" aria-label="Abrir conversa de destino" title="Abrir conversa de destino"
            onClick={() => void onDone(conversation.transferredToId!, "transfer")}>
            <ArrowRight size={15} /><span>Abrir destino</span>
          </Button>
        ) : (
          <Button className="inbox-chat-primary" size="sm" disabled={busy} aria-label="Reabrir atendimento" title="Reabrir atendimento"
            onClick={() => void change("resume")}>
            <RotateCcw size={15} /><span>{busy ? "Reabrindo…" : "Reabrir"}</span>
          </Button>
        )
      ) : (
        <>
          <TransferEpisode key={conversation.id} conversation={conversation} onDone={onDone} onOpenDialog={onOpenDialog} />
          {conversation.mine && (
            <DisqualifyLead leadId={conversation.leadId} name={conversation.contactName} action="disqualify"
              onOpen={onOpenDialog} onDone={() => onDone(conversation.id)} />
          )}
          {conversation.mine && conversation.status === "open" && (
            <button type="button" disabled={busy} onClick={() => void change("close")}>
              <CircleCheck size={15} />{busy ? "Encerrando…" : "Encerrar atendimento"}
            </button>
          )}
        </>
      )}
      {error && <p className="inbox-action-error" role="alert">{error}</p>}
    </>
  );
}

type TransferOptions = {
  owners: { id: string; name: string }[];
  connections: { id: string; name: string; phone: string }[];
};

async function transferRequest(url: string, input?: { ownerId?: string; connectionId?: string }) {
  const response = await fetch(url, input ? {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  } : { cache: "no-store" });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? "Não foi possível transferir o atendimento.");
  return result;
}

function TransferEpisode({ conversation, onDone, onOpenDialog }: {
  conversation: InboxConversation;
  onDone: (id: string, action?: "close" | "resume" | "transfer") => Promise<void>;
  onOpenDialog?: () => void;
}) {
  const url = `/api/inbox/conversations/${conversation.id}/transfer`;
  const [isOpen, setIsOpen] = useState(false);
  const [options, setOptions] = useState<TransferOptions | null>(null);
  const [ownerId, setOwnerId] = useState("");
  const [connectionId, setConnectionId] = useState("");
  const [moving, setMoving] = useState(false);
  const [failure, setFailure] = useState("");
  const submitLock = useRef(false);

  async function open() {
    onOpenDialog?.();
    setIsOpen(true);
    setMoving(true);
    setFailure("");
    try { setOptions(await transferRequest(url)); }
    catch (error) { setFailure((error as Error).message); }
    finally { setMoving(false); }
  }

  async function apply() {
    if (submitLock.current || (!ownerId && !connectionId)) return;
    submitLock.current = true;
    setMoving(true);
    setFailure("");
    try {
      const result = await transferRequest(url, {
        ownerId: ownerId || undefined,
        connectionId: connectionId || undefined,
      });
      setIsOpen(false);
      setOptions(null);
      setOwnerId("");
      setConnectionId("");
      await onDone(result.id, "transfer");
    } catch (error) { setFailure((error as Error).message); }
    finally { submitLock.current = false; setMoving(false); }
  }

  function close() {
    if (submitLock.current) return;
    setIsOpen(false);
    setOptions(null);
    setOwnerId("");
    setConnectionId("");
  }

  return (
    <>
      <button type="button" onClick={open}><ArrowRightLeft size={15} />Transferir atendimento</button>
      {isOpen && createPortal(
        <ScheduleDialog title="Transferir atendimento" onClose={close} className="inbox-transfer-dialog">
          <p className="muted">{conversation.contactName} · {conversation.clientName}</p>
          {moving && !options && <p role="status">Carregando opções…</p>}
          {options && (
            <div className="inbox-transfer-fields">
              <label>Responsável pelo lead
                <select value={ownerId} onChange={event => setOwnerId(event.target.value)} disabled={moving}>
                  <option value="">Manter {conversation.ownerName || "responsável atual"}</option>
                  {options.owners.filter(owner => owner.id !== conversation.ownerId)
                    .map(owner => <option key={owner.id} value={owner.id}>{owner.name}</option>)}
                </select>
              </label>
              <label>Número de WhatsApp
                <select value={connectionId} onChange={event => setConnectionId(event.target.value)} disabled={moving}>
                  <option value="">Manter {conversation.connection.name}</option>
                  {options.connections.filter(connection => connection.id !== conversation.connection.id)
                    .map(connection => <option key={connection.id} value={connection.id}>{connection.name} · +{connection.phone}</option>)}
                </select>
              </label>
              {connectionId && <p className="muted">O histórico permanece no número anterior. As próximas mensagens saem pelo número escolhido.</p>}
            </div>
          )}
          {failure && <p role="alert">{failure}</p>}
          <div className="inbox-transfer-footer">
            <Button size="sm" variant="outline" disabled={submitLock.current} onClick={close}>Cancelar</Button>
            <Button size="sm" disabled={!options || moving || (!ownerId && !connectionId)} onClick={apply}>
              {moving && options ? "Transferindo…" : "Confirmar transferência"}
            </Button>
          </div>
        </ScheduleDialog>,
        document.body,
      )}
    </>
  );
}

type Pending = {
  id: string;
  preview: string;
  occurred_at: string;
  candidates: {
    id: string;
    label: string;
    createdAt: string;
    client: string;
    stage: string;
  }[];
};
async function load(): Promise<Pending[]> {
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok)
    throw new Error(
      (await response.json()).error || "Erro ao consultar pendências.",
    );
  return response.json();
}
export function RoutingReview({
  onDone,
}: {
  onDone: (id: string) => Promise<void>;
}) {
  const { data, error, mutate } = useSWR(url, load, { refreshInterval: 15000 });
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  async function route(item: string, lead: string) {
    setBusy(true);
    setProblem("");
    try {
      const id = await post({ action: "route", item, lead });
      await mutate();
      await onDone(id);
    } catch (e) {
      setProblem(e instanceof Error ? e.message : "Erro ao vincular.");
      await mutate();
    } finally {
      setBusy(false);
    }
  }
  if (!error && !data?.length && !problem) return null;
  return (
    <details>
      <summary>
        Escolher atendimento {data?.length ? "(" + data.length + ")" : ""}
      </summary>
      {(error || problem) && <p role="alert">{problem || error.message}</p>}
      {data?.map((item) => (
        <section key={item.id}>
          <p>
            {item.preview || "Mensagem sem texto"} ·{" "}
            {new Date(item.occurred_at).toLocaleString("pt-BR")}
          </p>
          {item.candidates.map((c) => (
            <Button
              key={c.id}
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={() => route(item.id, c.id)}
            >
              {c.label} · {c.client} ·{" "}
              {stageLabels[c.stage as keyof typeof stageLabels] || c.stage} ·{" "}
              {new Date(c.createdAt).toLocaleString("pt-BR")}
            </Button>
          ))}
        </section>
      ))}
    </details>
  );
}
