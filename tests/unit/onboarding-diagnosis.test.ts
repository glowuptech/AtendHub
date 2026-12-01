import { expect, it } from "vitest";
import { summarizeInterview } from "@/features/onboarding/diagnosis";
it("mantém lacunas visíveis e preserva a fonte de respostas parciais", () => {
  const sections = summarizeInterview([
    {
      section: "services",
      revision: 3,
      answers: ["Consulta", " A confirmar ", ""],
    },
  ]);
  expect(sections).toHaveLength(10);
  expect(sections.reduce((v, s) => v + s.entries.length, 0)).toBe(54);
  const service = sections.find((s) => s.id === "services")!;
  expect(service.documented).toBe(1);
  expect(service.revision).toBe(3);
  expect(service.entries[1].pending).toBe(true);
  expect(sections.find((s) => s.id === "swot")?.documented).toBe(0);
});
