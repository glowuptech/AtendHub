"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import useSWR from "swr";
import {
  CalendarPlus,
  Ellipsis,
  ExternalLink,
  UserRound,
  UserPlus,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useClients } from "@/features/clients/hooks";
import {
  WeeklyWorkspace,
  ScheduleDialog,
} from "@/features/appointments/components/weekly";
import { PersistedLeadDetail } from "@/features/leads/components/persisted-lead-detail";
import { RegistrationForm } from "@/features/leads/registration/form";
import { externalUrl } from "@/features/clients/accesses/model";
import { ConversationValue } from "./conversation-value";
import {
  BookingConversationPreview,
  type InboxMessageHistory,
} from "./booking-conversation-preview";
import type { InboxConversation } from "../model";
export type Shortcut = "schedule" | "lead" | "registration" | "value";
export function ChatShortcuts({
  conversation,
  history,
  open,
  onOpen,
  onClose,
  primary,
  management,
  contextButton,
}: {
  conversation: InboxConversation;
  history: InboxMessageHistory;
  open: Shortcut | null;
  onOpen: (value: Shortcut) => void;
  onClose: () => void;
  primary?: ReactNode;
  management?: (closeMenu: () => void) => ReactNode;
  contextButton: ReactNode;
}) {
  const { data: clients, error: clientsError } = useClients();
  const client = clients?.find((c) => c.id === conversation.clientId);
  const endpoint = `/api/clients/${conversation.clientId}/scheduling`;
  const {
    data: scheduling,
    error: schedulingError,
    isLoading,
  } = useSWR<{ url: string; name: string }>(
    endpoint,
    async (url) => {
      const r = await fetch(url, { cache: "no-store" });
      const body = await r.json();
      if (!r.ok)
        throw new Error(body.error ?? "Falha ao consultar agenda externa.");
      return body;
    },
    { revalidateOnFocus: false },
  );
  const [notice, setNotice] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const menu = useRef<HTMLDivElement>(null);
  const menuTrigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!menuOpen) return;
    function closeOutside(event: PointerEvent) {
      if (event.target instanceof Node && !menu.current?.contains(event.target)) setMenuOpen(false);
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setMenuOpen(false);
      menuTrigger.current?.focus();
    }
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [menuOpen]);
  const closeMenu = () => {
    setMenuOpen(false);
    menuTrigger.current?.focus();
  };
  const openShortcut = (value: Shortcut) => {
    closeMenu();
    onOpen(value);
  };
  const validLink =
    scheduling?.url && externalUrl.safeParse(scheduling.url).success;
  const titles = {
    schedule: "Agendar nesta conversa",
    lead: "Ficha do lead",
    registration: "Adicionar informações pessoais",
    value: "Valor do serviço nesta conversa",
  };
  return (
    <>
      <nav className="inbox-chat-shortcuts" aria-label="Atalhos da conversa">
        {primary ?? (
          <Button className="inbox-chat-primary" size="sm" onClick={() => onOpen("schedule")} aria-label="Agendar" title="Agendar">
            <CalendarPlus size={15} />
            <span>Agendar</span>
          </Button>
        )}
        <div className="inbox-actions-menu" ref={menu}>
          <Button
            ref={menuTrigger}
            className="inbox-action-trigger"
            size="icon"
            variant="ghost"
            aria-label="Mais ações"
            aria-expanded={menuOpen}
            title="Mais ações"
            onClick={() => setMenuOpen(previous => !previous)}
          >
            <Ellipsis size={19} />
          </Button>
          <div className="inbox-actions-popup" hidden={!menuOpen} aria-label="Mais ações da conversa">
            <div className="inbox-actions-group">
              <span>Agendamento</span>
              {primary && (
                <button type="button" onClick={() => openShortcut("schedule")}><CalendarPlus size={15} />Agendar</button>
              )}
              {validLink ? (
                <a href={scheduling.url} target="_blank" rel="noopener noreferrer" aria-label="Abrir agendamento externo"
                  title={scheduling.name || "Agenda externa"} onClick={closeMenu}>
                  <ExternalLink size={15} />Agenda externa
                </a>
              ) : (
                <button type="button" disabled={isLoading} onClick={() => {
                  closeMenu();
                  setNotice(schedulingError
                    ? "Não foi possível consultar a agenda externa. Confira o perfil do cliente."
                    : "Cadastre a plataforma na aba Agendamento externo do perfil deste cliente.");
                }}><ExternalLink size={15} />Agenda externa</button>
              )}
            </div>
            <div className="inbox-actions-group">
              <span>Lead</span>
              <button type="button" onClick={() => openShortcut("lead")}><UserRound size={15} />Abrir lead e campos</button>
              <button type="button" onClick={() => openShortcut("registration")}><UserPlus size={15} />Adicionar informações</button>
              <button type="button" onClick={() => openShortcut("value")}><Wallet size={15} />Vincular valor</button>
            </div>
            {management && <div className="inbox-actions-group"><span>Atendimento</span>{management(closeMenu)}</div>}
          </div>
        </div>
        {contextButton}
      </nav>
      {notice && (
        <span className="inbox-shortcut-notice" role="status">
          {notice}
          <button
            type="button"
            onClick={() => setNotice("")}
            aria-label="Fechar aviso"
          >
            ×
          </button>
        </span>
      )}
      {open && (
        <ScheduleDialog
          title={titles[open]}
          onClose={onClose}
          wide={open === "schedule"}
        >
          <p className="muted">
            {conversation.clientName} · {conversation.contactName}
          </p>
          {open === "schedule" ? (
            client ? (
              <WeeklyWorkspace
                clientId={client.id}
                clientName={client.name}
                doctors={client.doctors}
                initialLeadId={conversation.leadId}
                conversationId={conversation.id}
                bookingPreview={
                  <BookingConversationPreview
                    contactName={conversation.contactName}
                    history={history}
                  />
                }
              />
            ) : (
              <p role={clientsError ? "alert" : "status"}>
                {clientsError
                  ? "Não foi possível carregar os profissionais do cliente."
                  : "Carregando agenda do cliente…"}
              </p>
            )
          ) : open === "lead" ? (
            <PersistedLeadDetail id={conversation.leadId} conversationId={conversation.id} embedded />
          ) : open === "registration" ? (
            <RegistrationForm
              leadId={conversation.leadId}
              name={conversation.contactName}
            />
          ) : (
            <ConversationValue conversationId={conversation.id} />
          )}
        </ScheduleDialog>
      )}
    </>
  );
}
