import { onboardingSections } from "./questions";
import type { Saved } from "./records";

export function summarizeInterview(records: Saved[]) {
  return onboardingSections.map((section) => {
    const record = records.find((row) => row.section === section.id);
    const entries = section.questions.map((question, index) => {
      const answer = record?.answers[index]?.trim() ?? "";
      const pending =
        /^(?:a confirmar|pendente|não sei|a definir)[.!?]?$/iu.test(answer);
      return { question, answer, pending };
    });
    return {
      id: section.id,
      title: section.title,
      revision: record?.revision,
      entries,
      documented: entries.filter((entry) => entry.answer && !entry.pending)
        .length,
    };
  });
}
