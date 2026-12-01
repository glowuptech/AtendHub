import { z } from "zod";
import { onboardingSections } from "./questions";

export type Destination = "profile" | "knowledge";
export type Suggestion = {
  key: string;
  label: string;
  value: string;
  source: string;
  evidence: string;
  field: "name" | "description";
};
type Row = { section: string; revision: number; answers: string[] };

export function collectSources(rows: Row[], destination: Destination) {
  return rows.flatMap((row) => {
    const block = onboardingSections.find((s) => s.id === row.section);
    if (!block || !Array.isArray(row.answers)) return [];
    return row.answers.flatMap((answer, i) => {
      const eligible =
        destination === "profile"
          ? row.section === "identity" && [0, 3].includes(i)
          : row.section === "units" ||
            (row.section === "services" && i < 4) ||
            (row.section === "reception" && [2, 3, 4, 6].includes(i));
      if (
        !eligible ||
        !block.questions[i] ||
        typeof answer !== "string" ||
        !answer.trim()
      )
        return [];
      return [
        {
          key: row.section + "-" + i,
          question: block.questions[i],
          answer,
          source:
            block.title +
            " · pergunta " +
            (i + 1) +
            " · revisão " +
            row.revision,
        },
      ];
    });
  });
}

const output = z.object({
  items: z
    .array(
      z.object({
        key: z.string(),
        label: z.string().trim().min(3).max(300),
        value: z.string().trim().min(2).max(4000),
        evidence: z.string().trim().min(2).max(4000),
      }),
    )
    .max(20),
});
export function reviewSuggestions(
  raw: unknown,
  sources: ReturnType<typeof collectSources>,
  destination: Destination,
): Suggestion[] {
  const seen = new Set<string>();
  return output.parse(raw).items.flatMap((item) => {
    const source = sources.find((s) => s.key === item.key);
    if (!source || seen.has(item.key) || !source.answer.includes(item.evidence))
      return [];
    const field = item.key === "identity-0" ? "name" : "description";
    if (
      destination === "profile" &&
      item.value.length > (field === "name" ? 120 : 150)
    )
      return [];
    seen.add(item.key);
    return [
      {
        ...item,
        field,
        label:
          destination === "profile"
            ? field === "name"
              ? "Nome de exibição"
              : "Descrição / unidade"
            : item.label,
        source: "Onboarding · " + source.source,
      },
    ];
  });
}
