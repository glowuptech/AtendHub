import { afterEach, expect, it, vi } from "vitest";
const { db } = vi.hoisted(() => ({ db: { from: vi.fn() } }));
vi.mock("server-only", () => ({}));
vi.mock("@/features/whatsapp/server", () => ({ integrationAdmin: () => db }));
vi.mock("@/features/forms/services/form-capi-secret", () => ({
  formCapiSecret: async () => ({ token: "fake" }),
}));
import {
  sendFormConversion,
  retryFormConversions,
} from "@/features/forms/services/conversions-api";
afterEach(() => vi.unstubAllGlobals());
it("preserva ID e horário da visita na retentativa e só confirma a aceitação explícita", async () => {
  let row: Record<string, any> | undefined;
  let sends = 0;
  const transport = vi.fn(async () =>
    Response.json({ events_received: ++sends === 1 ? 0 : 1 }),
  );
  vi.stubGlobal("fetch", transport);
  db.from.mockImplementation(() => {
    const chain: any = {};
    for (const name of [
      "eq",
      "lte",
      "is",
      "gt",
      "order",
      "select",
      "delete",
      "lt",
      "not",
    ])
      chain[name] = () => chain;
    chain.upsert = (entry: object) => {
      row = { ...entry, id: "row", attempts: 0 };
      return chain;
    };
    chain.update = (entry: Record<string, unknown>) => {
      if (Object.keys(entry).length > 1 || entry.next_attempt)
        Object.assign(row!, entry);
      return chain;
    };
    chain.maybeSingle = async () => ({ data: { ...row } });
    chain.limit = async () => ({ data: [{ ...row }] });
    return chain;
  });
  await sendFormConversion(
    new Request("https://site.example/f/form"),
    "form",
    "form",
    "123456",
    "PageView",
    crypto.randomUUID(),
    { client: "c" },
  );
  expect(row?.accepted_at).toBeUndefined();
  expect(row?.payload).toBeTruthy();
  await retryFormConversions();
  expect(row?.accepted_at).toBeTruthy();
  expect(row?.payload).toBeNull();
  const bodies = (
    transport.mock.calls as unknown as [string, RequestInit][]
  ).map(([, init]) => JSON.parse(String(init.body)));
  expect(bodies[1].data).toEqual(bodies[0].data);
});
