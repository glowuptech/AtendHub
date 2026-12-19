import { z } from "zod";
import { isPublicLink } from "@/features/client-links/model";
import { landingColorPattern } from "./color-value";

const percentage = z.number().int().min(0).max(100);
const url = z
  .string()
  .max(2048)
  .refine((value) => !value || isPublicLink(value));
export const positions = {
  "50% 50%": "Centro ao centro",
  "0% 50%": "Centro à esquerda",
  "100% 50%": "Centro à direita",
  "50% 0%": "Superior ao centro",
  "0% 0%": "Superior à esquerda",
  "100% 0%": "Superior à direita",
  "50% 100%": "Inferior ao centro",
  "0% 100%": "Inferior à esquerda",
  "100% 100%": "Inferior à direita",
  custom: "Personalizado",
} as const;
export const imageDisplaySchema = z.object({
  position: z.enum(positionsKeys()).optional(),
  x: percentage.optional(),
  y: percentage.optional(),
  repeat: z.enum(["no-repeat", "repeat", "repeat-x", "repeat-y"]).optional(),
  fit: z.enum(["cover", "contain", "auto", "custom"]).optional(),
  scale: z.number().int().min(5).max(300).optional(),
  resolution: z
    .enum(["original", "320", "640", "960", "1280", "1920"])
    .optional(),
  ratio: z.enum(["auto", "1 / 1", "4 / 3", "16 / 9", "9 / 16"]).optional(),
  fixed: z.boolean().optional(),
});
function positionsKeys() {
  return Object.keys(positions) as (keyof typeof positions)[];
}

export const backdropSchema = z.object({
  type: z.enum(["classic", "gradient", "video", "slides"]),
  color: z.string().regex(landingColorPattern).optional(),
  photo: url.optional(),
  shade: percentage.optional(),
  display: imageDisplaySchema.optional(),
  mouse: z.boolean().optional(),
  second: z.string().regex(landingColorPattern).optional(),
  startStop: percentage.optional(),
  endStop: percentage.optional(),
  gradient: z.enum(["linear", "radial"]).optional(),
  angle: z.number().int().min(0).max(360).optional(),
  video: z.string().max(2048).optional(),
  start: z.number().int().min(0).max(86400).optional(),
  end: z.number().int().min(0).max(86400).optional(),
  once: z.boolean().optional(),
  playMobile: z.boolean().optional(),
  privacy: z.boolean().optional(),
  slides: z.array(url).max(12).optional(),
  loop: z.boolean().optional(),
  interval: z.number().int().min(1000).max(60000).optional(),
  transition: z.enum(["fade", "right", "left", "up", "down"]).optional(),
  transitionTime: z.number().int().min(0).max(3000).optional(),
  lazy: z.boolean().optional(),
  kenBurns: z.boolean().optional(),
});
export type Backdrop = z.infer<typeof backdropSchema>;
export type ImageDisplay = z.infer<typeof imageDisplaySchema>;

export function imagePosition(display?: ImageDisplay) {
  return display?.position === "custom"
    ? (display.x ?? 50) + "% " + (display.y ?? 50) + "%"
    : (display?.position ?? "50% 50%");
}
export function imageSize(display?: ImageDisplay) {
  if (display?.fit === "custom") return (display.scale ?? 100) + "% auto";
  if (
    display?.fit === "auto" &&
    display.resolution &&
    display.resolution !== "original"
  )
    return display.resolution + "px auto";
  return (
    display?.fit ??
    (display?.repeat && display.repeat !== "no-repeat" ? "auto" : "cover")
  );
}
export function videoSource(value?: string) {
  if (!value || !isPublicLink(value)) return null;
  const url = new URL(value);
  if (
    [
      "www.youtube.com",
      "youtube.com",
      "m.youtube.com",
      "www.youtube-nocookie.com",
      "youtu.be",
    ].includes(url.hostname)
  ) {
    const id =
      url.hostname === "youtu.be"
        ? url.pathname.slice(1)
        : url.pathname === "/watch"
          ? url.searchParams.get("v")
          : /^\/(?:embed|shorts)\/([^/]+)$/.exec(url.pathname)?.[1];
    return id && /^[\w-]{11}$/.test(id)
      ? { kind: "youtube" as const, id }
      : null;
  }
  if (
    ["vimeo.com", "www.vimeo.com", "player.vimeo.com"].includes(url.hostname)
  ) {
    const id = /^\/(?:video\/)?(\d+)(?:\/|$)/.exec(url.pathname)?.[1];
    const token = url.searchParams.get("h") ?? url.pathname.split("/").at(-1);
    return id
      ? {
          kind: "vimeo" as const,
          id,
          hash:
            token !== id && token && /^[a-f0-9]+$/i.test(token)
              ? token
              : undefined,
        }
      : null;
  }
  return /\.(?:mp4|webm)$/i.test(url.pathname)
    ? { kind: "file" as const, url: url.href }
    : null;
}

export function cssImage(url?: string) {
  return url && isPublicLink(url) ? "url(" + JSON.stringify(url) + ")" : "none";
}
