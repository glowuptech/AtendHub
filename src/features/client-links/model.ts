import { z } from "zod";
import { profileFonts } from "@/lib/profile-fonts";
import { slugPattern } from "@/features/client-domains/model";

const hexColor = z.string().regex(/^#[0-9a-f]{6}$/i);
export const linkPageMediaId = z.string().regex(/^[\da-f-]{36}\.(jpg|png|webp)$/i);

const label = z.string().trim().max(100);
export function isPublicLink(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !!url.hostname && !url.username && !url.password;
  } catch {
    return false;
  }
}

export const linkPageSchema = z.object({
  slug: z.string().trim().regex(slugPattern),
  name: z.string().trim().max(100),
  handle: z.string().trim().max(60),
  description: z.string().trim().max(450),
  avatar: linkPageMediaId.nullable(),
  backgroundImage: linkPageMediaId.nullable(),
  background: hexColor,
  text: hexColor,
  categoryText: hexColor.nullable().default(null),
  font: z.enum(profileFonts).default("system"),
  button: hexColor,
  buttonText: hexColor,
  shape: z.enum(["pill", "rounded", "square"]),
  items: z.array(z.discriminatedUnion("type", [
    z.object({ id: z.uuid(), type: z.literal("heading"), label }),
    z.object({ id: z.uuid(), type: z.literal("link"), label, url: z.string().trim().max(2048) }),
  ])).max(40),
}).refine(page => new Set(page.items.map(item => item.id)).size === page.items.length);

export type LinkPage = z.infer<typeof linkPageSchema>;
export type LinkPageMedia = { avatar?: string; backgroundImage?: string };
export type LinkPageState = {
  draft: LinkPage;
  revision: number;
  publishedSlug: string | null;
  media: LinkPageMedia;
};

export function emptyLinkPage(name: string, clientId: string): LinkPage {
  const normalized = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48).replace(/-$/, "");
  return {
    slug: normalized || "cliente-" + clientId.slice(0, 8),
    name: name.slice(0, 100), handle: "", description: "",
    avatar: null, backgroundImage: null,
    background: "#f6f1ee", text: "#24212c", button: "#382653", buttonText: "#ffffff",
    categoryText: null, font: "system", shape: "pill", items: [],
  };
}

export function publicationError(draft: LinkPage) {
  if (!draft.name) return "Preencha o nome do perfil.";
  if (!draft.items.some(item => item.type === "link")) return "Adicione pelo menos um botão com link.";
  if (draft.items.some(item => !item.label || (item.type === "link" && !isPublicLink(item.url)))) {
    return "Preencha os títulos e use URLs que começam com https:// nos botões.";
  }
  return null;
}
