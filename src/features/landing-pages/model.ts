import { landingHeaderSchema } from "./header-model";
import { backdropSchema, imageDisplaySchema } from "./background-model";
import { landingColorPattern } from "./color-value";
import {
  anchorPattern,
  buttonIcons,
  buttonTargetSchema,
  type Destination,
} from "./button-targets";
import { resolveSpacing, spacingSchema } from "./spacing";
import { knownFont } from "./fonts";
import { z } from "zod";
import { isPublicLink } from "@/features/client-links/model";
import { slugPattern } from "@/features/client-domains/model";
import { profileFonts } from "@/lib/profile-fonts";

export const names = {
  group: "Bloco",
  anchor: "Âncora",
  testimonial: "Depoimento",
  h1: "Título H1",
  h2: "Título H2",
  h3: "Título H3",
  text: "Texto",
  image: "Imagem",
  video: "Vídeo",
  button: "Botão",
  list: "Lista",
  price: "Preço",
  divider: "Divisor",
  spacer: "Espaçamento",
};
const types = [
  "anchor",
  "testimonial",
  "h1",
  "h2",
  "h3",
  "text",
  "image",
  "video",
  "button",
  "list",
  "price",
  "divider",
  "spacer",
] as const;
const color = z.string().regex(landingColorPattern);
const typography = z.object({
  font: z.string().max(180).refine(knownFont).optional(),
  letterSpacing: z.number().min(-2).max(12).optional(),
  lineHeight: z.number().min(0.8).max(3).optional(),
  size: z.number().int().min(10).max(120).optional(),
  ink: color.optional(),
  weight: z.enum(["400", "500", "600", "700", "800"]).optional(),
  wordSpacing: z.number().min(-5).max(30).optional(),
  textTransform: z
    .enum(["none", "uppercase", "lowercase", "capitalize"])
    .optional(),
  fontStyle: z.enum(["normal", "italic"]).optional(),
  textDecoration: z.enum(["none", "underline", "line-through"]).optional(),
  shadowColor: color.optional(),
  shadowX: z.number().min(-30).max(30).optional(),
  shadowY: z.number().min(-30).max(30).optional(),
  shadowBlur: z.number().min(0).max(30).optional(),
});
const design = typography.extend({
  imageDisplay: imageDisplaySchema.optional(),
  reviewText: typography.optional(),
  reviewName: typography.optional(),
  reviewTitle: typography.optional(),
  avatarSize: z.number().int().min(24).max(180).optional(),
  avatarRadius: spacingSchema(0).optional(),
  avatarBorder: z.enum(["none", "solid", "dashed", "dotted"]).optional(),
  avatarColor: color.optional(),
  avatarPosition: z.enum(["side", "top"]).optional(),
  starColor: color.optional(),
  borderColor: color.optional(),
  fill: color.optional(),
  buttonGap: z.number().int().min(0).max(48).optional(),
  buttonBorder: z.enum(["none", "solid", "dashed", "dotted"]).optional(),
  buttonBorderWidth: z.number().int().min(0).max(16).optional(),
  buttonRadius: spacingSchema(0).optional(),
  buttonGradient: color.optional(),
  hoverGradient: color.optional(),
  buttonShadow: z.number().int().min(0).max(40).optional(),
  hoverShadow: z.number().int().min(0).max(40).optional(),
  hoverBorderColor: color.optional(),
  hoverInk: color.optional(),
  hoverFill: color.optional(),
  textAlign: z.enum(["left", "center", "right", "justify"]).optional(),
  buttonPosition: z.enum(["left", "center", "right"]).optional(),
  buttonWidth: z.number().int().min(1).max(100).optional(),
  padding: z
    .union([z.number().int().min(-1000).max(100), spacingSchema(-1000)])
    .optional(),
  margin: spacingSchema(-1000).optional(),
  radius: z.number().int().min(0).max(100).optional(),
});
const leaf = z.object({
  id: z.uuid(),
  type: z.enum(types),
  design: design.optional(),
  mobileDesign: design.optional(),
  text: z.string().max(5000),
  anchorName: z.string().max(80).optional(),
  buttonTarget: buttonTargetSchema.optional(),
  newTab: z.boolean().optional(),
  icon: z.enum(buttonIcons).optional(),
  iconSide: z.enum(["left", "right"]).optional(),

  review: z
    .object({
      name: z.string().max(120),
      title: z.string().max(140),
      date: z.string().max(10),
      source: z.string().max(40),
      rating: z.number().int().min(0).max(5),
      photo: z
        .string()
        .max(2048)
        .refine((v) => !v || isPublicLink(v)),
    })
    .optional(),
  url: z
    .string()
    .max(2048)
    .refine((v) => !v || isPublicLink(v)),
  event: z.enum(["", "Contact", "InitiateCheckout", "ViewContent"]),
});
const sectionStyle = z.object({
  backdrop: backdropSchema.optional(),
  hoverBackdrop: backdropSchema.nullable().optional(),
  photo: z
    .string()
    .max(2048)
    .refine((v) => !v || isPublicLink(v))
    .optional(),
  shade: z.number().int().min(0).max(90).optional(),
  padding: z.number().int().min(-160).max(160),
  margin: spacingSchema(-1000).optional(),
  elementGap: z.number().int().min(0).max(120).optional(),
  columnGap: z.number().int().min(0).max(120).optional(),
  width: z.number().int().min(320).max(1600),
  reverseMobile: z.boolean(),
  align: z.enum(["left", "center", "right"]),
  background: color,
  color,
});
const layoutSchema = z.enum(["1", "1 1", "3 2", "2 3", "1 1 1", "1 1 1 1"]);
const innerSection = sectionStyle.extend({
  align: sectionStyle.shape.align.default("left"),
  reverseMobile: sectionStyle.shape.reverseMobile.default(false),
  width: sectionStyle.shape.width.default(1100),
  padding: sectionStyle.shape.padding.default(56),
  mobileStyle: sectionStyle
    .partial()
    .extend({
      layout: layoutSchema.optional(),
    })
    .optional(),
  hideDesktop: z.boolean().optional(),
  hideMobile: z.boolean().optional(),
  id: z.uuid(),
  layout: layoutSchema,
  columns: z.array(z.array(leaf).max(40)).min(1).max(4),
});
const group = leaf.extend({ type: z.literal("group"), inner: innerSection });
const block = z.discriminatedUnion("type", [leaf, group]);
const section = innerSection.extend({
  columns: z.array(z.array(block).max(40)).min(1).max(4),
});
const publishedFields = z.object({
  header: landingHeaderSchema.optional(),
  name: z.string().trim().min(1).max(100),
  slug: z.string().regex(slugPattern),
  description: z.string().max(300),
  pixel: z.string().regex(/^\d{5,24}$|^$/),
  indexable: z.boolean(),
  font: z.enum(profileFonts),
  accent: color,
  mobileTheme: z
    .object({ font: z.enum(profileFonts).optional(), accent: color.optional() })
    .optional(),
  sections: z.array(section).max(40),
});
const validLayout = (page: z.infer<typeof publishedFields>) =>
  allSections(page).every(
    (s) => s.columns.length === s.layout.split(" ").length,
  );
