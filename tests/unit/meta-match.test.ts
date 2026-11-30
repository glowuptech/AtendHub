import { expect, it } from "vitest";
import {
  matchContacts,
  matchCookies,
} from "@/features/forms/services/meta-match";
it("conserva o clique real e deixa uma visita direta sem fbc", () => {
  const direct = new Request("https://example.com");
  expect(matchCookies(direct, null).fbc).toBeUndefined();
  const click = "fb.1.1796000000000.clique_real";
  expect(matchCookies(direct, click).fbc).toBe(click);
  const cookies = new Request(direct, {
    headers: { cookie: "_fbp=fb.1.1796000000000.42; _fbc=" + click },
  });
  expect(matchCookies(cookies, "fb.1.1796000000001.clique_real")).toEqual({
    fbp: "fb.1.1796000000000.42",
    fbc: click,
  });
});
it("normaliza o contato e restringe a identidade externa ao cliente", () => {
  const a = matchContacts("a", {
    phone: "(11) 98765-4321",
    email: " A@B.Com ",
  });
  expect(a).toEqual(
    matchContacts("a", { phone: "+5511987654321", email: "a@b.com" }),
  );
  expect(a.external_id).not.toEqual(
    matchContacts("b", { phone: "11987654321" }).external_id,
  );
  expect(matchContacts("a", {})).toEqual({});
});
