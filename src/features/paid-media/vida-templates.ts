import { stageGuide, stageMetric, stages, type Plan } from "./model";
import type { Saved } from "@/features/onboarding/records";

export const vidaTemplates = {
  local: {
    label: "Demanda local",
    weights: [25, 20, 25, 30],
    creative: [
      "Gravar uma apresentação do atendimento e da região da unidade.",
      "Explicar a primeira consulta em um carrossel.",
      "Responder em vídeo à objeção mais frequente da recepção.",
      "Apresentar o caminho até o agendamento e os canais de contato.",
    ],
  },
  opening: {
    label: "Lançamento de unidade",
    weights: [40, 30, 20, 10],
    creative: [
      "Mostrar a unidade, a localização e a equipe.",
      "Apresentar os serviços e explicar como chegar.",
      "Mostrar como é a experiência da primeira visita.",
      "Convidar a consultar os horários disponíveis na nova unidade.",
    ],
  },
  conversion: {
    label: "Conversão de interessados",
    weights: [10, 15, 35, 40],
    creative: [
      "Reapresentar o serviço e seu diferencial confirmado.",
      "Explicar as dúvidas que surgem antes do contato.",
      "Esclarecer a principal objeção com uma resposta aprovada.",
      "Orientar quem iniciou contato a concluir o agendamento.",
    ],
  },
};
export type TemplateId = keyof typeof vidaTemplates;
export function allocateBudget(total: number, weights: number[]) {
  const portions = weights.map((w) => Math.floor((total * w) / 100));
  const order = weights
    .map((w, i) => ({ i, remainder: (total * w) % 100 }))
    .sort((a, b) => b.remainder - a.remainder);
  const spare = total - portions.reduce((a, b) => a + b, 0);
  for (const { i } of order.slice(0, spare)) portions[i]++;
  return portions;
}
export function applyVidaTemplate(
  plan: Plan,
  id: TemplateId,
  records: Saved[],
  unit: string,
  total: number,
): Plan {
  const template = vidaTemplates[id];
  const answer = (section: string, index: number, max: number) => {
    const value =
      records.find((r) => r.section === section)?.answers[index]?.trim() ?? "";
    return /^(a confirmar|pendente|não sei|a definir)[.!?]?$/iu.test(value)
      ? ""
      : value.slice(0, max);
  };
  const service = plan.service || answer("services", 5, 300);
  const next = {
    ...plan,
    name:
      plan.name ||
      [template.label, unit.trim(), service]
        .filter(Boolean)
        .join(" · ")
        .slice(0, 150),
    service,
    objective: plan.objective || answer("goals", 0, 2000),
    audience: plan.audience || answer("audience", 0, 2000),
    stages: { ...plan.stages },
  };
  const budgets = allocateBudget(total, template.weights);
  const hasBudget = stages.some((s) => plan.stages[s].budgetCents > 0);
  stages.forEach((s, i) => {
    const old = plan.stages[s];
    next.stages[s] = {
      ...old,
      budgetCents: hasBudget ? old.budgetCents : budgets[i],
      hypothesis: old.hypothesis || stageGuide[s],
      creative:
        old.creative ||
        [template.creative[i], unit.trim(), service]
          .filter(Boolean)
          .join(" · "),
      target: old.target || stageMetric[s],
      destination:
        old.destination ||
        [
          "Perfil da clínica",
          "Página do serviço",
          "Formulário de interesse",
          "WhatsApp da recepção",
        ][i],
    };
  });
  return next;
}
