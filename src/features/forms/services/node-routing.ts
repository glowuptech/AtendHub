import type { CustomFieldDefinition, FormVersion } from "@/domain/schemas";
import { addPath, commonQuestion } from "./routing";

export type Port = { kind: "option" | "path" | "question"; id: string };
export function connectPorts(
  version: FormVersion,
  fields: CustomFieldDefinition[],
  from: Port,
  to: Port,
): [FormVersion, CustomFieldDefinition[]] {
  const router = version.steps.find((s) => s.question.definesPath);
  const field = fields.find((f) => f.id === router?.question.fieldDefinitionId);
  if (!router || !field)
    throw new Error("Selecione a pergunta que escolhe o atendimento.");
  let paths = version.paths;
  let pathId: string;
  if (from.kind === "option") {
    const option = field.options.find((o) => o.id === from.id);
    if (!option || to.kind === "option")
      throw new Error("Escolha um caminho ou uma pergunta de destino.");
    pathId = to.kind === "path" ? to.id : (option.pathId ?? "");
    if (to.kind === "question" && !paths.some((p) => p.id === pathId)) {
      const next = addPath(paths);
      if (next.length === paths.length)
        throw new Error("Selecione um dos 26 caminhos existentes.");
      const path = next[next.length - 1];
      path.name =
        option.label.trim().length >= 2
          ? option.label.trim().slice(0, 100)
          : path.name;
      paths = next;
      pathId = path.id;
    }
    fields = fields.map((f) =>
      f.id === field.id
        ? {
            ...f,
            options: f.options.map((o) =>
              o.id === option.id ? { ...o, pathId } : o,
            ),
          }
        : f,
    );
  } else if (from.kind === "path" && to.kind === "question") pathId = from.id;
  else
    throw new Error(
      "Conecte uma resposta a um caminho ou um caminho a uma pergunta.",
    );
  if (!paths.some((p) => p.id === pathId))
    throw new Error("Esse caminho já foi removido.");
  if (to.kind === "path") return [{ ...version, paths }, fields];
  const step = version.steps.find((s) => s.id === to.id);
  if (!step || version.steps.indexOf(step) <= version.steps.indexOf(router))
    throw new Error(
      "A pergunta de destino precisa estar depois da pergunta de escolha.",
    );
  // An explicit connection assigns a common question to this path. Existing explicit memberships accumulate.
  const steps = version.steps.map((s) =>
    s !== step
      ? s
      : {
          ...s,
          question: {
            ...s.question,
            selectedPathsOnly: true,
            pathIds: [...new Set([...s.question.pathIds, pathId])],
          },
        },
  );
  return [{ ...version, paths, steps }, fields];
}
export function moveRouterFirst(version: FormVersion): FormVersion {
  const router = version.steps.find((s) => s.question.definesPath);
  const first = version.steps.findIndex(
    (s) => !commonQuestion(s.question) && s !== router,
  );
  if (!router || first < 0 || first >= version.steps.indexOf(router))
    return version;
  const steps = version.steps.filter((s) => s !== router);
  steps.splice(first, 0, router);
  return { ...version, steps: steps.map((s, order) => ({ ...s, order })) };
}
