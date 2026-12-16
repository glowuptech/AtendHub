import { z } from "zod";

export const sides = ["top", "right", "bottom", "left"] as const;
export const sideLabels = {
  top: "Cima",
  right: "Direita",
  bottom: "Baixo",
  left: "Esquerda",
};
export function spacingSchema(min: number) {
  const px = z.number().finite().min(min).max(1000).optional();
  return z.object({
    linked: z.boolean(),
    top: px,
    right: px,
    bottom: px,
    left: px,
  });
}
export type Spacing = z.infer<ReturnType<typeof spacingSchema>>;
export function uniform(value?: number): Spacing {
  return { linked: true, top: value, right: value, bottom: value, left: value };
}
export function resolveSpacing(value?: number | Spacing): Spacing {
  return typeof value === "object" ? value : uniform(value);
}
