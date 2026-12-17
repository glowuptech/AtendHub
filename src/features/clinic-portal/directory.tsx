import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CalendarDays,
  LayoutDashboard,
} from "lucide-react";
import { calendarPath, portalHref } from "./calendar";
import styles from "./portal.module.css";

export function PortalDirectory({
  clients,
}: {
  clients: { id: string; name: string }[];
}) {
  return (
    <section className={styles.screen}>
      <div className={styles.directoryIntro}>
        <h2>Portais das clínicas</h2>
        <p>
          Selecione uma clínica para consultar seus indicadores e compromissos.
        </p>
      </div>
      {clients.length ? (
        <ul className={styles.clinicCards}>
          {clients.map((client) => (
            <li key={client.id}>
              <a href={portalHref("/portal", client.id)}>
                <span className={styles.clinicIcon}>
                  <Building2 size={22} aria-hidden="true" />
                </span>
                <h3>{client.name}</h3>
                <span className={styles.clinicAction}>
                  Abrir portal <ArrowRight size={16} aria-hidden="true" />
                </span>
              </a>
            </li>
          ))}
        </ul>
      ) : (
        <p>Nenhuma clínica disponível para sua conta.</p>
      )}
    </section>
  );
}

export function StaffClinicNav({
  client,
  current,
}: {
  client: { id: string; name: string };
  current: "overview" | "calendar";
}) {
  return (
    <section className={styles.staffClinicNav} aria-label="Clínica selecionada">
      <a href="/portal">
        <ArrowLeft size={16} aria-hidden="true" /> Trocar clínica
      </a>
      <strong>{client.name}</strong>
      <nav aria-label="Navegação da clínica">
        <a
          aria-current={current === "overview" ? "page" : undefined}
          href={portalHref("/portal", client.id)}
        >
          <LayoutDashboard size={16} aria-hidden="true" /> Visão geral
        </a>
        <a
          aria-current={current === "calendar" ? "page" : undefined}
          href={portalHref(calendarPath, client.id)}
        >
          <CalendarDays size={16} aria-hidden="true" /> Agenda
        </a>
      </nav>
    </section>
  );
}
