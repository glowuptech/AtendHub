import { z } from "zod";
import { sessionOrganizationContext } from "@/lib/supabase/organization-session";
import { RangeSchema, localDay, shiftDay } from "@/lib/date-range";
import {
  paidMediaAdmin,
  requireAdmin,
  reportFailure,
  allRows,
} from "@/features/paid-media/server";
import { getMetaAccess } from "@/features/paid-media/meta-credentials";
import { tenantSlug } from "@/features/client-domains/model";

type Row = { day: string; event: string; count: number };
type Pixel = { pixel: string; form_id: string; name: string };
export async function GET(req: Request) {
  const auth = await sessionOrganizationContext();
  if ("error" in auth) return auth.error ?? Response.json({error:"Sessão indisponível."},{status:401});
  try {
    requireAdmin(auth);
    if (tenantSlug(req.headers.get("host")))
      return Response.json({ error: "Área da equipe." }, { status: 403 });
    const params = new URL(req.url).searchParams;
    const range = RangeSchema.parse(Object.fromEntries(params));
    const client = params.get("client")
      ? z.uuid().parse(params.get("client"))
      : null;
    const db = paidMediaAdmin();
    const scope = { p_org: auth.organizationId, p_client: client };
    const pixels = await allRows<Pixel>((a, b) =>
      db
        .rpc("atendhub_form_pixel_catalog", scope)
        .select("*")
        .order("pixel")
        .order("form_id")
        .range(a, b),
    );
    const pixel = params.get("pixel");
    if (!pixel) return Response.json({ pixels });
    if (!pixels.some((p) => p.pixel === pixel))
      return Response.json({ error: "Pixel indisponível." }, { status: 404 });
    const start = range.from + "T00:00:00-03:00",
      end = shiftDay(range.to, 1) + "T00:00:00-03:00";
    const native = await allRows<Row>((a, b) =>
      db
        .rpc("atendhub_pixel_daily", {
          ...scope,
          p_pixel: pixel,
          p_start: start,
          p_end: end,
        })
        .select("*")
        .order("day")
        .order("event")
        .range(a, b),
    );
    const delivery = await allRows<{
      event: string;
      registered: number;
      accepted: number;
      pending: number;
      expired: number;
    }>((a, b) =>
      db
        .rpc("atendhub_conversion_totals", {
          ...scope,
          p_pixel: pixel,
          p_start: start,
          p_end: end,
        })
        .select("*")
        .order("event")
        .range(a, b),
    ).catch(() => null);
    let meta: Row[] | null = null;
    let quality: Record<string, number> = {};
    let notice = "";
    try {
      const { token, version } = await getMetaAccess(db, auth.organizationId);
      async function graph(edge: string, query: Record<string, string>) {
        const url = new URL(
          "https://graph.facebook.com/" + version + "/" + pixel + "/" + edge,
        );
        url.search = new URLSearchParams(query).toString();
        const res = await fetch(url, {
          headers: { Authorization: "Bearer " + token },
          cache: "no-store",
          signal: AbortSignal.timeout(12000),
        });
        if (!res.ok) throw new Error("Meta HTTP " + res.status);
        return res.json();
      }
      const [stats, emq] = await Promise.allSettled([
        (async () => {
          const result: Row[] = [];
          const seen = new Set<string>();
          let after = "";
          do {
            const page = await graph("stats", {
              aggregation: "event",
              start_time: String(Date.parse(start) / 1000),
              end_time: String(Date.parse(end) / 1000 - 1),
              ...(after && { after }),
            });
            if (!Array.isArray(page.data))
              throw new Error("Formato de estatísticas indisponível");
            for (const bucket of page.data) {
              const raw = bucket.start_time;
              const day = localDay(
                /^\d{10}$/.test(String(raw))
                  ? new Date(Number(raw) * 1000).toISOString()
                  : raw,
              );
              if (day < range.from || day > range.to) continue;
              for (const item of bucket.data) {
                if (
                  typeof item.value !== "string" ||
                  item.count == null ||
                  !Number.isFinite(Number(item.count))
                )
                  throw new Error("Métrica indisponível");
                result.push({
                  day,
                  event: item.value,
                  count: Number(item.count),
                });
              }
            }
            if (!page.paging?.next) break;
            after =
              page.paging.cursors?.after ||
              new URL(page.paging.next).searchParams.get("after");
            if (!after || seen.has(after))
              throw new Error("Paginação incompleta");
            seen.add(after);
          } while (after);
          return result;
        })(),
        graph("dataset_quality", { fields: "web{event_match_quality}" }),
      ]);
      if (stats.status === "fulfilled") meta = stats.value;
      else
        notice =
          "A Meta não disponibilizou as estatísticas deste período. Confira o acesso de leitura ao Pixel e tente um período menor.";
      if (emq.status === "fulfilled") {
        const q = emq.value.data?.[0]?.web?.event_match_quality;
        if (Array.isArray(q))
          for (const item of q) {
            const score =
              item.event_match_quality_score ??
              item.match_quality_score ??
              item.event_match_quality;
            if (
              typeof item.event_name === "string" &&
              score != null &&
              Number.isFinite(Number(score)) &&
              Number(score) >= 0 &&
              Number(score) <= 10
            )
              quality[item.event_name] = Number(score);
          }
      }
    } catch {
      notice = "Confira a credencial de leitura da Meta em Contas vinculadas.";
    }
    return Response.json({ native, meta, quality, notice, delivery });
  } catch (e) {
    const { error, status } = reportFailure(e);
    return Response.json({ error }, { status });
  }
}
