import { z } from "zod";
import { isPublicLink } from "@/features/client-links/model";
import { buttonTargetSchema } from "./button-targets";
import { landingColorPattern } from "./color-value";

const color = z.string().regex(landingColorPattern);
const headerLinkSchema = z.object({
  id: z.uuid(),
  text: z.string().max(80),
  url: z.string().max(2048),
  buttonTarget: buttonTargetSchema.optional(),
  newTab: z.boolean().optional(),
});
export const landingHeaderSchema = z.object({
  name: z.string().max(120),
  logo: z
    .string()
    .max(2048)
    .refine((url) => !url || isPublicLink(url)),
  logoWidth: z.number().int().min(40).max(240),
  height: z.number().int().min(44).max(140),
  width: z.number().int().min(480).max(1800),
  sticky: z.boolean(),
  mobileMenu: z.enum(["icon", "text", "both"]),
  background: color,
  ink: color,
  ctaBackground: color,
  ctaInk: color,
  ctaOutline: z.boolean(),
  items: z.array(headerLinkSchema).max(10),
  cta: headerLinkSchema.optional(),
});
export type LandingHeader = z.infer<typeof landingHeaderSchema>;
export type HeaderLink = z.infer<typeof headerLinkSchema>;

export const newHeaderLink = (text = ""): HeaderLink => ({
  id: crypto.randomUUID(),
  text,
  url: "",
});
export function newLandingHeader(name: string): LandingHeader {
  return {
    name: name.trim().slice(0, 120),
    logo: "",
    logoWidth: 124,
    height: 64,
    width: 1200,
    sticky: false,
    mobileMenu: "icon",
    background: "#ffffff",
    ink: "#242036",
    ctaBackground: "#5943aa",
    ctaInk: "#ffffff",
    ctaOutline: false,
    items: [],
  };
}
