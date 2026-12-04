"use client";
import { useState } from "react";
import useSWR from "swr";
import { Card } from "@/components/layout/shared";
import { daysBetween, shiftDay } from "@/lib/date-range";
import { requestMedia } from "./transport";

type Pixel = { pixel: string; form_id: string; name: string };
type Row = { day: string; event: string; count: number };
type Report = {
  native: Row[];
  meta: Row[] | null;
  delivery?:
    | {
        event: string;
        registered: number;
        accepted: number;
        pending: number;
        expired: number;
      }[]
    | null;
  quality: Record<string, number>;
  notice: string;
};
function sums(rows: Row[], key: "event" | "day", event = "") {
  const totals = new Map<string, number>();
  for (const r of rows)
    if (!event || r.event === event)
      totals.set(r[key], (totals.get(r[key]) || 0) + Number(r.count));
  return totals;
}
const short = (date: string) => date.slice(5).split("-").reverse().join("/");
export function PixelPanel({
  range,
  client,
}: {
  range: { from: string; to: string };
  client: string;
}) {
  const base =
    "/api/paid-media/pixels?" + new URLSearchParams({ ...range, client });
  const catalog = useSWR<{ pixels: Pixel[] }>(base, requestMedia);
  const [chosen, setChosen] = useState(""),
    [event, setEvent] = useState("");
  const pixels = catalog.data?.pixels ?? [];
  const ids = [...new Set(pixels.map((p) => p.pixel))];
  const id = ids.includes(chosen) ? chosen : ids[0];
  const report = useSWR<Report>(
    id ? base + "&pixel=" + id : null,
    requestMedia,
  );
  const r = report.data;
  const events = [
    ...new Set([
      "PageView",
      "Lead",
      ...(r?.native ?? []).map((x) => x.event),
      ...(r?.meta ?? []).map((x) => x.event),
    ]),
  ].sort();
  const selected = events.includes(event) ? event : "";
  const native = sums(r?.native ?? [], "day", selected),
    meta = sums(r?.meta ?? [], "day", selected);
  const nt = sums(r?.native ?? [], "event"),
    mt = sums(r?.meta ?? [], "event");
  const days = Array.from(
    { length: 1 + daysBetween(range.from, range.to) },
    (_, i) => shiftDay(range.from, i),
  );
  const max = Math.max(1, ...native.values(), ...meta.values());
  const x = (i: number) =>
    days.length === 1 ? 380 : 52 + (i * 640) / (days.length - 1);
  const y = (v: number) => 160 - (v * 135) / max;
  const [hover, setHover] = useState(0);
  const index = Math.min(hover, days.length - 1);
  return (
    <Card title="Pixel e API de Conversões">
      {catalog.error || report.error ? (
        <p role="alert">{(catalog.error || report.error).message}</p>
      ) : null}
      {catalog.isLoading && <p>Carregando Pixels…</p>}
      {catalog.data && !id && (
        <p>
          Nenhum Pixel vinculado às versões publicadas dos formulários deste
          cliente.
        </p>
      )}
      {id && (
        <>
          <div className="toolbar">
            <label>
              Pixel do formulário
              <select
                value={id}
                onChange={(e) => {
                  setChosen(e.target.value);
                  setEvent("");
                }}
              >
                {ids.map((key) => (
                  <option key={key} value={key}>
                    {pixels
                      .filter((p) => p.pixel === key)
                      .map((p) => p.name)
                      .join(", ")}{" "}
                    · {key}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Evento
              <select
                value={selected}
                onChange={(e) => setEvent(e.target.value)}
              >
                <option value="">Todos os eventos</option>
                {events.map((e) => (
                  <option key={e}>{e}</option>
                ))}
              </select>
            </label>
          </div>
          {report.isLoading && <p>Consultando eventos…</p>}
          {r && (
            <>
              <p>
                AtendHub conta eventos dos formulários selecionados. A Meta
                informa o total do Pixel em todas as origens. Datas em horário
                de Brasília.
              </p>
              {r.notice && <p role="status">{r.notice}</p>}
              <figure>
                <figcaption>
                  Eventos por dia ·{" "}
                  <span style={{ color: "#6347b9" }}>AtendHub</span> ·{" "}
                  <span style={{ color: "#087782" }}>Meta</span>
                </figcaption>
                <svg
                  viewBox="0 0 720 195"
                  style={{ width: "100%", maxHeight: 310 }}
                  role="img"
                  aria-label="Quantidade diária de eventos por origem"
                  onPointerMove={(e) => {
                    const bounds = e.currentTarget.getBoundingClientRect();
                    const pos =
                      (((e.clientX - bounds.left) / bounds.width) * 720 - 52) /
                      640;
                    setHover(
                      Math.max(
                        0,
                        Math.min(
                          days.length - 1,
                          Math.round(pos * (days.length - 1)),
                        ),
                      ),
                    );
                  }}
                >
                  {[0, max].map((v) => (
                    <g key={v}>
                      <line
                        x1="52"
                        x2="692"
                        y1={y(v)}
                        y2={y(v)}
                        stroke="#ddd"
                      />
                      <text x="47" textAnchor="end" y={y(v) + 4} fontSize="12">
                        {v}
                      </text>
                    </g>
                  ))}
                  {(
                    [
                      ["#6347b9", native],
                      ["#087782", meta],
                    ] as const
                  ).map(([color, values], i) =>
                    i === 1 && r.meta === null ? null : (
                      <g key={color}>
                        <polyline
                          fill="none"
                          stroke={color}
                          strokeWidth="2.5"
                          points={days
                            .map((d, i) => x(i) + "," + y(values.get(d) || 0))
                            .join(" ")}
                        />
                        <circle
                          fill={color}
                          cx={x(index)}
                          cy={y(values.get(days[index]) || 0)}
                          r="4"
                        />
                      </g>
                    ),
                  )}
                  {days.map(
                    (d, i) =>
                      (i === 0 ||
                        i === days.length - 1 ||
                        (days.length > 5 &&
                          i % Math.ceil(days.length / 5) === 0 &&
                          i < days.length - 2)) && (
                        <text
                          key={d}
                          x={x(i)}
                          y="185"
                          textAnchor="middle"
                          fontSize="12"
                        >
                          {short(d)}
                        </text>
                      ),
                  )}
                </svg>
                <p>
                  {short(days[index])} · AtendHub {native.get(days[index]) || 0}{" "}
                  · Meta{" "}
                  {r.meta === null
                    ? "Indisponível"
                    : meta.get(days[index]) || 0}
                </p>
              </figure>
              <table>
                <thead>
                  <tr>
                    <th>Evento</th>
                    <th>AtendHub</th>
                    <th>Meta</th>
                    <th>Qualidade da correspondência atual</th>
                  </tr>
                </thead>
                <tbody>
                  {events
                    .filter((e) => !selected || selected === e)
                    .map((e) => (
                      <tr key={e}>
                        <td>{e}</td>
                        <td>{nt.get(e) || 0}</td>
                        <td>
                          {r.meta === null ? "Indisponível" : mt.get(e) || 0}
                        </td>
                        <td>
                          {r.quality[e] != null
                            ? r.quality[e] + "/10"
                            : "Não informada"}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
              <h3>Entrega do formulário pela API de Conversões</h3>
              {r.delivery?.length ? (
                <table>
                  <thead>
                    <tr>
                      <th>Evento</th>
                      <th>Registrados para envio</th>
                      <th>Aceitos pela Meta</th>
                      <th>Pendentes</th>
                      <th>Expirados</th>
                    </tr>
                  </thead>
                  <tbody>
                    {r.delivery
                      .filter((row) => !selected || row.event === selected)
                      .map((row) => (
                        <tr key={row.event}>
                          <td>{row.event}</td>
                          <td>{row.registered}</td>
                          <td>{row.accepted}</td>
                          <td>{row.pending}</td>
                          <td>{row.expired}</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              ) : (
                <p>
                  {r.delivery
                    ? "Nenhum envio de produção registrado no período."
                    : "Dados de entrega indisponíveis."}
                </p>
              )}
              <p>
                A contagem nativa de cliques configurados e conclusões começa
                com a ativação deste painel. PageView segue o tempo visível
                definido em cada formulário.
              </p>
            </>
          )}
        </>
      )}
    </Card>
  );
}
