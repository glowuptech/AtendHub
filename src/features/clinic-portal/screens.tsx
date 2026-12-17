import {
  calendarMonth,
  calendarPath,
  clock,
  localDay,
  monthLabel,
  portalHref,
  states,
  type Slot,
} from "./calendar";
import styles from "./portal.module.css";

export function OverviewScreen({
  counts,
  month,
  upcoming,
  clientId,
}: {
  counts: number[];
  month: ReturnType<typeof calendarMonth>;
  upcoming: Slot[];
  clientId?: string;
}) {
  const [received, answered, booked, present, absent] = counts;
  return (
    <section className={styles.screen}>
      <header>
        <p className={styles.month}>{monthLabel(month.day)}</p>
        <h2>Visão geral</h2>
      </header>
      <div className={styles.metrics}>
        {[
          ["Interessados recebidos", received],
          ["Recebidos com resposta", answered],
          ["Consultas agendadas", booked],
          ["Comparecimentos informados", present + absent],
        ].map(([label, value]) => (
          <article key={label}>
            <span>{label}</span>
            <strong>{value}</strong>
            {label === "Comparecimentos informados" && (
              <small>
                {present} presenças · {absent} faltas
              </small>
            )}
          </article>
        ))}
      </div>
      <div className={styles.box}>
        <header>
          <h3>Próximos compromissos</h3>
          <a href={portalHref(calendarPath, clientId)}>Abrir agenda →</a>
        </header>
        {upcoming.length ? (
          upcoming.map((slot) => (
            <a
              key={slot.id}
              className={styles.item}
              href={portalHref(
                calendarPath,
                clientId,
                localDay(slot.starts_at),
              )}
            >
              <time>
                {new Intl.DateTimeFormat("pt-BR", {
                  day: "2-digit",
                  month: "2-digit",
                  timeZone: "America/Sao_Paulo",
                }).format(new Date(slot.starts_at))}{" "}
                · {clock(slot.starts_at)}
              </time>
              <div>
                <b>{slot.lead?.name ?? "Consulta"}</b>
                <small>{slot.professional?.name}</small>
              </div>
              <span>{states[slot.status]}</span>
            </a>
          ))
        ) : (
          <p>Nenhum compromisso futuro na agenda.</p>
        )}
      </div>
    </section>
  );
}
export function CalendarScreen({
  month,
  slots,
  saveAttendance,
  now,
  status,
  clientId,
}: {
  month: ReturnType<typeof calendarMonth>;
  slots: Slot[];
  saveAttendance?: (form: FormData) => Promise<void>;
  now: string;
  status?: string;
  clientId?: string;
}) {
  const byDay = new Map<string, Slot[]>();
  for (const s of slots) {
    const k = localDay(s.starts_at);
    const group = byDay.get(k) ?? [];
    group.push(s);
    byDay.set(k, group);
  }
  const chosen = byDay.get(month.day) ?? [];
  return (
    <section className={styles.screen}>
      <header>
        <h2>Agenda da clínica</h2>
        <p>Horários de Brasília</p>
      </header>
      <div className={styles.agenda}>
        <div className={styles.box}>
          <header>
            <h3>{monthLabel(month.first)}</h3>
            <nav aria-label="Navegar no calendário">
              <a
                href={portalHref(calendarPath, clientId, month.prev)}
                aria-label="Mês anterior"
              >
                ‹
              </a>
              <a href={portalHref(calendarPath, clientId)}>Hoje</a>
              <a
                href={portalHref(calendarPath, clientId, month.next)}
                aria-label="Próximo mês"
              >
                ›
              </a>
            </nav>
          </header>
          <div className={styles.grid}>
            {["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"].map((w) => (
              <b key={w}>{w}</b>
            ))}
            {Array.from({ length: month.offset }, (_, i) => (
              <span key={i} />
            ))}
            {month.days.map((d) => (
              <a
                key={d}
                aria-current={d === month.day ? "date" : undefined}
                data-today={d === month.today}
                href={portalHref(calendarPath, clientId, d)}
                aria-label={
                  d + " · " + (byDay.get(d)?.length ?? 0) + " compromissos"
                }
              >
                <b>{Number(d.slice(-2))}</b>
                {byDay.has(d) && <small>{byDay.get(d)!.length}</small>}
              </a>
            ))}
          </div>
        </div>
        <article className={styles.box}>
          <header>
            <h3>
              {new Intl.DateTimeFormat("pt-BR", {
                weekday: "long",
                day: "numeric",
                month: "long",
                timeZone: "UTC",
              }).format(new Date(month.day + "T12:00:00Z"))}
            </h3>
          </header>
          {status === "salvo" && (
            <p role="status">Comparecimento atualizado.</p>
          )}
          {status === "erro" && (
            <p role="alert">
              Falha ao registrar. Confira o estado atual e tente novamente.
            </p>
          )}
          {chosen.length ? (
            chosen.map((s) => (
              <div key={s.id} className={styles.visit}>
                <time>
                  {clock(s.starts_at)} – {clock(s.ends_at)}
                </time>
                <h4>{s.lead?.name ?? "Consulta"}</h4>
                <p>{s.professional?.name}</p>
                <small>{states[s.attendance] ?? states[s.status]}</small>
                {saveAttendance &&
                  Date.parse(s.starts_at) <= Date.parse(now) && (
                    <form action={saveAttendance}>
                      <input type="hidden" name="id" value={s.id} />
                      <input
                        type="hidden"
                        name="expected"
                        value={s.attendance}
                      />
                      <input type="hidden" name="dia" value={month.day} />
                      <label>
                        Comparecimento
                        <select name="attendance" defaultValue={s.attendance}>
                          <option value="unknown">Confirmar depois</option>
                          <option value="present">Compareceu</option>
                          <option value="absent">Não compareceu</option>
                        </select>
                      </label>
                      <button>Salvar</button>
                    </form>
                  )}
              </div>
            ))
          ) : (
            <p>Nenhum compromisso neste dia.</p>
          )}
        </article>
      </div>
    </section>
  );
}
