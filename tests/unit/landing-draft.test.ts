import {
  newLandingHeader,
  newHeaderLink,
} from "../../src/features/landing-pages/header-model";
import {
  contractedMargin,
  renderedPadding,
} from "../../src/features/landing-pages/spacing";
import {
  imagePosition,
  imageSize,
  videoSource,
} from "../../src/features/landing-pages/background-model";
import { getBackground } from "../../src/features/landing-pages/background-style";
import {
  pickerHex,
  readPickerColor,
} from "../../src/features/landing-pages/color-value";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { expect, it } from "vitest";
import {
  cloneSection,
  validateButtonTargets,
  needsLandingDestinations,
  element,
  draftSchema,
  initial,
  mobileDesign,
  schema,
} from "../../src/features/landing-pages/model";

it("guarda campos em edição e exige valores completos na publicação", () => {
  const { draft } = initial("Oferta");
  draft.name = "";
  draft.slug = "em edição";
  draft.pixel = "12";
  draft.sections[0].photo = "https://";
  draft.sections[1].columns[1][1].url = "example.com";
  expect(draftSchema.parse(draft)).toEqual(draft);
  expect(schema.safeParse(draft).success).toBe(false);
});

it("recupera a tabela e preserva a página ao reaplicar a migração", async () => {
  const db = new PGlite();
  try {
    await db.exec(
      "create role anon;create role authenticated;create role service_role;create table atendhub_clients(id uuid,organization_id uuid,primary key(id,organization_id));",
    );
    const repair = await readFile(
      "supabase/migrations/20261217010200_ensure_client_landing_pages.sql",
      "utf8",
    );
    await db.exec(repair);
    const id = crypto.randomUUID(),
      client = crypto.randomUUID(),
      org = crypto.randomUUID();
    await db.query("insert into atendhub_clients values($1,$2)", [client, org]);
    await db.query(
      "insert into atendhub_client_landing_pages(id,client_id,organization_id,draft) values($1,$2,$3,$4)",
      [id, client, org, { name: "Rascunho" }],
    );
    await db.exec(repair);
    expect(
      (
        await db.query(
          "select draft,published from atendhub_client_landing_pages where id=$1",
          [id],
        )
      ).rows[0],
    ).toEqual({ draft: { name: "Rascunho" }, published: null });
  } finally {
    await db.close();
  }
});

it("preserva layouts internos e valida links dentro do bloco ao publicar", () => {
  const { draft } = initial("Serviço");
  const root = draft.sections[0];
  const group = element("group");
  if (group.type !== "group") throw Error("Esperado um bloco");
  group.inner.layout = "2 3";
  group.inner.columns = [[], []];
  const button = {
    ...element("text"),
    type: "button" as const,
    url: "https://",
  };
  group.inner.columns[1].push(button);
  root.layout = "1 1 1 1";
  root.columns = [[group], [], [], []];
  expect(draftSchema.parse(draft)).toEqual(draft);
  expect(schema.safeParse(draft).success).toBe(false);
  button.url = "https://example.com";
  expect(schema.safeParse(draft).success).toBe(true);
  const copy = cloneSection(root).columns[0][0];
  expect(copy.id).not.toBe(group.id);
  expect(copy.type === "group" && copy.inner.columns[1][0].id).not.toBe(
    button.id,
  );
  group.inner.columns.pop();
  expect(draftSchema.safeParse(draft).success).toBe(false);
});

it("conserva apenas as propriedades específicas de celular no rascunho e na publicação", () => {
  const { draft } = initial("Serviço");
  const section = draft.sections[0];
  section.mobileStyle = { photo: "https://example.com/mobile.webp" };
  section.hideDesktop = true;
  const b = section.columns[0][0];
  b.design = { size: 50, padding: 20 };
  b.mobileDesign = { size: 28, padding: { linked: false, left: 6 } };
  expect(draftSchema.parse(draft)).toEqual(draft);
  expect(schema.parse(draft)).toEqual(draft);
  b.design.padding = 32;
  expect(mobileDesign(b).padding).toEqual({
    linked: false,
    top: 32,
    right: 32,
    bottom: 32,
    left: 6,
  });
});

it("preserva conteúdo e estilos independentes de um depoimento em um bloco", () => {
  const { draft } = initial("Serviço");
  const group = element("group");
  if (group.type !== "group") throw Error("Esperado um bloco");
  group.inner.columns[0].push({
    ...element("testimonial", "Atendimento muito cuidadoso."),
    review: {
      name: "Renata",
      title: "Paciente",
      date: "2026-11-14",
      source: "Google",
      rating: 4,
      photo: "https://example.com/retrato.webp",
    },
    design: { reviewName: { size: 28, weight: "700" }, avatarSize: 42 },
    mobileDesign: { reviewName: { size: 22 } },
  } as (typeof group.inner.columns)[number][number]);
  draft.sections[0].columns[0].push(group);
  const result = schema.parse(draft);
  expect(draftSchema.parse(draft)).toEqual(result);
  expect(mobileDesign(group.inner.columns[0][0]).reviewName).toEqual({
    size: 22,
    weight: "700",
  });
});

