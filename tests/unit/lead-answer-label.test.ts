import { expect, it } from "vitest";
import { formatAnswer, historicalOptions } from "@/features/leads/answer-label";
const options = [
  { id: "option-1", label: "Já investi" },
  { id: "option-2", label: "Ainda não" },
];
it("exibe o texto de escolhas únicas e múltiplas, incluindo escolhas por imagem", () => {
  expect(formatAnswer("option-1", options)).toBe("Já investi");
  expect(formatAnswer(["option-2", "option-1"], options)).toBe(
    "Ainda não, Já investi",
  );
  expect(formatAnswer("Cá")).toBe("Cá");
  expect(formatAnswer(false)).toBe("Não");
});
it("recupera o campo da pergunta histórica e dá prioridade ao snapshot da resposta", () => {
  const row = {
    question_id: "q",
    question_snapshot: null,
    form_version_id: "v",
    value: "option-1",
  };
  const version = {
    id: "v",
    steps: [{ question: { id: "q", fieldDefinitionId: "f" } }],
    fields: [
      { id: "other", options: [{ id: "option-1", label: "Outra pergunta" }] },
      { id: "f", options },
    ],
  };
  expect(formatAnswer(row.value, historicalOptions(row, version))).toBe(
    "Já investi",
  );
  expect(
    formatAnswer(
      row.value,
      historicalOptions(
        {
          ...row,
          question_snapshot: {
            options: [{ id: "option-1", label: "Original" }],
          },
        },
        version,
      ),
    ),
  ).toBe("Original");
  expect(formatAnswer("option-9", historicalOptions(row))).toBe("option-9");
});
