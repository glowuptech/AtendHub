import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { clinicPortalContext } from "@/features/clinic-portal/context";
import { CalendarScreen } from "@/features/clinic-portal/screens";
import {
  calendarMonth,
  calendarPath,
  portalHref,
} from "@/features/clinic-portal/calendar";
import { StaffClinicNav } from "@/features/clinic-portal/directory";
import { monthSlots } from "@/features/clinic-portal/data";

async function recordAttendance(selected: string | undefined, form: FormData) {
  "use server";
  const ctx = await clinicPortalContext(selected);
  if (!ctx) redirect("/portal");
  const input = z
    .object({
      id: z.uuid(),
      dia: z.iso.date(),
      attendance: z.enum(["unknown", "present", "absent"]),
      expected: z.enum(["unknown", "present", "absent"]),
    })
    .safeParse(Object.fromEntries(form));
  if (!input.success)
    redirect(portalHref(calendarPath, selected, undefined, "erro"));
  const { dia, id, attendance, expected } = input.data;

  const { error } = await ctx.session.rpc("atendhub_portal_attendance", {
    _client: ctx.client.id,
    _appointment: id,
    _expected: expected,
    _attendance: attendance,
  });
  if (error) redirect(portalHref(calendarPath, selected, dia, "erro"));
  revalidatePath("/portal");
  revalidatePath(calendarPath);
  redirect(portalHref(calendarPath, selected, dia, "salvo"));
}
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ dia?: string; status?: string; cliente?: string }>;
}) {
  const query = await searchParams;
  const ctx = await clinicPortalContext(query.cliente);
  if (!ctx) redirect("/portal");
  const selected = ctx.internalSelection ? ctx.client.id : undefined;
  const now = new Date(),
    month = calendarMonth(query.dia, now);
  const data = await monthSlots(ctx, month).catch(() => null);
  return (
    <>
      {selected && <StaffClinicNav client={ctx.client} current="calendar" />}
      {data ? (
        <CalendarScreen
          month={month}
          slots={data}
          saveAttendance={recordAttendance.bind(null, selected)}
          clientId={selected}
          now={now.toISOString()}
          status={query.status}
        />
      ) : (
        <p role="alert">
          Não foi possível carregar os compromissos. Atualize a agenda para
          tentar novamente.
        </p>
      )}
    </>
  );
}
