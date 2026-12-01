import { z } from "zod";
export const publicationItem = z.object({
  section: z.string().trim().min(1).max(100),
  question: z.string().trim().min(1).max(500),
  answer: z.string().trim().min(1).max(4000),
});
export const publicationInput = z.object({
  revision: z.number().int().nonnegative(),
  items: z.array(publicationItem).max(54),
});
export type PublicItem = z.infer<typeof publicationItem>;
export type Publication = {
  revision: number;
  items: PublicItem[];
  published_at: string;
};
