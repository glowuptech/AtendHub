import { expect, it } from "vitest";
import { newArrivals } from "@/features/inbox/services/arrival";
it("toca apenas para novas entradas e ignora carga inicial, leitura e saída", () => {
  const row = {
    id: "a",
    unreadCount: 2,
    lastInboundAt: "2026-12-03T12:00:00Z",
  };
  expect(newArrivals(undefined, [row])).toEqual([]);
  expect(newArrivals([row], [{ ...row, unreadCount: 1 }])).toEqual([]);
  expect(newArrivals([row], [row])).toEqual([]);
  const next = { ...row, lastInboundAt: "2026-12-03T12:01:00Z" };
  expect(newArrivals([row], [next])).toEqual([next]);
  const alreadyRead = { ...next, unreadCount: 0 };
  expect(newArrivals([row], [alreadyRead])).toEqual([alreadyRead]);
  expect(newArrivals([], [alreadyRead])).toEqual([]);
  expect(newArrivals([], [row])).toEqual([row]);
});
