import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { clinicPortalContext } from "@/features/clinic-portal/context";
import { CalendarScreen } from "@/features/clinic-portal/screens";
import { calendarMonth, calendarPath } from "@/features/clinic-portal/calendar";
import { monthSlots } from "@/features/clinic-portal/data";

async function recordAttendance(form: FormData) {
  "use server";
  const ctx = await clinicPortalContext();
  if (!ctx) redirect("/portal");
  const input = z
    .object({
      id: z.uuid(),
      dia: z.iso.date(),
      attendance: z.enum(["unknown", "present", "absent"]),
      expected: z.enum(["unknown", "present", "absent"]),
    })
    .safeParse(Object.fromEntries(form));
  if (!input.success) redirect(calendarPath + "?status=erro");
  const { dia, id, attendance, expected } = input.data;
  const destination = calendarPath + "?dia=" + dia + "&status=";
  const { error } = await ctx.session.rpc("atendhub_portal_attendance", {
    _client: ctx.client.id,
    _appointment: id,
    _expected: expected,
    _attendance: attendance,
  });
  if (error) redirect(destination + "erro");
  revalidatePath("/portal");
  revalidatePath(calendarPath);
  redirect(destination + "salvo");
}
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ dia?: string; status?: string }>;
}) {
  const ctx = await clinicPortalContext();
  if (!ctx) redirect("/portal");
  const query = await searchParams,
    now = new Date(),
    month = calendarMonth(query.dia, now);
  const data = await monthSlots(ctx, month).catch(() => null);
  if (data)
    return (
      <CalendarScreen
        month={month}
        slots={data}
        saveAttendance={recordAttendance}
        now={now.toISOString()}
        status={query.status}
      />
    );
  return (
    <p role="alert">
      Não foi possível carregar os compromissos. Atualize a agenda para tentar
      novamente.
    </p>
  );
}
