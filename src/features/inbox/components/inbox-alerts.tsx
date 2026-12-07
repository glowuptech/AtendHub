"use client";
import { Bell } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { InboxConversation } from "../model";
import { newArrivals } from "../services/arrival";

export function UnreadBadge({
  count,
  label = "mensagens não lidas",
}: {
  count: number;
  label?: string;
}) {
  return count > 0 ? (
    <b
      className="inline-grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1.5 text-xs text-primary-foreground"
      aria-label={count + " " + label}
    >
      {count > 99 ? "99+" : count}
    </b>
  ) : null;
}
const soundKey = "atendhub.inbox.sound";
const notifyKey = "atendhub.inbox.desktop";
function preference(key: string) {
  try {
    return localStorage.getItem(key) === "on";
  } catch {
    return false;
  }
}
function remember(key: string, on: boolean) {
  try {
    localStorage.setItem(key, on ? "on" : "off");
  } catch {
    /* Current tab still applies the choice. */
  }
}
export function InboxAlerts({
  conversations,
  unread,
  queue,
}: {
  conversations?: InboxConversation[];
  unread: number;
  queue?: {
    id: string;
    stage_entered_at?: string | null;
    queue_entered_at: string;
  }[];
}) {
  const previous = useRef<InboxConversation[] | undefined>(undefined);
  const previousQueue = useRef<Set<string> | undefined>(undefined);
  const [soundBlocked, setSoundBlocked] = useState(false);
  const audio = useRef<HTMLAudioElement>(null);
  const [sound, setSound] = useState(false);
  const [desktop, setDesktop] = useState(false);
  const [notice, setNotice] = useState("");
  useEffect(() => {
    setSound(preference(soundKey));
    setDesktop(
      preference(notifyKey) &&
        "Notification" in window &&
        Notification.permission === "granted",
    );
  }, []);
  useEffect(() => {
    if (!unread) return;
    const title = document.title;
    const next = "(" + unread + ") " + title;
    document.title = next;
    return () => {
      if (document.title === next) document.title = title;
    };
  }, [unread]);
  useEffect(() => {
    const incoming = conversations
      ? newArrivals(previous.current, conversations)
      : [];
    if (conversations) previous.current = conversations;
    let queued = false;
    if (queue) {
      const entries = new Set(
        queue.map((lead) =>
          JSON.stringify([
            lead.id,
            lead.stage_entered_at ?? lead.queue_entered_at,
          ]),
        ),
      );
      const known = previousQueue.current;
      queued = Boolean(
        known && [...entries].some((entry) => !known.has(entry)),
      );
      previousQueue.current = entries;
    }
    if ((incoming.length || queued) && sound && audio.current) {
      audio.current.currentTime = 0;
      void audio.current
        .play()
        .then(() => setSoundBlocked(false))
        .catch(() => {
          setSoundBlocked(true);
          setNotice(
            "Seu navegador pediu uma interação. Clique em Ativar som para liberar os alertas.",
          );
        });
    }
    if (!incoming.length) return;
    if (
      desktop &&
      "Notification" in window &&
      Notification.permission === "granted"
    ) {
      try {
        const alert = new Notification("AtendHub · Nova mensagem no Inbox", {
          body: "Abra o Inbox para consultar.",
          tag: "atendhub-inbox",
          silent: true,
        });
        alert.onclick = () => {
          window.focus();
          window.location.assign(
            "/app/inbox?leadId=" + encodeURIComponent(incoming[0].leadId),
          );
          alert.close();
        };
      } catch {
        setNotice("Este navegador não conseguiu exibir o aviso de mensagem.");
      }
    }
  }, [conversations, queue, sound, desktop]);
  async function testSound() {
    try {
      if (!audio.current) return;
      audio.current.currentTime = 0;
      await audio.current.play();
      setSound(true);
      setSoundBlocked(false);
      remember(soundKey, true);
      setNotice("Som ativado.");
    } catch {
      setNotice(
        "O navegador bloqueou o áudio. Confira a permissão de som do site.",
      );
    }
  }
  async function toggleDesktop() {
    if (desktop) {
      setDesktop(false);
      remember(notifyKey, false);
      return;
    }
    if (!("Notification" in window)) {
      setNotice("Este navegador não oferece notificações nesta página.");
      return;
    }
    try {
      const granted = (await Notification.requestPermission()) === "granted";
      setDesktop(granted);
      remember(notifyKey, granted);
      setNotice(
        granted
          ? "Avisos do navegador ativados."
          : "Para receber avisos, permita notificações nas configurações do site.",
      );
    } catch {
      setNotice("O navegador não permitiu ativar as notificações.");
    }
  }
  return (
    <details className="relative">
      <summary
        className="flex cursor-pointer list-none items-center gap-1 p-1.5"
        aria-label={`Notificações do Inbox, ${unread} mensagens não lidas`}
      >
        <Bell size={18} />
        {soundBlocked && (
          <span aria-label="Áudio bloqueado" title="Abra para ativar o som">
            !
          </span>
        )}
        <UnreadBadge count={unread} />
      </summary>
      <div className="fixed right-3 top-14 z-[60] grid gap-2.5 rounded-[0.7rem] border border-[var(--border-subtle)] bg-background p-3.5 text-foreground shadow-[0_0.5rem_1.5rem_#20243524] sm:absolute sm:inset-auto sm:right-0 sm:top-full sm:w-[min(17rem,85vw)]">
        <strong>Notificações do Inbox e da fila</strong>
        <a className="cursor-pointer text-left" href="/app/fila">
          Fila de atendimento · {queue?.length ?? 0} novos
        </a>
        <a className="cursor-pointer text-left" href="/app/inbox">
          {unread
            ? `Abrir Inbox · ${unread} não lidas`
            : "Abrir Inbox · nenhuma não lida"}
        </a>
        <button
          className="cursor-pointer text-left"
          type="button"
          onClick={testSound}
        >
          {sound && !soundBlocked ? "Testar som" : "Ativar som"}
        </button>
        {sound && (
          <button
            className="cursor-pointer text-left"
            type="button"
            onClick={() => {
              setSound(false);
              setSoundBlocked(false);
              remember(soundKey, false);
              setNotice("Som desativado.");
            }}
          >
            Desativar som
          </button>
        )}
        <button
          className="cursor-pointer text-left"
          type="button"
          onClick={toggleDesktop}
        >
          {desktop
            ? "Desativar avisos do navegador"
            : "Ativar avisos do navegador"}
        </button>
        <small role="status">{notice}</small>
      </div>
      <audio ref={audio} preload="auto" src="/sounds/inbox.mp3" />
    </details>
  );
}
