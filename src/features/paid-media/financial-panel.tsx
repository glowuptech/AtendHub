import { Card } from "@/components/layout/shared";
import type { ServiceTotal, SourceTotal } from "./model";
import { money, percent } from "./format";
import { percentage } from "./metrics";

export function FinancialPanel({ rows }: { rows: ServiceTotal[] }) {
  const days = new Map<string, { total: number; count: number }>();
  const services = new Map<string, { total: number; count: number }>();
  let total = 0,
    count = 0;
  for (const row of rows) {
    for (const [group, key] of [
      [days, row.day],
      [services, row.service],
    ] as const) {
      const item = group.get(key) ?? { total: 0, count: 0 };
      item.total += row.cents / 100;
      item.count += row.count;
      group.set(key, item);
    }
    total += row.cents / 100;
    count += row.count;
  }
  const series = [...days].sort(([a], [b]) => a.localeCompare(b));
  const max = Math.max(1, ...series.map(([, v]) => v.total));
  const step = 480 / Math.max(series.length, 1);
  return (
    <Card title="Financeiro · atendimentos realizados">
      {count ? (
        <>
          <p>
            <strong>{money(total, "BRL")}</strong> em serviços · Ticket médio{" "}
            <strong>{money(total / count, "BRL")}</strong>
          </p>
          <svg
            viewBox="0 0 500 110"
            role="img"
            aria-label="Valor dos serviços por dia em barras e ticket médio em linha"
            style={{ width: "100%", maxHeight: 128 }}
          >
            {series.map(([day, v], i) => (
              <rect
                key={day}
                x={10 + (i + 0.15) * step}
                width={step * 0.7}
                y={100 - (v.total / max) * 88}
                height={(v.total / max) * 88}
                fill="#aa96df"
              >
                <title>
                  {day} · {money(v.total, "BRL")} · Ticket{" "}
                  {money(v.total / v.count, "BRL")}
                </title>
              </rect>
            ))}
            <polyline
              points={series
                .map(
                  ([, v], i) =>
                    10 +
                    (i + 0.5) * step +
                    "," +
                    (100 - (v.total / v.count / max) * 88),
                )
                .join(" ")}
              stroke="#315f58"
              strokeWidth="3"
              fill="none"
            />
          </svg>
          <small>
            Barras · valor diário dos serviços　Linha · ticket médio
          </small>
          {[...services]
            .sort((a, b) => b[1].total - a[1].total)
            .map(([name, v]) => (
              <div className="paid-funnel-row" key={name}>
                <span>{name}</span>
                <strong>{money(v.total, "BRL")}</strong>
                <small>Ticket {money(v.total / v.count, "BRL")}</small>
                <progress aria-label={name} max={total || 1} value={v.total} />
              </div>
            ))}
        </>
      ) : (
        <p>
          Sem valores registrados para os atendimentos atribuídos neste período.
        </p>
      )}
    </Card>
  );
}

export function SourcePanel({ rows }: { rows: SourceTotal[] }) {
  const totals = new Map<string, { leads: number; bookings: number }>();
  for (const r of rows) {
    const v = totals.get(r.source) ?? { leads: 0, bookings: 0 };
    v.leads += r.leads;
    v.bookings += r.bookings;
    totals.set(r.source, v);
  }
  const sorted = [...totals].sort((a, b) => b[1].leads - a[1].leads);
  const max = sorted[0]?.[1].leads || 1;
  return (
    <Card title="Fontes dos leads">
      {sorted.length ? (
        <>
          <small>Cadastros em lilás · Agendados em verde</small>
          {sorted.map(([label, v]) => (
            <div key={label} className="paid-funnel-row">
              <span>{label}</span>
              <strong>{v.leads}</strong>
              <small>{v.bookings} agendados</small>
              <div
                className="paid-source-bar"
                style={{ width: (100 * v.leads) / max + "%" }}
              >
                <i style={{ width: (100 * v.bookings) / v.leads + "%" }} />
              </div>
            </div>
          ))}
          <h4>Top fontes por agendamento</h4>
          {[...sorted]
            .filter(([, v]) => v.bookings > 0)
            .sort((a, b) => b[1].bookings - a[1].bookings)
            .slice(0, 3)
            .map(([name, v]) => (
              <div key={name} className="paid-funnel-row">
                <span>{name}</span>
                <strong>{v.bookings}</strong>
                <small>{percent(percentage(v.bookings, v.leads))}</small>
                <progress
                  value={v.bookings}
                  max={Math.max(
                    ...sorted.map(([, source]) => source.bookings),
                    1,
                  )}
                  aria-label={name}
                />
              </div>
            ))}
          <details>
            <summary>Ver campanhas atribuídas</summary>
            {rows.map((r, i) => (
              <p key={i}>
                {r.source} · {r.form && r.form + " · "}
                {r.campaign} · {r.leads} cadastros · {r.bookings} agendados
              </p>
            ))}
          </details>
        </>
      ) : (
        <p>Sem leads atribuídos no período.</p>
      )}
    </Card>
  );
}
