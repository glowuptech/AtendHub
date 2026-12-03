import { it, expect } from "vitest";
import { makePersistedPathForm } from "../editor-harness/path-fixture";
import {
  eligibleSteps,
  validateRouting,
} from "@/features/forms/services/routing";
import {
  fromLegacy,
  keyOf,
  END,
  walkFlow,
} from "@/features/forms/services/visual-flow";
import { copyStep } from "@/features/forms/services/duplicate-form";
import { VersionSchema } from "@/domain/schemas";
it("preserva caminhos herdados inclusive após uma pergunta comum entre duas exclusivas", () => {
  const {
    fields,
    versions: [v],
  } = makePersistedPathForm();
  const [router, a, b, common] = v.steps;
  v.steps = [router, common, a, b];
  const graph = fromLegacy(v, fields);
  for (const option of fields.find(
    (f) => f.id === router.question.fieldDefinitionId,
  )!.options) {
    const answers = { [router.question.id]: option.id };
    expect(
      walkFlow({ ...v, visualFlow: graph }, fields, answers).steps,
    ).toEqual(eligibleSteps(v, fields, answers));
  }
});
it("mantém atalhos e respostas ao criar a próxima versão e impede ciclos e saídas ausentes", () => {
  const {
    fields,
    versions: [v],
  } = makePersistedPathForm();
  const [router, a, b] = v.steps;
  const g = fromLegacy(v, fields);
  const option = fields.find((f) => f.id === router.question.fieldDefinitionId)!
    .options[0];
  const edge = g.exits[keyOf(router)]["option/" + option.id];
  edge.to = END;
  const version = VersionSchema.parse({
    ...v,
    steps: v.steps.filter((s) => s !== a),
    visualFlow: g,
  });
  validateRouting(version, fields);
  const clone = { ...version, steps: version.steps.map(copyStep) },
    answers = { [clone.steps[0].question.id]: option.id };
  expect(walkFlow(clone, fields, answers)).toEqual({
    steps: [clone.steps[0]],
    complete: true,
  });
  g.exits[keyOf(b)].next = { to: keyOf(router) };
  expect(() => validateRouting({ ...version, visualFlow: g }, fields)).toThrow(
    /ciclo/,
  );
  edge.to = null;
  expect(() => validateRouting({ ...version, visualFlow: g }, fields)).toThrow(
    /destino/,
  );
});