export const schema = publishedFields.refine(validLayout);
const draftLeaf = leaf.extend({ url: z.string().max(2048) });
const draftInner = innerSection.extend({
  photo: z.string().max(2048).optional(),
  columns: z.array(z.array(draftLeaf).max(40)).min(1).max(4),
});
const draftBlock = z.discriminatedUnion("type", [
  draftLeaf,
  group.extend({ inner: draftInner }),
]);
export const draftSchema = publishedFields
  .extend({
    name: z.string().max(100),
    slug: z.string().max(150),
    pixel: z.string().max(100),
    sections: z
      .array(
        section.extend({
          photo: z.string().max(2048).optional(),
          columns: z.array(z.array(draftBlock).max(40)).min(1).max(4),
        }),
      )
      .max(40),
  })
  .refine(validLayout);
export type PageData = z.infer<typeof schema>;
export type Section = z.infer<typeof section>;
export type Typography = z.infer<typeof typography>;
export type Block = z.infer<typeof block>;
export function mobileDesign(block: Block): NonNullable<Block["design"]> {
  const merged = { ...block.design, ...block.mobileDesign };
  if (block.mobileDesign?.imageDisplay)
    merged.imageDisplay = {
      ...block.design?.imageDisplay,
      ...block.mobileDesign.imageDisplay,
    };
  for (const key of ["reviewText", "reviewName", "reviewTitle"] as const)
    if (block.mobileDesign?.[key])
      merged[key] = { ...block.design?.[key], ...block.mobileDesign[key] };
  for (const key of ["padding", "margin"] as const) {
    const override = block.mobileDesign?.[key];
    if (override && typeof override === "object" && !override.linked) {
      merged[key] = { ...resolveSpacing(block.design?.[key]), ...override };
    }
  }
  return merged;
}
export function allSections(page: { sections: Section[] }): Section[] {
  const inner = page.sections.flatMap((section) =>
    section.columns
      .flat()
      .flatMap((b) => (b.type === "group" ? [b.inner] : [])),
  );
  return [...page.sections, ...inner];
}
export function anchorsOn(page: PageData) {
  return allSections(page)
    .flatMap((section) => section.columns.flat())
    .filter((block) => block.type === "anchor");
}
export function buttonHref(
  block: Pick<Block, "url" | "buttonTarget">,
  anchors: Map<string, string>,
  destinations: Map<string, string>,
) {
  const target = block.buttonTarget;
  if (!target) return isPublicLink(block.url) ? block.url : undefined;
  if (target.kind === "anchor") {
    const name = anchors.get(target.id);
    return name && anchorPattern.test(name) ? "#" + name : undefined;
  }
  return destinations.get(target.kind + ":" + target.id);
}
export function headerLinks(page: PageData) {
  if (!page.header) return [];
  return page.header.cta
    ? [...page.header.items, page.header.cta]
    : page.header.items;
}
export function needsLandingDestinations(page: PageData) {
  const buttons = allSections(page)
    .flatMap((s) => s.columns.flat())
    .filter((b) => b.type === "button");
  return [...buttons, ...headerLinks(page)].some(
    (b) => b.buttonTarget && b.buttonTarget.kind !== "anchor",
  );
}
export function validateButtonTargets(
  page: PageData,
  destinations: Destination[],
) {
  const anchors = anchorsOn(page);
  const byId = new Map(anchors.map((b) => [b.id, b.anchorName ?? ""]));
  const names = Array.from(byId.values());
  if (names.some((name) => !anchorPattern.test(name)))
    return "Dê um nome válido a cada âncora antes de publicar.";
  if (new Set(names).size !== names.length)
    return "Use um nome diferente para cada âncora.";
  const urls = new Map(destinations.map((d) => [d.kind + ":" + d.id, d.href]));
  if (
    headerLinks(page).some(
      (link) => !link.text.trim() || !buttonHref(link, byId, urls),
    )
  )
    return "Informe o texto e um destino válido para cada link do cabeçalho.";
  if (
    allSections(page).some((s) =>
      s.columns
        .flat()
        .some((b) => b.type === "button" && !buttonHref(b, byId, urls)),
    )
  )
    return "Revise o destino de cada botão. Escolha uma âncora existente, um conteúdo publicado ou um link HTTPS.";
}
export function duplicateBlock(block: Block): Block {
  const copy = structuredClone(block);
  refreshBlockId(copy);
  return copy;
}
function refreshBlockId(block: Block) {
  block.id = crypto.randomUUID();
  if (block.type === "anchor" && block.anchorName)
    block.anchorName =
      block.anchorName.slice(0, 67) + "-" + block.id.slice(0, 12);
}
export function cloneSection(section: Section): Section {
  const copy = structuredClone(section);
  const remap = new Map<string, string>();
  const sections = allSections({ sections: [copy] });
  for (const s of sections) {
    s.id = crypto.randomUUID();
    for (const b of s.columns.flat()) {
      const old = b.id;
      refreshBlockId(b);
      if (b.type === "anchor") remap.set(old, b.id);
    }
  }
  for (const s of sections)
    for (const b of s.columns.flat()) {
      if (b.buttonTarget?.kind === "anchor") {
        const id = remap.get(b.buttonTarget.id);
        if (id) b.buttonTarget = { ...b.buttonTarget, id };
      }
    }
  return copy;
}
export const layouts = [
  ["1", "Uma coluna"],
  ["1 1", "Duas colunas"],
  ["3 2", "60 / 40"],
  ["2 3", "40 / 60"],
  ["1 1 1", "Três colunas"],
  ["1 1 1 1", "Quatro colunas"],
] as const;
export type Entry = {
  id: string;
  revision: number;
  published_slug: string | null;
  draft: PageData;
};
export function element(type: Block["type"], text = ""): Block {
  const base = { id: crypto.randomUUID(), text, url: "", event: "" as const };
  if (type === "group")
    return {
      ...base,
      type,
      inner: { ...newSection(), padding: 24, columns: [[]] },
    };
  return { ...base, type };
}
export function newSection(): Section {
  return {
    id: crypto.randomUUID(),
    padding: 56,
    width: 1100,
    reverseMobile: false,
    align: "left",
    layout: "1",
    background: "#ffffff",
    color: "#18313c",
    columns: [[]],
  };
}
export const templates = [
  "Em branco",
  "Serviço",
  "Oferta",
  "Confirmação",
] as const;
export const defaultLandingAccent = "#365d5a";
export function initial(template: string): Entry {
  const id = crypto.randomUUID();
  const section = newSection();
  const title =
    template === "Oferta"
      ? "Uma análise para sua clínica"
      : template === "Confirmação"
        ? "Recebemos sua solicitação"
        : "Conheça nosso atendimento";
  section.background = "#17313c";
  section.color = "#fffaf1";
  section.columns = [
    [
      element("h1", title),
      element(
        "text",
        template === "Oferta"
          ? "Reserve uma análise individual e receba recomendações para sua equipe."
          : template === "Confirmação"
            ? "Fale com nossa equipe para acompanhar os próximos passos."
            : "Veja como funciona o atendimento e entre em contato com nossa equipe.",
      ),
    ],
  ];
  const action = newSection();
  action.background = "#f4f1eb";
  action.columns = [
    [
      ...(template === "Oferta"
        ? [
            element("price", "R$ 199"),
            element("list", "Análise individual\nPlano de ação"),
          ]
        : []),
      element(
        "button",
        template === "Oferta" ? "Quero contratar" : "Falar com a equipe",
      ),
    ],
  ];
  if (template === "Oferta") {
    action.layout = "3 2";
    action.columns = [
      [
        element("h2", "O que está incluído"),
        element(
          "list",
          "Análise individual\nRevisão do atendimento\nPlano de ação para sua equipe",
        ),
      ],
      [element("price", "R$ 199"), element("button", "Quero contratar")],
    ];
  }
  return {
    id,
    revision: 0,
    published_slug: null,
    draft: {
      name: "Nova landing page",
      slug: "pagina-" + id.slice(0, 8),
      description: "",
      pixel: "",
      indexable: true,
      font: "system",
      accent: defaultLandingAccent,
      sections: template === "Em branco" ? [newSection()] : [section, action],
    },
  };
}

