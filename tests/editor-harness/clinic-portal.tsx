import {
  PortalDirectory,
  StaffClinicNav,
} from "../../src/features/clinic-portal/directory";
import {
  CalendarScreen,
  OverviewScreen,
} from "../../src/features/clinic-portal/screens";
import {
  calendarMonth,
  type Slot,
} from "../../src/features/clinic-portal/calendar";
import styles from "../../src/features/clinic-portal/portal.module.css";
export function ClinicPortalFixture() {
  const q = new URLSearchParams(location.search),
    month = calendarMonth(
      q.get("dia") ?? "2026-12-16",
      new Date("2026-12-16T12:00:00Z"),
    );
  const slots: Slot[] = [
    ["16", "09", "Carolina Lima"],
    ["16", "11", "Joana Souza"],
    ["17", "10", "Ana Costa"],
    ["21", "14", "Paula Martins"],
  ].map(([day, time, name], i) => ({
    id: String(i),
    starts_at: "2026-12-" + day + "T" + time + ":00:00-03:00",
    ends_at: "2026-12-" + day + "T" + time + ":40:00-03:00",
    attendance: "unknown",
    status: i % 2 ? "awaiting_confirmation" : "confirmed",
    professional: { name: "Dra. Helena Alves" },
    lead: { name },
  }));
  const clinic = {
    id: "00000000-0000-4000-8000-000000000001",
    name: "Dra. Ana Luiza",
  };
  const panel = location.pathname.startsWith("/portal");
  const selected = panel && q.get("cliente") === clinic.id;
  if (panel && !selected)
    return (
      <main className={styles.portal}>
        <PortalDirectory
          clients={[
            clinic,
            {
              id: "00000000-0000-4000-8000-000000000002",
              name: "Clínica Horizonte",
            },
          ]}
        />
      </main>
    );
  const agenda = q.has("agenda") || location.pathname.endsWith("/agendamentos");
  return (
    <main className={styles.portal}>
      <header>
        <h1>Clínica Horizonte</h1>
        <nav>
          <a href="?clinic-portal">Visão geral</a>
          <a href="?clinic-portal&agenda">Agenda</a>
        </nav>
      </header>
      {selected && (
        <StaffClinicNav
          client={clinic}
          current={agenda ? "calendar" : "overview"}
        />
      )}
      {agenda ? (
        <CalendarScreen
          month={month}
          slots={slots}
          clientId={selected ? clinic.id : undefined}
          now="2026-12-16T17:00:00Z"
          saveAttendance={async () => {}}
        />
      ) : (
        <OverviewScreen
          month={month}
          counts={[36, 29, 18, 8, 2]}
          upcoming={slots}
          clientId={selected ? clinic.id : undefined}
        />
      )}
    </main>
  );
}
