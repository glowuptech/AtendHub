"use client";
import { useRef, useState } from "react";
import useSWR from "swr";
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
}: {
  conversation: InboxConversation;
  onDone: (id: string, action?: "close" | "resume" | "transfer") => Promise<void>;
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
    <div className="space-y-2">
      {conversation.transferredToId ? (
        <Button size="sm" variant="outline" onClick={() => void onDone(conversation.transferredToId!, "transfer")}>
          Abrir conversa de destino
        </Button>
      ) : (
        <>
          {conversation.mine && (
            <Button size="sm" variant="outline" disabled={busy}
              onClick={() => change(conversation.status === "closed" ? "resume" : "close")}>
              {conversation.status === "closed" ? "Reabrir atendimento" : "Encerrar atendimento"}
            </Button>
          )}
          <TransferEpisode key={conversation.id} conversation={conversation} onDone={onDone} />
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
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

function TransferEpisode({ conversation, onDone }: {
  conversation: InboxConversation;
  onDone: (id: string, action?: "close" | "resume" | "transfer") => Promise<void>;
}) {
  const url = `/api/inbox/conversations/${conversation.id}/transfer`;
  const [options, setOptions] = useState<TransferOptions | null>(null);
  const [ownerId, setOwnerId] = useState("");
  const [connectionId, setConnectionId] = useState("");
  const [moving, setMoving] = useState(false);
  const [failure, setFailure] = useState("");
  const submitLock = useRef(false);

  async function open() {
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
      setOptions(null);
      setOwnerId("");
      setConnectionId("");
      await onDone(result.id, "transfer");
    } catch (error) { setFailure((error as Error).message); }
    finally { submitLock.current = false; setMoving(false); }
  }

  return (
    <div className="space-y-2">
      {!options && <Button size="sm" variant="outline" disabled={moving} onClick={open}>Transferir atendimento</Button>}
      {options && (
        <>
          <label className="block">Responsável pelo lead
            <select value={ownerId} onChange={event => setOwnerId(event.target.value)} disabled={moving}>
              <option value="">Manter {conversation.ownerName || "responsável atual"}</option>
              {options.owners.filter(owner => owner.id !== conversation.ownerId)
                .map(owner => <option key={owner.id} value={owner.id}>{owner.name}</option>)}
            </select>
          </label>
          <label className="block">Número de WhatsApp
            <select value={connectionId} onChange={event => setConnectionId(event.target.value)} disabled={moving}>
              <option value="">Manter {conversation.connection.name}</option>
              {options.connections.filter(connection => connection.id !== conversation.connection.id)
                .map(connection => <option key={connection.id} value={connection.id}>{connection.name} · +{connection.phone}</option>)}
            </select>
          </label>
          {connectionId && <p>O histórico fica no número anterior. As próximas mensagens saem pelo número escolhido.</p>}
          <Button size="sm" disabled={moving || (!ownerId && !connectionId)} onClick={apply}>
            {moving ? "Transferindo…" : "Confirmar transferência"}
          </Button>
          <Button size="sm" variant="ghost" disabled={moving} onClick={() => { setOptions(null); setOwnerId(""); setConnectionId(""); }}>
            Cancelar
          </Button>
        </>
      )}
      {failure && <p role="alert">{failure}</p>}
    </div>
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