it("valida o destino do botão e mantém o vínculo do botão com a âncora duplicada", () => {
  const { draft } = initial("Em branco");
  const anchor = { ...element("anchor"), anchorName: "sobre" };
  const button = {
    ...element("button", "Sobre"),
    buttonTarget: { kind: "anchor" as const, id: anchor.id },
  };
  draft.sections[0].columns[0] = [anchor, button];
  expect(validateButtonTargets(draft, [])).toBeUndefined();
  expect(schema.parse(draft).sections[0].columns[0][1].buttonTarget).toEqual(
    button.buttonTarget,
  );
  const duplicate = cloneSection(draft.sections[0]);
  const [duplicateAnchor, duplicateButton] = duplicate.columns[0];
  expect(duplicateAnchor.anchorName).not.toBe(anchor.anchorName);
  expect(duplicateButton.buttonTarget?.id).toBe(duplicateAnchor.id);
  draft.sections.push(duplicate);
  expect(validateButtonTargets(draft, [])).toBeUndefined();
  duplicateAnchor.anchorName = "sobre";
  expect(validateButtonTargets(draft, [])).toContain("nome diferente");
  draft.sections.pop();
  draft.sections[0].columns[0].shift();
  expect(validateButtonTargets(draft, [])).toContain("destino de cada botão");
});

it("preserva HEX com transparência e recusa valores que não são cores hexadecimais", () => {
  const { draft } = initial("Serviço");
  draft.accent = "#357abc80";
  draft.sections[0].background = "#aabbcc20";
  draft.sections[0].columns[0][0].design = { ink: "#fd004400" };
  expect(schema.parse(draft)).toEqual(draft);
  for (const hex of [
    "#000000",
    "#ffffff",
    "#ff0000",
    "#00ff00",
    "#0000ff",
    "#357abc80",
    "#fd004400",
  ])
    expect(pickerHex(readPickerColor(hex))).toBe(hex);
  draft.accent = "rgb(11 22 33)";
  expect(draftSchema.safeParse(draft).success).toBe(false);
});

it("lê fundos legados e conserva os fundos independentes na publicação", () => {
  const { draft } = initial("Serviço");
  const section = draft.sections[0];
  section.photo = "https://example.com/original.jpg";
  expect(getBackground(section, false)?.photo).toBe(section.photo);
  section.hoverBackdrop = {
    type: "gradient",
    color: "#ff004480",
    second: "#001122",
    endStop: 72,
  };
  section.mobileStyle = {
    backdrop: {
      type: "slides",
      slides: ["https://example.com/slide.webp"],
      loop: false,
      transition: "right",
    },
  };
  const saved = schema.parse(draft).sections[0];
  expect(getBackground(saved, true)?.type).toBe("slides");
  expect(getBackground(saved, true, true)).toEqual(section.hoverBackdrop);
});
it("resolve posição de imagem e aceita apenas origens e formatos de vídeo compatíveis", () => {
  expect(imagePosition({ position: "custom", x: 20, y: 80 })).toBe("20% 80%");
  expect(imageSize({ repeat: "repeat-x" })).toBe("auto");
  expect(imageSize({ fit: "custom", scale: 55 })).toBe("55% auto");
  expect(videoSource("https://youtu.be/dQw4w9WgXcQ")).toEqual({
    kind: "youtube",
    id: "dQw4w9WgXcQ",
  });
  expect(videoSource("https://player.vimeo.com/video/123?h=abc")).toEqual({
    kind: "vimeo",
    id: "123",
    hash: "abc",
  });
  expect(videoSource("https://cdn.example.com/background.webm")).toMatchObject({
    kind: "file",
  });
  expect(
    videoSource("https://www.youtube.com.example.test/watch?v=dQw4w9WgXcQ"),
  ).toBeNull();
});

it("salva espaçamentos negativos e combina a retração com a margem do elemento", () => {
  const { draft } = initial("Serviço");
  const section = draft.sections[0];
  section.padding = -20;
  section.margin = { linked: false, top: -12 };
  section.elementGap = 0;
  section.columns[0][0].design = {
    padding: { linked: false, top: -12 },
    margin: { linked: false, top: 5 },
  };
  expect(schema.parse(draft)).toEqual(draft);
  expect(renderedPadding(-12)).toBe(0);
  expect(contractedMargin(-12, 5)).toBe(-7);
  expect(contractedMargin(8)).toBe(0);
});

it("salva cabeçalho opcional e valida o menu e CTA contra os destinos da página", () => {
  const { draft } = initial("Serviço");
  expect(schema.parse(draft).header).toBeUndefined();
  const anchor = { ...element("anchor"), anchorName: "agenda" };
  draft.sections[0].columns[0].push(anchor);
  draft.sections[1].columns[0][0].url = "https://example.com";
  draft.header = newLandingHeader("Clínica Aurora");
  draft.header.background = "#ffffffcc";
  draft.header.items = [
    {
      ...newHeaderLink("Agenda"),
      buttonTarget: { kind: "anchor", id: anchor.id },
    },
  ];
  const formId = crypto.randomUUID();
  draft.header.cta = {
    ...newHeaderLink("Agendar"),
    buttonTarget: { kind: "form", id: formId },
  };
  expect(schema.parse(draft).header).toEqual(draft.header);
  expect(needsLandingDestinations(draft)).toBe(true);
  expect(validateButtonTargets(draft, [])).toContain("cabeçalho");
  expect(
    validateButtonTargets(draft, [
      { kind: "form", id: formId, label: "Agenda", href: "/f/agenda" },
    ]),
  ).toBeUndefined();
});