export const sectionPresets = [
  "Benefícios",
  "Oferta com preço",
  "Chamada para ação",
] as const;
export function presetSection(
  preset: (typeof sectionPresets)[number],
): Section {
  const s = newSection();
  if (preset === "Benefícios") {
    s.layout = "1 1 1";
    s.background = "#f0f5f3";
    s.columns = [
      ["Atendimento individual", "Uma conversa dedicada às suas necessidades."],
      ["Plano de ação", "Prioridades claras para os próximos passos."],
      ["Acompanhamento", "Um canal para acompanhar sua evolução."],
    ].map(([title, body]) => [element("h3", title), element("text", body)]);
  } else if (preset === "Oferta com preço") {
    s.layout = "3 2";
    s.columns = [
      [
        element("h2", "Escolha sua oferta"),
        element("list", "Análise individual\nOrientação personalizada"),
      ],
      [element("price", "R$ 199"), element("button", "Quero contratar")],
    ];
  } else {
    s.background = "#17313c";
    s.color = "#ffffff";
    s.align = "center";
    s.columns = [
      [
        element("h2", "Vamos conversar?"),
        element("button", "Falar com a equipe"),
      ],
    ];
  }
  return s;
}

export const emptyReview = {
  name: "",
  title: "",
  date: "",
  source: "",
  rating: 5,
  photo: "",
};
export function designFonts(value: Block["design"]) {
  return [
    value?.font,
    value?.reviewText?.font,
    value?.reviewName?.font,
    value?.reviewTitle?.font,
  ];
}
