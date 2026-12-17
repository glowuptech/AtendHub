import { z } from "zod";
import { localDay, shiftDay, daysBetween } from "@/lib/date-range";
export { localDay };
export const calendarPath = "/portal/agendamentos";
export function calendarMonth(input?: string, now = new Date()) {
  const today = localDay(now.toISOString());
  const date = z.iso.date().safeParse(input);
  const day =
    date.success && date.data >= "2000-01-01" && date.data <= "2199-12-31"
      ? date.data
      : today;
  const first = day.slice(0, 7) + "-01";
  const next = shiftDay(first, 32).slice(0, 7) + "-01";
  const offset = new Date(first + "T12:00:00Z").getUTCDay();
  const days = Array.from({ length: daysBetween(first, next) }, (_, i) =>
    shiftDay(first, i),
  );
  return {
    today,
    day,
    first,
    next,
    prev: shiftDay(first, -1).slice(0, 7) + "-01",
    offset,
    days,
  };
}
export const monthLabel = (day: string) =>
  new Intl.DateTimeFormat("pt-BR", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(day + "T12:00:00Z"));
export const clock = (stamp: string) =>
  new Intl.DateTimeFormat("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Sao_Paulo",
  }).format(new Date(stamp));
export type Slot = {
  id: string;
  starts_at: string;
  ends_at: string;
  status: string;
  attendance: string;
  lead: { name: string } | null;
  professional: { name: string } | null;
};
export const states: Record<string, string> = {
  confirmed: "Confirmado",
  awaiting_confirmation: "A confirmar",
  rescheduling: "Em remarcação",
  present: "Compareceu",
  absent: "Não compareceu",
};

export function portalHref(
  path: string,
  client?: string,
  day?: string,
  status?: string,
) {
  const query = new URLSearchParams();
  if (client) query.set("cliente", client);
  if (day) query.set("dia", day);
  if (status) query.set("status", status);
  return query.size ? path + "?" + query : path;
}
