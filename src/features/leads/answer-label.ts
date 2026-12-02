type Option = { id: string; label: string };
export type LeadAnswer = {
  question_id: string;
  question_snapshot: { fieldDefinitionId?: string; options?: Option[] } | null;
  form_version_id: string | null;
  value: unknown;
};
export type AnswerVersion = {
  id: string;
  fields: { id: string; options?: Option[] }[] | null;
  steps: { question: { id: string; fieldDefinitionId: string } }[] | null;
};
export function formatAnswer(value: unknown, options: Option[] = []): string {
  if (Array.isArray(value))
    return (
      value.map((item) => formatAnswer(item, options)).join(", ") ||
      "Não informado"
    );
  if (value == null || value === "") return "Não informado";
  if (typeof value === "boolean") return value ? "Sim" : "Não";
  return options.find((option) => option.id === value)?.label ?? String(value);
}
export function historicalOptions(
  response: LeadAnswer,
  version?: AnswerVersion,
): Option[] {
  if (response.question_snapshot?.options?.length)
    return response.question_snapshot.options;
  const fieldId =
    response.question_snapshot?.fieldDefinitionId ??
    version?.steps?.find((step) => step.question.id === response.question_id)
      ?.question.fieldDefinitionId;
  return (
    version?.fields
      ?.find((field) => field.id === fieldId)
      ?.options?.map(({ id, label }) => ({ id, label })) ?? []
  );
}
