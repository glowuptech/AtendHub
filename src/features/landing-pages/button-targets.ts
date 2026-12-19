import { z } from "zod";
export const buttonIcons = [
  "phone",
  "whatsapp",
  "instagram",
  "mail",
  "calendar",
  "pin",
  "cart",
  "right",
  "down",
  "up",
  "left",
  "chat",
  "link",
  "external",
  "check",
  "heart",
  "star",
  "clock",
  "download",
  "play",
  "globe",
  "form",
  "gift",
  "credit-card",
] as const;
export const targetTypes = ["form", "bio", "landing", "anchor"] as const;
export const anchorPattern = /^[A-Za-z][A-Za-z0-9_-]{0,79}$/;
export const buttonTargetSchema = z.object({
  kind: z.enum(targetTypes),
  id: z.union([z.uuid(), z.literal("")]),
});
export type ButtonTarget = z.infer<typeof buttonTargetSchema>;
export type Destination = {
  kind: Exclude<ButtonTarget["kind"], "anchor">;
  id: string;
  label: string;
  href: string;
};
