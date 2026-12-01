import { expect, it } from "vitest";
import { emptyPlan, planInput, stages } from "@/features/paid-media/model";
import {
  allocateBudget,
  applyVidaTemplate,
} from "@/features/paid-media/vida-templates";
it("distribui inclusive centavos e mantém a verba e a redação já editadas", () => {
  expect(allocateBudget(3, [25, 25, 25, 25])).toEqual([1, 1, 1, 0]);
  const plan = emptyPlan("d561abc1-770e-4c81-89dc-ca6577adfde2", "2026-12-01");
  const initial = applyVidaTemplate(
    plan,
    "local",
    [{ section: "goals", revision: 1, answers: ["Aumentar agendamentos"] }],
    "Centro",
    105,
  );
  expect(stages.reduce((n, s) => n + initial.stages[s].budgetCents, 0)).toBe(
    105,
  );
  expect(initial.objective).toBe("Aumentar agendamentos");
  initial.stages.DES.creative = "Briefing editado";
  const next = applyVidaTemplate(initial, "conversion", [], "", 65000);
  expect(next.stages).toEqual(initial.stages);
  expect(planInput.safeParse(next).success).toBe(true);
});
