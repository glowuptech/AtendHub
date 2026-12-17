import "server-only";
import { clinicPortalContext } from "./context";
import { readPages } from "@/features/system-dashboard/server";
import { startOfBrazilDay } from "@/features/appointments/server";
import { calendarMonth, type Slot } from "./calendar";
type Context = NonNullable<Awaited<ReturnType<typeof clinicPortalContext>>>;
const fields =
  "id,starts_at,ends_at,status,attendance,lead:atendhub_leads(name),professional:atendhub_professionals(name)";
function appointments({ client, db }: Context) {
  return db
    .from("atendhub_appointments")
    .select(fields)
    .eq("client_id", client.id)
    .eq("organization_id", client.organization_id)
    .neq("status", "cancelled");
}
export async function monthSlots(
  ctx: Context,
  month: ReturnType<typeof calendarMonth>,
) {
  return readPages<Slot>((a, b) =>
    appointments(ctx)
      .gte("starts_at", startOfBrazilDay(month.first))
      .lt("starts_at", startOfBrazilDay(month.next))
      .order("starts_at")
      .order("id")
      .range(a, b),
  );
}
export async function overview(ctx: Context, now: Date) {
  const month = calendarMonth(undefined, now);
  const scope = {
    client_id: ctx.client.id,
    organization_id: ctx.client.organization_id,
  };
  const from = startOfBrazilDay(month.first),
    to = startOfBrazilDay(month.next);
  const leads = () =>
    ctx.db
      .from("atendhub_leads")
      .select("id", { count: "exact", head: true })
      .match(scope)
      .gte("created_at", from)
      .lt("created_at", to);
  const schedule = () =>
    ctx.db
      .from("atendhub_appointments")
      .select("id", { count: "exact", head: true })
      .match(scope)
      .neq("status", "cancelled")
      .gte("starts_at", from)
      .lt("starts_at", to);
  const counts = await Promise.all([
    leads(),
    leads().not("first_response_at", "is", null),
    schedule(),
    schedule().eq("attendance", "present"),
    schedule().eq("attendance", "absent"),
  ]);
  if (counts.some((q) => q.error || q.count === null))
    throw Error("Indicadores indisponíveis");
  const upcoming = await appointments(ctx)
    .gte("starts_at", now.toISOString())
    .order("starts_at")
    .order("id")
    .limit(5)
    .returns<Slot[]>();
  if (upcoming.error) throw Error("Agenda indisponível");
  return {
    counts: counts.map((q) => q.count!),
    upcoming: upcoming.data,
    month,
  };
}
