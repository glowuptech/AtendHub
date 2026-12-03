import { z } from "zod";
import type {
  CustomFieldDefinition,
  FieldValue,
  FormStep,
  FormVersion,
} from "@/domain/schemas";
import { buttonEventName } from "./settings";

const point = z.object({ x: z.number(), y: z.number() });
const edge = z.object({
  to: z.string().nullable(),
  byPath: z.record(z.string(), z.string()).optional(),
  event: buttonEventName.optional(),
});
export const visualFlowSchema = z.object({
  start: z.string().nullable(),
  positions: z.record(z.string(), point),
  exits: z.record(z.string(), z.record(z.string(), edge)),
  conclusion: z.boolean().default(true),
});
export type VisualFlow = z.infer<typeof visualFlowSchema>;
export type Point = z.infer<typeof point>;
export const END = "@end",
  CONTACT = "@contact";
export const keyOf = (s: FormStep) => s.trackingId ?? s.id;
export function ports(step: FormStep, field?: CustomFieldDefinition) {
  const options =
    field?.type === "boolean"
      ? [
          { id: "true", label: "Sim" },
          { id: "false", label: "Não" },
        ]
      : field && ["single_select", "image_choice"].includes(field.type)
        ? field.options
        : null;
  if (!options) return [{ id: "next", label: step.buttonLabel }];
  const result = options.map((o) => ({ id: "option/" + o.id, label: o.label }));
  if (!step.question.required)
    result.push({ id: "skip", label: "Sem resposta" });
  return result;
}
function portFor(
  step: FormStep,
  field: CustomFieldDefinition | undefined,
  value: FieldValue | undefined,
) {
  if (
    !field ||
    !["boolean", "single_select", "image_choice"].includes(field.type)
  )
    return "next";
  return value == null || value === "" ? "skip" : "option/" + value;
}
// A common question may have different successors depending on a previous legacy choice.
export function fromLegacy(
  version: FormVersion,
  fields: CustomFieldDefinition[],
): VisualFlow {
  const graph: VisualFlow = {
    start: version.steps.length ? keyOf(version.steps[0]) : null,
    positions: {},
    exits: {},
    conclusion: true,
  };
  const next: Record<string, string> = Object.fromEntries(
    ["", ...version.paths.map((p) => p.id)].map((p) => [p, END]),
  );
  for (const step of [...version.steps].reverse()) {
    const key = keyOf(step),
      field = fields.find((f) => f.id === step.question.fieldDefinitionId);
    const exits: VisualFlow["exits"][string] = {};
    const common =
      !step.question.selectedPathsOnly && !step.question.pathIds.length;
    for (const port of ports(step, field)) {
      if (step.question.definesPath) {
        const option = field?.options.find((o) => "option/" + o.id === port.id);
        exits[port.id] = {
          to: option?.pathId ? (next[option.pathId] ?? null) : null,
        };
      } else {
        const allowed = common ? Object.keys(next) : step.question.pathIds;
        const to = next[allowed[0] ?? ""] ?? END;
        const byPath = Object.fromEntries(
          allowed.filter((p) => next[p] !== to).map((p) => [p, next[p]]),
        );
        exits[port.id] = Object.keys(byPath).length ? { to, byPath } : { to };
      }
    }
    graph.exits[key] = exits;
    for (const p of Object.keys(next))
      if (common || step.question.pathIds.includes(p)) next[p] = key;
  }
  graph.start = next[""] === END ? null : next[""];
  return graph;
}
export function walkFlow(
  version: FormVersion,
  fields: CustomFieldDefinition[],
  answers: Record<string, FieldValue>,
) {
  const graph = version.visualFlow!;
  const steps: FormStep[] = [],
    seen = new Set<string>(),
    lookup = new Map(version.steps.map((s) => [keyOf(s), s]));
  const definitions = new Map(fields.map((f) => [f.id, f]));
  let key = graph.start,
    path = "";
  while (key && key !== END && !seen.has(key)) {
    const step = lookup.get(key);
    if (!step) break;
    seen.add(key);
    steps.push(step);
    const value = answers[step.question.id],
      field = definitions.get(step.question.fieldDefinitionId);
    if (step.question.definesPath)
      path = field?.options.find((o) => o.id === value)?.pathId ?? "";
    const edge = graph.exits[key]?.[portFor(step, field, value)];
    key = edge?.byPath?.[path] ?? edge?.to ?? null;
  }
  return { steps, complete: key === END && graph.conclusion };
}
export function answerEvent(
  version: FormVersion,
  step: FormStep,
  field: CustomFieldDefinition | undefined,
  value: FieldValue | undefined,
) {
  return (
    version.visualFlow?.exits[keyOf(step)]?.[portFor(step, field, value)]
      ?.event || step.metaEvent
  );
}
export function flowIssues(
  version: FormVersion,
  fields: CustomFieldDefinition[],
  graph: VisualFlow,
) {
  const messages: string[] = [],
    destinations = new Map<string, string[]>(),
    steps = new Map(version.steps.map((s) => [keyOf(s), s]));
  if (!graph.conclusion) messages.push("Adicione a conclusão do formulário.");
  if (!graph.start || !steps.has(graph.start))
    messages.push("Escolha a pergunta inicial.");
  if (steps.size !== version.steps.length)
    messages.push("Duas perguntas usam o mesmo identificador.");
  for (const [key, step] of steps) {
    const field = fields.find((f) => f.id === step.question.fieldDefinitionId);
    const outgoing: string[] = [];
    const outputs = ports(step, field);
    if (!field || !outputs.length)
      messages.push("Revise as opções de “" + step.question.label + "”.");
    for (const p of outputs) {
      const e = graph.exits[key]?.[p.id];
      for (const target of [e?.to, ...Object.values(e?.byPath ?? {})]) {
        if (
          target &&
          (steps.has(target) || (target === END && graph.conclusion))
        )
          outgoing.push(target);
        else
          messages.push(
            "“" +
              step.question.label +
              "” → “" +
              p.label +
              "” precisa de um destino.",
          );
      }
    }
    destinations.set(key, outgoing);
  }
  const visited = new Set<string>(),
    active = new Set<string>();
  function visit(key: string) {
    if (active.has(key)) {
      messages.push("Há um ciclo em “" + steps.get(key)?.question.label + "”.");
      return;
    }
    if (visited.has(key) || key === END) return;
    visited.add(key);
    active.add(key);
    for (const target of destinations.get(key) ?? []) visit(target);
    active.delete(key);
  }
  if (graph.start) visit(graph.start);
  for (const [key, s] of steps)
    if (!visited.has(key))
      messages.push("“" + s.question.label + "” está fora do percurso.");
  return [...new Set(messages)];
}
