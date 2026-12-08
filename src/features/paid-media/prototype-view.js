import { cpm, stageResultCostLabel } from "./metrics";

// Presentation and canvas interactions ported from the approved v14 prototype.
const escapeText = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
export function mountReport(root, options) {
  const {
    report,
    previous,
    range,
    currency,
    goalData,
    clientId,
    tab,
    comparison,
    onCampaigns,
  } = options;
  const $ = (selector) => root.querySelector(selector);
  const fmt = (n) =>
    n == null ? "—" : new Intl.NumberFormat("pt-BR").format(n);
  const cash = (n) =>
    n == null
      ? "—"
      : new Intl.NumberFormat("pt-BR", { style: "currency", currency }).format(
          n,
        );
  const pct = (a, b) =>
      a != null && b ? ((100 * a) / b).toFixed(1).replace(".", ",") + "%" : "—",
    cost = (a, b) => (a != null && b ? cash(a / b) : "—");
  const scope = clientId,
    clients = report.clients;
  const stages = ["Visibilidade", "Interesse", "Desejo", "Agendamento"],
    codes = ["ATR", "INT", "DES", "ACA"];
  const toRow = (m, date = "", stage = "") => ({
    date,
    stage,
    spend: m.spend,
    leads: m.form_leads ?? null,
    impressions: m.impressions,
    clicks: m.link_clicks,
    profileVisits: m.profile_visits,
    video50: m.video_half,
    whatsapp: m.whatsapp_conversations,
    crm: report.attributionAvailable ? m.crmLeads : null,
    qualified: report.attributionAvailable ? m.qualified : null,
    appointments: report.attributionAvailable ? m.appointments : null,
    confirmed: report.attributionAvailable ? (m.confirmed ?? 0) : null,
    attended: report.attributionAvailable ? (m.attended ?? 0) : null,
    disqualified: m.lost,
    followup: m.followUp,
  });
  const campaignRows = (r) => {
    const lookup = new Map(r?.campaigns.map((c) => [c.campaign_id, c]));
    return (r?.campaignDays ?? [])
      .filter((d) => lookup.get(d.campaign_id)?.currency === currency)
      .map((d) =>
        toRow(
          d.metrics,
          d.day,
          stages[codes.indexOf(lookup.get(d.campaign_id)?.stage)],
        ),
      );
  };
  const qualifiedByDay = new WeakMap();
  const dailyRows = (r) =>
    (r?.daily ?? [])
      .filter((d) => d.currency === currency)
      .map((d) => ({
        ...toRow(
          {
            spend: d.spend,
            impressions: d.impressions ?? null,
            link_clicks: d.clicks,
            whatsapp_conversations: d.whatsapp_conversations,
            crmLeads: d.attributed ?? 0,
            appointments: d.bookings ?? 0,
          },
          d.day,
        ),
        leads: d.cadastros ?? null,
        qualified: report.attributionAvailable
          ? campaignRowsByDay(r, d.day)
          : null,
      }));
  const campaignRowsByDay = (r, day) => {
    if (!qualifiedByDay.has(r)) {
      const counts = new Map();
      for (const row of campaignRows(r))
        counts.set(
          row.date,
          (counts.get(row.date) ?? 0) + (row.qualified ?? 0),
        );
      qualifiedByDay.set(r, counts);
    }
    return qualifiedByDay.get(r).get(day) ?? 0;
  };
  const totalFor = (r) => ({
    ...toRow((r?.totals ?? []).find((m) => m.currency === currency) ?? {}),
    leads: r?.leadTotals?.total ?? null,
    cadastros: r?.leadTotals?.total ?? null,
  });
  let activeVida = 0,
    series = "spend",
    goalMetric = "appointments";
  const vidaInfo = [
    [
      "Apresente o profissional ao público que ele quer atender. Use anúncios de posicionamento para gerar visitas ao perfil.",
      "profileVisits",
      "Visitas ao perfil",
      fmt,
      120,
      "mínimo",
    ],
    [
      "Mostre os serviços e como funciona o atendimento, partindo das dúvidas de quem já demonstrou curiosidade.",
      "video50",
      "Visualizações de 50% do vídeo ou mais",
      fmt,
      350,
      "mínimo",
    ],
    [
      "Use principalmente remarketing, com provas sociais e informações relevantes para quem demonstrou interesse. Convide a pessoa a agendar.",
      "leads",
      "Cadastros Meta",
      fmt,
      5,
      "mínimo",
    ],
    [
      "Retome o contato com quem avançou pelo Desejo e ainda não agendou. Esclareça dúvidas e combine um horário. Exclua quem já agendou.",
      "leads",
      "Cadastros Meta",
      fmt,
      10,
      "mínimo",
    ],
  ];
  const vidaChartSeries = [
    {
      bars: "profileVisits",
      barLabel: "Visitas ao perfil",
      countLine: "profileVisits",
    },
    { bars: "video50", barLabel: "Visualizações de 50%", countLine: null },
    { bars: "leads", barLabel: "Cadastros Meta", countLine: null },
    { bars: "leads", barLabel: "Cadastros Meta", countLine: null },
  ];
  const metrics = [
    ["spend", "Investimento", cash],
    ["leads", "Cadastros no AtendHub", fmt],
    ["crm", "Leads atribuídos CRM", fmt],
    ["qualified", "Qualificados CRM", fmt],
    ["appointments", "Agendamentos CRM", fmt],
    ["cpq", "Custo por qualificado", cash],
  ];
  const sum = (rs) => {
    const keys = [
      "spend",
      "impressions",
      "reach",
      "clicks",
      "profileVisits",
      "video50",
      "leads",
      "crm",
      "qualified",
      "disqualified",
      "followup",
      "appointments",
      "confirmed",
      "attended",
      "whatsapp",
      "cadastros",
    ];
    const a = Object.fromEntries(
      keys.map((k) => {
        const values = rs.map((r) => r[k]).filter((n) => n != null);
        return [k, values.length ? values.reduce((a, b) => a + b, 0) : null];
      }),
    );
    return { ...a, cpq: a.appointments && a.spend != null ? a.spend / a.appointments : null };
  };
  const group = (rs, key) => {
    const buckets = new Map();
    for (const row of rs) {
      const label = row[key];
      if (!buckets.has(label)) buckets.set(label, []);
      buckets.get(label).push(row);
    }
    return [...buckets].map(([label, r]) => [label, sum(r)]);
  };
  const renderMetric = (k, f, v) => (v[k] == null ? "—" : f(v[k]));
  const box = (t, h) =>
    '<section class="box"><h2>' + t + "</h2>" + h + "</section>";
  const table = (h, r) =>
    '<div class="table"><table><thead><tr>' +
    h.map((x) => "<th>" + x + "</th>").join("") +
    "</tr></thead><tbody>" +
    r
      .map(
        (row) =>
          "<tr>" + row.map((x) => "<td>" + x + "</td>").join("") + "</tr>",
      )
      .join("") +
    "</tbody></table></div>";
  function chart(
    data,
    previous,
    metric,
    format,
    selector = "#chart",
    reference = null,
    financial = false,
    stage = null,
  ) {
    const cn = $(selector);
    if (!cn) return;
    const w = cn.clientWidth,
      h = cn.clientHeight,
      d = devicePixelRatio,
      left = 70,
      right = w - (financial ? 55 : 36),
      top = 16,
      bottom = h - 34;
    cn.width = w * d;
    cn.height = h * d;
    const g = cn.getContext("2d");
    g.scale(d, d);
    const barKey = stage?.bars ?? null,
      countKey = stage?.countLine ?? null;
    const barValue = (r) =>
        financial ? r.revenue : barKey ? r[barKey] : r.leads,
      barFormat = financial ? cash : fmt;
    const val = (r) => r[1][metric],
      max = Math.max(
        1,
        reference ?? 0,
        ...[...data, ...previous].map((r) => val(r) ?? 0),
      ),
      leadMax = Math.max(
        1,
        ...data.map((r) => barValue(r[1]) ?? 0),
        ...(countKey ? data.map((r) => r[1][countKey] ?? 0) : []),
      ),
      step = (right - left) / Math.max(data.length, 1);
    const x = (i) => left + step * (i + 0.5),
      y = (v) => bottom - ((bottom - top) * v) / max,
      countY = (v) => bottom - ((bottom - top) * v) / leadMax;
    function line(rs, color, dash, key = metric, scale = y) {
      g.strokeStyle = color;
      g.lineWidth = 2.5;
      g.setLineDash(dash);
      let last;
      g.beginPath();
      rs.forEach((r, i) => {
        const v = r[1][key];
        if (v == null) {
          last = null;
          return;
        }
        const p = [x(i), scale(v)];
        if (last) {
          const middle = (last[0] + p[0]) / 2;
          g.bezierCurveTo(middle, last[1], middle, p[1], ...p);
        } else g.moveTo(...p);
        last = p;
      });
      g.stroke();
      g.setLineDash([]);
      if (rs.length === 1 && last) {
        g.fillStyle = color;
        g.beginPath();
        g.arc(...last, 4, 0, 7);
        g.fill();
      }
    }
    function paint(active = -1) {
      g.clearRect(0, 0, w, h);
      g.font = "11px system-ui";
      for (let i = 0; i <= 4; i++) {
        const v = (max * i) / 4;
        g.strokeStyle = "#ece8f3";
        g.beginPath();
        g.moveTo(left, y(v));
        g.lineTo(right, y(v));
        g.stroke();
        g.fillStyle = "#6a6279";
        g.fillText(format(v), 1, y(v) + 4);
        g.fillText(
          financial
            ? fmt(Math.round((leadMax * i) / 4))
            : barFormat(Math.round((leadMax * i) / 4)),
          right + 5,
          y(v) + 4,
        );
      }
      data.forEach(([date, row], i) => {
        const height = ((barValue(row) ?? 0) / leadMax) * (bottom - top);
        g.fillStyle = i === active ? "#9978e4" : "#d8c9f8";
        g.fillRect(x(i) - step * 0.26, bottom - height, step * 0.52, height);
        if (i % Math.ceil(data.length / 7) === 0) {
          g.fillStyle = "#6a6279";
          g.fillText(
            date.slice(5).split("-").reverse().join("/"),
            x(i) - 13,
            bottom + 19,
          );
        }
      });
      if (reference != null) {
        g.strokeStyle = "#16816c";
        g.setLineDash([5, 4]);
        g.beginPath();
        g.moveTo(left, y(reference));
        g.lineTo(right, y(reference));
        g.stroke();
        g.setLineDash([]);
      }
      line(previous, "#a69bbd", [4, 4]);
      line(data, "#6542c1", []);
      if (countKey) line(data, "#1a8d82", [], countKey, countY);
      if (active >= 0) {
        g.strokeStyle = "#403269";
        g.beginPath();
        g.moveTo(x(active), top);
        g.lineTo(x(active), bottom);
        g.stroke();
      }
    }
    paint();
    const tip = financial ? $(".finance-hover") : $("#hover");
    tip.hidden = true;
    function inspect(i) {
      if (!data.length) return;
      i = Math.min(data.length - 1, Math.max(0, i));
      paint(i);
      const [date, r] = data[i];
      tip.textContent = financial
        ? date.split("-").reverse().join("/") +
          " · " +
          cash(r.revenue) +
          " de faturamento · ticket " +
          cost(r.revenue, r.attended)
        : date.split("-").reverse().join("/") +
          " · " +
          fmt(r.leads) +
          " cadastros · " +
          cash(r.spend) +
          " investidos · " +
          fmt(r.qualified) +
          " qualificados" +
          (reference != null ? " · meta diária " + cash(reference) : "");
      tip.hidden = false;
      tip.style.left =
        Math.min(x(i) + 10, Math.max(0, w - tip.offsetWidth)) + "px";
      cn.dataset.day = String(i);
    }
    cn.onpointermove = (e) => inspect(Math.floor((e.offsetX - left) / step));
    cn.onpointerleave = () => {
      paint();
      tip.hidden = true;
    };
    cn.onkeydown = (e) => {
      if (["ArrowRight", "ArrowLeft"].includes(e.key)) {
        e.preventDefault();
        inspect(+(cn.dataset.day || 0) + (e.key === "ArrowRight" ? 1 : -1));
      }
    };
  }
  function conversionFunnel(v) {
    const levels = [
      ["Cadastros", v.leads],
      ["Agendados", v.appointments],
      ["Confirmados", v.confirmed],
      ["Comparecidos", v.attended],
    ];
    return (
      '<section class="box conversion"><header class="conv-head"><div><h2>Funil de conversão</h2><p>Pessoas únicas registradas no AtendHub no período</p></div><span class="conv-marker" aria-hidden="true"><i></i><i></i><i></i></span></header><div class="conv-list">' +
      levels
        .map(([label, count], i) => {
          const rate = i ? pct(count, levels[i - 1][1]) : "";
          return (
            '<div class="conv-step" style="--fill:' +
            (v.crm ? (100 * count) / v.crm : 0) +
            "%;--step:" +
            i +
            '"><div class="conv-value"><span><i aria-hidden="true"></i>' +
            label +
            "</span><strong>" +
            fmt(count) +
            '</strong></div><div class="conv-track" aria-hidden="true"><i></i></div><div class="conv-rate">' +
            (i
              ? "<strong>" +
                rate +
                "</strong><small>dos " +
                levels[i - 1][0].toLowerCase() +
                "</small>"
              : "<small>Base do funil</small>") +
            "</div></div>"
          );
        })
        .join("") +
      '</div><div class="conv-total"><div><small>CPMQL · custo por lead agendado</small><b>' +
      cost(v.spend, v.appointments) +
      "</b><small>Investimento ÷ agendados</small></div><div><small>Cadastro → comparecimento</small><b>" +
      pct(v.attended, v.crm) +
      "</b></div></div></section>"
    );
  }
  function leadSources() {
    const sources = [
      { name: "Meta Ads · Formulários", key: "form", items: [] },
      { name: "WhatsApp · Meta Ads", key: "paid-wa", items: [] },
      { name: "WhatsApp direto", key: "direct", items: [] },
    ];
    for (const r of report.sources ?? []) {
      const src = r.source.includes("Formul")
        ? sources[0]
        : r.source === "WhatsApp direto"
          ? sources[2]
          : sources[1];
      src.items.push({
        name: escapeText([r.form, r.campaign].filter(Boolean).join(" · ")),
        count: r.leads,
        booked: r.bookings,
      });
    }
    for (const source of sources) {
      source.leads = source.items.reduce((n, r) => n + r.count, 0);
      source.booked = source.items.reduce((n, r) => n + r.booked, 0);
    }
    const ordered = [...sources].sort((a, b) => b.leads - a.leads);
    const ranking = [...sources]
      .filter((x) => x.booked > 0)
      .sort((a, b) => b.booked - a.booked)
      .slice(0, 3);
    const max = Math.max(1, ...sources.map((x) => x.leads)),
      maxBooked = Math.max(1, ...ranking.map((x) => x.booked));
    const chart =
      '<div class="source-legend"><span><i></i> Leads</span><span><i></i> Qualificados · agendados</span></div><div class="source-chart" aria-label="Leads e agendamentos por fonte">' +
      ordered
        .map(
          (x) =>
            '<div class="source-line"><div class="source-label">' +
            x.name +
            '</div><div class="source-track" aria-hidden="true"><i style="width:' +
            (100 * x.leads) / max +
            '%"></i><i style="width:' +
            (100 * x.booked) / max +
            '%"></i></div><div class="source-count"><b>' +
            fmt(x.leads) +
            "</b><small>" +
            fmt(x.booked) +
            " agend.</small></div></div>",
        )
        .join("") +
      '<div class="source-pending"><span>Google Ads</span><span class="tag">Integração futura</span></div></div>';
    const podium =
      "<h3>Top 3 fontes por agendamentos</h3>" +
      (ranking.length
        ? '<div class="source-ranking">' +
          ranking
            .map(
              (x) =>
                "<div><strong>" +
                fmt(x.booked) +
                '</strong><div class="rank-track"><i style="height:' +
                (100 * x.booked) / maxBooked +
                '%"></i></div><small>' +
                x.name +
                "</small></div>",
            )
            .join("") +
          "</div>"
        : '<p class="muted">Sem agendamentos neste recorte.</p>');
    const details =
      "<h3>Detalhamento da origem</h3>" +
      ordered
        .map(({ name, key, items }) => {
          const groups = new Map();
          for (const r of items) {
            const label = r.name;
            const stats = groups.get(label) ?? { leads: 0, booked: 0 };
            stats.leads += r.count;
            stats.booked += r.booked;
            groups.set(label, stats);
          }
          return (
            '<details class="source-item"><summary><span>' +
            name +
            "</span></summary>" +
            (groups.size
              ? table(
                  ["Origem", "Leads", "Agendados"],
                  [...groups]
                    .sort((a, b) => b[1].leads - a[1].leads)
                    .map(([l, v]) => [l, fmt(v.leads), fmt(v.booked)]),
                )
              : '<p class="muted">Sem registros neste recorte.</p>') +
            "</details>"
          );
        })
        .join("");
    return box("Fontes dos leads no CRM", chart + podium + details);
  }
  function goalChart(model) {
    const cn = $("#goalChart");
    if (!cn) return;
    const { days, cutoff, monthly, goals } = model,
      target = goals[goalMetric],
      byDay = new Map(group(monthly, "date"));
    const points = [];
    let count = 0;
    for (let i = 1; i <= cutoff; i++) {
      count +=
        byDay.get(model.month + "-" + String(i).padStart(2, "0"))?.[
          goalMetric
        ] ?? 0;
      points.push(count);
    }
    const w = cn.clientWidth,
      h = cn.clientHeight,
      scale = devicePixelRatio;
    cn.width = w * scale;
    cn.height = h * scale;
    const g = cn.getContext("2d");
    g.scale(scale, scale);
    const left = 37,
      right = w - 16,
      bottom = h - 25,
      top = 12,
      max = Math.max(target, count, 1);
    const x = (d) => left + ((right - left) * d) / days,
      y = (n) => bottom - ((bottom - top) * n) / max;
    g.font = "11px system-ui";
    g.fillStyle = "#716681";
    for (let i = 0; i <= 4; i++) {
      const n = (max * i) / 4;
      g.strokeStyle = "#eee9f5";
      g.beginPath();
      g.moveTo(left, y(n));
      g.lineTo(right, y(n));
      g.stroke();
      g.fillText(fmt(Math.round(n)), 0, y(n) + 4);
    }
    [1, Math.ceil(days / 2), days].forEach((d) =>
      g.fillText(String(d), x(d) - 5, h - 7),
    );
    if (target) {
      g.strokeStyle = "#a698bd";
      g.lineWidth = 2;
      g.setLineDash([5, 4]);
      g.beginPath();
      g.moveTo(x(0), y(0));
      g.lineTo(x(days), y(target));
      g.stroke();
      g.setLineDash([]);
    }
    g.beginPath();
    g.moveTo(x(0), y(0));
    points.forEach((n, i) => g.lineTo(x(i + 1), y(n)));
    g.strokeStyle = "#187e69";
    g.lineWidth = 2.5;
    g.stroke();
    g.lineTo(x(cutoff), y(0));
    g.closePath();
    g.fillStyle = "#208a6c20";
    g.fill();
    if (points.length) {
      g.fillStyle = "#187e69";
      g.beginPath();
      g.arc(x(cutoff), y(count), 4, 0, Math.PI * 2);
      g.fill();
    }
    cn.onpointermove = (e) => {
      const d = Math.max(
        1,
        Math.min(
          days,
          Math.round(((e.offsetX - left) / (right - left)) * days),
        ),
      );
      $("#goalHover").textContent =
        "Dia " +
        d +
        " · " +
        (d <= cutoff ? fmt(points[d - 1]) : "A realizar") +
        " · ritmo da meta " +
        fmt(Math.round((target * d) / days));
    };
  }
  function goalModule(m) {
    const { accumulated: a, goals: g, month, cutoff } = m,
      n = a[goalMetric],
      target = g[goalMetric];
    const card = (key, label) =>
      "<div><small>" +
      label +
      "</small><b>" +
      fmt(a[key]) +
      " / " +
      (g[key] ? fmt(g[key]) : "—") +
      "</b><small>" +
      (g[key] ? pct(a[key], g[key]) + " da meta" : "Meta não definida") +
      "</small></div>";
    return box(
      "Acompanhamento de metas",
      '<div class="row"><small>' +
        month.split("-").reverse().join("/") +
        " · acumulado até o dia " +
        cutoff +
        '</small><select id="goalMetric" class="right" aria-label="Indicador da meta"><option value="appointments">Agendamentos</option><option value="crm">Cadastros CRM</option></select></div><div class="goal-stats">' +
        card("appointments", "Agendamentos") +
        card("crm", "Cadastros no CRM") +
        '</div><div class="pair"><strong>' +
        (target ? pct(n, target) + " atingido" : "Meta não definida") +
        "</strong><small>" +
        (target
          ? n >= target
            ? "Meta atingida"
            : fmt(target - n) + " para atingir"
          : "") +
        '</small></div><div class="bar goal-bar"><i style="width:' +
        (target ? Math.min(100, (100 * n) / target) : 0) +
        '%"></i></div><canvas id="goalChart" aria-label="Realizado acumulado e ritmo da meta"></canvas><small id="goalHover">Linha verde: realizado · tracejado: ritmo até a meta mensal.</small>',
    );
  }
  function periodComparison(
    current,
    previous,
    key,
    format,
    lowerIsBetter = false,
    reference = "ao dia anterior",
  ) {
    const now = current[key],
      old = previous?.[key];
    if (now == null) return "—";
    if (old == null) return format(now);
    const delta = Math.round((now - old) * 100) / 100;
    if (!delta)
      return (
        format(now) +
        ' <span class="day-delta unchanged" title="Igual '+reference+'" aria-label="Igual '+reference+'">→</span>'
      );
    const positive = lowerIsBetter ? delta < 0 : delta > 0;
    const label =
      (delta > 0 ? "Aumentou " : "Diminuiu ") +
      format(Math.abs(delta)) +
      " em relação " + reference;
    return (
      format(now) +
      ' <span class="day-delta ' +
      (positive ? "better" : "worse") +
      '" title="' +
      label +
      '" aria-label="' +
      label +
      '">' +
      (delta > 0 ? "↑" : "↓") +
      "</span>"
    );
  }
  const dateOffset = (date, days) =>
    new Date(Date.parse(date) + days * 86400000).toISOString().slice(0, 10);
  const formatDate = (date) => date.split("-").reverse().join("/");
  const weekStart = (date) =>
    dateOffset(date, -((new Date(date).getUTCDay() + 6) % 7));
  function dailyTable(rs, base) {
    const allDays = new Map(group(base, "date"));
    const priorDate = (date) =>
      new Date(Date.parse(date) - 86400000).toISOString().slice(0, 10);
    const withRates = (v) =>
      v && {
        ...v,
        cpm: v.impressions ? (v.spend / v.impressions) * 1000 : null,
        ctr:
          v.impressions && v.clicks != null
            ? (100 * v.clicks) / v.impressions
            : null,
        cpl: v.leads ? v.spend / v.leads : null,
      };
    const percentValue = (n) => n.toFixed(2).replace(".", ",") + "%";
    const columns = [
      ["spend", cash, true],
      ["impressions", fmt],
      ["cpm", cash, true],
      ["clicks", fmt],
      ["ctr", percentValue],
      ["leads", fmt],
      ["cpl", cash, true],
      ["whatsapp", fmt],
      ["crm", fmt],
      ["qualified", fmt],
      ["appointments", fmt],
      ["cpq", cash, true],
    ];
    return table(
      [
        "Dia",
        "Gasto",
        "Impressões",
        "CPM",
        "Cliques no link",
        "CTR do link",
        "Cadastros no AtendHub",
        "CPL",
        "WhatsApp Meta",
        "CRM atribuído",
        "Qualificados",
        "Agendamentos",
        "Custo/qualificado",
      ],
      group(rs, "date")
        .reverse()
        .map(([date, v]) => [
          date.split("-").reverse().join("/"),
          ...columns.map(([key, format, lower]) =>
            dailyComparison(
              withRates(v),
              withRates(allDays.get(priorDate(date))),
              key,
              format,
              lower,
            ),
          ),
        ]),
    );
  }

  function resultsTable(rs, base, weekly = false) {
    const allDays = new Map(group(base, "date"));
    const rows = weekly
      ? [...new Set(rs.map(({ date }) => weekStart(date)))].map((monday) => {
          const sunday = dateOffset(monday, 6);
          const start = monday < range.from ? range.from : monday;
          const end = sunday > range.to ? range.to : sunday;
          const days = [];
          for (let date = start; date <= end; date = dateOffset(date, 1)) days.push(date);
          const current = days.map((date) => allDays.get(date));
          const previous = days.map((date) => allDays.get(dateOffset(date, -7)));
          return {
            date: monday,
            label: formatDate(start) + " a " + formatDate(end) +
              (start !== monday || end !== sunday ? " · Parcial" : ""),
            current: sum(current.filter(Boolean)),
            previous: current.every(Boolean) && previous.every(Boolean) ? sum(previous) : undefined,
          };
        })
      : group(rs, "date").map(([date, current]) => ({
          date, label: formatDate(date), current, previous: allDays.get(dateOffset(date, -1)),
        }));
    const withRates = (v) =>
      v && {
        ...v,
        cpm: v.impressions && v.spend != null ? (v.spend / v.impressions) * 1000 : null,
        ctr:
          v.impressions && v.clicks != null
            ? (100 * v.clicks) / v.impressions
            : null,
        cpl: v.leads && v.spend != null ? v.spend / v.leads : null,
      };
    const percentValue = (n) => n.toFixed(2).replace(".", ",") + "%";
    const columns = [
      ["spend", cash, true],
      ["impressions", fmt],
      ["cpm", cash, true],
      ["clicks", fmt],
      ["ctr", percentValue],
      ["leads", fmt],
      ["cpl", cash, true],
      ["whatsapp", fmt],
      ["crm", fmt],
      ["qualified", fmt],
      ["appointments", fmt],
      ["cpq", cash, true],
    ];
    return table(
      [
        weekly ? "Semana" : "Dia",
        "Gasto",
        "Impressões",
        "CPM",
        "Cliques no link",
        "CTR do link",
        "Cadastros no AtendHub",
        "CPL",
        "WhatsApp Meta",
        "CRM atribuído",
        "Qualificados",
        "Agendamentos",
        "Custo/qualificado",
      ],
      rows.sort((a, b) => b.date.localeCompare(a.date)).map(({ label, current, previous }) => {
        const value = withRates(current);
        const baseline = withRates(previous);
        return [
          label,
          ...columns.map(([key, format, lower]) =>
            periodComparison(value, baseline, key, format, lower,
              weekly ? "à semana anterior (mesmos dias)" : "ao dia anterior"),
          ),
        ];
      }),
    );
  }
  function serviceRevenue(rows) {
    const grouped = new Map();
    for (const r of rows) {
      const name = escapeText(r.service);
      const item = grouped.get(name) ?? {
        name,
        attended: 0,
        revenue: 0,
        scheduledValue: 0,
      };
      item.revenue += r.cents / 100;
      item.attended += r.count;
      item.scheduledValue += (r.scheduledCents ?? r.cents) / 100;
      grouped.set(name, item);
    }
    return [...grouped.values()];
  }
  function revenuePanel(rows) {
    const services = serviceRevenue(rows);
    const revenue = services.reduce((n, r) => n + r.revenue, 0),
      attended = services.reduce((n, r) => n + r.attended, 0),
      scheduled = services.reduce((n, r) => n + r.scheduledValue, 0);
    return box(
      "Faturamento atribuído",
      '<div class="revenue-stats">' +
        [
          ["Faturamento total", cash(revenue)],
          ["Ticket médio", cost(revenue, attended)],
          ["Valor agendado", cash(scheduled)],
        ]
          .map(
            ([label, v]) =>
              "<div><small>" + label + "</small><b>" + v + "</b></div>",
          )
          .join("") +
        "</div>" +
        table(
          ["Serviço", "Comparecidos", "Faturamento", "Ticket médio"],
          services.map((r) => [
            r.name,
            fmt(r.attended),
            cash(r.revenue),
            cost(r.revenue, r.attended),
          ]),
        ) +
        '<p class="muted">O faturamento considera comparecimentos com valor registrado. Valor agendado é o total previsto dos agendamentos.</p>',
    );
  }
  function summaryFinance(rows) {
    const services = serviceRevenue(rows).sort((a, b) => b.revenue - a.revenue);
    const revenue = services.reduce((n, v) => n + v.revenue, 0),
      attended = services.reduce((n, v) => n + v.attended, 0),
      booked = services.reduce((n, v) => n + v.scheduledValue, 0),
      max = Math.max(1, ...services.map((v) => v.revenue));
    return (
      '<section class="finance-section"><div class="row"><h2>Financeiro</h2><span class="tag">Valores registrados</span></div><div class="cards">' +
      [
        ["Faturamento total", cash(revenue)],
        ["Ticket médio", cost(revenue, attended)],
        ["Valor agendado", cash(booked)],
      ]
        .map(
          ([label, v]) =>
            '<div class="box metric"><small>' +
            label +
            "</small><b>" +
            v +
            "</b></div>",
        )
        .join("") +
      '</div><div class="summary-pair">' +
      box(
        "Faturamento diário",
        '<small>▮ Faturamento diário (eixo direito, R$) · ● Ticket médio (eixo esquerdo)</small><div class="chart-wrap"><canvas id="financeChart" tabindex="0" aria-label="Faturamento diário e ticket médio"></canvas><small class="finance-hover" hidden></small></div>',
      ) +
      box(
        "Faturamento por serviço",
        services
          .map(
            (v) =>
              '<div class="finance-service"><div class="pair"><strong>' +
              v.name +
              "</strong><b>" +
              cash(v.revenue) +
              '</b></div><div class="bar" aria-hidden="true"><i style="width:' +
              (100 * v.revenue) / max +
              '%"></i></div><small>' +
              pct(v.revenue, revenue) +
              " do faturamento · " +
              fmt(v.attended) +
              " comparecimentos · ticket " +
              cost(v.revenue, v.attended) +
              "</small></div>",
          )
          .join(""),
      ) +
      "</div><small>Faturamento a partir dos comparecimentos com valor. Valor agendado é a previsão.</small></section>"
    );
  }
  function draw() {
    const a = range.from,
      b = range.to,
      days = Math.round((Date.parse(b) - Date.parse(a)) / 86400000) + 1;
    const rs = tab === "Funil VIDA" ? campaignRows(report) : dailyRows(report),
      prior =
        tab === "Funil VIDA" ? campaignRows(previous) : dailyRows(previous),
      base = [...prior, ...rs];
    const total = { ...sum([totalFor(report)]) },
      prev = sum([totalFor(previous)]);
    const month = b.slice(0, 7),
      monthDays = new Date(
        Date.UTC(+month.slice(0, 4), +month.slice(5), 0),
      ).getUTCDate();
    const cutoff = Math.min(
        +b.slice(-2),
        Math.max(
          0,
          Math.round(
            (Date.parse(
              new Intl.DateTimeFormat("en-CA", {
                timeZone: "America/Sao_Paulo",
                year: "numeric",
                month: "2-digit",
                day: "2-digit",
              }).format(new Date()),
            ) -
              Date.parse(month + "-01")) /
              86400000,
          ) + 1,
        ),
      ),
      entries = Object.entries(goalData?.series ?? {})
        .filter(([date]) => date <= b)
        .map(([date, v]) => ({ date, crm: v.leads, appointments: v.bookings }));
    const monthly = {
      month,
      days: monthDays,
      cutoff,
      monthly: entries,
      accumulated: {
        crm: entries.reduce((n, r) => n + r.crm, 0),
        appointments: entries.reduce((n, r) => n + r.appointments, 0),
      },
      goals: {
        spend: goalData?.daily_budget ?? 0,
        crm: goalData?.leads ?? 0,
        appointments: goalData?.bookings ?? 0,
      },
    };
    const enrich = (v) => ({
      ...v,
      ctr: v.impressions ? (100 * v.clicks) / v.impressions : null,
    });
    const trend = () =>
      box(
        "Evolução diária",
        '<div class="row"><select id="metric" aria-label="Métrica do gráfico">' +
          metrics
            .map(([k, l]) => '<option value="' + k + '">' + l + "</option>")
            .join("") +
          "</select><small>▮ Cadastros no AtendHub · ● Métrica selecionada" +
          (series === "spend" && monthly.goals.spend > 0
            ? " · linha verde: meta diária"
            : "") +
          "" +
          (comparison ? " · tracejado: período anterior" : "") +
          '</small></div><div class="chart-wrap"><canvas tabindex="0" id="chart" aria-label="Evolução diária. Use as setas para consultar os dias"></canvas><small id="hover" hidden></small></div>',
      );
    let html = "";
    if (tab === "Resumo") {
      html =
        '<div class="cards">' +
        metrics
          .map(
            ([k, l, f]) =>
              '<div class="box metric"><small>' +
              l +
              "</small><b>" +
              renderMetric(k, f, total) +
              "</b><small>" +
              (comparison && prev[k] > 0 && total[k] != null
                ? (((total[k] - prev[k]) / prev[k]) * 100)
                    .toFixed(1)
                    .replace(".", ",") + "% vs. anterior"
                : "No período") +
              "</small></div>",
          )
          .join("") +
        '</div><div class="summary-pair">' +
        trend() +
        conversionFunnel(total) +
        "</div>" +
        box(
          "Eficiência e entrega",
          table(
            [
              "Impressões",
              "Cliques",
              "CTR do link",
              "CPC",
              "CPM",
              "CPL AtendHub",
              "Cadastros Meta",
              "Conversas WhatsApp Meta",
              "CRM → agendamento",
            ],
            [
              [
                fmt(total.impressions),
                fmt(total.clicks),
                pct(total.clicks, total.impressions),
                cost(total.spend, total.clicks),
                cash(cpm(total)),
                cost(total.spend, total.leads),
                fmt((report.totals ?? []).find(m => m.currency === currency)?.form_leads),
                fmt(total.whatsapp),
                pct(total.appointments, total.crm),
              ],
            ],
          ),
        ) +
        (scope
          ? ""
          : '<div class="spacer">' +
            box(
              "Desempenho por cliente",
              table(
                [
                  "Cliente",
                  "Investimento",
                  "Cadastros Meta",
                  "Atribuídos CRM",
                  "Qualificados",
                  "Agendamentos",
                ],
                clients.map((c) => {
                  const v = sum(
                    report.campaigns
                      .filter(
                        (r) => r.client_id === c.id && r.currency === currency,
                      )
                      .map((r) => toRow(r.metrics)),
                  );
                  return [
                    options.portal
                      ? escapeText(c.name)
                      : '<a class="link" href="/app/clientes/' +
                        encodeURIComponent(c.id) +
                        '?aba=trafego-pago">' +
                        escapeText(c.name) +
                        "</a>",
                    cash(v.spend),
                    fmt(v.leads),
                    fmt(v.crm),
                    fmt(v.qualified),
                    fmt(v.appointments),
                  ];
                }),
              ),
            ) +
            "</div>");
    }
    if (tab === "Resumo")
      html +=
        '<div class="summary-pair">' +
        goalModule(monthly) +
        leadSources(rs) +
        "</div>" +
        summaryFinance(report.services ?? []);

    if (tab === "Diário")
      html =
        trend() +
        '<div class="spacer">' +
        box(
          "Resultados por dia",
          '<p class="muted">Cadastros contabiliza pessoas únicas no AtendHub. As setas comparam com o dia anterior. Em gastos e custos, a queda fica verde.</p>' +
            dailyTable(rs, base),
        ) +
        "</div>" +
        '<div class="spacer">' +
        box(
          "Resultados por semana",
          '<p class="muted">Semanas de segunda a domingo. As setas comparam os mesmos dias da semana anterior quando há dados para todo o recorte. Em gastos e custos, a queda fica verde.</p>' +
            resultsTable(rs, base, true),
        ) +
        "</div>";
    if (tab === "Funil VIDA") {
      const current = stages[activeVida],
        [description, key, label, format, target, direction] =
          vidaInfo[activeVida];
      const currentRows = rs.filter((r) => r.stage === current),
        previousRows = prior.filter((r) => r.stage === current);
      const value = enrich(sum(currentRows)),
        old = enrich(sum(previousRows));
      const measured = (v, k, f) => (v == null ? "—" : f(v));
      const stageCards = stages
        .map((name, i) => {
          const [description, k, metric, f, benchmark, rule] = vidaInfo[i];
          const filtered = rs.filter((r) => r.stage === name),
            v = enrich(sum(filtered)),
            n = filtered.length ? v[k] : null;
          const threshold = ["profileVisits", "video50", "leads"].includes(k)
            ? (benchmark * (scope ? 1 : clients.length) * Math.max(days, 1)) / 7
            : benchmark;
          const status =
            n == null
              ? "Dados insuficientes"
              : (rule === "mínimo" ? n >= threshold : n <= threshold)
                ? "Dentro da meta"
                : "Atenção";
          return (
            '<button class="vida-card ' +
            (i === activeVida ? "chosen" : "") +
            '" style="--stage-color:' +
            ["#6550bf", "#287382", "#946136", "#347256"][i] +
            '" data-vida="' +
            i +
            '" aria-pressed="' +
            (i === activeVida) +
            '"><span class="vida-card-title"><strong>' +
            name +
            '</strong><span class="vida-status ' +
            (status === "Atenção"
              ? "warning"
              : status === "Dentro da meta"
                ? "good"
                : "") +
            '">' +
            status +
            '</span></span><span class="vida-description">' +
            description +
            '</span><span class="vida-result"><span><small>' +
            metric +
            "</small><b>" +
            measured(n, k, f) +
            "</b></span>" +
            "<span><small>" +
            stageResultCostLabel(codes[i]) +
            "</small><b>" +
            cost(v.spend, v[k]) +
            "</b></span>" +
            "<span><small>Investimento</small><b>" +
            cash(v.spend) +
            "</b></span><span><small>CPM</small><b>" +
            cash(cpm(v)) +
            "</b></span></span></button>"
          );
        })
        .join("");
      const goal = ["profileVisits", "video50", "leads"].includes(key)
        ? (target * (scope ? 1 : clients.length) * Math.max(days, 1)) / 7
        : target;
      const delta =
        comparison && previousRows.length && old[key] > 0 && value[key] != null
          ? (((value[key] - old[key]) / old[key]) * 100)
              .toFixed(1)
              .replace(".", ",") + "% vs. anterior"
          : "—";
      html =
        '<div class="vida-cards" aria-label="Etapas do Funil VIDA">' +
        stageCards +
        '</div><div class="vida-detail"><section class="box"><div class="row"><h2>' +
        current +
        '</h2><button class="right" id="vidaCampaigns">Ver campanhas da etapa →</button></div><div class="cards">' +
        [
          [
            label,
            measured(currentRows.length ? value[key] : null, key, format),
          ],
          ["Meta " + direction, format(Math.round(goal * 100) / 100)],
          ["Variação", delta],
          ["Participação na verba", pct(value.spend, total.spend)],
          ...(activeVida >= 2
            ? [["CPL", cost(value.spend, value.leads)]]
            : []),
        ]
          .map(
            ([l, n]) =>
              '<div class="box metric"><small>' +
              l +
              "</small><b>" +
              n +
              "</b></div>",
          )
          .join("") +
        '</div><div class="chart-wrap"><small>Evolução diária · ● Investimento · ▮ ' +
        vidaChartSeries[activeVida].barLabel +
        (vidaChartSeries[activeVida].countLine ? " · ● " + label : "") +
        (comparison ? " · tracejado: período anterior" : "") +
        '</small><canvas id="vidaChart" tabindex="0" aria-label="Evolução diária da etapa"></canvas><small id="hover" hidden></small></div></section><section class="box"><h2>Indicadores da etapa</h2><div class="vida-metrics">' +
        [
          ["Impressões", fmt(value.impressions)],
          ["CPM", cash(cpm(value))],
          ...(activeVida < 2 ? [[stageResultCostLabel(codes[activeVida]), cost(value.spend, value[key])]] : []),
          ["Alcance estimado", fmt(options.reach?.[codes[activeVida]])],
          ["Cliques no link", fmt(value.clicks)],
          ["CTR do link", pct(value.clicks, value.impressions)],
          ["Cadastros Meta", fmt(value.leads)],
          ["Cadastros atribuídos no CRM", fmt(value.crm)],
          ["CPL", cost(value.spend, value.leads)],
          ["Visitas ao perfil", fmt(value.profileVisits)],
          ["Visualizações de 50% do vídeo ou mais", fmt(value.video50)],
          ["Conversas WhatsApp Meta", fmt(value.whatsapp)],
          ["Qualificados CRM", fmt(value.qualified)],
          ["Agendamentos CRM", fmt(value.appointments)],
        ]
          .map(
            ([l, n]) => "<div><small>" + l + "</small><b>" + n + "</b></div>",
          )
          .join("") +
        '</div><p class="muted">Referências semanais do método VIDA.</p></section></div>';
      html +=
        '<div class="summary-pair">' +
        box(
          "Conversão no CRM · " + current,
          [
            ["Leads atribuídos", value.crm],
            ["Qualificados", value.qualified],
            ["Agendamentos", value.appointments],
          ]
            .map(
              ([l, n]) =>
                '<div class="pair"><span>' +
                l +
                "</span><b>" +
                n +
                " · " +
                pct(n, value.crm) +
                '</b></div><div class="bar"><i style="width:' +
                (value.crm ? (100 * n) / value.crm : 0) +
                '%"></i></div>',
            )
            .join("") +
            "<small>Coorte pela data de entrada. As etapas VIDA classificam campanhas.</small>",
        ) +
        revenuePanel(
          (report.services ?? []).filter((r) => r.stage === codes[activeVida]),
        ) +
        "</div>";
    }
    root.innerHTML = html;

    if (tab === "Funil VIDA") {
      const current = stages[activeVida];
      const daily = (source) =>
        group(
          source.filter((r) => r.stage === current),
          "date",
        ).map(([d, v]) => [d, enrich(v)]);
      chart(
        daily(rs),
        comparison ? daily(prior) : [],
        "spend",
        cash,
        "#vidaChart",
        null,
        false,
        vidaChartSeries[activeVida],
      );
      root.querySelectorAll("[data-vida]").forEach(
        (button) =>
          (button.onclick = () => {
            activeVida = +button.dataset.vida;
            draw();
            root
              .querySelector('[data-vida="' + activeVida + '"]')
              .focus({ preventScroll: true });
          }),
      );
      $("#vidaCampaigns").onclick = () => {
        onCampaigns(codes[activeVida]);
      };
    }
    if ($("#metric")) {
      $("#metric").value = series;
      $("#metric").onchange = (e) => {
        series = e.target.value;
        draw();
      };
      const f = metrics.find((m) => m[0] === series)[2];
      chart(
        group(rs, "date"),
        comparison ? group(prior, "date") : [],
        series,
        f,
        "#chart",
        series === "spend" && monthly.goals.spend > 0
          ? monthly.goals.spend
          : null,
      );
    }
    if ($("#financeChart")) {
      const byDate = Object.groupBy(
        [...(report.services ?? [])].sort((a, b) => a.day.localeCompare(b.day)),
        (r) => r.day,
      );
      const points = Object.entries(byDate).map(([date, records]) => {
        const services = serviceRevenue(records);
        const revenue = services.reduce((n, r) => n + r.revenue, 0),
          attended = services.reduce((n, r) => n + r.attended, 0);
        return [
          date,
          { revenue, attended, ticket: attended ? revenue / attended : null },
        ];
      });
      chart(points, [], "ticket", cash, "#financeChart", null, true);
    }
    if ($("#goalMetric")) {
      $("#goalMetric").value = goalMetric;
      $("#goalMetric").onchange = (e) => {
        goalMetric = e.target.value;
        draw();
      };
      goalChart(monthly);
    }
  }
  draw();
  let width = root.clientWidth;
  const observer = new ResizeObserver(() => {
    if (width !== root.clientWidth) {
      width = root.clientWidth;
      draw();
    }
  });
  observer.observe(root);
  return () => observer.disconnect();
}
