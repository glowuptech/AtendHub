import { afterEach, expect, it, vi } from "vitest";
import { loadOnboarding } from "@/features/onboarding/records";

afterEach(() => vi.unstubAllGlobals());

it("preenche campos nulos nos registros de onboarding", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json([
    { section: "profile", revision: 1, answers: [null, "Resposta"] },
  ])));
  await expect(loadOnboarding("/api/onboarding")).resolves.toEqual([
    { section: "profile", revision: 1, answers: ["", "Resposta"] },
  ]);
});

it("informa o problema quando a API não retorna os registros esperados", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ data: [] })));
  await expect(loadOnboarding("/api/onboarding")).rejects.toThrow("dados inválidos");
});
