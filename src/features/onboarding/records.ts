import { z } from "zod";

const savedSections = z.array(z.object({
  section: z.string(),
  revision: z.number().int().nonnegative(),
  answers: z.array(z.string().nullable()).transform(items => items.map(item => item ?? "")),
}));

export type Saved = z.output<typeof savedSections>[number];

export async function loadOnboarding(url: string): Promise<Saved[]> {
  const response = await fetch(url);
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message = z.object({ error: z.string() }).safeParse(body);
    throw new Error(message.success ? message.data.error : "Não foi possível carregar o onboarding.");
  }
  const result = savedSections.safeParse(body);
  if (!result.success) throw new Error("O servidor retornou dados inválidos para o onboarding.");
  return result.data;
}
