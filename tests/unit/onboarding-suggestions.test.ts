import { describe, expect, it } from "vitest";
import { collectSources, reviewSuggestions } from "@/features/onboarding/suggestions";

describe("sugestões do onboarding", () => {
  const rows = [
    { section: "units", revision: 2, answers: ["Na unidade Centro."] },
    { section: "goals", revision: 1, answers: ["Meta interna."] },
  ];
  it("seleciona somente respostas pertinentes ao destino", () => {
    expect(collectSources(rows, "profile")).toHaveLength(0);
    expect(collectSources(rows, "knowledge").map(s => s.key)).toEqual(["units-0"]);
  });
  it("mantém a fonte e descarta evidência inventada ou repetida", () => {
    const item = { key: "units-0", label: "Onde fica?", value: "Na unidade Centro.", evidence: "unidade Centro" };
    const items = reviewSuggestions({items: [{...item, evidence: "Outra unidade"}, item, item]}, collectSources(rows, "knowledge"), "knowledge");
    expect(items).toHaveLength(1);
    expect(items[0].source).toContain("revisão 2");
  });
});
